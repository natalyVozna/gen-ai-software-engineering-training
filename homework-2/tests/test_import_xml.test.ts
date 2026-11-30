import { createApp } from '../src/app';
import { importFile, listTickets, withBom } from './helpers/importFile';

const required = `
  <customer_id>001</customer_id>
  <customer_email>jane.doe@example.com</customer_email>
  <customer_name>Jane Doe</customer_name>
  <subject>Cannot log in</subject>
  <description>The login page rejects my password.</description>`;
const ticket = (extra = '') => `<ticket>${required}${extra}</ticket>`;
const xml = (...tickets: string[]) =>
  `<?xml version="1.0" encoding="UTF-8"?>\n<tickets>${tickets.join('')}</tickets>`;

describe('XML import', () => {
  it('imports tickets with tags and metadata and keeps values as text', async () => {
    const app = createApp();
    const full = ticket(`
      <tags><tag>login</tag><tag>2024</tag></tags>
      <metadata><source>email</source><browser>1.0</browser></metadata>`);

    const res = await importFile(app, xml(full, ticket()), 'tickets.xml');

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      total: 2,
      successful: 2,
      failed: 0,
      errors: [],
    });
    expect((await listTickets(app))[0]).toMatchObject({
      customer_id: '001',
      tags: ['login', '2024'],
      metadata: { source: 'email', browser: '1.0' },
    });
  });

  it('reads a single <ticket> and a single <tag> as arrays', async () => {
    const app = createApp();

    const res = await importFile(
      app,
      xml(ticket('<tags><tag>login</tag></tags>')),
      'tickets.xml',
    );

    expect(res.body).toMatchObject({ total: 1, successful: 1, errors: [] });
    expect((await listTickets(app))[0].tags).toEqual(['login']);
  });

  it.each([
    ['self-closing elements', '<category/><assigned_to/><tags/><metadata/>'],
    [
      'elements with an empty body',
      '<category></category><assigned_to></assigned_to><tags></tags><metadata></metadata>',
    ],
    [
      'elements with only whitespace or empty children',
      '<category>  </category><priority>\n</priority><tags><tag/><tag> </tag></tags><metadata><source/><browser></browser></metadata>',
    ],
  ])('treats %s as fields that are not sent', async (_name, extra) => {
    const app = createApp();

    const res = await importFile(app, xml(ticket(extra)), 'tickets.xml');

    expect(res.body).toMatchObject({ successful: 1, errors: [] });
    expect((await listTickets(app))[0]).toMatchObject({
      category: 'other',
      priority: 'medium',
      assigned_to: null,
      tags: [],
      metadata: {},
    });
  });

  it('drops empty tags and metadata fields next to filled ones', async () => {
    const app = createApp();
    const extra =
      '<tags><tag/><tag>login</tag></tags><metadata><source>chat</source><browser/></metadata>';

    await importFile(app, xml(ticket(extra)), 'tickets.xml');

    const [created] = await listTickets(app);
    expect(created.tags).toEqual(['login']);
    expect(created.metadata).toEqual({ source: 'chat' });
  });

  it('reports empty required elements and an empty <ticket>', async () => {
    const noSubject = ticket().replace(
      '<subject>Cannot log in</subject>',
      '<subject/>',
    );

    const res = await importFile(
      createApp(),
      xml(noSubject, '<ticket/>'),
      'tickets.xml',
    );

    expect(res.body).toMatchObject({ total: 2, successful: 0, failed: 2 });
    expect(
      res.body.errors.map(
        ({ row, field }: { row: number; field: string }) => `${row}:${field}`,
      ),
    ).toEqual([
      '1:subject',
      '2:customer_id',
      '2:customer_email',
      '2:customer_name',
      '2:subject',
      '2:description',
    ]);
  });

  it('reports tags that are not <tag> elements', async () => {
    const res = await importFile(
      createApp(),
      xml(ticket('<tags>login</tags>'), ticket('<tags><item>a</item></tags>')),
      'tickets.xml',
    );

    expect(res.body).toMatchObject({ successful: 0, failed: 2 });
    expect(res.body.errors).toMatchObject([
      { row: 1, field: 'tags' },
      { row: 2, field: 'tags' },
    ]);
  });

  it('imports a file with a UTF-8 BOM', async () => {
    const res = await importFile(
      createApp(),
      withBom(xml(ticket())),
      'tickets.xml',
    );

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ total: 1, successful: 1, errors: [] });
  });

  it('decodes character references and CDATA', async () => {
    const app = createApp();
    const content = xml(
      ticket().replace(
        'Cannot log in',
        'Caf&#233; &#x41; &amp; <![CDATA[<b>]]>',
      ),
    );

    await importFile(app, content, 'tickets.xml');

    expect((await listTickets(app))[0].subject).toBe('Café A & <b>');
  });

  it.each([
    ['an unclosed element', '<tickets><ticket></tickets>', /not well-formed/],
    ['a truncated file', '<tickets><ticket>', /not well-formed/],
    ['two root elements', '<tickets/><tickets/>', /not well-formed/],
    ['plain text', 'not xml', /not well-formed/],
    ['another root element', '<users><ticket/></users>', /<tickets> element/],
    ['other children', '<tickets><user/></tickets>', /<tickets> element/],
    [
      'text next to the tickets',
      '<tickets>junk<ticket/></tickets>',
      /<tickets> element/,
    ],
    ['an empty <tickets>', '<tickets></tickets>', /no tickets/],
    [
      'a reserved element name',
      '<tickets><ticket><constructor>a</constructor></ticket></tickets>',
      /cannot be parsed/,
    ],
    [
      'an external entity',
      '<!DOCTYPE tickets [<!ENTITY secret SYSTEM "file:///etc/passwd">]><tickets><ticket><subject>&secret;</subject></ticket></tickets>',
      /DOCTYPE/,
    ],
  ])('returns 400 for %s', async (_name, content, text) => {
    const app = createApp();

    const res = await importFile(app, content, 'tickets.xml');

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('INVALID_FILE');
    expect(res.body.error.message).toMatch(text);
    expect(await listTickets(app)).toEqual([]);
  });
});
