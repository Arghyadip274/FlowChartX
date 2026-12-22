import { DIAGRAM_TYPES, type Project } from '@fcx/shared';

interface Props { project: Project; current: string; pending: string[]; onSelect: (id: string) => void }

const STATUS = {
  none: 'not drawn yet', working: 'drawing', ready: 'drawn', stale: 'out of date', failed: 'failed',
};

export function DiagramNav({ project, current, pending, onSelect }: Props) {
  return (
    <nav aria-label="Diagrams">
      {(['Structure', 'Behavior', 'Interaction'] as const).map((group) => (
        <section key={group}>
          <h2>{group}</h2>
          {DIAGRAM_TYPES.filter((d) => d.group === group).map((d) => {
            const status = pending.includes(d.id) ? 'working' : (project.diagrams[d.id]?.status ?? 'none');
            const shown = status === 'stale' || status === 'failed' || status === 'working';
            return (
              <button key={d.id} aria-current={d.id === current ? 'page' : undefined} onClick={() => onSelect(d.id)}>
                <i className={`mark ${status}`} aria-hidden="true" />
                <span>{d.title}{d.approximation && <abbr title={d.approximation}>*</abbr>}</span>
                <small className={shown ? '' : 'sr-only'}>{STATUS[status]}</small>
              </button>
            );
          })}
        </section>
      ))}
      <p className="footnote">* PlantUML has no native form, so this is approximated.</p>
    </nav>
  );
}
