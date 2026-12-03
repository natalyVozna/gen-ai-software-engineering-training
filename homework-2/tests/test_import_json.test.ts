import { createApp } from '../src/app';
import { importFile, listTickets, withBom } from './helpers/importFile';
import { ticketPayload } from './helpers/ticketPayload';

const json = JSON.stringify([ticketPayload]);

const repeated = (count: number) =>
  JSON.stringify(Array.from({ length: count }, () => ticketPayload));

describe('JSON import', () => {
  it('imports an array of tickets, with or without a UTF-8 BOM', async () => {
    const app = createApp();
    const tickets = [ticketPayload, { ...ticketPayload, tags: ['login'] }];

    const res = await importFile(app, JSON.stringify(tickets), 'tickets.json');
    const withBomRes = await importFile(
      createApp(),
      withBom(json),
      'tickets.json',
    );

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      total: 2,
      successful: 2,
      failed: 0,
      errors: [],
    });
    expect(await listTickets(app)).toHaveLength(2);
    expect(withBomRes.status).toBe(200);
    expect(withBomRes.body).toMatchObject({
      total: 1,
      successful: 1,
      errors: [],
    });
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

  it('imports 1000 records and rejects 1001 without creating anything', async () => {
    const accepted = createApp();
    const rejected = createApp();

    const ok = await importFile(accepted, repeated(1000), 'tickets.json');
    const tooMany = await importFile(rejected, repeated(1001), 'tickets.json');

    expect(ok.status).toBe(200);
    expect(ok.body).toMatchObject({ total: 1000, successful: 1000 });
    expect(await listTickets(accepted)).toHaveLength(1000);
    expect(tooMany.status).toBe(400);
    expect(tooMany.body.error).toEqual({
      code: 'INVALID_FILE',
      message: 'File must not contain more than 1000 tickets',
    });
    expect(await listTickets(rejected)).toEqual([]);
  });

  it('returns 400 for broken syntax, an object instead of an array, an empty array and a blank file', async () => {
    for (const [name, content, text] of [
      ['broken syntax', '[{"subject":', /JSON is not valid/],
      ['an object instead of an array', '{"tickets":[]}', /must be an array/],
      ['an empty array', '[]', /no tickets/],
      ['a blank file', ' \n', /File is empty/],
    ] as const) {
      const res = await importFile(createApp(), content, 'tickets.json');

      expect([name, res.status, res.body.error.code]).toEqual([
        name,
        400,
        'INVALID_FILE',
      ]);
      expect(res.body.error.message).toMatch(text);
    }
  });

  it('detects the format by extension or Content-Type and returns 415 for an unknown file type', async () => {
    for (const [name, filename, contentType] of [
      ['an upper-case extension', 'TICKETS.JSON', 'application/octet-stream'],
      ['the Content-Type of an unknown extension', 'data', 'application/json'],
      ['the extension over the Content-Type', 'tickets.json', 'text/csv'],
    ] as const) {
      const res = await importFile(createApp(), json, filename, contentType);

      expect([name, res.body.total, res.body.successful]).toEqual([name, 1, 1]);
    }

    const unknown = await importFile(
      createApp(),
      json,
      'tickets.txt',
      'text/plain',
    );

    expect(unknown.status).toBe(415);
    expect(unknown.body.error.code).toBe('UNSUPPORTED_MEDIA_TYPE');
  });
});
