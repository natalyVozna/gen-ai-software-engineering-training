'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { readAttachment, ATTACHMENTS_DIR } = require('../src/files');

const expectInvalidName = (err) => err.status === 400 && err.message === 'invalid file name';

test('should throw 400 when name traverses up with ../', () => {
  assert.throws(() => readAttachment('../secret.txt'), expectInvalidName);
});

test('should throw 400 when name is an absolute path', () => {
  assert.throws(() => readAttachment(path.resolve(ATTACHMENTS_DIR, '..', 'secret.txt')), expectInvalidName);
});

test('should throw 400 when name points into a sibling folder with a shared prefix', () => {
  const sibling = path.basename(ATTACHMENTS_DIR) + '-old';
  assert.throws(() => readAttachment(path.join('..', sibling, 'report.txt')), expectInvalidName);
});

test('should return file content when name is a valid file inside attachments', () => {
  const expected = fs.readFileSync(path.join(ATTACHMENTS_DIR, 'report.txt'), 'utf8');
  assert.equal(readAttachment('report.txt'), expected);
});
