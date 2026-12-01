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

async function expectInvalidFile(content: string, message: RegExp) {
  const app = createApp();
  const res = await importFile(app, content, 'tickets.xml');

  expect([content, res.status, res.body.error.code]).toEqual([
    content,
    400,
    'INVALID_FILE',
  ]);
  expect(res.body.error.message).toMatch(message);
  expect(await listTickets(app)).toEqual([]);
}

describe('XML import', () => {
  it('imports tickets with tags and metadata kept as text, a single <ticket>, a BOM, character references and CDATA', async () => {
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

    const single = createApp();
    const singleRes = await importFile(
      single,
      xml(ticket('<tags><tag>login</tag></tags>')),
      'tickets.xml',
    );
    expect(singleRes.body).toMatchObject({
      total: 1,
      successful: 1,
      errors: [],
    });
    expect((await listTickets(single))[0].tags).toEqual(['login']);

    const bom = await importFile(
      createApp(),
      withBom(xml(ticket())),
      'tickets.xml',
    );
    expect(bom.status).toBe(200);
    expect(bom.body).toMatchObject({ total: 1, successful: 1, errors: [] });

    const decoded = createApp();
    await importFile(
      decoded,
      xml(
        ticket().replace(
          'Cannot log in',
          'Caf&#233; &#x41; &amp; <![CDATA[<b>]]>',
        ),
      ),
      'tickets.xml',
    );
    expect((await listTickets(decoded))[0].subject).toBe('Café A & <b>');
  });

  it('treats empty elements as fields that are not sent and drops empty tags and metadata fields', async () => {
    for (const [name, extra] of [
      ['self-closing elements', '<category/><assigned_to/><tags/><metadata/>'],
      [
        'elements with an empty body',
        '<category></category><assigned_to></assigned_to><tags></tags><metadata></metadata>',
      ],
      [
        'elements with only whitespace or empty children',
        '<category>  </category><priority>\n</priority><tags><tag/><tag> </tag></tags><metadata><source/><browser></browser></metadata>',
      ],
    ]) {
      const app = createApp();

      const res = await importFile(app, xml(ticket(extra)), 'tickets.xml');

      expect([name, res.body.successful, res.body.errors]).toEqual([
        name,
        1,
        [],
      ]);
      expect((await listTickets(app))[0]).toMatchObject({
        category: 'other',
        priority: 'medium',
        assigned_to: null,
        tags: [],
        metadata: {},
      });
    }

    const app = createApp();
    const mixed =
      '<tags><tag/><tag>login</tag></tags><metadata><source>chat</source><browser/></metadata>';

    await importFile(app, xml(ticket(mixed)), 'tickets.xml');

    const [created] = await listTickets(app);
    expect(created.tags).toEqual(['login']);
    expect(created.metadata).toEqual({ source: 'chat' });
  });

  it('reports empty required elements, an empty <ticket> and tags that are not <tag> elements', async () => {
    const noSubject = ticket().replace(
      '<subject>Cannot log in</subject>',
      '<subject/>',
    );

    const res = await importFile(
      createApp(),
      xml(noSubject, '<ticket/>'),
      'tickets.xml',
    );
    const tags = await importFile(
      createApp(),
      xml(ticket('<tags>login</tags>'), ticket('<tags><item>a</item></tags>')),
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
    expect(tags.body).toMatchObject({ successful: 0, failed: 2 });
    expect(tags.body.errors).toMatchObject([
      { row: 1, field: 'tags' },
      { row: 2, field: 'tags' },
    ]);
  });

  it('returns 400 for malformed XML and creates nothing', async () => {
    const notWellFormed = /not well-formed/;

    await expectInvalidFile('<tickets><ticket></tickets>', notWellFormed);
    await expectInvalidFile('<tickets><ticket>', notWellFormed);
    await expectInvalidFile('<tickets/><tickets/>', notWellFormed);
    await expectInvalidFile('not xml', notWellFormed);
  });

  it('returns 400 for a wrong structure, a reserved element name and a DOCTYPE with an external entity', async () => {
    const wrongRoot = /<tickets> element/;

    await expectInvalidFile('<users><ticket/></users>', wrongRoot);
    await expectInvalidFile('<tickets><user/></tickets>', wrongRoot);
    await expectInvalidFile('<tickets>junk<ticket/></tickets>', wrongRoot);
    await expectInvalidFile('<tickets></tickets>', /no tickets/);
    await expectInvalidFile(
      '<tickets><ticket><constructor>a</constructor></ticket></tickets>',
      /cannot be parsed/,
    );
    await expectInvalidFile(
      '<!DOCTYPE tickets [<!ENTITY secret SYSTEM "file:///etc/passwd">]><tickets><ticket><subject>&secret;</subject></ticket></tickets>',
      /DOCTYPE/,
    );
  });
});
