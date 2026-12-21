'use strict';

const fs = require('node:fs');
const path = require('node:path');

const ATTACHMENTS_DIR = path.join(__dirname, '..', 'data', 'attachments');

function readAttachment(name) {
  const filePath = path.join(ATTACHMENTS_DIR, name);
  if (!fs.existsSync(filePath)) return null;
  return fs.readFileSync(filePath, 'utf8');
}

module.exports = { readAttachment, ATTACHMENTS_DIR };
