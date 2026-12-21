'use strict';

const tasks = [
  { id: 1, title: 'Write report', status: 'open', dueDate: '2026-01-10', attachment: 'report.txt' },
  { id: 2, title: 'Review PR', status: 'done', dueDate: '2026-01-12', attachment: null },
  { id: 3, title: 'Plan sprint', status: 'open', dueDate: '2099-01-01', attachment: null },
  { id: 4, title: 'Fix login', status: 'open', dueDate: '2026-02-01', attachment: null },
  { id: 5, title: 'Update docs', status: 'done', dueDate: '2026-02-10', attachment: null },
];

let nextId = tasks.length + 1;

function all() {
  return tasks;
}

function findById(id) {
  return tasks.find((t) => t.id === id) || null;
}

function add(data) {
  const task = { id: nextId++, title: data.title, status: 'open', dueDate: data.dueDate || null, attachment: null };
  tasks.push(task);
  return task;
}

module.exports = { all, findById, add };
