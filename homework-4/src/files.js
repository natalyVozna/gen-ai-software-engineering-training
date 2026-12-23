'use strict';

const fs = require('node:fs');
const path = require('node:path');

const ATTACHMENTS_DIR = path.join(__dirname, '..', 'data', 'attachments');

function readAttachment(name) {
  const filePath = path.resolve(ATTACHMENTS_DIR, name);
  if (!filePath.startsWith(ATTACHMENTS_DIR + path.sep)) {
    const err = new Error('invalid file name');
    err.status = 400;
    throw err;
  }
  if (!fs.existsSync(filePath)) return null;
  return fs.readFileSync(filePath, 'utf8');
}

module.exports = { readAttachment, ATTACHMENTS_DIR };
