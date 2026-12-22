import { useEffect, useState } from 'react';

/** Waiting state: a T-square sweeps the empty sheet. */
export function Drafting({ title, detail }: { title: string; detail?: string }) {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setSlow(true), 20_000);
    return () => clearTimeout(timer);
  }, []);

  return (
    <div className="drafting" role="status">
      <div className="t-square" aria-hidden="true" />
      <div className="message">
        <h2>{title}</h2>
        {detail && <p>{detail}</p>}
        {slow && <p>Still working. Groq limits requests per minute, so this can pause for up to a minute or so.</p>}
      </div>
    </div>
  );
}
