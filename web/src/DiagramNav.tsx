import { DIAGRAM_TYPES, type Project } from '@fcx/shared';

interface Props { project: Project; current: string; pending: string[]; onSelect: (id: string) => void }

export function DiagramNav({ project, current, pending, onSelect }: Props) {
  return (
    <nav>
      {(['Structure', 'Behavior', 'Interaction'] as const).map((group) => (
        <section key={group}>
          <h3>{group}</h3>
          {DIAGRAM_TYPES.filter((d) => d.group === group).map((d) => {
            const status = pending.includes(d.id) ? 'working' : (project.diagrams[d.id]?.status ?? 'not generated');
            return (
              <button key={d.id} className={d.id === current ? 'active' : ''} onClick={() => onSelect(d.id)}
                title={d.approximation}>
                <span>{d.title}{d.approximation ? ' *' : ''}</span>
                <span className={`status ${status.replaceAll(' ', '-')}`}>{project.diagrams[d.id] || status === 'working' ? status : ''}</span>
              </button>
            );
          })}
        </section>
      ))}
      <small>* approximated in PlantUML</small>
    </nav>
  );
}
