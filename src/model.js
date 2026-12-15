'use strict';

const pad = (n) => String(n).padStart(2, '0');

function todayISO(date = new Date()) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function isValidISODate(value) {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value);
}

function addDaysISO(iso, days) {
  const [y, m, d] = String(iso).split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1);
  dt.setDate(dt.getDate() + days);
  return todayISO(dt);
}

function uid(prefix = 'id') {
  return `${prefix}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
}

function snapshotOf(doc) {
  return {
    typeId: doc.typeId,
    number: doc.number,
    title: doc.title,
    counterparty: doc.counterparty,
    amount: doc.amount,
    startDate: doc.startDate,
    endDate: doc.endDate,
    city: doc.city,
    status: doc.status,
    tags: Array.isArray(doc.tags) ? [...doc.tags] : [],
    note: doc.note,
    fields: { ...(doc.fields || {}) }
  };
}

function makeVersion(doc, comment, createdAt = new Date().toISOString()) {
  return {
    id: uid('ver'),
    createdAt,
    comment: comment || 'Изменения',
    data: snapshotOf(doc),
    printedAt: null,
    pdfPath: null
  };
}

module.exports = {
  todayISO,
  isValidISODate,
  addDaysISO,
  uid,
  snapshotOf,
  makeVersion
};
