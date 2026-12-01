import request from 'supertest';
import { createApp } from '../src/app';
import { classify } from '../src/services/classifier';
import { benchmark } from './helpers/benchmark';
import { importFile, listTickets } from './helpers/importFile';
import { ticketPayload } from './helpers/ticketPayload';

const RECORDS = 1000;

function records(count: number) {
  const categories = [
    'account_access',
    'technical_issue',
    'billing_question',
    'feature_request',
    'bug_report',
    'other',
  ];
  const priorities = ['urgent', 'high', 'medium', 'low'];
  return Array.from({ length: count }, (_, index) => ({
    ...ticketPayload,
    customer_id: `CUST-${index}`,
    subject: `Ticket ${index}`,
    category: categories[index % categories.length],
    priority: priorities[index % priorities.length],
    tags: ['bench', `tag-${index % 10}`],
    metadata: { source: 'api', browser: 'Chrome', device_type: 'desktop' },
  }));
}

function toCsv(items: ReturnType<typeof records>) {
  const header =
    'customer_id,customer_email,customer_name,subject,description,category,priority,tags,metadata_source,metadata_browser,metadata_device_type';
  const rows = items.map((item) =>
    [
      item.customer_id,
      item.customer_email,
      item.customer_name,
      item.subject,
      item.description,
      item.category,
      item.priority,
      item.tags.join(';'),
      item.metadata.source,
      item.metadata.browser,
      item.metadata.device_type,
    ].join(','),
  );
  return [header, ...rows].join('\n');
}

function toXml(items: ReturnType<typeof records>) {
  const tickets = items.map(
    (item) =>
      `<ticket><customer_id>${item.customer_id}</customer_id><customer_email>${item.customer_email}</customer_email><customer_name>${item.customer_name}</customer_name><subject>${item.subject}</subject><description>${item.description}</description><category>${item.category}</category><priority>${item.priority}</priority><tags>${item.tags.map((tag) => `<tag>${tag}</tag>`).join('')}</tags><metadata><source>${item.metadata.source}</source><browser>${item.metadata.browser}</browser><device_type>${item.metadata.device_type}</device_type></metadata></ticket>`,
  );
  return `<?xml version="1.0" encoding="UTF-8"?><tickets>${tickets.join('')}</tickets>`;
}

describe('Performance benchmarks', () => {
  it('creates 500 tickets one after another through the API', async () => {
    const app = createApp();
    const payloads = records(500);

    await benchmark('create 500 tickets sequentially', 2500, async () => {
      for (const payload of payloads) {
        const res = await request(app).post('/tickets').send(payload);
        expect(res.status).toBe(201);
      }
    });

    expect(await listTickets(app)).toHaveLength(500);
  });

  it('imports 1000 records from CSV, JSON and XML files', async () => {
    const items = records(RECORDS);
    const files = [
      ['CSV', 'tickets.csv', toCsv(items)],
      ['JSON', 'tickets.json', JSON.stringify(items)],
      ['XML', 'tickets.xml', toXml(items)],
    ] as const;

    for (const [format, filename, content] of files) {
      const app = createApp();

      await benchmark(`import 1000 ${format} records`, 1000, async () => {
        const res = await importFile(app, content, filename);
        expect(res.body).toMatchObject({
          total: RECORDS,
          successful: RECORDS,
          failed: 0,
        });
      });
    }
  });

  it('lists and filters 5000 tickets', async () => {
    const app = createApp();
    for (let batch = 0; batch < 5; batch++) {
      await importFile(app, JSON.stringify(records(RECORDS)), 'tickets.json');
    }

    await benchmark(
      'list and filter 5000 tickets (20 requests)',
      1500,
      async () => {
        for (let run = 0; run < 10; run++) {
          const all = await request(app).get('/tickets');
          const filtered = await request(app)
            .get('/tickets')
            .query({ category: 'billing_question', priority: 'high' });
          expect(all.body).toHaveLength(5000);
          expect(
            filtered.body.every(
              (ticket: { category: string; priority: string }) =>
                ticket.category === 'billing_question' &&
                ticket.priority === 'high',
            ),
          ).toBe(true);
        }
      },
    );
  });

  it('classifies 5000 tickets', async () => {
    const description = `${'The login page shows an error after the payment. '.repeat(40)}Production down, please refund asap.`;

    await benchmark(
      'classify 5000 tickets of about 2000 characters',
      5000,
      () => {
        for (let index = 0; index < 5000; index++) {
          const result = classify({ subject: `Ticket ${index}`, description });
          expect(result.priority).toBe('urgent');
        }
      },
    );
  });

  it('serves 200 concurrent requests', async () => {
    const app = createApp();
    await importFile(app, JSON.stringify(records(RECORDS)), 'tickets.json');
    const [first] = await listTickets(app);

    await benchmark('200 concurrent requests', 1000, async () => {
      const responses = await Promise.all(
        Array.from({ length: 200 }, (_, index) =>
          index % 2 === 0
            ? request(app).get(`/tickets/${first.id}`)
            : request(app)
                .put(`/tickets/${first.id}`)
                .send({ subject: `Updated ${index}` }),
        ),
      );
      expect(responses.every(({ status }) => status === 200)).toBe(true);
    });
  });
});
