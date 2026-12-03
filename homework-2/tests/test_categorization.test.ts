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
  it('detects every category and every priority', () => {
    for (const [category, description] of [
      ['account_access', 'I forgot my password.'],
      ['technical_issue', 'The app shows an error.'],
      ['billing_question', 'I need a refund.'],
      ['feature_request', 'Please add dark mode.'],
      ['bug_report', 'I found a defect.'],
      ['other', 'Where is your office?'],
    ] as const) {
      expect([category, run(description).category]).toEqual([
        category,
        category,
      ]);
    }
    for (const [priority, description] of [
      ['urgent', 'Production down for all users.'],
      ['high', 'We need this asap.'],
      ['medium', 'Where is your office?'],
      ['low', 'A cosmetic thing.'],
    ] as const) {
      expect([priority, run(description).priority]).toEqual([
        priority,
        priority,
      ]);
    }
  });

  it('defaults to other and medium without keywords, takes the highest priority on conflict and counts a keyword in both dimensions', () => {
    expect(run('Where is your office?')).toEqual({
      category: 'other',
      priority: 'medium',
      confidence: 0.2,
      reasoning:
        'No category keywords; defaulted to other. No priority keywords; defaulted to medium.',
      keywords: [],
    });
    expect(run('Minor but important security question.').priority).toBe(
      'urgent',
    );
    expect(run('I can’t access my account.')).toMatchObject({
      category: 'account_access',
      priority: 'urgent',
      keywords: ["can't access"],
    });
  });

  it('breaks a category tie by the fixed order, lets the higher score win and explains it', () => {
    expect(run('A crash, here are the steps to reproduce.')).toMatchObject({
      category: 'bug_report',
      confidence: 0.3,
    });
    expect(run('Refund the invoice, I saw an error. Asap!')).toMatchObject({
      category: 'billing_question',
      confidence: 0.53,
      reasoning:
        'Category billing_question: matched "refund", "invoice" (score 2; runner-up technical_issue 1). Priority high: matched "asap".',
      keywords: ['refund', 'invoice', 'error', 'asap'],
    });
  });

  it('weighs a subject keyword twice and caps the confidence at 0.95', () => {
    expect(run('There is an error.', 'Refund')).toMatchObject({
      category: 'billing_question',
      confidence: 0.53,
    });
    expect(run('Hello there.', 'Refund').confidence).toBe(0.8);
    expect(run('I need a refund.', 'Refund').confidence).toBe(0.8);
    expect(run('Refund the invoice for my subscription.').confidence).toBe(
      0.95,
    );
  });

  it('matches whole words, phrases split by line breaks or repeated spaces, and counts a fragment and all variants of a keyword once', () => {
    expect(run("I can't  access it, production\r\ndown.").keywords).toEqual([
      "can't access",
      'production down',
    ]);
    expect(run('Terrorism debugging in the prefix.').keywords).toEqual([]);
    expect(run('Here are the steps to reproduce.')).toMatchObject({
      keywords: ['steps to reproduce'],
      confidence: run('I found a bug.').confidence,
    });
    for (const [keyword, description] of [
      ['crash', 'It crashed. It crashes. Another crash.'],
      ['fail', 'It failed. It fails. It will fail.'],
    ] as const) {
      expect(run(description)).toMatchObject({
        keywords: [keyword],
        confidence: run(`One ${keyword} here.`).confidence,
      });
    }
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

  it('classifies on create only with the flag, logs the decision and rejects an invalid flag', async () => {
    for (const query of ['', '?auto_classify=false']) {
      const res = await createTicket(query);

      expect(res.body).toMatchObject({
        category: 'other',
        priority: 'medium',
        classification: null,
      });
    }
    expect(logged()).toEqual([]);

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

    const before = (await listTickets(app)).length;
    for (const query of ['?auto_classify=yes', '?unknown=1']) {
      const created = await createTicket(query);
      const imported = await request(app)
        .post(`/tickets/import${query}`)
        .attach('file', Buffer.from('[{}]'), 'tickets.json');

      expect([query, created.status, imported.status]).toEqual([
        query,
        400,
        400,
      ]);
      expect(imported.body.error.code).toBe('VALIDATION_ERROR');
    }
    expect(await listTickets(app)).toHaveLength(before);
  });

  it('keeps explicit values on create and import and marks the override', async () => {
    const lowPriority = await createTicket('?auto_classify=true', {
      ...urgentLogin,
      priority: 'low',
    });

    expect(lowPriority.body).toMatchObject({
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

    const same = await createTicket('?auto_classify=true', {
      ...urgentLogin,
      priority: 'urgent',
    });
    expect(same.body.classification.overridden).toBe(false);

    consoleInfo.mockClear();
    const importApp = createApp();
    const records = [urgentLogin, { ...urgentLogin, category: 'other' }];
    const imported = await request(importApp)
      .post('/tickets/import?auto_classify=true')
      .attach('file', Buffer.from(JSON.stringify(records)), 'tickets.json');

    expect(imported.body).toMatchObject({ successful: 2 });
    expect(await listTickets(importApp)).toMatchObject([
      { category: 'account_access', classification: { overridden: false } },
      { category: 'other', classification: { overridden: true } },
    ]);
    expect(logged().map(({ trigger }) => trigger)).toEqual([
      'import',
      'import',
      'override',
    ]);

    const plainApp = createApp();
    await importFile(plainApp, JSON.stringify([urgentLogin]), 'tickets.json');
    expect((await listTickets(plainApp))[0].classification).toBeNull();
  });

  it('POST /tickets/:id/auto-classify returns and stores the result, replaces manual values and returns 404 for an unknown id', async () => {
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

    await request(app).put(`/tickets/${ticket.id}`).send({ priority: 'low' });
    const again = await request(app).post(
      `/tickets/${ticket.id}/auto-classify`,
    );

    expect(again.body).toMatchObject({ priority: 'urgent', overridden: false });
    expect(logged().at(-1)).toMatchObject({
      trigger: 'endpoint',
      priority: 'urgent',
      previous: { priority: 'low' },
    });

    const missing = await request(app).post(
      `/tickets/${unknownId}/auto-classify`,
    );
    expect(missing.status).toBe(404);
    expect(missing.body.error.code).toBe('NOT_FOUND');
  });

  it('marks only a manual category or priority change on a classified ticket as an override', async () => {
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

    for (const change of [{ subject: 'New subject' }, { priority: 'urgent' }]) {
      consoleInfo.mockClear();
      const { body: fresh } = await createTicket('?auto_classify=true');
      consoleInfo.mockClear();

      const updated = await request(app)
        .put(`/tickets/${fresh.id}`)
        .send(change);

      expect([change, updated.body.classification.overridden]).toEqual([
        change,
        false,
      ]);
      expect(logged()).toEqual([]);
    }

    consoleInfo.mockClear();
    const { body: plain } = await createTicket();
    const unclassified = await request(app)
      .put(`/tickets/${plain.id}`)
      .send({ priority: 'high' });

    expect(unclassified.body.classification).toBeNull();
    expect(logged()).toEqual([]);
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
