import { useCallback, useEffect, useRef, useState } from 'react';
import { DIAGRAM_TYPES, diagramType, type Project } from '@fcx/shared';
import { api } from './api.ts';
import { DiagramNav } from './DiagramNav.tsx';
import { DiagramView } from './DiagramView.tsx';
import { Drafting } from './Drafting.tsx';
import { ElementPanel } from './ElementPanel.tsx';
import { ExportMenu } from './ExportMenu.tsx';
import type { Note } from './PromptBar.tsx';
import { SourceEditor } from './SourceEditor.tsx';

interface Props {
  project: Project;
  accept: (next: Project) => void;
  onClose: () => void;
  setNote: (note?: Note) => void;
}

export function Workspace({ project, accept, onClose, setNote }: Props) {
  const [current, setCurrent] = useState('component');
  const [selected, setSelected] = useState<string>();
  const [pending, setPending] = useState<string[]>([]);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [showSource, setShowSource] = useState(false);
  const [showList, setShowList] = useState(false);
  const [preview, setPreview] = useState<{ type: string; svg: string }>();
  const [queued, setQueued] = useState(false);
  const running = useRef(new Set<string>());
  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);

  const generate = useCallback(async (type: string) => {
    if (running.current.has(type)) return true;
    running.current.add(type);
    setPending([...running.current]);
    setErrors(({ [type]: _, ...rest }) => rest);
    try {
      accept(await api.generate(project.id, type));
      return true;
    } catch (e) {
      setErrors((old) => ({ ...old, [type]: (e as Error).message }));
      return false;
    } finally {
      running.current.delete(type);
      setPending([...running.current]);
    }
  }, [project.id, accept]);

  const diagram = project.diagrams[current];
  const type = diagramType(current)!;
  const name = `${type.title.toLowerCase()} diagram`;
  const busy = pending.includes(current);
  const error = errors[current] ?? (diagram?.status === 'failed' ? `PlantUML could not read the result. ${diagram.error ?? ''}` : undefined);
  const svg = (preview?.type === current && preview.svg) || diagram?.svg;

  // Lazy generation: draw a diagram the first time it is opened.
  useEffect(() => {
    if (!diagram && !errors[current]) void generate(current);
  }, [current, diagram, errors, generate]);

  const drawAll = async () => {
    setQueued(true);
    for (const d of DIAGRAM_TYPES) {
      if (!mounted.current) return;
      if (project.diagrams[d.id]?.status === 'ready') continue;
      // Stop at the first request error (usually a rate limit or missing key).
      if (!(await generate(d.id))) {
        if (mounted.current) setNote({ kind: 'error', text: `Stopped at the ${d.title.toLowerCase()} diagram. Open it to see why.` });
        break;
      }
    }
    setQueued(false);
  };

  const onPreview = useCallback((next?: string) => setPreview(next ? { type: current, svg: next } : undefined), [current]);
  const open = (id: string) => { setCurrent(id); setPreview(undefined); setShowList(false); };

  return (
    <div className="workspace" onKeyDown={(e) => { if (e.key === 'Escape') { setShowList(false); setSelected(undefined); } }}>
      <main aria-label={name}>
        {svg && <DiagramView key={current} svg={svg} elements={project.model.elements} selected={selected} onSelect={setSelected} />}
        {!svg && busy && <Drafting key={current} title={`Drawing the ${name}`} />}
        {!svg && !busy && error && (
          <div className="fault" role="alert">
            <h2>The {name} was not drawn</h2>
            <p>{error}</p>
            <div className="row">
              <button className="solid" onClick={() => void generate(current)}>Try again</button>
              {diagram?.source && <button onClick={() => setShowSource(true)}>Edit source</button>}
            </div>
          </div>
        )}
      </main>

      <div className={`title-block ${showList ? 'open' : ''}`}>
        <div className="title">
          <button onClick={onClose}>All projects</button>
          <h1>{project.model.title}</h1>
          <button className="list-toggle" aria-expanded={showList} onClick={() => setShowList((s) => !s)}>{type.title}</button>
        </div>
        <DiagramNav project={project} current={current} pending={pending} onSelect={open} />
      </div>

      <div className="tools">
        {svg && busy && <p className="quiet" role="status">Redrawing</p>}
        <button disabled={busy} onClick={() => void generate(current)}>Redraw</button>
        <button disabled={queued} onClick={() => void drawAll()}>{queued ? 'Drawing all' : 'Draw all'}</button>
        <button disabled={!diagram} aria-pressed={showSource} onClick={() => setShowSource((s) => !s)}>Edit source</button>
        <ExportMenu projectId={project.id} type={current} diagram={diagram} />
      </div>

      <div className="dock">
        {svg && error && <p className="note error" role="alert">{error}</p>}
        {diagram?.status === 'stale' && !busy && (
          <div className="note info"><p>The system changed after this was drawn.</p><button onClick={() => void generate(current)}>Redraw</button></div>
        )}
        {selected && <ElementPanel project={project} elementId={selected} current={current} onJump={open} onClose={() => setSelected(undefined)} />}
        {showSource && diagram && (
          <SourceEditor key={current} saved={diagram.source} onPreview={onPreview} onClose={() => { setShowSource(false); setPreview(undefined); }}
            onSave={async (source) => accept(await api.save(project.id, current, source))} />
        )}
      </div>
    </div>
  );
}
