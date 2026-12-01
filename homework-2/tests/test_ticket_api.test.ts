import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import type { AddressInfo } from 'node:net';
import express from 'express';
import request from 'supertest';
import { createApp } from '../src/app';
import { errorHandler } from '../src/errors/errorHandler';
import { ticketPayload } from './helpers/ticketPayload';

const app = createApp();

function appThatThrows(error: Error) {
  const failingApp = express();
  failingApp.get('/fail', () => {
    throw error;
  });
  failingApp.use(errorHandler);
  return failingApp;
}

describe('Ticket API', () => {
  it('GET /health returns ok', async () => {
    const res = await request(app).get('/health');

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: 'ok' });
  });

  it('returns 404 in the error format for an unknown route', async () => {
    const res = await request(app).get('/nope');

    expect(res.status).toBe(404);
    expect(res.body).toEqual({
      error: { code: 'NOT_FOUND', message: 'Route GET /nope not found' },
    });
  });

  it('returns 400 INVALID_JSON for a malformed JSON body', async () => {
    const res = await request(app)
      .post('/nope')
      .set('Content-Type', 'application/json')
      .send('{"bad":');

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('INVALID_JSON');
  });

  it('returns 413 PAYLOAD_TOO_LARGE for a body over the limit', async () => {
    const res = await request(app)
      .post('/nope')
      .set('Content-Type', 'application/json')
      .send(JSON.stringify({ data: 'x'.repeat(200_000) }));

    expect(res.status).toBe(413);
    expect(res.body.error.code).toBe('PAYLOAD_TOO_LARGE');
  });

  it('returns 415 UNSUPPORTED_MEDIA_TYPE for an unsupported charset', async () => {
    const res = await request(app)
      .post('/nope')
      .set('Content-Type', 'application/json; charset=koi8-r')
      .send('{}');

    expect(res.status).toBe(415);
    expect(res.body.error.code).toBe('UNSUPPORTED_MEDIA_TYPE');
  });

  it('keeps the 4xx status of other body-parser errors', async () => {
    const aborted = Object.assign(new Error('request aborted'), {
      status: 400,
      type: 'request.aborted',
    });

    const res = await request(appThatThrows(aborted)).get('/fail');

    expect(res.status).toBe(400);
    expect(res.body).toEqual({
      error: { code: 'BAD_REQUEST', message: 'request aborted' },
    });
  });

  it('returns 400 for a broken gzip body', async () => {
    const res = await request(app)
      .post('/tickets')
      .set('Content-Type', 'application/json')
      .set('Content-Encoding', 'gzip')
      .send('not gzip');

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('BAD_REQUEST');
  });

  it('returns 400 for a ticket id with invalid percent-encoding', async () => {
    const res = await request(app).get('/tickets/%E0%A4%A');

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('BAD_REQUEST');
  });

  it('returns 500 INTERNAL_ERROR without leaking error details', async () => {
    const consoleError = jest
      .spyOn(console, 'error')
      .mockImplementation(() => undefined);

    const res = await request(appThatThrows(new Error('boom'))).get('/fail');

    expect(res.status).toBe(500);
    expect(res.body).toEqual({
      error: { code: 'INTERNAL_ERROR', message: 'Internal server error' },
    });
    expect(res.text).not.toContain('boom');
    expect(res.text).not.toContain('stack');
    expect(consoleError).toHaveBeenCalled();
    consoleError.mockRestore();
  });

  it('exits with an error instead of reporting success when the port is busy', async () => {
    const blocker = createServer();
    await new Promise<void>((resolve) => blocker.listen(0, resolve));
    const { port } = blocker.address() as AddressInfo;

    const child = spawn(
      process.execPath,
      ['--import', 'tsx', 'src/server.ts'],
      {
        env: { ...process.env, PORT: String(port) },
      },
    );
    let output = '';
    child.stdout.on('data', (chunk) => (output += chunk));
    child.stderr.on('data', (chunk) => (output += chunk));
    const exitCode = await new Promise<number | null>((resolve) =>
      child.on('close', resolve),
    );
    await new Promise((resolve) => blocker.close(resolve));

    expect(exitCode).not.toBe(0);
    expect(output).toContain('EADDRINUSE');
    expect(output).not.toContain('listening');
  });
});

describe('Tickets CRUD', () => {
  const unknownId = '00000000-0000-0000-0000-000000000000';
  let app: express.Express;

  beforeEach(() => {
    app = createApp();
  });

  async function createTicket(overrides: object = {}) {
    const res = await request(app)
      .post('/tickets')
      .send({ ...ticketPayload, ...overrides });
    expect(res.status).toBe(201);
    return res.body;
  }

  it('POST /tickets creates a ticket that GET /tickets/:id returns', async () => {
    const ticket = await createTicket();

    expect(ticket).toMatchObject({
      ...ticketPayload,
      id: expect.stringMatching(/^[0-9a-f-]{36}$/),
      category: 'other',
      priority: 'medium',
      resolved_at: null,
      classification: null,
    });
    const res = await request(app).get(`/tickets/${ticket.id}`);
    expect(res.status).toBe(200);
    expect(res.body).toEqual(ticket);
  });

  it('POST /tickets reports every invalid field', async () => {
    const res = await request(app)
      .post('/tickets')
      .send({
        ...ticketPayload,
        customer_email: 'nope',
        subject: 'x'.repeat(201),
      });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(res.body.error.details).toEqual([
      { field: 'customer_email', message: expect.any(String) },
      { field: 'subject', message: expect.any(String) },
    ]);
  });

  it('POST and PUT reject unknown and server-managed fields', async () => {
    const { id } = await createTicket();

    const created = await request(app)
      .post('/tickets')
      .send({ ...ticketPayload, id: unknownId });
    const updated = await request(app)
      .put(`/tickets/${id}`)
      .send({ resolved_at: null, metadata: { os: 'linux' } });

    expect(created.status).toBe(400);
    expect(created.body.error.details).toEqual([
      { field: 'id', message: 'Unknown field' },
    ]);
    expect(updated.status).toBe(400);
    expect(updated.body.error.details).toEqual([
      { field: 'metadata.os', message: 'Unknown field' },
      { field: 'resolved_at', message: 'Unknown field' },
    ]);
  });

  it('GET /tickets combines the category, priority and status filters', async () => {
    const match = { category: 'billing_question', priority: 'high' };
    const expected = await createTicket(match);
    await createTicket({ ...match, priority: 'low' });
    await createTicket({ ...match, category: 'other' });
    await createTicket({ ...match, status: 'closed' });

    const all = await request(app).get('/tickets');
    const filtered = await request(app)
      .get('/tickets')
      .query({ ...match, status: 'new' });

    expect(all.body).toHaveLength(4);
    expect(filtered.status).toBe(200);
    expect(filtered.body).toEqual([expected]);
  });

  it.each([
    ['category=spam', 'category'],
    ['catgory=other', 'catgory'],
    ['status=new&status=closed', 'status'],
  ])('GET /tickets?%s returns 400', async (query, field) => {
    const res = await request(app).get(`/tickets?${query}`);

    expect(res.status).toBe(400);
    expect(res.body.error.details[0].field).toBe(field);
  });

  it('PUT with only a subject keeps every other field', async () => {
    const ticket = await createTicket({
      category: 'billing_question',
      priority: 'urgent',
      status: 'resolved',
      assigned_to: 'agent-7',
      tags: ['invoice'],
      metadata: { source: 'email', device_type: 'mobile' },
    });

    const res = await request(app)
      .put(`/tickets/${ticket.id}`)
      .send({ subject: 'Updated subject' });

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      ...ticket,
      subject: 'Updated subject',
      updated_at: expect.any(String),
    });
  });

  it('PUT replaces metadata as a whole', async () => {
    const { id } = await createTicket({ metadata: { source: 'email' } });

    const res = await request(app)
      .put(`/tickets/${id}`)
      .send({ metadata: { browser: 'Safari' } });

    expect(res.body.metadata).toEqual({ browser: 'Safari' });
  });

  it('PUT with an empty object returns 400', async () => {
    const { id } = await createTicket();

    const res = await request(app).put(`/tickets/${id}`).send({});

    expect(res.status).toBe(400);
    expect(res.body.error.details).toEqual([
      { field: 'body', message: 'At least one field is required' },
    ]);
  });

  it('DELETE /tickets/:id returns 204 and removes the ticket', async () => {
    const { id } = await createTicket();

    const deleted = await request(app).delete(`/tickets/${id}`);

    expect(deleted.status).toBe(204);
    expect((await request(app).get(`/tickets/${id}`)).status).toBe(404);
  });

  it.each(['get', 'put', 'delete'] as const)(
    '%s of an unknown ticket returns 404',
    async (method) => {
      const pending = request(app)[method](`/tickets/${unknownId}`);

      const res = await (method === 'put'
        ? pending.send({ subject: 'Missing' })
        : pending);

      expect(res.status).toBe(404);
      expect(res.body.error.code).toBe('NOT_FOUND');
    },
  );

  describe.each(['post', 'put'] as const)('%s body type', (method) => {
    async function send(headers: Record<string, string>, body?: string) {
      const path =
        method === 'put' ? `/tickets/${(await createTicket()).id}` : '/tickets';
      const pending = request(app)[method](path).set(headers);
      return body === undefined ? pending : pending.send(body);
    }

    it.each(['text/plain', 'application/x-www-form-urlencoded'])(
      'returns 415 for %s',
      async (contentType) => {
        const res = await send({ 'Content-Type': contentType }, 'subject=x');

        expect(res.status).toBe(415);
        expect(res.body.error.code).toBe('UNSUPPORTED_MEDIA_TYPE');
      },
    );

    it.each<[string, Record<string, string>]>([
      ['no Content-Type', {}],
      ['a JSON Content-Type', { 'Content-Type': 'application/json' }],
    ])('returns 400 without a body and with %s', async (_name, headers) => {
      const res = await send(headers);

      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('VALIDATION_ERROR');
    });
  });
});

describe('POST /tickets/import upload', () => {
  const file = Buffer.from('[]');
  const upload = () => request(app).post('/tickets/import');
  const multipart = 'multipart/form-data; boundary=x';

  it.each([
    ['no body', () => upload()],
    ['another field name', () => upload().attach('data', file, 'a.json')],
    [
      'two files',
      () =>
        upload().attach('file', file, 'a.json').attach('file', file, 'b.json'),
    ],
    [
      'an extra text field',
      () => upload().field('note', 'x').attach('file', file, 'a.json'),
    ],
    ['a text value as the file', () => upload().field('file', 'x')],
  ])('returns 400 VALIDATION_ERROR for %s', async (_name, send) => {
    const res = await send();

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  it.each([
    ['no boundary', 'multipart/form-data', 'x'],
    ['a truncated body', multipart, '--x\r\nContent-Disposition: form-data'],
    ['a body without parts', multipart, 'garbage'],
  ])('returns 400 BAD_REQUEST for %s', async (_name, contentType, body) => {
    const res = await upload().set('Content-Type', contentType).send(body);

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('BAD_REQUEST');
  });

  it('returns 415 for a body that is not multipart', async () => {
    const res = await upload().send([ticketPayload]);

    expect(res.status).toBe(415);
    expect(res.body.error.code).toBe('UNSUPPORTED_MEDIA_TYPE');
  });

  it('accepts a file of 1 MB and returns 413 for a larger one', async () => {
    const limit = 1024 * 1024;
    const json = JSON.stringify([ticketPayload]);

    const accepted = await upload().attach(
      'file',
      Buffer.from(json.padEnd(limit)),
      'a.json',
    );
    const rejected = await upload().attach(
      'file',
      Buffer.from(json.padEnd(limit + 1)),
      'a.json',
    );

    expect(accepted.status).toBe(200);
    expect(rejected.status).toBe(413);
    expect(rejected.body.error.code).toBe('PAYLOAD_TOO_LARGE');
  });
});
