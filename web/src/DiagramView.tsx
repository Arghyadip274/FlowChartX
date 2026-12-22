import DOMPurify from 'dompurify';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { findElements, type ModelElement } from '@fcx/shared';

interface Props {
  svg: string;
  elements: ModelElement[];
  selected?: string;
  onSelect: (id?: string) => void;
}

/** The mono is wider than the sans PlantUML measured with, so set it smaller and drop the forced widths. */
const monoLabels = (svg: string) => svg
  .replace(/ textLength="[^"]*"/g, '')
  .replace(/ font-size="([\d.]+)"/g, (_, size) => ` font-size="${Number(size) * 0.86}"`);

/** Space covered by the title block, tools and prompt bar. */
const insets = (width: number) => (width < 760 ? { left: 16, right: 16, top: 112, bottom: 104 } : { left: 272, right: 32, top: 72, bottom: 120 });

export function DiagramView({ svg, elements, selected, onSelect }: Props) {
  const [view, setView] = useState({ x: 16, y: 16, scale: 1 });
  const box = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; y: number; moved: boolean }>(undefined);
  // The source is AI- or user-written, so the SVG is sanitised (no scripts or javascript: links).
  const html = useMemo(() => ({ __html: DOMPurify.sanitize(monoLabels(svg), { USE_PROFILES: { svg: true, svgFilters: true } }) }), [svg]);

  const fit = useCallback(() => {
    const drawing = canvas.current?.querySelector('svg')?.viewBox.baseVal;
    const area = box.current?.getBoundingClientRect();
    if (!drawing?.width || !area) return;
    const inset = insets(area.width);
    const w = area.width - inset.left - inset.right;
    const h = area.height - inset.top - inset.bottom;
    const scale = Math.max(0.1, Math.min(1.5, w / drawing.width, h / drawing.height));
    setView({ scale, x: inset.left + (w - drawing.width * scale) / 2, y: inset.top + (h - drawing.height * scale) / 2 });
  }, []);
  useLayoutEffect(fit, [fit]);

  useEffect(() => {
    canvas.current?.querySelectorAll('text').forEach((node) => {
      const match = !!selected && findElements([node.textContent ?? ''], elements).includes(selected);
      node.classList.toggle('highlight', match);
    });
  }, [html, selected, elements]);

  useEffect(() => {
    const node = box.current!;
    // Registered by hand because React's wheel listener is passive.
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      const rect = node.getBoundingClientRect();
      const px = e.clientX - rect.left;
      const py = e.clientY - rect.top;
      setView((v) => {
        const scale = Math.min(6, Math.max(0.1, v.scale * Math.exp(-e.deltaY * 0.001)));
        const k = scale / v.scale;
        return { scale, x: px - (px - v.x) * k, y: py - (py - v.y) * k };
      });
    };
    node.addEventListener('wheel', wheel, { passive: false });
    return () => node.removeEventListener('wheel', wheel);
  }, []);

  return (
    <div
      className="view"
      ref={box}
      onPointerDown={(e) => { drag.current = { x: e.clientX, y: e.clientY, moved: false }; }}
      onPointerMove={(e) => {
        const d = drag.current;
        if (!d || !e.buttons) return;
        const dx = e.clientX - d.x;
        const dy = e.clientY - d.y;
        if (!d.moved && Math.hypot(dx, dy) < 4) return;
        if (!d.moved) e.currentTarget.setPointerCapture(e.pointerId);
        drag.current = { x: e.clientX, y: e.clientY, moved: true };
        setView((v) => ({ ...v, x: v.x + dx, y: v.y + dy }));
      }}
      onClick={(e) => {
        if (drag.current?.moved) return;
        const text = (e.target as Element).closest('text')?.textContent;
        onSelect(text ? findElements([text], elements)[0] : undefined);
      }}
    >
      <div ref={canvas} className="canvas" style={{ transform: `translate(${view.x}px, ${view.y}px) scale(${view.scale})` }}
        dangerouslySetInnerHTML={html} />
      <button className="fit" onClick={(e) => { e.stopPropagation(); fit(); }}>Fit to screen</button>
    </div>
  );
}
