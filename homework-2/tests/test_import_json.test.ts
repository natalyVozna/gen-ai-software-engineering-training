import { createApp } from '../src/app';
import { importFile, listTickets, withBom } from './helpers/importFile';
import { ticketPayload } from './helpers/ticketPayload';

const json = JSON.stringify([ticketPayload]);

describe('JSON import', () => {
  it('imports an array of tickets', async () => {
    const app = createApp();
    const tickets = [ticketPayload, { ...ticketPayload, tags: ['login'] }];

    const res = await importFile(app, JSON.stringify(tickets), 'tickets.json');

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      total: 2,
      successful: 2,
      failed: 0,
      errors: [],
    });
    expect(await listTickets(app)).toHaveLength(2);
  });

  it('imports a file with a UTF-8 BOM', async () => {
    const res = await importFile(createApp(), withBom(json), 'tickets.json');

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ total: 1, successful: 1, errors: [] });
  });

  it('creates valid records and reports invalid ones', async () => {
    const records = [
      'text',
      { ...ticketPayload, priority: 'highest' },
      ticketPayload,
    ];

    const res = await importFile(
      createApp(),
      JSON.stringify(records),
      'tickets.json',
    );

    expect(res.body).toMatchObject({ total: 3, successful: 1, failed: 2 });
    expect(res.body.errors).toEqual([
      { row: 1, field: 'record', message: expect.any(String) },
      { row: 2, field: 'priority', message: expect.any(String) },
    ]);
  });

  const repeated = (count: number) =>
    JSON.stringify(Array.from({ length: count }, () => ticketPayload));

  it('imports a file with 1000 records', async () => {
    const app = createApp();

    const res = await importFile(app, repeated(1000), 'tickets.json');

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ total: 1000, successful: 1000 });
    expect(await listTickets(app)).toHaveLength(1000);
  });

  it('returns 400 for 1001 records and creates nothing', async () => {
    const app = createApp();

    const res = await importFile(app, repeated(1001), 'tickets.json');

    expect(res.status).toBe(400);
    expect(res.body.error).toEqual({
      code: 'INVALID_FILE',
      message: 'File must not contain more than 1000 tickets',
    });
    expect(await listTickets(app)).toEqual([]);
  });

  it.each([
    ['broken syntax', '[{"subject":', /JSON is not valid/],
    ['an object instead of an array', '{"tickets":[]}', /must be an array/],
    ['an empty array', '[]', /no tickets/],
    ['a blank file', ' \n', /File is empty/],
  ])('returns 400 for %s', async (_name, content, text) => {
    const res = await importFile(createApp(), content, 'tickets.json');

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('INVALID_FILE');
    expect(res.body.error.message).toMatch(text);
  });

  it.each([
    ['an upper-case extension', 'TICKETS.JSON', 'application/octet-stream'],
    ['the Content-Type of an unknown extension', 'data', 'application/json'],
    ['the extension over the Content-Type', 'tickets.json', 'text/csv'],
  ])('detects the format by %s', async (_name, filename, contentType) => {
    const res = await importFile(createApp(), json, filename, contentType);

    expect(res.body).toMatchObject({ total: 1, successful: 1 });
  });

  it('returns 415 for an unknown file type', async () => {
    const res = await importFile(
      createApp(),
      json,
      'tickets.txt',
      'text/plain',
    );

    expect(res.status).toBe(415);
    expect(res.body.error.code).toBe('UNSUPPORTED_MEDIA_TYPE');
  });
});
