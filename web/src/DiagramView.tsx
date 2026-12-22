import DOMPurify from 'dompurify';
import { useEffect, useMemo, useRef, useState } from 'react';
import { findElements, type ModelElement } from '@fcx/shared';

interface Props {
  svg: string;
  elements: ModelElement[];
  selected?: string;
  onSelect: (id?: string) => void;
}

export function DiagramView({ svg, elements, selected, onSelect }: Props) {
  const [view, setView] = useState({ x: 16, y: 16, scale: 1 });
  const box = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; y: number; moved: boolean }>(undefined);
  // The source is AI- or user-written, so the SVG is sanitised (no scripts or javascript: links).
  const html = useMemo(() => ({ __html: DOMPurify.sanitize(svg, { USE_PROFILES: { svg: true, svgFilters: true } }) }), [svg]);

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
      <button className="reset" onClick={(e) => { e.stopPropagation(); setView({ x: 16, y: 16, scale: 1 }); }}>Reset view</button>
    </div>
  );
}
