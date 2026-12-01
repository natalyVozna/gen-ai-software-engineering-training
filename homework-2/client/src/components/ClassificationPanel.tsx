import { useState } from 'react';
import type { Ticket } from '../../../src/models/ticket';
import { classifyTicket } from '../api';
import {
  CATEGORY_LABELS,
  PRIORITY_LABELS,
  formatDateTime,
  formatPercent,
} from '../labels';
import { ErrorMessage, PriorityBadge } from './common';

interface Props {
  ticket: Ticket;
  onClassified: (message: string) => void;
}

export function ClassificationPanel({ ticket, onClassified }: Props) {
  const [isRunning, setRunning] = useState(false);
  const [error, setError] = useState<Error>();
  const { classification } = ticket;

  async function classify() {
    if (
      classification?.overridden &&
      !window.confirm(
        'Replace the manually set category or priority with a new result?',
      )
    ) {
      return;
    }
    setRunning(true);
    setError(undefined);
    try {
      const result = await classifyTicket(ticket.id);
      onClassified(
        `Ticket classified: ${CATEGORY_LABELS[result.category]}, ${PRIORITY_LABELS[result.priority]} priority, ${formatPercent(result.confidence)} confidence.`,
      );
    } catch (caught) {
      setError(caught as Error);
    } finally {
      setRunning(false);
    }
  }

  return (
    <section className="panel" aria-labelledby="classification-title">
      <div className="panel-heading">
        <h3 id="classification-title">Classification</h3>
        <button
          type="button"
          className="button primary"
          onClick={classify}
          disabled={isRunning}
        >
          {isRunning ? 'Classifying…' : 'Auto-classify'}
        </button>
      </div>
      <p className="hint">
        Auto-classify replaces the ticket’s category and priority with its
        result.
      </p>
      {error && <ErrorMessage error={error} />}
      {classification ? (
        <>
          {classification.overridden && (
            <p className="notice-box">
              The category or priority was set by hand and differs from this
              result.
            </p>
          )}
          <dl className="facts">
            <div>
              <dt>Category</dt>
              <dd>{CATEGORY_LABELS[classification.category]}</dd>
            </div>
            <div>
              <dt>Priority</dt>
              <dd>
                <PriorityBadge priority={classification.priority} />
              </dd>
            </div>
            <div>
              <dt>Confidence</dt>
              <dd>
                {formatPercent(classification.confidence)}
                <span className="meter" aria-hidden="true">
                  <span
                    style={{ width: `${classification.confidence * 100}%` }}
                  />
                </span>
              </dd>
            </div>
            <div>
              <dt>Classified</dt>
              <dd>{formatDateTime(classification.classified_at)}</dd>
            </div>
            <div className="wide">
              <dt>Reasoning</dt>
              <dd>{classification.reasoning}</dd>
            </div>
            <div className="wide">
              <dt>Keywords found</dt>
              <dd>
                {classification.keywords.length > 0 ? (
                  <ul className="chips">
                    {classification.keywords.map((keyword) => (
                      <li key={keyword} translate="no">
                        {keyword}
                      </li>
                    ))}
                  </ul>
                ) : (
                  'None'
                )}
              </dd>
            </div>
          </dl>
        </>
      ) : (
        <p>This ticket is not classified yet.</p>
      )}
    </section>
  );
}
