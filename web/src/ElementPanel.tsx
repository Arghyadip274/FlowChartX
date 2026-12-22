import { DIAGRAM_TYPES, type Project } from '@fcx/shared';

interface Props { project: Project; elementId: string; current: string; onJump: (type: string) => void; onClose: () => void }

export function ElementPanel({ project, elementId, current, onJump, onClose }: Props) {
  const element = project.model.elements.find((e) => e.id === elementId);
  if (!element) return null;
  const others = DIAGRAM_TYPES.filter((d) => d.id !== current && project.diagrams[d.id]?.elementIds.includes(elementId));
  return (
    <aside>
      <button className="close" onClick={onClose} aria-label="Close">×</button>
      <h3>{element.name}</h3>
      <small>{element.kind}</small>
      <p>{element.description}</p>
      <h4>Also appears in</h4>
      {others.length === 0 && <p>No other generated diagram.</p>}
      {others.map((d) => <button key={d.id} onClick={() => onJump(d.id)}>{d.title}</button>)}
    </aside>
  );
}
