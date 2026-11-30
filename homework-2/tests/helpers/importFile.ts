import type { Express } from 'express';
import request from 'supertest';

export const UTF8_BOM = Buffer.from([0xef, 0xbb, 0xbf]);

export function importFile(
  app: Express,
  content: string | Buffer,
  filename: string,
  contentType = 'application/octet-stream',
) {
  return request(app)
    .post('/tickets/import')
    .attach('file', Buffer.from(content), { filename, contentType });
}

export function withBom(content: string): Buffer {
  return Buffer.concat([UTF8_BOM, Buffer.from(content)]);
}

export async function listTickets(app: Express) {
  const res = await request(app).get('/tickets');
  return res.body;
}
