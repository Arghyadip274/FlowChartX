import { useEffect, useState } from 'react';
import type { Project, ProjectSummary } from '@fcx/shared';
import { api } from './api.ts';

const EXAMPLE = 'A food delivery app with customers, restaurants and couriers, online payments and live order tracking.';

export function DescribeForm({ onOpen }: { onOpen: (project: Project) => void }) {
  const [description, setDescription] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [hasKey, setHasKey] = useState(true);
  const [recent, setRecent] = useState<ProjectSummary[]>([]);

  useEffect(() => {
    api.health().then((h) => setHasKey(h.hasKey)).catch((e) => setError(e.message));
    api.list().then(setRecent).catch(() => {});
  }, []);

  const run = async (task: () => Promise<Project>) => {
    setBusy(true);
    setError('');
    try { onOpen(await task()); }
    catch (e) { setError((e as Error).message); }
    finally { setBusy(false); }
  };

  return (
    <main className="home">
      <h1>FlowChartX</h1>
      <p>Describe a system and get all 14 UML diagrams for it.</p>
      {!hasKey && <p className="notice">No Groq API key yet. Put <code>GROQ_API_KEY</code> in the <code>.env</code> file and restart the server.</p>}
      <form onSubmit={(e) => { e.preventDefault(); void run(() => api.create(description)); }}>
        <textarea rows={7} value={description} maxLength={8000} placeholder={EXAMPLE} aria-label="System description"
          onChange={(e) => setDescription(e.target.value)} />
        <button className="primary" disabled={busy || !description.trim()}>{busy ? 'Designing the system…' : 'Create architecture'}</button>
      </form>
      {error && <p className="error">{error}</p>}
      {recent.length > 0 && (
        <>
          <h2>Recent projects</h2>
          <ul className="recent">
            {recent.map((p) => (
              <li key={p.id}>
                <button disabled={busy} onClick={() => void run(() => api.get(p.id))}>{p.title}</button>
                <small>{p.createdAt.slice(0, 10)}</small>
              </li>
            ))}
          </ul>
        </>
      )}
    </main>
  );
}
