'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { paginate, isOverdue } = require('../src/tasks');

const items = ['a', 'b', 'c', 'd', 'e'];

test('should return the first page when page is 1', () => {
  assert.deepEqual(paginate(items, 1, 2), ['a', 'b']);
});

test('should return the last partial page when page is the last one', () => {
  assert.deepEqual(paginate(items, 3, 2), ['e']);
});

test('should return an empty page when page is beyond the end', () => {
  assert.deepEqual(paginate(items, 4, 2), []);
});

test('should mark a past-due open task as overdue when today is given', () => {
  assert.equal(isOverdue({ status: 'open', dueDate: '2026-01-01' }, '2026-06-01'), true);
});

test('should not mark a future-due open task as overdue when today is given', () => {
  assert.equal(isOverdue({ status: 'open', dueDate: '2026-12-01' }, '2026-06-01'), false);
});

test('should not mark a task due today as overdue when today is given', () => {
  assert.equal(isOverdue({ status: 'open', dueDate: '2026-06-01' }, '2026-06-01'), false);
});

test('should not mark a past-due done task as overdue when today is given', () => {
  assert.equal(isOverdue({ status: 'done', dueDate: '2026-01-01' }, '2026-06-01'), false);
});
