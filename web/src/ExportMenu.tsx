import { useEffect, useRef } from 'react';
import type { Diagram } from '@fcx/shared';
import { download } from './download.ts';

interface Props { projectId: string; type: string; diagram?: Diagram }

export function ExportMenu({ projectId, type, diagram }: Props) {
  const menu = useRef<HTMLDetailsElement>(null);
  const close = () => { if (menu.current) menu.current.open = false; };

  useEffect(() => {
    const outside = (e: PointerEvent) => { if (!menu.current?.contains(e.target as Node)) close(); };
    document.addEventListener('pointerdown', outside);
    return () => document.removeEventListener('pointerdown', outside);
  }, []);

  if (!diagram?.source) return <button disabled>Export</button>;
  return (
    <details className="menu" ref={menu} onClick={(e) => { if (!(e.target as Element).closest('summary')) close(); }}
      onKeyDown={(e) => { if (e.key === 'Escape') { close(); menu.current?.querySelector('summary')?.focus(); } }}>
      <summary>Export</summary>
      <div>
        {diagram.svg && <button onClick={() => download(`${type}.svg`, diagram.svg, 'image/svg+xml')}>SVG</button>}
        {diagram.svg && <a href={`/api/projects/${projectId}/diagrams/${type}/png`} download>PNG</a>}
        <button onClick={() => download(`${type}.puml`, diagram.source, 'text/plain')}>PlantUML source</button>
      </div>
    </details>
  );
}
