import { useCallback, type ReactNode } from 'react';
import type { Priority } from '../../../src/models/ticket';
import { ApiError } from '../api';
import { PRIORITY_LABELS } from '../labels';

export function ErrorMessage({
  error,
  onRetry,
}: {
  error: Error;
  onRetry?: () => void;
}) {
  const details = error instanceof ApiError ? error.details : [];
  return (
    <div className="error-box" role="alert">
      <p>{error.message}</p>
      {details.length > 0 && (
        <ul>
          {details.map(({ field, message }) => (
            <li key={`${field}: ${message}`}>
              {field}: {message}
            </li>
          ))}
        </ul>
      )}
      {onRetry && (
        <button type="button" className="button" onClick={onRetry}>
          Try again
        </button>
      )}
    </div>
  );
}

// Takes focus when a screen opens, so keyboard and screen reader users follow.
export function ScreenTitle({ children }: { children: ReactNode }) {
  const focus = useCallback((node: HTMLHeadingElement | null) => {
    node?.focus({ preventScroll: true });
  }, []);
  return (
    <h2 className="screen-title" tabIndex={-1} ref={focus}>
      {children}
    </h2>
  );
}

export function PriorityBadge({ priority }: { priority: Priority }) {
  return (
    <span className="priority-badge" data-priority={priority}>
      {PRIORITY_LABELS[priority]}
    </span>
  );
}

export function Options({ labels }: { labels: Record<string, string> }) {
  return Object.entries(labels).map(([value, label]) => (
    <option key={value} value={value}>
      {label}
    </option>
  ));
}
