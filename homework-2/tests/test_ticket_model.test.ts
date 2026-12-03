import {
  createTicketSchema,
  updateTicketSchema,
} from '../src/models/ticketSchemas';
import { TicketRepository } from '../src/repositories/ticketRepository';
import { ClassificationLog } from '../src/services/classificationLog';
import { TicketService } from '../src/services/ticketService';
import { ticketPayload } from './helpers/ticketPayload';

function invalidFields(overrides: object) {
  const result = createTicketSchema.safeParse({
    ...ticketPayload,
    ...overrides,
  });
  return result.error?.issues.map((issue) => issue.path.join('.')) ?? [];
}

describe('Ticket model validation', () => {
  it('applies defaults on create and adds none to a partial update', () => {
    expect(createTicketSchema.parse(ticketPayload)).toEqual({
      ...ticketPayload,
      status: 'new',
      assigned_to: null,
      tags: [],
      metadata: {},
    });
    expect(updateTicketSchema.parse({ subject: 'New subject' })).toEqual({
      subject: 'New subject',
    });
  });

  it('requires the customer fields, subject and description', () => {
    const result = createTicketSchema.safeParse({});

    expect(result.error?.issues.map((issue) => issue.path[0])).toEqual([
      'customer_id',
      'customer_email',
      'customer_name',
      'subject',
      'description',
    ]);
  });

  it('rejects an invalid email', () => {
    expect(invalidFields({ customer_email: 'not-an-email' })).toEqual([
      'customer_email',
    ]);
  });

  it('limits subject to 1-200 and description to 10-2000 characters', () => {
    for (const [field, min, max] of [
      ['subject', 1, 200],
      ['description', 10, 2000],
    ] as const) {
      expect(invalidFields({ [field]: 'x'.repeat(min) })).toEqual([]);
      expect(invalidFields({ [field]: 'x'.repeat(max) })).toEqual([]);
      expect(invalidFields({ [field]: 'x'.repeat(min - 1) })).toEqual([field]);
      expect(invalidFields({ [field]: 'x'.repeat(max + 1) })).toEqual([field]);
    }
  });

  it('rejects a subject that contains only spaces', () => {
    expect(invalidFields({ subject: '   ' })).toEqual(['subject']);
  });

  it('rejects values outside the enums', () => {
    const fields = invalidFields({
      category: 'spam',
      priority: 'asap',
      status: 'done',
      metadata: { source: 'fax', device_type: 'watch' },
    });

    expect(fields).toEqual([
      'category',
      'priority',
      'status',
      'metadata.source',
      'metadata.device_type',
    ]);
  });
});

describe('resolved_at', () => {
  const firstResolution = '2026-01-01T10:00:00.000Z';
  const later = '2026-01-02T10:00:00.000Z';
  let service: TicketService;

  function createTicket(status = 'new') {
    return service.create(
      createTicketSchema.parse({ ...ticketPayload, status }),
    );
  }

  beforeEach(() => {
    jest.useFakeTimers({ now: new Date(firstResolution) });
    service = new TicketService(
      new TicketRepository(),
      new ClassificationLog(),
    );
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('is set on create as resolved or closed', () => {
    for (const status of ['resolved', 'closed']) {
      expect(createTicket(status).resolved_at).toBe(firstResolution);
    }
  });

  it('is kept when a resolved ticket is closed or edited', () => {
    const { id } = createTicket();
    service.update(id, { status: 'resolved' });
    jest.setSystemTime(new Date(later));

    expect(service.update(id, { status: 'closed' }).resolved_at).toBe(
      firstResolution,
    );
    expect(service.update(id, { subject: 'Edited' })).toMatchObject({
      resolved_at: firstResolution,
      updated_at: later,
    });
  });

  it('is cleared when a ticket is reopened', () => {
    const { id } = createTicket('resolved');

    expect(
      service.update(id, { status: 'in_progress' }).resolved_at,
    ).toBeNull();
  });
});
