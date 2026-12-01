import type { Express } from 'express';
import request from 'supertest';
import { createApp } from '../src/app';
import { ClassificationLog } from '../src/services/classificationLog';
import { classify } from '../src/services/classifier';
import { TicketRepository } from '../src/repositories/ticketRepository';
import { TicketService } from '../src/services/ticketService';
import { createTicketSchema } from '../src/models/ticketSchemas';
import { importFile, listTickets } from './helpers/importFile';
import { ticketPayload } from './helpers/ticketPayload';

function run(description: string, subject = 'Question') {
  return classify({ subject, description });
}

describe('Classifier', () => {
  it.each([
    ['account_access', 'I forgot my password.'],
    ['technical_issue', 'The app shows an error.'],
    ['billing_question', 'I need a refund.'],
    ['feature_request', 'Please add dark mode.'],
    ['bug_report', 'I found a defect.'],
    ['other', 'Where is your office?'],
  ])('detects the category %s', (category, description) => {
    expect(run(description).category).toBe(category);
  });

  it.each([
    ['urgent', 'Production down for all users.'],
    ['high', 'We need this asap.'],
    ['medium', 'Where is your office?'],
    ['low', 'A cosmetic thing.'],
  ])('detects the priority %s', (priority, description) => {
    expect(run(description).priority).toBe(priority);
  });

  it('defaults to other and medium without keywords', () => {
    expect(run('Where is your office?')).toEqual({
      category: 'other',
      priority: 'medium',
      confidence: 0.2,
      reasoning:
        'No category keywords; defaulted to other. No priority keywords; defaulted to medium.',
      keywords: [],
    });
  });

  it('breaks a category tie by the fixed order', () => {
    const result = run('A crash, here are the steps to reproduce.');

    expect(result).toMatchObject({ category: 'bug_report', confidence: 0.3 });
  });

  it('lets the higher score win and explains it', () => {
    expect(run('Refund the invoice, I saw an error. Asap!')).toMatchObject({
      category: 'billing_question',
      confidence: 0.53,
      reasoning:
        'Category billing_question: matched "refund", "invoice" (score 2; runner-up technical_issue 1). Priority high: matched "asap".',
      keywords: ['refund', 'invoice', 'error', 'asap'],
    });
  });

  it('weighs a subject keyword twice', () => {
    expect(run('There is an error.', 'Refund')).toMatchObject({
      category: 'billing_question',
      confidence: 0.53,
    });
    expect(run('Hello there.', 'Refund').confidence).toBe(0.8);
    expect(run('I need a refund.', 'Refund').confidence).toBe(0.8);
  });

  it('caps the confidence at 0.95', () => {
    expect(run('Refund the invoice for my subscription.').confidence).toBe(
      0.95,
    );
  });

  it('takes the highest priority when levels conflict', () => {
    expect(run('Minor but important security question.').priority).toBe(
      'urgent',
    );
  });

  it('counts a keyword in both dimensions', () => {
    expect(run('I can’t access my account.')).toMatchObject({
      category: 'account_access',
      priority: 'urgent',
      keywords: ["can't access"],
    });
  });

  it('matches a phrase split by a line break or repeated spaces', () => {
    const result = run("I can't  access it, production\r\ndown.");

    expect(result.keywords).toEqual(["can't access", 'production down']);
  });

  it('matches whole words only', () => {
    expect(run('Terrorism debugging in the prefix.').keywords).toEqual([]);
  });

  it('counts one fragment of text once', () => {
    expect(run('Here are the steps to reproduce.')).toMatchObject({
      keywords: ['steps to reproduce'],
      confidence: run('I found a bug.').confidence,
    });
  });

  it.each([
    ['crash', 'It crashed. It crashes. Another crash.'],
    ['fail', 'It failed. It fails. It will fail.'],
  ])('counts all variants of "%s" as one keyword', (keyword, description) => {
    expect(run(description)).toMatchObject({
      keywords: [keyword],
      confidence: run(`One ${keyword} here.`).confidence,
    });
  });
});

describe('Auto-classification API', () => {
  const unknownId = '00000000-0000-0000-0000-000000000000';
  const urgentLogin = {
    ...ticketPayload,
    subject: 'Cannot log in',
    description: 'Critical: the login page rejects my password.',
  };
  let app: Express;
  let consoleInfo: jest.SpyInstance;

  function createTicket(query = '', body: object = urgentLogin) {
    return request(app).post(`/tickets${query}`).send(body);
  }

  function logged() {
    return consoleInfo.mock.calls.map(([line]) => JSON.parse(String(line)));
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

  it.each(['', '?auto_classify=false'])(
    'does not classify on create with "%s"',
    async (query) => {
      const res = await createTicket(query);

      expect(res.body).toMatchObject({
        category: 'other',
        priority: 'medium',
        classification: null,
      });
      expect(logged()).toEqual([]);
    },
  );

  it('classifies on create with the flag and logs the decision', async () => {
    const res = await createTicket('?auto_classify=true');

    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({
      category: 'account_access',
      priority: 'urgent',
      classification: { category: 'account_access', overridden: false },
    });
    expect(logged()).toEqual([
      expect.objectContaining({
        event: 'classification',
        ticket_id: res.body.id,
        trigger: 'create',
        category: 'account_access',
        priority: 'urgent',
        keywords: res.body.classification.keywords,
      }),
    ]);
  });

  it('keeps explicit values on create and marks the override', async () => {
    const res = await createTicket('?auto_classify=true', {
      ...urgentLogin,
      priority: 'low',
    });

    expect(res.body).toMatchObject({
      category: 'account_access',
      priority: 'low',
      classification: { priority: 'urgent', overridden: true },
    });
    expect(logged()).toMatchObject([
      { trigger: 'create', priority: 'urgent' },
      {
        trigger: 'override',
        priority: 'low',
        previous: { priority: 'urgent' },
      },
    ]);
  });

  it('is not overridden when explicit values match', async () => {
    const res = await createTicket('?auto_classify=true', {
      ...urgentLogin,
      priority: 'urgent',
    });

    expect(res.body.classification.overridden).toBe(false);
  });

  it.each(['?auto_classify=yes', '?unknown=1'])(
    'returns 400 on create and import for "%s"',
    async (query) => {
      const created = await createTicket(query);
      const imported = await request(app)
        .post(`/tickets/import${query}`)
        .attach('file', Buffer.from('[{}]'), 'tickets.json');

      expect(created.status).toBe(400);
      expect(imported.status).toBe(400);
      expect(imported.body.error.code).toBe('VALIDATION_ERROR');
      expect(await listTickets(app)).toEqual([]);
    },
  );

  it('classifies imported tickets with the flag', async () => {
    const records = [urgentLogin, { ...urgentLogin, category: 'other' }];

    const res = await request(app)
      .post('/tickets/import?auto_classify=true')
      .attach('file', Buffer.from(JSON.stringify(records)), 'tickets.json');

    expect(res.body).toMatchObject({ successful: 2 });
    expect(await listTickets(app)).toMatchObject([
      { category: 'account_access', classification: { overridden: false } },
      { category: 'other', classification: { overridden: true } },
    ]);
    expect(logged().map(({ trigger }) => trigger)).toEqual([
      'import',
      'import',
      'override',
    ]);
  });

  it('does not classify imported tickets without the flag', async () => {
    await importFile(app, JSON.stringify([urgentLogin]), 'tickets.json');

    expect((await listTickets(app))[0].classification).toBeNull();
  });

  it('POST /tickets/:id/auto-classify returns and stores the result', async () => {
    const { body: ticket } = await createTicket();

    const res = await request(app).post(`/tickets/${ticket.id}/auto-classify`);

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      category: 'account_access',
      priority: 'urgent',
      confidence: expect.any(Number),
      reasoning: expect.any(String),
      keywords: expect.any(Array),
      classified_at: expect.any(String),
      overridden: false,
    });
    const stored = await request(app).get(`/tickets/${ticket.id}`);
    expect(stored.body).toMatchObject({
      category: 'account_access',
      priority: 'urgent',
      classification: res.body,
    });
    expect(logged()).toMatchObject([
      {
        trigger: 'endpoint',
        previous: { category: 'other', priority: 'medium' },
      },
    ]);
  });

  it('POST /tickets/:id/auto-classify returns 404 for an unknown id', async () => {
    const res = await request(app).post(`/tickets/${unknownId}/auto-classify`);

    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('NOT_FOUND');
  });

  it('marks a manual change with PUT as an override', async () => {
    const { body: ticket } = await createTicket('?auto_classify=true');
    const url = `/tickets/${ticket.id}`;

    const res = await request(app).put(url).send({ category: 'bug_report' });
    await request(app).put(url).send({ category: 'bug_report' });

    expect(res.body).toMatchObject({
      category: 'bug_report',
      classification: { category: 'account_access', overridden: true },
    });
    expect(logged().slice(1)).toMatchObject([
      {
        trigger: 'override',
        category: 'bug_report',
        previous: { category: 'account_access', priority: 'urgent' },
      },
    ]);
  });

  it.each([{ subject: 'New subject' }, { priority: 'urgent' }])(
    'does not mark %o as an override',
    async (change) => {
      const { body: ticket } = await createTicket('?auto_classify=true');

      const res = await request(app).put(`/tickets/${ticket.id}`).send(change);

      expect(res.body.classification.overridden).toBe(false);
      expect(logged()).toHaveLength(1);
    },
  );

  it('does not mark an unclassified ticket', async () => {
    const { body: ticket } = await createTicket();

    const res = await request(app)
      .put(`/tickets/${ticket.id}`)
      .send({ priority: 'high' });

    expect(res.body.classification).toBeNull();
    expect(logged()).toEqual([]);
  });

  it('replaces a manual value on an explicit re-classification', async () => {
    const { body: ticket } = await createTicket('?auto_classify=true');
    await request(app).put(`/tickets/${ticket.id}`).send({ priority: 'low' });

    const res = await request(app).post(`/tickets/${ticket.id}/auto-classify`);

    expect(res.body).toMatchObject({ priority: 'urgent', overridden: false });
    expect(logged().at(-1)).toMatchObject({
      trigger: 'endpoint',
      priority: 'urgent',
      previous: { priority: 'low' },
    });
  });
});

describe('Classification log', () => {
  it('keeps every decision in memory', () => {
    const consoleInfo = jest
      .spyOn(console, 'info')
      .mockImplementation(() => undefined);
    const log = new ClassificationLog();
    const service = new TicketService(new TicketRepository(), log);

    const { id } = service.create(createTicketSchema.parse(ticketPayload), {
      autoClassify: true,
    });
    service.classify(id);

    expect(log.entries().map(({ trigger }) => trigger)).toEqual([
      'create',
      'endpoint',
    ]);
    consoleInfo.mockRestore();
  });
});
