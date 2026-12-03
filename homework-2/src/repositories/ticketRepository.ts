import type { Ticket } from '../models/ticket';

export class TicketRepository {
  private readonly tickets = new Map<string, Ticket>();

  save(ticket: Ticket): Ticket {
    this.tickets.set(ticket.id, ticket);
    return ticket;
  }

  findAll(): Ticket[] {
    return [...this.tickets.values()];
  }

  findById(id: string): Ticket | undefined {
    return this.tickets.get(id);
  }

  delete(id: string): boolean {
    return this.tickets.delete(id);
  }
}
