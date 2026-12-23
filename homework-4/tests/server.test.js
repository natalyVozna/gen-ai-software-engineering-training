'use strict';

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { createServer } = require('../src/server');

let server;
let base;

before(async () => {
  server = createServer();
  await new Promise((resolve) => server.listen(0, resolve));
  base = `http://localhost:${server.address().port}`;
});

after(() => new Promise((resolve) => server.close(resolve)));

test('should return a task when id exists', async () => {
  const res = await fetch(`${base}/tasks/1`);
  assert.equal(res.status, 200);
  assert.equal((await res.json()).title, 'Write report');
});

test('should return 404 when task does not exist', async () => {
  const res = await fetch(`${base}/tasks/999`);
  assert.equal(res.status, 404);
});

test('should serve an attachment when it exists', async () => {
  const res = await fetch(`${base}/files/report.txt`);
  assert.equal(res.status, 200);
  assert.match(await res.text(), /Quarterly report/);
});
