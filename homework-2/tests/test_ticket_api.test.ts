import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import type { AddressInfo } from 'node:net';
import { networkInterfaces } from 'node:os';
import express from 'express';
import request from 'supertest';
import { createApp } from '../src/app';
import { errorHandler } from '../src/errors/errorHandler';
import { ticketPayload } from './helpers/ticketPayload';

const unknownId = '00000000-0000-0000-0000-000000000000';

function startServer(env: Record<string, string>) {
  const child = spawn(process.execPath, ['--import', 'tsx', 'src/server.ts'], {
    env: { ...process.env, ...env },
  });
  let output = '';
  child.stdout.on('data', (chunk) => (output += chunk));
  child.stderr.on('data', (chunk) => (output += chunk));
  return {
    output: () => output,
    stop: () => child.kill(),
    exited: new Promise<number | null>((resolve) => child.on('close', resolve)),
  };
}

function appThatThrows(error: Error) {
  const failingApp = express();
  failingApp.get('/fail', () => {
    throw error;
  });
  failingApp.use(errorHandler);
  return failingApp;
}

describe('Ticket API', () => {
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

  it('answers /health and returns 404 in the error format for an unknown route', async () => {
    const health = await request(app).get('/health');
    const unknown = await request(app).get('/nope');

    expect(health.status).toBe(200);
    expect(health.body).toEqual({ status: 'ok' });
    expect(health.headers).not.toHaveProperty('x-powered-by');
    expect(unknown.status).toBe(404);
    expect(unknown.body).toEqual({
      error: { code: 'NOT_FOUND', message: 'Route GET /nope not found' },
    });
  });

  it('maps body and URL parsing errors to 4xx responses in the error format', async () => {
    const malformed = await request(app)
      .post('/nope')
      .set('Content-Type', 'application/json')
      .send('{"bad":');
    const tooLarge = await request(app)
      .post('/nope')
      .set('Content-Type', 'application/json')
      .send(JSON.stringify({ data: 'x'.repeat(200_000) }));
    const charset = await request(app)
      .post('/nope')
      .set('Content-Type', 'application/json; charset=koi8-r')
      .send('{}');
    const gzip = await request(app)
      .post('/tickets')
      .set('Content-Type', 'application/json')
      .set('Content-Encoding', 'gzip')
      .send('not gzip');
    const percentEncoding = await request(app).get('/tickets/%E0%A4%A');
    const aborted = Object.assign(new Error('request aborted'), {
      status: 400,
      type: 'request.aborted',
    });
    const other = await request(appThatThrows(aborted)).get('/fail');

    expect([malformed.status, malformed.body.error.code]).toEqual([
      400,
      'INVALID_JSON',
    ]);
    expect([tooLarge.status, tooLarge.body.error.code]).toEqual([
      413,
      'PAYLOAD_TOO_LARGE',
    ]);
    expect([charset.status, charset.body.error.code]).toEqual([
      415,
      'UNSUPPORTED_MEDIA_TYPE',
    ]);
    expect([gzip.status, gzip.body.error.code]).toEqual([400, 'BAD_REQUEST']);
    expect([percentEncoding.status, percentEncoding.body.error.code]).toEqual([
      400,
      'BAD_REQUEST',
    ]);
    expect(other.status).toBe(400);
    expect(other.body).toEqual({
      error: { code: 'BAD_REQUEST', message: 'request aborted' },
    });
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

  it('exits with an error when the port is busy and otherwise listens on the loopback interface only', async () => {
    const blocker = createServer();
    await new Promise<void>((resolve) =>
      blocker.listen(0, '127.0.0.1', resolve),
    );
    const { port } = blocker.address() as AddressInfo;

    const busy = startServer({ PORT: String(port) });
    const exitCode = await busy.exited;
    await new Promise((resolve) => blocker.close(resolve));

    expect(exitCode).not.toBe(0);
    expect(busy.output()).toContain('EADDRINUSE');
    expect(busy.output()).not.toContain('listening');

    const running = startServer({ PORT: String(port) });
    while (!running.output().includes('listening')) {
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
    const health = await fetch(`http://127.0.0.1:${port}/health`);
    const external = Object.values(networkInterfaces())
      .flat()
      .find((address) => address?.family === 'IPv4' && !address.internal);
    const viaExternal = external
      ? await fetch(`http://${external.address}:${port}/health`).then(
          () => 'reachable',
          () => 'refused',
        )
      : 'refused';
    running.stop();
    await running.exited;

    expect(running.output()).toContain(`http://127.0.0.1:${port}`);
    expect(health.status).toBe(200);
    expect(viaExternal).toBe('refused');
  });

  it('POST /tickets creates a ticket that GET /tickets/:id returns and reports every invalid field', async () => {
    const ticket = await createTicket();
    const read = await request(app).get(`/tickets/${ticket.id}`);
    const invalid = await request(app)
      .post('/tickets')
      .send({
        ...ticketPayload,
        customer_email: 'nope',
        subject: 'x'.repeat(201),
      });

    expect(ticket).toMatchObject({
      ...ticketPayload,
      id: expect.stringMatching(/^[0-9a-f-]{36}$/),
      category: 'other',
      priority: 'medium',
      resolved_at: null,
      classification: null,
    });
    expect(read.status).toBe(200);
    expect(read.body).toEqual(ticket);
    expect(invalid.status).toBe(400);
    expect(invalid.body.error.code).toBe('VALIDATION_ERROR');
    expect(invalid.body.error.details).toEqual([
      { field: 'customer_email', message: expect.any(String) },
      { field: 'subject', message: expect.any(String) },
    ]);
  });

  it('POST and PUT reject unknown fields, unsupported content types and missing bodies', async () => {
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

    for (const [method, path] of [
      ['post', '/tickets'],
      ['put', `/tickets/${id}`],
    ] as const) {
      for (const contentType of [
        'text/plain',
        'application/x-www-form-urlencoded',
      ]) {
        const res = await request(app)
          [method](path)
          .set('Content-Type', contentType)
          .send('subject=x');
        expect([method, contentType, res.status, res.body.error.code]).toEqual([
          method,
          contentType,
          415,
          'UNSUPPORTED_MEDIA_TYPE',
        ]);
      }
      for (const headers of [{}, { 'Content-Type': 'application/json' }]) {
        const res = await request(app)[method](path).set(headers);
        expect([method, res.status, res.body.error.code]).toEqual([
          method,
          400,
          'VALIDATION_ERROR',
        ]);
      }
    }
  });

  it('GET /tickets combines the category, priority and status filters and rejects invalid ones', async () => {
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
    for (const [query, field] of [
      ['category=spam', 'category'],
      ['catgory=other', 'catgory'],
      ['status=new&status=closed', 'status'],
    ]) {
      const res = await request(app).get(`/tickets?${query}`);
      expect([query, res.status, res.body.error.details[0].field]).toEqual([
        query,
        400,
        field,
      ]);
    }
  });

  it('PUT updates only the sent fields, replaces metadata as a whole and rejects an empty object', async () => {
    const ticket = await createTicket({
      category: 'billing_question',
      priority: 'urgent',
      status: 'resolved',
      assigned_to: 'agent-7',
      tags: ['invoice'],
      metadata: { source: 'email', device_type: 'mobile' },
    });

    const subjectOnly = await request(app)
      .put(`/tickets/${ticket.id}`)
      .send({ subject: 'Updated subject' });
    const metadata = await request(app)
      .put(`/tickets/${ticket.id}`)
      .send({ metadata: { browser: 'Safari' } });
    const empty = await request(app).put(`/tickets/${ticket.id}`).send({});

    expect(subjectOnly.status).toBe(200);
    expect(subjectOnly.body).toEqual({
      ...ticket,
      subject: 'Updated subject',
      updated_at: expect.any(String),
    });
    expect(metadata.body.metadata).toEqual({ browser: 'Safari' });
    expect(empty.status).toBe(400);
    expect(empty.body.error.details).toEqual([
      { field: 'body', message: 'At least one field is required' },
    ]);
  });

  it('DELETE returns 204 and removes the ticket; an unknown ticket returns 404', async () => {
    const { id } = await createTicket();

    const deleted = await request(app).delete(`/tickets/${id}`);

    expect(deleted.status).toBe(204);
    expect((await request(app).get(`/tickets/${id}`)).status).toBe(404);
    for (const method of ['get', 'put', 'delete'] as const) {
      const pending = request(app)[method](`/tickets/${unknownId}`);
      const res = await (method === 'put'
        ? pending.send({ subject: 'Missing' })
        : pending);
      expect([method, res.status, res.body.error.code]).toEqual([
        method,
        404,
        'NOT_FOUND',
      ]);
    }
  });

  describe('POST /tickets/import upload', () => {
    const file = Buffer.from('[]');
    const upload = () => request(app).post('/tickets/import');
    const multipart = 'multipart/form-data; boundary=x';

    it('returns 400 for an invalid upload: VALIDATION_ERROR for a wrong file part, BAD_REQUEST for a broken multipart body', async () => {
      const wrongParts = [
        ['no body', () => upload()],
        ['another field name', () => upload().attach('data', file, 'a.json')],
        [
          'two files',
          () =>
            upload()
              .attach('file', file, 'a.json')
              .attach('file', file, 'b.json'),
        ],
        [
          'an extra text field',
          () => upload().field('note', 'x').attach('file', file, 'a.json'),
        ],
        ['a text value as the file', () => upload().field('file', 'x')],
      ] as const;
      for (const [name, send] of wrongParts) {
        const res = await send();
        expect([name, res.status, res.body.error.code]).toEqual([
          name,
          400,
          'VALIDATION_ERROR',
        ]);
      }

      const brokenBodies = [
        ['no boundary', 'multipart/form-data', 'x'],
        [
          'a truncated body',
          multipart,
          '--x\r\nContent-Disposition: form-data',
        ],
        ['a body without parts', multipart, 'garbage'],
      ] as const;
      for (const [name, contentType, body] of brokenBodies) {
        const res = await upload().set('Content-Type', contentType).send(body);
        expect([name, res.status, res.body.error.code]).toEqual([
          name,
          400,
          'BAD_REQUEST',
        ]);
      }
    });

    it('returns 415 for a body that is not multipart and enforces the 1 MB file limit', async () => {
      const limit = 1024 * 1024;
      const json = JSON.stringify([ticketPayload]);

      const notMultipart = await upload().send([ticketPayload]);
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

      expect(notMultipart.status).toBe(415);
      expect(notMultipart.body.error.code).toBe('UNSUPPORTED_MEDIA_TYPE');
      expect(accepted.status).toBe(200);
      expect(rejected.status).toBe(413);
      expect(rejected.body.error.code).toBe('PAYLOAD_TOO_LARGE');
    });
  });
});
