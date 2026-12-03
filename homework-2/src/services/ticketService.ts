import { randomUUID } from 'node:crypto';
import { HttpError } from '../errors/httpError';
import type { Classification, Status, Ticket } from '../models/ticket';
import type {
  CreateTicketInput,
  TicketFilters,
  UpdateTicketInput,
} from '../models/ticketSchemas';
import type { TicketRepository } from '../repositories/ticketRepository';
import type {
  ClassificationLog,
  ClassificationTrigger,
} from './classificationLog';
import { classify } from './classifier';

type Labels = Pick<Ticket, 'category' | 'priority'>;

export interface CreateOptions {
  autoClassify?: boolean;
  trigger?: 'create' | 'import';
}

function notFound(id: string) {
  return new HttpError(404, 'NOT_FOUND', `Ticket ${id} not found`);
}

function resolvedAt(status: Status, current: string | null, now: string) {
  const isResolved = status === 'resolved' || status === 'closed';
  return isResolved ? (current ?? now) : null;
}

export class TicketService {
  constructor(
    private readonly repository: TicketRepository,
    private readonly log: ClassificationLog,
  ) {}

  create(
    input: CreateTicketInput,
    { autoClassify = false, trigger = 'create' }: CreateOptions = {},
  ): Ticket {
    const now = new Date().toISOString();
    const result = autoClassify ? classify(input) : null;
    const category = input.category ?? result?.category ?? 'other';
    const priority = input.priority ?? result?.priority ?? 'medium';
    const classification = result && {
      ...result,
      classified_at: now,
      overridden: category !== result.category || priority !== result.priority,
    };
    const ticket = this.repository.save({
      ...input,
      category,
      priority,
      id: randomUUID(),
      created_at: now,
      updated_at: now,
      resolved_at: resolvedAt(input.status, null, now),
      classification,
    });
    if (classification) {
      this.record(ticket.id, trigger, classification, now);
      if (classification.overridden) {
        this.record(ticket.id, 'override', classification, now, {
          applied: ticket,
          previous: classification,
        });
      }
    }
    return ticket;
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
    const { classification } = ticket;
    const isOverride =
      classification !== null &&
      ((input.category !== undefined &&
        input.category !== classification.category) ||
        (input.priority !== undefined &&
          input.priority !== classification.priority));
    const updated = this.repository.save({
      ...ticket,
      ...input,
      classification: isOverride
        ? { ...classification, overridden: true }
        : classification,
      updated_at: now,
      resolved_at: resolvedAt(
        input.status ?? ticket.status,
        ticket.resolved_at,
        now,
      ),
    });
    const changed =
      updated.category !== ticket.category ||
      updated.priority !== ticket.priority;
    if (isOverride && changed) {
      this.record(id, 'override', classification, now, {
        applied: updated,
        previous: ticket,
      });
    }
    return updated;
  }

  // An explicit request replaces manual values; the log keeps the previous ones.
  classify(id: string): Classification {
    const ticket = this.get(id);
    const now = new Date().toISOString();
    const result = classify(ticket);
    const classification = { ...result, classified_at: now, overridden: false };
    this.repository.save({
      ...ticket,
      category: result.category,
      priority: result.priority,
      classification,
      updated_at: now,
    });
    this.record(id, 'endpoint', classification, now, {
      applied: classification,
      previous: ticket,
    });
    return classification;
  }

  delete(id: string): void {
    if (!this.repository.delete(id)) throw notFound(id);
  }

  private record(
    ticketId: string,
    trigger: ClassificationTrigger,
    classification: Classification,
    at: string,
    change?: { applied: Labels; previous: Labels },
  ) {
    const { category, priority } = change?.applied ?? classification;
    this.log.record({
      ticket_id: ticketId,
      trigger,
      category,
      priority,
      confidence: classification.confidence,
      keywords: classification.keywords,
      ...(change && {
        previous: {
          category: change.previous.category,
          priority: change.previous.priority,
        },
      }),
      at,
    });
  }
}
