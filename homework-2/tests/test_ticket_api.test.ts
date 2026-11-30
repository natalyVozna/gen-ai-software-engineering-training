import express from 'express';
import request from 'supertest';
import { createApp } from '../src/app';
import { errorHandler } from '../src/errors/errorHandler';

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
});
