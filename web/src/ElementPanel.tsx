import { DIAGRAM_TYPES, type Project } from '@fcx/shared';

interface Props { project: Project; elementId: string; current: string; onJump: (type: string) => void; onClose: () => void }

export function ElementPanel({ project, elementId, current, onJump, onClose }: Props) {
  const element = project.model.elements.find((e) => e.id === elementId);
  if (!element) return null;
  const others = DIAGRAM_TYPES.filter((d) => d.id !== current && project.diagrams[d.id]?.elementIds.includes(elementId));
  return (
    <aside className="panel element" aria-label={element.name}>
      <div className="panel-head">
        <h2>{element.name}</h2>
        <button onClick={onClose}>Close</button>
      </div>
      <p>{element.description}</p>
      <p className="quiet">Kind: {element.kind}</p>
      <h3>Also appears in</h3>
      {others.length === 0 && <p className="quiet">No other diagram drawn so far.</p>}
      <div className="jumps">
        {others.map((d) => <button key={d.id} onClick={() => onJump(d.id)}>{d.title}</button>)}
      </div>
    </aside>
  );
}
