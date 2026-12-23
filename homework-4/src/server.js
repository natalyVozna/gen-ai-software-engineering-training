'use strict';

const http = require('node:http');
const tasks = require('./tasks');
const store = require('./store');
const files = require('./files');

function send(res, status, body, type = 'application/json') {
  res.writeHead(status, { 'Content-Type': type });
  res.end(type === 'application/json' ? JSON.stringify(body) : body);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let data = '';
    req.on('data', (chunk) => (data += chunk));
    req.on('end', () => {
      try {
        resolve(data ? JSON.parse(data) : {});
      } catch {
        const err = new Error('invalid JSON');
        err.status = 400;
        reject(err);
      }
    });
  });
}

function createServer() {
  return http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url, 'http://localhost');
      const parts = url.pathname.split('/').filter(Boolean);

      if (req.method === 'GET' && url.pathname === '/tasks') {
        const page = Number(url.searchParams.get('page') || 1);
        const limit = Number(url.searchParams.get('limit') || 2);
        const status = url.searchParams.get('status') || undefined;
        return send(res, 200, tasks.list({ page, limit, status }));
      }
      if (req.method === 'GET' && url.pathname === '/tasks/overdue') {
        return send(res, 200, tasks.overdue());
      }
      if (req.method === 'GET' && parts[0] === 'tasks' && parts.length === 2) {
        const task = store.findById(Number(parts[1]));
        return task ? send(res, 200, task) : send(res, 404, { error: 'not found' });
      }
      if (req.method === 'POST' && url.pathname === '/tasks') {
        return send(res, 201, tasks.create(await readBody(req)));
      }
      if (req.method === 'GET' && parts[0] === 'files' && parts.length === 2) {
        const content = files.readAttachment(decodeURIComponent(parts[1]));
        return content === null ? send(res, 404, { error: 'not found' }) : send(res, 200, content, 'text/plain');
      }
      return send(res, 404, { error: 'not found' });
    } catch (err) {
      return send(res, err.status || 500, { error: err.message });
    }
  });
}

module.exports = { createServer };
