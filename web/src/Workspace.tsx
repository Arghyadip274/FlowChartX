import { useCallback, useEffect, useRef, useState } from 'react';
import { DIAGRAM_TYPES, diagramType, type Project } from '@fcx/shared';
import { api } from './api.ts';
import { DiagramNav } from './DiagramNav.tsx';
import { DiagramView } from './DiagramView.tsx';
import { download } from './download.ts';
import { ElementPanel } from './ElementPanel.tsx';
import { SourceEditor } from './SourceEditor.tsx';

export function Workspace({ initial, onClose }: { initial: Project; onClose: () => void }) {
  const [project, setProject] = useState(initial);
  const [current, setCurrent] = useState('component');
  const [selected, setSelected] = useState<string>();
  const [pending, setPending] = useState<string[]>([]);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [showSource, setShowSource] = useState(false);
  const [preview, setPreview] = useState<{ type: string; svg: string }>();
  const [instruction, setInstruction] = useState('');
  const [revising, setRevising] = useState(false);
  const [message, setMessage] = useState('');
  const running = useRef(new Set<string>());

  // Responses can arrive out of order, so never let an older model replace a newer one.
  const accept = useCallback((next: Project) => {
    setProject((old) => next.modelVersion < old.modelVersion ? old
      : { ...next, diagrams: { ...old.diagrams, ...next.diagrams } });
  }, []);

  const generate = useCallback(async (type: string) => {
    if (running.current.has(type)) return true;
    running.current.add(type);
    setPending([...running.current]);
    setErrors(({ [type]: _, ...rest }) => rest);
    try {
      accept(await api.generate(initial.id, type));
      return true;
    } catch (e) {
      setErrors((old) => ({ ...old, [type]: (e as Error).message }));
      return false;
    } finally {
      running.current.delete(type);
      setPending([...running.current]);
    }
  }, [initial.id, accept]);

  const diagram = project.diagrams[current];
  const type = diagramType(current)!;

  // Lazy generation: draw a diagram the first time it is opened.
  useEffect(() => {
    if (!diagram && !errors[current]) void generate(current);
  }, [current, diagram, errors, generate]);

  const [queued, setQueued] = useState(false);
  const generateAll = async () => {
    setQueued(true);
    for (const d of DIAGRAM_TYPES) {
      if (project.diagrams[d.id]?.status === 'ready') continue;
      // Stop at the first request error (usually a rate limit or missing key).
      if (!(await generate(d.id))) { setMessage('Stopped: ' + d.title + ' could not be generated. Open it to see why.'); break; }
    }
    setQueued(false);
  };

  const revise = async (e: React.FormEvent) => {
    e.preventDefault();
    setRevising(true);
    setMessage('');
    try {
      accept(await api.instruct(project.id, instruction));
      setInstruction('');
      setMessage('Model updated. Diagrams marked "stale" need regenerating.');
    } catch (err) { setMessage((err as Error).message); }
    finally { setRevising(false); }
  };

  const onPreview = useCallback((svg?: string) => setPreview(svg ? { type: current, svg } : undefined), [current]);
  const open = (id: string) => { setCurrent(id); setPreview(undefined); };
  const svg = preview?.type === current ? preview.svg : diagram?.svg;
  const busy = pending.includes(current);

  return (
    <div className="workspace">
      <header>
        <button onClick={onClose}>← Projects</button>
        <strong>{project.model.title}</strong>
        <form onSubmit={revise}>
          <input value={instruction} onChange={(e) => setInstruction(e.target.value)} maxLength={4000}
            placeholder='Change the system, e.g. "add a payment gateway"' aria-label="Change instruction" />
          <button disabled={revising || !instruction.trim()}>{revising ? 'Updating…' : 'Apply'}</button>
        </form>
        <button disabled={queued} onClick={generateAll}>{queued ? 'Generating…' : 'Generate all'}</button>
      </header>
      {message && <p className="notice" role="status">{message}</p>}
      <div className="body">
        <DiagramNav project={project} current={current} pending={pending} onSelect={open} />
        <main>
          <div className="toolbar">
            <h2>{type.title} diagram</h2>
            <small>{type.approximation ?? 'Click a name to see where else it appears.'}</small>
            <span className="spacer" />
            <button disabled={busy} onClick={() => void generate(current)}>Regenerate</button>
            <button disabled={!diagram} onClick={() => setShowSource((s) => !s)}>{showSource ? 'Hide source' : 'Edit source'}</button>
            <button disabled={!diagram?.svg} onClick={() => download(`${current}.svg`, diagram!.svg, 'image/svg+xml')}>SVG</button>
            {diagram?.svg
              ? <a className="button" href={`/api/projects/${project.id}/diagrams/${current}/png`} download>PNG</a>
              : <button disabled>PNG</button>}
            <button disabled={!diagram?.source} onClick={() => download(`${current}.puml`, diagram!.source, 'text/plain')}>.puml</button>
          </div>
          {diagram?.status === 'stale' && <p className="notice">The system model changed after this was drawn. Regenerate to update it.</p>}
          {errors[current] && <p className="error">{errors[current]}</p>}
          {diagram?.status === 'failed' && <p className="error">PlantUML could not render this diagram: {diagram.error} Regenerate it or edit the source.</p>}
          <div className="stage">
            {showSource && diagram && (
              <SourceEditor key={current} saved={diagram.source} onPreview={onPreview}
                onSave={async (source) => accept(await api.save(project.id, current, source))} />
            )}
            {svg
              ? <DiagramView key={current} svg={svg} elements={project.model.elements} selected={selected} onSelect={setSelected} />
              : <div className="empty">{busy ? `Drawing the ${type.title.toLowerCase()} diagram…` : 'Nothing to show yet.'}</div>}
            {selected && <ElementPanel project={project} elementId={selected} current={current} onJump={open} onClose={() => setSelected(undefined)} />}
          </div>
        </main>
      </div>
    </div>
  );
}
