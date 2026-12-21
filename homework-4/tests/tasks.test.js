'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const tasks = require('../src/tasks');

test('should create a task when title is valid', () => {
  const task = tasks.create({ title: '  New task  ' });
  assert.equal(task.title, 'New task');
  assert.equal(task.status, 'open');
});

test('should throw 400 when title is missing', () => {
  assert.throws(() => tasks.create({}), (err) => err.status === 400);
});

test('should filter by status when status is given', () => {
  const result = tasks.list({ status: 'done', page: 1, limit: 10 });
  assert.ok(result.items.every((t) => t.status === 'done'));
});

test('should not mark done tasks as overdue', () => {
  assert.equal(tasks.isOverdue({ status: 'done', dueDate: '2000-01-01' }, '2026-06-01'), false);
});
