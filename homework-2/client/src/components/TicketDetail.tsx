import type { ReactNode } from 'react';
import type { Ticket } from '../../../src/models/ticket';
import {
  CATEGORY_LABELS,
  DEVICE_LABELS,
  SOURCE_LABELS,
  STATUS_LABELS,
  formatDateTime,
} from '../labels';
import { links } from '../route';
import { ClassificationPanel } from './ClassificationPanel';
import { PriorityBadge, ScreenTitle } from './common';

const NOT_SET = <span className="muted">Not set</span>;

function Facts({
  title,
  rows,
}: {
  title: string;
  rows: [string, ReactNode][];
}) {
  return (
    <section className="panel">
      <h3>{title}</h3>
      <dl className="facts">
        {rows.map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value || NOT_SET}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

interface Props {
  ticket: Ticket;
  onClassified: (message: string) => void;
}

export function TicketDetail({ ticket, onClassified }: Props) {
  const { metadata } = ticket;

  return (
    <article>
      <header className="ticket-header" data-priority={ticket.priority}>
        <ScreenTitle>{ticket.subject}</ScreenTitle>
        <p className="ticket-meta">
          <PriorityBadge priority={ticket.priority} />
          <span>{CATEGORY_LABELS[ticket.category]}</span>
          <span className="status">{STATUS_LABELS[ticket.status]}</span>
        </p>
        <a className="button" href={links.edit(ticket.id)}>
          Edit ticket
        </a>
      </header>
      <section className="panel">
        <h3>Description</h3>
        <p className="description">{ticket.description}</p>
      </section>
      <ClassificationPanel ticket={ticket} onClassified={onClassified} />
      <Facts
        title="Customer"
        rows={[
          ['Name', ticket.customer_name],
          [
            'Email',
            <a href={`mailto:${ticket.customer_email}`}>
              {ticket.customer_email}
            </a>,
          ],
          ['Customer ID', <span translate="no">{ticket.customer_id}</span>],
        ]}
      />
      <Facts
        title="Handling"
        rows={[
          ['Assigned to', ticket.assigned_to],
          ['Tags', ticket.tags.join(', ')],
          ['Created', formatDateTime(ticket.created_at)],
          ['Updated', formatDateTime(ticket.updated_at)],
          [
            'Resolved',
            ticket.resolved_at && formatDateTime(ticket.resolved_at),
          ],
          ['Ticket ID', <span translate="no">{ticket.id}</span>],
        ]}
      />
      <Facts
        title="Metadata"
        rows={[
          ['Source', metadata.source && SOURCE_LABELS[metadata.source]],
          ['Browser', metadata.browser],
          [
            'Device type',
            metadata.device_type && DEVICE_LABELS[metadata.device_type],
          ],
        ]}
      />
    </article>
  );
}
