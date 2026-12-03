import { useEffect } from 'react';

const VISIBLE_MS = 8000;

export interface Notice {
  text: string;
}

interface Props {
  notice?: Notice;
  onDismiss: () => void;
}

// The live region stays mounted, so that screen readers announce new messages.
export function Toast({ notice, onDismiss }: Props) {
  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(onDismiss, VISIBLE_MS);
    return () => window.clearTimeout(timer);
  }, [notice, onDismiss]);

  return (
    <div className="toast-region" role="status">
      {notice && (
        <div className="toast">
          <p>{notice.text}</p>
          <button type="button" onClick={onDismiss}>
            Dismiss
          </button>
        </div>
      )}
    </div>
  );
}
