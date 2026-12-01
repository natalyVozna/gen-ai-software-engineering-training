import { useEffect, useRef } from 'react';
import type { Ticket } from '../../../src/models/ticket';
import type { TicketFilters } from '../api';
import { CATEGORY_LABELS, STATUS_LABELS } from '../labels';
import { links, setFilters } from '../route';
import { ErrorMessage, PriorityBadge } from './common';

interface Props {
  tickets?: Ticket[];
  error?: Error;
  filters: TicketFilters;
  selectedId?: string;
  onRetry: () => void;
}

export function TicketList({
  tickets,
  error,
  filters,
  selectedId,
  onRetry,
}: Props) {
  const lastSelected = useRef<string>(undefined);

  // On a narrow screen, going back returns to the ticket that was open.
  useEffect(() => {
    if (selectedId) {
      lastSelected.current = selectedId;
    } else if (lastSelected.current) {
      document
        .getElementById(`ticket-${lastSelected.current}`)
        ?.scrollIntoView({ block: 'nearest' });
    }
  }, [selectedId]);

  if (!tickets) {
    return error ? (
      <ErrorMessage error={error} onRetry={onRetry} />
    ) : (
      <p className="placeholder" role="status">
        Loading tickets…
      </p>
    );
  }

  const isFiltered = Object.keys(filters).length > 0;

  return (
    <>
      {error && <ErrorMessage error={error} onRetry={onRetry} />}
      <div className="list-summary">
        <p role="status">
          {tickets.length} {tickets.length === 1 ? 'ticket' : 'tickets'}
          {isFiltered && ' match the filters'}
        </p>
        {isFiltered && (
          <button type="button" className="link" onClick={() => setFilters({})}>
            Clear filters
          </button>
        )}
      </div>
      {tickets.length === 0 && !isFiltered && (
        <p className="placeholder">
          No tickets yet. <a href={links.new}>Create a ticket</a> or{' '}
          <a href={links.import}>import a file</a>.
        </p>
      )}
      <ul className="ticket-list">
        {/* The API returns the oldest ticket first. */}
        {[...tickets].reverse().map((ticket) => (
          <li key={ticket.id}>
            <a
              id={`ticket-${ticket.id}`}
              className="ticket-row"
              href={links.ticket(ticket.id)}
              data-priority={ticket.priority}
              aria-current={ticket.id === selectedId ? 'page' : undefined}
            >
              <span className="ticket-subject">{ticket.subject}</span>
              <span className="ticket-customer">{ticket.customer_name}</span>
              <span className="ticket-meta">
                <PriorityBadge priority={ticket.priority} />
                <span>{CATEGORY_LABELS[ticket.category]}</span>
                <span className="status">{STATUS_LABELS[ticket.status]}</span>
              </span>
            </a>
          </li>
        ))}
      </ul>
    </>
  );
}
