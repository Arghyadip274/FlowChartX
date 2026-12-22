import { useEffect, useRef, type ReactNode } from 'react';

export interface Note { kind: 'error' | 'info'; text: string }

interface Props {
  /** false: centre of the empty canvas. true: bottom edge. */
  docked: boolean;
  mode: 'describe' | 'change';
  value: string;
  busy: boolean;
  note?: Note;
  onChange: (value: string) => void;
  onSubmit: () => void;
  onDismiss: () => void;
  children?: ReactNode;
}

const COPY = {
  describe: { label: 'Describe a system', hint: 'A food delivery app with couriers and live tracking', action: 'Draw system', max: 8000 },
  change: { label: 'Change the system', hint: 'Change it: add a payment gateway', action: 'Change system', max: 4000 },
};

export function PromptBar({ docked, mode, value, busy, note, onChange, onSubmit, onDismiss, children }: Props) {
  const input = useRef<HTMLTextAreaElement>(null);
  const copy = COPY[mode];

  useEffect(() => { if (!docked) input.current?.focus(); }, [docked]);

  return (
    <div className={`prompt ${docked ? 'docked' : ''}`}>
      <div className="notes" aria-live="polite">
        {note && (
          <div className={`note ${note.kind}`}>
            <p>{note.text}</p>
            <button type="button" onClick={onDismiss}>Dismiss</button>
          </div>
        )}
      </div>
      <form onSubmit={(e) => { e.preventDefault(); onSubmit(); }}>
        <textarea
          ref={input}
          rows={1}
          value={value}
          maxLength={copy.max}
          placeholder={copy.hint}
          aria-label={copy.label}
          readOnly={busy}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={(e) => {
            // Shift+Enter adds a line. isComposing: Enter is confirming an IME suggestion.
            if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); onSubmit(); }
          }}
        />
        <button disabled={busy || !value.trim()}>{busy ? 'Working' : copy.action}</button>
      </form>
      {children}
    </div>
  );
}
