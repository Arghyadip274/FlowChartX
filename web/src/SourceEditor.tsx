import CodeMirror from '@uiw/react-codemirror';
import { useEffect, useState } from 'react';
import { api } from './api.ts';

interface Props {
  saved: string;
  onPreview: (svg?: string) => void;
  onSave: (source: string) => Promise<void>;
}

export function SourceEditor({ saved, onPreview, onSave }: Props) {
  const [source, setSource] = useState(saved);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => setSource(saved), [saved]);

  useEffect(() => {
    setError('');
    if (source === saved || !source.trim()) { onPreview(undefined); return; }
    let current = true;
    const timer = setTimeout(() => {
      api.preview(source)
        .then((r) => { if (current) { setError(''); onPreview(r.svg); } })
        .catch((e) => { if (current) setError(e.message); });
    }, 700);
    return () => { current = false; clearTimeout(timer); };
  }, [source, saved, onPreview]);

  const save = async () => {
    setBusy(true);
    try { await onSave(source); }
    catch (e) { setError((e as Error).message); }
    finally { setBusy(false); }
  };

  return (
    <div className="editor">
      <CodeMirror value={source} height="100%" onChange={setSource} />
      {error && <pre className="error">{error}</pre>}
      <div className="row">
        <button className="primary" disabled={busy || source === saved} onClick={save}>Save</button>
        <button disabled={source === saved} onClick={() => setSource(saved)}>Revert</button>
      </div>
    </div>
  );
}
