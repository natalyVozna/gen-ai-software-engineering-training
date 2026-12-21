'use strict';

const store = require('./store');

function paginate(items, page, limit) {
  const offset = (page - 1) * limit;
  return items.slice(offset, offset + limit);
}

function list({ page = 1, limit = 2, status } = {}) {
  let items = store.all();
  if (status) items = items.filter((t) => t.status === status);
  return { total: items.length, page, limit, items: paginate(items, page, limit) };
}

function isOverdue(task, today = new Date().toISOString().slice(0, 10)) {
  if (task.status === 'done' || !task.dueDate) return false;
  return task.dueDate < today;
}

function overdue(today) {
  return store.all().filter((t) => isOverdue(t, today));
}

function create(body) {
  if (!body || typeof body.title !== 'string' || body.title.trim() === '') {
    const err = new Error('title is required');
    err.status = 400;
    throw err;
  }
  return store.add({ title: body.title.trim(), dueDate: body.dueDate });
}

module.exports = { list, overdue, isOverdue, create, paginate };
