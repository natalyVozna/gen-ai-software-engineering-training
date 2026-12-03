import { createApp } from '../src/app';
import { importFile, listTickets, withBom } from './helpers/importFile';

const header =
  'customer_id,customer_email,customer_name,subject,description,category,tags,metadata_source,metadata_browser,metadata_device_type,assigned_to';
const validRow =
  '001,jane.doe@example.com,Jane Doe,Cannot log in,The login page rejects my password.,account_access,login; urgent ;,web_form,Firefox,desktop,agent-1';
const emptyCellsRow =
  '002,john.roe@example.com,John Roe,Refund request,I was charged twice this month.,,,,  ,,';
const csv = (...rows: string[]) => [header, ...rows].join('\n') + '\n';

describe('CSV import', () => {
  it('imports rows with tags, metadata and defaults for empty cells', async () => {
    const app = createApp();

    const res = await importFile(
      app,
      csv(validRow, '', emptyCellsRow),
      'tickets.csv',
    );

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      total: 2,
      successful: 2,
      failed: 0,
      errors: [],
    });
    const [first, second] = await listTickets(app);
    expect(first).toMatchObject({
      customer_id: '001',
      category: 'account_access',
      tags: ['login', 'urgent'],
      metadata: {
        source: 'web_form',
        browser: 'Firefox',
        device_type: 'desktop',
      },
      assigned_to: 'agent-1',
    });
    const padded = await importFile(
      createApp(),
      csv(validRow).replace(header, header.split(',').join(' , ')),
      'tickets.csv',
    );
    expect(padded.body).toMatchObject({ total: 1, successful: 1, errors: [] });
    expect(second).toMatchObject({
      category: 'other',
      priority: 'medium',
      status: 'new',
      tags: [],
      metadata: {},
      assigned_to: null,
    });
  });

  it('imports a file with a UTF-8 BOM', async () => {
    const app = createApp();

    const res = await importFile(app, withBom(csv(validRow)), 'tickets.csv');

    expect(res.body).toMatchObject({ total: 1, successful: 1, errors: [] });
    expect((await listTickets(app))[0].customer_id).toBe('001');
  });

  it('keeps commas, quotes and line breaks of quoted cells', async () => {
    const app = createApp();
    const row =
      '003,a@example.com,Ann,"Error, again","First ""line""\nsecond line",,,,,,';

    await importFile(app, csv(row), 'tickets.csv');

    expect((await listTickets(app))[0]).toMatchObject({
      subject: 'Error, again',
      description: 'First "line"\nsecond line',
    });
  });

  it('creates valid rows, reports every error of invalid rows and an unknown column', async () => {
    const app = createApp();
    const invalidRow = '004,not-an-email,,Subject,short,,,fax,,,';

    const res = await importFile(app, csv(invalidRow, validRow), 'tickets.csv');

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ total: 2, successful: 1, failed: 1 });
    expect(
      res.body.errors.map(({ row, field }: { row: number; field: string }) => [
        row,
        field,
      ]),
    ).toEqual([
      [1, 'customer_email'],
      [1, 'customer_name'],
      [1, 'description'],
      [1, 'metadata.source'],
    ]);
    expect(await listTickets(app)).toHaveLength(1);

    const unknownColumn = await importFile(
      createApp(),
      `${header},colour\n${validRow},red\n`,
      'tickets.csv',
    );

    expect(unknownColumn.body.errors).toEqual([
      { row: 1, field: 'colour', message: 'Unknown field' },
    ]);
  });

  async function expectInvalidFile(
    content: string | Buffer,
    message: RegExp | string,
  ) {
    const app = createApp();
    const res = await importFile(app, content, 'tickets.csv');

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('INVALID_FILE');
    expect(res.body.error.message).toMatch(message);
    expect(await listTickets(app)).toEqual([]);
  }

  it('returns 400 for a broken structure and creates nothing', async () => {
    await expectInvalidFile(csv(validRow, '"005,broken'), /CSV is not valid/);
    await expectInvalidFile(
      csv(validRow, '005,a@example.com'),
      /Record Length/,
    );
    await expectInvalidFile(csv(`${validRow},extra`), /Record Length/);
    await expectInvalidFile('subject,subject\na,b\n', /duplicate column/);
    await expectInvalidFile('subject, subject\na,b\n', /duplicate column/);

    const tooManyColumns = Array.from({ length: 51 }, (_, i) => `c${i}`);
    await expectInvalidFile(tooManyColumns.join(',') + '\n', /more than 50/);
    const hugeHeader = Array.from({ length: 60_000 }, (_, i) => i.toString(36));
    const started = Date.now();
    await expectInvalidFile(hugeHeader.join(',') + '\n', /more than 50/);
    expect(Date.now() - started).toBeLessThan(1000);
  });

  it('returns 400 for an empty file, a header without rows and text that is not UTF-8', async () => {
    const latin1 = Buffer.from(csv(validRow.replace('Jane', 'Zoë')), 'latin1');

    await expectInvalidFile(csv(), /no tickets/);
    await expectInvalidFile('', /File is empty/);
    await expectInvalidFile(latin1, 'File is not valid UTF-8 text');
  });
});
