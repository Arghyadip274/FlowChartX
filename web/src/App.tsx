import { useCallback, useEffect, useRef, useState } from 'react';
import type { Project, ProjectSummary } from '@fcx/shared';
import { api } from './api.ts';
import { Drafting } from './Drafting.tsx';
import { PromptBar, type Note } from './PromptBar.tsx';
import { Workspace } from './Workspace.tsx';

type Busy = 'creating' | 'opening' | 'changing';

export function App() {
  const [project, setProject] = useState<Project>();
  const [text, setText] = useState('');
  const [busy, setBusy] = useState<Busy>();
  const [note, setNote] = useState<Note>();
  const [hasKey, setHasKey] = useState(true);
  const [recent, setRecent] = useState<ProjectSummary[]>([]);
  // Bumped when the user leaves a project, so late replies are ignored.
  const session = useRef(0);

  const atHome = !project && !busy;

  useEffect(() => {
    if (project) return;
    api.health().then((h) => setHasKey(h.hasKey)).catch((e) => setNote({ kind: 'error', text: e.message }));
    api.list().then(setRecent).catch(() => {});
  }, [project]);

  const run = async (kind: Busy, task: () => Promise<void>) => {
    const mine = session.current;
    setBusy(kind);
    setNote(undefined);
    try { await task(); }
    catch (e) { if (mine === session.current) setNote({ kind: 'error', text: (e as Error).message }); }
    finally { if (mine === session.current) setBusy(undefined); }
  };

  // Responses can arrive out of order, so never let an older model replace a newer one.
  const accept = useCallback((next: Project) => {
    setProject((old) => {
      if (!old || old.id !== next.id || next.modelVersion < old.modelVersion) return old;
      return { ...next, diagrams: { ...old.diagrams, ...next.diagrams } };
    });
  }, []);

  const submit = () => {
    const mine = session.current;
    const value = text.trim();
    if (!value || busy) return;
    if (!project) {
      void run('creating', async () => { setProject(await api.create(value)); setText(''); });
    } else {
      void run('changing', async () => {
        accept(await api.instruct(project.id, value));
        if (mine !== session.current) return;
        setText('');
        setNote({ kind: 'info', text: 'System changed. Diagrams marked “out of date” need redrawing.' });
      });
    }
  };

  const close = () => {
    session.current++;
    setProject(undefined);
    setBusy(undefined);
    setNote(undefined);
    setText('');
  };

  return (
    <div className="sheet">
      {project && <Workspace key={project.id} project={project} accept={accept} onClose={close} setNote={setNote} />}
      {!project && <h1 className="wordmark">FlowChartX</h1>}
      {busy === 'creating' && (
        <Drafting title="Working out the system" detail="Its people, services, data and flows come first. Then the component diagram is drawn." />
      )}
      {busy === 'opening' && <Drafting title="Opening the project" />}

      <PromptBar
        docked={!atHome}
        mode={project ? 'change' : 'describe'}
        value={text}
        busy={!!busy}
        note={note ?? (atHome && !hasKey
          ? { kind: 'error', text: 'No Groq API key found. Add GROQ_API_KEY to the .env file and restart the server.' }
          : undefined)}
        onChange={setText}
        onSubmit={submit}
        onDismiss={() => setNote(undefined)}
      >
        {atHome && recent.length > 0 && (
          <div className="recent">
            <h2>Open a project</h2>
            <ul>
              {recent.map((p) => (
                <li key={p.id}>
                  <button onClick={() => void run('opening', async () => { setProject(await api.get(p.id)); setText(''); })}>
                    <span>{p.title}</span>
                    <time dateTime={p.createdAt}>{new Date(p.createdAt).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })}</time>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
      </PromptBar>
    </div>
  );
}
