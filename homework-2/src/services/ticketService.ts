import { randomUUID } from 'node:crypto';
import { HttpError } from '../errors/httpError';
import type { Status, Ticket } from '../models/ticket';
import type {
  CreateTicketInput,
  TicketFilters,
  UpdateTicketInput,
} from '../models/ticketSchemas';
import type { TicketRepository } from '../repositories/ticketRepository';

function notFound(id: string) {
  return new HttpError(404, 'NOT_FOUND', `Ticket ${id} not found`);
}

function resolvedAt(status: Status, current: string | null, now: string) {
  const isResolved = status === 'resolved' || status === 'closed';
  return isResolved ? (current ?? now) : null;
}

export class TicketService {
  constructor(private readonly repository: TicketRepository) {}

  create(input: CreateTicketInput): Ticket {
    const now = new Date().toISOString();
    return this.repository.save({
      ...input,
      id: randomUUID(),
      created_at: now,
      updated_at: now,
      resolved_at: resolvedAt(input.status, null, now),
      classification: null,
    });
  }

  list({ category, priority, status }: TicketFilters): Ticket[] {
    return this.repository
      .findAll()
      .filter(
        (ticket) =>
          (!category || ticket.category === category) &&
          (!priority || ticket.priority === priority) &&
          (!status || ticket.status === status),
      );
  }

  get(id: string): Ticket {
    const ticket = this.repository.findById(id);
    if (!ticket) throw notFound(id);
    return ticket;
  }

  update(id: string, input: UpdateTicketInput): Ticket {
    const ticket = this.get(id);
    const now = new Date().toISOString();
    return this.repository.save({
      ...ticket,
      ...input,
      updated_at: now,
      resolved_at: resolvedAt(
        input.status ?? ticket.status,
        ticket.resolved_at,
        now,
      ),
    });
  }

  delete(id: string): void {
    if (!this.repository.delete(id)) throw notFound(id);
  }
}
