import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Express } from 'express';
import request from 'supertest';
import { createApp } from '../src/app';
import { importFile, listTickets } from './helpers/importFile';
import { ticketPayload } from './helpers/ticketPayload';

const fixture = (name: string) =>
  readFileSync(join(__dirname, 'fixtures', name));

describe('Integration workflows', () => {
  let app: Express;
  let consoleInfo: jest.SpyInstance;

  function loggedTriggers() {
    return consoleInfo.mock.calls.map(
      ([line]) => JSON.parse(String(line)).trigger,
    );
  }

  beforeEach(() => {
    app = createApp();
    consoleInfo = jest
      .spyOn(console, 'info')
      .mockImplementation(() => undefined);
  });

  afterEach(() => {
    consoleInfo.mockRestore();
  });

  it('runs the whole ticket lifecycle: create, read, update, resolve, reopen, delete', async () => {
    const created = await request(app).post('/tickets').send(ticketPayload);
    const url = `/tickets/${created.body.id}`;

    expect(created.status).toBe(201);
    expect(created.body).toMatchObject({ status: 'new', resolved_at: null });
    expect((await request(app).get(url)).body).toEqual(created.body);

    const started = await request(app)
      .put(url)
      .send({ status: 'in_progress', assigned_to: 'agent-7' });
    expect(started.body).toMatchObject({
      status: 'in_progress',
      assigned_to: 'agent-7',
      resolved_at: null,
    });

    const resolved = await request(app).put(url).send({ status: 'resolved' });
    expect(resolved.body.resolved_at).toEqual(expect.any(String));
    const inResolved = await request(app).get('/tickets?status=resolved');
    expect(inResolved.body.map(({ id }: { id: string }) => id)).toEqual([
      created.body.id,
    ]);

    const reopened = await request(app)
      .put(url)
      .send({ status: 'in_progress' });
    expect(reopened.body.resolved_at).toBeNull();
    expect(Date.parse(reopened.body.updated_at)).toBeGreaterThanOrEqual(
      Date.parse(created.body.updated_at),
    );

    expect((await request(app).delete(url)).status).toBe(204);
    expect((await request(app).get(url)).status).toBe(404);
    expect(await listTickets(app)).toEqual([]);
  });

  it('imports CSV, JSON and XML files with auto-classification and stores a decision for every ticket', async () => {
    const files = [
      ['sample_tickets.csv', 50],
      ['sample_tickets.json', 20],
      ['sample_tickets.xml', 30],
    ] as const;

    for (const [name, count] of files) {
      const res = await importFile(
        app,
        fixture(name),
        name,
        'application/octet-stream',
      ).query({ auto_classify: 'true' });

      expect(res.body).toEqual({
        total: count,
        successful: count,
        failed: 0,
        errors: [],
      });
    }

    const tickets = await listTickets(app);
    expect(tickets).toHaveLength(100);
    for (const ticket of tickets) {
      expect(ticket.classification).toMatchObject({
        confidence: expect.any(Number),
        reasoning: expect.any(String),
      });
      expect(ticket.classification.confidence).toBeGreaterThan(0);
      expect(ticket.classification.confidence).toBeLessThanOrEqual(0.95);
      if (!ticket.classification.overridden) {
        expect(ticket.category).toBe(ticket.classification.category);
        expect(ticket.priority).toBe(ticket.classification.priority);
      }
    }
    expect(
      loggedTriggers().filter((trigger) => trigger === 'import'),
    ).toHaveLength(100);

    const records = [
      ['Cannot log in', 'Critical: I cannot log in, my password fails.'],
      ['Refund', 'Please refund the invoice, this is blocking us.'],
      ['Nice idea', 'A minor suggestion: please add a dark theme.'],
    ].map(([subject, description]) => ({
      ...ticketPayload,
      subject,
      description,
    }));
    const plain = createApp();
    await request(plain)
      .post('/tickets/import?auto_classify=true')
      .attach('file', Buffer.from(JSON.stringify(records)), 'tickets.json');
    expect(
      (await listTickets(plain)).map(
        ({ category, priority }: { category: string; priority: string }) => [
          category,
          priority,
        ],
      ),
    ).toEqual([
      ['account_access', 'urgent'],
      ['billing_question', 'high'],
      ['feature_request', 'low'],
    ]);
  });

  it('handles 30 concurrent creates and 60 concurrent reads, updates and filtered lists', async () => {
    const creates = await Promise.all(
      Array.from({ length: 30 }, (_, index) =>
        request(app)
          .post('/tickets')
          .send({
            ...ticketPayload,
            customer_id: `CUST-${index}`,
            priority: index % 2 === 0 ? 'high' : 'low',
          }),
      ),
    );
    const ids = creates.map(({ body }) => body.id as string);

    expect(creates.every(({ status }) => status === 201)).toBe(true);
    expect(new Set(ids).size).toBe(30);

    const mixed = await Promise.all(
      ids.flatMap((id) => [
        request(app).get(`/tickets/${id}`),
        request(app).put(`/tickets/${id}`).send({ status: 'in_progress' }),
        request(app).get('/tickets?priority=high&status=new'),
      ]),
    );

    expect(mixed.every(({ status }) => status === 200)).toBe(true);
    const tickets = await listTickets(app);
    expect(tickets).toHaveLength(30);
    expect(
      tickets.every(
        ({ status }: { status: string }) => status === 'in_progress',
      ),
    ).toBe(true);
  });

  it('filters by category and priority together and matches the unfiltered list', async () => {
    await importFile(
      app,
      fixture('sample_tickets.csv'),
      'sample_tickets.csv',
      'text/csv',
    );
    const all = await listTickets(app);

    const combos = new Set<string>(
      all.map(
        ({ category, priority }: { category: string; priority: string }) =>
          `${category}|${priority}`,
      ),
    );
    expect(combos.size).toBeGreaterThan(5);
    for (const combo of combos) {
      const [category, priority] = combo.split('|');
      const res = await request(app)
        .get('/tickets')
        .query({ category, priority });

      const expected = all.filter(
        (ticket: { category: string; priority: string }) =>
          ticket.category === category && ticket.priority === priority,
      );
      expect([combo, res.status]).toEqual([combo, 200]);
      expect(res.body).toEqual(expected);
      expect(res.body.length).toBeGreaterThan(0);
      expect(res.body.length).toBeLessThan(all.length);
    }

    const none = await request(app)
      .get('/tickets')
      .query({ category: 'other', priority: 'urgent', status: 'closed' });
    expect(none.body).toEqual([]);
  });

  it('creates with auto-classification, overrides manually, deletes and then returns 404', async () => {
    const created = await request(app)
      .post('/tickets?auto_classify=true')
      .send({
        ...ticketPayload,
        description: 'Critical: the login page rejects my password.',
      });
    const url = `/tickets/${created.body.id}`;
    expect(created.body).toMatchObject({
      category: 'account_access',
      priority: 'urgent',
      classification: { overridden: false },
    });

    const overridden = await request(app)
      .put(url)
      .send({ category: 'bug_report', priority: 'low' });
    expect(overridden.body).toMatchObject({
      category: 'bug_report',
      priority: 'low',
      classification: {
        category: 'account_access',
        priority: 'urgent',
        overridden: true,
      },
    });
    expect(loggedTriggers()).toEqual(['create', 'override']);

    expect((await request(app).delete(url)).status).toBe(204);
    const gone = await request(app).get(url);
    expect(gone.status).toBe(404);
    expect(gone.body.error.code).toBe('NOT_FOUND');
    const classifyGone = await request(app).post(`${url}/auto-classify`);
    expect(classifyGone.status).toBe(404);
  });
});
