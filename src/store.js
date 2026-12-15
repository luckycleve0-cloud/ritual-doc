'use strict';

const fs = require('fs');
const path = require('path');
const {
  DEFAULT_SETTINGS,
  DEFAULT_TYPES,
  buildSeedData
} = require('./templates');
const { DEFAULT_PRICE_CATALOG } = require('./prices');
const {
  todayISO,
  isValidISODate,
  uid,
  snapshotOf,
  makeVersion
} = require('./model');

const STATUSES = ['active', 'done', 'terminated', 'archived'];
const FIELD_TYPES = ['text', 'textarea', 'date', 'number'];
const PRICE_UNITS = ['м²', 'п.м.', 'шт', 'ч', 'компл.'];

const str = (value) => (value == null ? '' : String(value)).trim();

const clone = (value) => JSON.parse(JSON.stringify(value));

function toAmount(value) {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  const raw = String(value == null ? '' : value)
    .replace(/\s+/g, '')
    .replace(',', '.')
    .replace(/[^\d.-]/g, '');
  if (!raw) return 0;
  const n = Number(raw);
  return Number.isFinite(n) ? n : 0;
}

function toTags(value) {
  if (Array.isArray(value)) {
    return [...new Set(value.map((v) => str(v)).filter(Boolean))].slice(0, 20);
  }
  return [...new Set(str(value).split(',').map((v) => v.trim()).filter(Boolean))].slice(0, 20);
}

function normalizeFieldDef(field, index) {
  const key = str(field.key) || `field_${index + 1}`;
  const type = FIELD_TYPES.includes(field.type) ? field.type : 'text';
  return {
    key,
    label: str(field.label) || key,
    type,
    default: field.default == null ? '' : String(field.default),
    placeholder: str(field.placeholder),
    full: Boolean(field.full)
  };
}

function normalizeType(type, index) {
  const prefix = str(type.prefix).replace(/[^0-9A-Za-zА-Яа-яЁё]/g, '').toUpperCase().slice(0, 10) || `Т${index + 1}`;
  const fields = Array.isArray(type.fields) ? type.fields.map(normalizeFieldDef) : [];
  return {
    id: str(type.id) || uid('type'),
    name: str(type.name) || 'Без названия',
    prefix,
    group: str(type.group) || 'Прочие документы',
    description: str(type.description),
    fields,
    template: typeof type.template === 'string' ? type.template : ''
  };
}

function normalizeVersion(version, doc) {
  const data = version && version.data && typeof version.data === 'object' ? version.data : snapshotOf(doc);
  return {
    id: str(version && version.id) || uid('ver'),
    createdAt: str(version && version.createdAt) || new Date().toISOString(),
    comment: str(version && version.comment) || 'Изменения',
    data: {
      ...data,
      tags: Array.isArray(data.tags) ? data.tags.map(str).filter(Boolean) : [],
      fields: data.fields && typeof data.fields === 'object' ? { ...data.fields } : {}
    },
    printedAt: version && version.printedAt ? version.printedAt : null,
    pdfPath: version && version.pdfPath ? version.pdfPath : null
  };
}

function normalizeDoc(doc) {
  const normalized = {
    id: str(doc.id) || uid('doc'),
    typeId: str(doc.typeId),
    number: str(doc.number),
    title: str(doc.title),
    counterparty: str(doc.counterparty),
    amount: toAmount(doc.amount),
    startDate: isValidISODate(doc.startDate) ? doc.startDate : '',
    endDate: isValidISODate(doc.endDate) ? doc.endDate : '',
    city: str(doc.city),
    status: STATUSES.includes(doc.status) ? doc.status : 'active',
    tags: toTags(doc.tags),
    note: str(doc.note),
    fields: doc.fields && typeof doc.fields === 'object' ? { ...doc.fields } : {},
    attachments: Array.isArray(doc.attachments) ? doc.attachments.filter((a) => a && a.path) : [],
    demo: Boolean(doc.demo),
    createdAt: str(doc.createdAt) || new Date().toISOString(),
    updatedAt: str(doc.updatedAt) || str(doc.createdAt) || new Date().toISOString(),
    versions: []
  };
  const versions = Array.isArray(doc.versions) ? doc.versions : [];
  normalized.versions = versions.map((v) => normalizeVersion(v, normalized));
  if (!normalized.versions.length) {
    normalized.versions.push(makeVersion(normalized, 'Создан документ', normalized.createdAt));
  }
  if (doc.lastPrintedAt) normalized.lastPrintedAt = doc.lastPrintedAt;
  return normalized;
}

function normalizePriceCatalog(raw) {
  const source = Array.isArray(raw) && raw.length ? raw : DEFAULT_PRICE_CATALOG;
  const seen = new Set();
  const groups = source.map((group, groupIndex) => {
    const items = (Array.isArray(group && group.items) ? group.items : [])
      .map((item, itemIndex) => {
        const id = str(item && item.id) || `price_${groupIndex}_${itemIndex}`;
        if (seen.has(id)) return null;
        seen.add(id);
        const price = Number(item && item.price);
        const unit = PRICE_UNITS.includes(item && item.unit) ? item.unit : 'шт';
        const normalized = {
          id,
          name: str(item && item.name) || 'Позиция',
          unit,
          price: Number.isFinite(price) && price >= 0 ? Math.round(price * 100) / 100 : 0,
          specs: str(item && item.specs)
        };
        if (item && item.custom) normalized.custom = true;
        if (item && item.markup) normalized.markup = true;
        if (item && item.model) normalized.model = true;
        return normalized;
      })
      .filter(Boolean);
    return { group: str(group && group.group) || 'Прочее', items };
  }).filter((group) => group.items.length);

  const legacyModels = groups.find((group) => group.group === 'Модели памятников (комплексы)');
  if (legacyModels && !groups.some((group) => group.group === 'Модели памятников (комплекты)')) {
    legacyModels.group = 'Модели памятников (комплекты)';
  }

  // Новые позиции прайса добавляются и в уже существующую базу,
  // не перезаписывая цены, которые пользователь уже изменил.
  for (const defaultGroup of DEFAULT_PRICE_CATALOG) {
    let group = groups.find((entry) => entry.group === defaultGroup.group);
    if (!group) {
      group = { group: defaultGroup.group, items: [] };
      groups.push(group);
    }
    for (const defaultItem of defaultGroup.items) {
      const existing = group.items.find((entry) => entry.id === defaultItem.id);
      if (!existing) {
        const clone = JSON.parse(JSON.stringify(defaultItem));
        if (!seen.has(clone.id)) {
          seen.add(clone.id);
          group.items.push(clone);
        }
      } else {
        if (!existing.specs && defaultItem.specs) existing.specs = defaultItem.specs;
        if (existing.markup === undefined && defaultItem.markup) existing.markup = true;
        if (existing.model === undefined && defaultItem.model) existing.model = true;
      }
    }
  }
  return groups.length ? groups : JSON.parse(JSON.stringify(DEFAULT_PRICE_CATALOG));
}

function normalizeData(raw) {
  const data = raw && typeof raw === 'object' ? raw : {};
  data.schemaVersion = 1;
  data.settings = { ...DEFAULT_SETTINGS, ...(data.settings && typeof data.settings === 'object' ? data.settings : {}) };
  data.settings.warnDays = Math.min(365, Math.max(1, Number(data.settings.warnDays) || 30));
  data.settings.markupPercent = Math.min(300, Math.max(0, Number(data.settings.markupPercent) || 0));
  data.priceCatalog = normalizePriceCatalog(data.priceCatalog);
  data.types = Array.isArray(data.types) ? data.types.map(normalizeType) : [];
  const typeIds = new Set(data.types.map((t) => t.id));
  data.documents = (Array.isArray(data.documents) ? data.documents : [])
    .map(normalizeDoc)
    .filter((doc) => typeIds.has(doc.typeId));
  migrateBuiltinData(data);
  return data;
}

function migrateBuiltinData(data) {
  const improvement = data.types.find((type) => type.id === 'improvement');
  const improvementDefault = DEFAULT_TYPES.find((type) => type.id === 'improvement');
  if (improvement && improvementDefault) {
    const isOldTemplate = improvement.name === 'Договор на благоустройство захоронения'
      || improvement.template.includes('1.2. Перечень работ:');
    if (isOldTemplate) {
      Object.assign(improvement, JSON.parse(JSON.stringify(improvementDefault)));
      improvement.id = 'improvement';
    }
  }

  const settings = data.settings;
  const wasOldDefaults = settings.orgName === 'Компания «Вознесение»'
    && settings.orgDirector === '________________________'
    && settings.orgBasis === 'Устава'
    && settings.orgAddress === 'г. Железногорск, ул. Курчатова, 3'
    && settings.orgInn === ''
    && settings.orgPhone === '+7 (913) 517-71-71';
  if (wasOldDefaults) {
    Object.assign(settings, {
      orgName: DEFAULT_SETTINGS.orgName,
      orgDirector: DEFAULT_SETTINGS.orgDirector,
      orgDirectorBirth: DEFAULT_SETTINGS.orgDirectorBirth,
      orgBasis: DEFAULT_SETTINGS.orgBasis,
      orgAddress: DEFAULT_SETTINGS.orgAddress,
      orgInn: DEFAULT_SETTINGS.orgInn,
      orgOgrnip: DEFAULT_SETTINGS.orgOgrnip,
      orgPassport: DEFAULT_SETTINGS.orgPassport,
      orgPhone: DEFAULT_SETTINGS.orgPhone,
      city: DEFAULT_SETTINGS.city
    });
  }
  return data;
}

class Store {
  constructor(dir) {
    this.dir = dir;
    this.file = path.join(dir, 'data.json');
    this.data = null;
  }

  init() {
    fs.mkdirSync(this.dir, { recursive: true });
    if (!fs.existsSync(this.file)) {
      this.data = normalizeData(buildSeedData());
      this.persist();
      return this;
    }
    try {
      const raw = JSON.parse(fs.readFileSync(this.file, 'utf8'));
      this.data = normalizeData(raw);
    } catch (err) {
      const broken = `${this.file}.broken-${Date.now()}`;
      try { fs.copyFileSync(this.file, broken); } catch (_) { /* ignore */ }
      throw new Error(`Файл данных повреждён. Резервная копия сохранена: ${broken}`);
    }
    return this;
  }

  persist() {
    fs.mkdirSync(this.dir, { recursive: true });
    const tmp = `${this.file}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(this.data, null, 2), 'utf8');
    fs.renameSync(tmp, this.file);
  }

  getData() {
    return this.data;
  }

  getSettings() {
    return this.data.settings;
  }

  getTypes() {
    return this.data.types;
  }

  getDocuments() {
    return this.data.documents;
  }

  getPriceCatalog() {
    return this.data.priceCatalog;
  }

  savePriceItem(id, patch) {
    let target = null;
    for (const group of this.data.priceCatalog) {
      target = group.items.find((item) => item.id === id) || null;
      if (target) break;
    }
    if (!target) throw new Error('Позиция прайс-листа не найдена');

    if (Object.prototype.hasOwnProperty.call(patch, 'price')) {
      const value = Number(String(patch.price == null ? '' : patch.price).replace(/\s+/g, '').replace(',', '.'));
      if (!Number.isFinite(value) || value < 0) throw new Error('Укажите корректную цену');
      target.price = Math.round(value * 100) / 100;
    }
    if (Object.prototype.hasOwnProperty.call(patch, 'unit')) {
      const unit = str(patch.unit);
      if (!PRICE_UNITS.includes(unit)) throw new Error('Недопустимая единица измерения');
      target.unit = unit;
    }
    if (Object.prototype.hasOwnProperty.call(patch, 'name')) {
      const name = str(patch.name);
      if (!name) throw new Error('Название позиции не может быть пустым');
      target.name = name;
    }

    this.persist();
    return { catalog: this.getPriceCatalog(), item: target };
  }

  findType(id) {
    const type = this.data.types.find((t) => t.id === id);
    if (!type) throw new Error('Шаблон документа не найден');
    return type;
  }

  findDoc(id) {
    const doc = this.data.documents.find((d) => d.id === id);
    if (!doc) throw new Error('Документ не найден');
    return doc;
  }

  numberExists(number, exceptId) {
    const needle = str(number).toLocaleLowerCase('ru-RU');
    return this.data.documents.some((d) => d.id !== exceptId && str(d.number).toLocaleLowerCase('ru-RU') === needle);
  }

  generateNumber(prefix, year = new Date().getFullYear()) {
    const escaped = String(prefix).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const re = new RegExp(`^${escaped}-${year}-(\\d+)$`, 'i');
    let max = 0;
    for (const doc of this.data.documents) {
      const m = re.exec(str(doc.number));
      if (m) max = Math.max(max, Number(m[1]) || 0);
    }
    return `${prefix}-${year}-${String(max + 1).padStart(4, '0')}`;
  }

  generateTypeId() {
    let id;
    do {
      id = uid('type');
    } while (this.data.types.some((t) => t.id === id));
    return id;
  }

  createDocument(input) {
    const type = this.findType(str(input.typeId));
    const startDate = isValidISODate(input.startDate) ? input.startDate : todayISO();
    const startYear = Number(startDate.slice(0, 4)) || new Date().getFullYear();
    const number = str(input.number) || this.generateNumber(type.prefix, startYear);
    if (this.numberExists(number)) {
      throw new Error(`Документ с номером «${number}» уже есть в оглавлении`);
    }
    const now = new Date().toISOString();
    const doc = {
      id: uid('doc'),
      typeId: type.id,
      number,
      title: str(input.title) || type.name,
      counterparty: str(input.counterparty),
      amount: toAmount(input.amount),
      startDate,
      endDate: isValidISODate(input.endDate) ? input.endDate : '',
      city: str(input.city) || this.data.settings.city,
      status: STATUSES.includes(input.status) ? input.status : 'active',
      tags: toTags(input.tags),
      note: str(input.note),
      fields: this.buildFields(type, input.fields, null),
      attachments: [],
      createdAt: now,
      updatedAt: now,
      versions: []
    };
    doc.versions.push(makeVersion(doc, 'Создан документ', now));
    this.data.documents.unshift(doc);
    this.persist();
    return doc;
  }

  buildFields(type, provided, existing) {
    const out = {};
    for (const field of type.fields) {
      const source = provided && Object.prototype.hasOwnProperty.call(provided, field.key)
        ? provided[field.key]
        : existing && Object.prototype.hasOwnProperty.call(existing, field.key)
          ? existing[field.key]
          : field.default;
      let value = source == null ? '' : String(source);
      if (field.type === 'date' && value && !isValidISODate(value)) value = '';
      if (field.type === 'number') value = value.replace(/\s+/g, '');
      out[field.key] = value;
    }
    return out;
  }

  updateDocument(id, input, options = {}) {
    const doc = this.findDoc(id);
    const type = this.findType(doc.typeId);
    const before = JSON.stringify(snapshotOf(doc));
    const next = { ...doc };

    if (Object.prototype.hasOwnProperty.call(input, 'number')) {
      const number = str(input.number);
      if (number) next.number = number;
    }
    if (Object.prototype.hasOwnProperty.call(input, 'title')) {
      next.title = str(input.title) || type.name;
    }
    if (Object.prototype.hasOwnProperty.call(input, 'counterparty')) next.counterparty = str(input.counterparty);
    if (Object.prototype.hasOwnProperty.call(input, 'amount')) next.amount = toAmount(input.amount);
    if (Object.prototype.hasOwnProperty.call(input, 'startDate')) {
      next.startDate = isValidISODate(input.startDate) ? input.startDate : '';
    }
    if (Object.prototype.hasOwnProperty.call(input, 'endDate')) {
      next.endDate = isValidISODate(input.endDate) ? input.endDate : '';
    }
    if (Object.prototype.hasOwnProperty.call(input, 'city')) {
      next.city = str(input.city) || this.data.settings.city;
    }
    if (Object.prototype.hasOwnProperty.call(input, 'status') && STATUSES.includes(input.status)) {
      next.status = input.status;
    }
    if (Object.prototype.hasOwnProperty.call(input, 'tags')) next.tags = toTags(input.tags);
    if (Object.prototype.hasOwnProperty.call(input, 'note')) next.note = str(input.note);
    if (Object.prototype.hasOwnProperty.call(input, 'fields')) {
      next.fields = this.buildFields(type, input.fields, doc.fields);
    }

    if (next.number !== doc.number && this.numberExists(next.number, doc.id)) {
      throw new Error(`Документ с номером «${next.number}» уже есть в оглавлении`);
    }

    const after = JSON.stringify(snapshotOf(next));
    if (after === before && !options.forceVersion) {
      return { doc, changed: false };
    }

    next.updatedAt = new Date().toISOString();
    next.versions = [...doc.versions, makeVersion(next, options.comment || 'Изменения')];
    const index = this.data.documents.findIndex((d) => d.id === id);
    this.data.documents[index] = next;
    this.persist();
    return { doc: next, changed: true };
  }

  addPrintVersion(docId) {
    const doc = this.findDoc(docId);
    const version = makeVersion(doc, 'Версия для печати');
    doc.versions.push(version);
    this.persist();
    return { doc, version };
  }

  markVersionPrinted(docId, versionId, pdfPath) {
    const doc = this.findDoc(docId);
    const version = doc.versions.find((v) => v.id === versionId);
    if (!version) throw new Error('Версия документа не найдена');
    const printedAt = new Date().toISOString();
    version.printedAt = printedAt;
    version.pdfPath = pdfPath;
    doc.lastPrintedAt = printedAt;
    this.persist();
    return doc;
  }

  removeVersion(docId, versionId) {
    const doc = this.findDoc(docId);
    doc.versions = doc.versions.filter((v) => v.id !== versionId);
    this.persist();
    return doc;
  }

  addAttachments(docId, attachments) {
    const doc = this.findDoc(docId);
    doc.attachments.push(...attachments);
    doc.updatedAt = new Date().toISOString();
    this.persist();
    return doc;
  }

  removeAttachment(docId, attachmentId) {
    const doc = this.findDoc(docId);
    const index = doc.attachments.findIndex((a) => a.id === attachmentId);
    if (index === -1) throw new Error('Вложение не найдено');
    const [removed] = doc.attachments.splice(index, 1);
    doc.updatedAt = new Date().toISOString();
    this.persist();
    return { doc, removed };
  }

  deleteDocument(id) {
    const index = this.data.documents.findIndex((d) => d.id === id);
    if (index === -1) throw new Error('Документ не найден');
    const [removed] = this.data.documents.splice(index, 1);
    this.persist();
    return removed;
  }

  deleteDemoDocuments() {
    const removed = this.data.documents.filter((doc) => doc.demo);
    this.data.documents = this.data.documents.filter((doc) => !doc.demo);
    this.persist();
    return removed;
  }

  saveType(input) {
    const name = str(input.name);
    if (!name) throw new Error('Укажите название шаблона');
    const prefix = str(input.prefix).replace(/[^0-9A-Za-zА-Яа-яЁё]/g, '').toUpperCase().slice(0, 10);
    if (!prefix) throw new Error('Укажите префикс номера (например, КЗ)');
    const template = typeof input.template === 'string' ? input.template : '';
    if (!template.trim()) throw new Error('Текст шаблона не может быть пустым');

    const rawFields = Array.isArray(input.fields) ? input.fields : [];
    const seen = new Set();
    const fields = rawFields.map((field, index) => {
      const def = normalizeFieldDef(field, index);
      if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(def.key)) {
        throw new Error(`Ключ поля «${def.key}»: используйте латиницу, цифры и подчёркивание`);
      }
      if (seen.has(def.key)) throw new Error(`Поле «${def.key}» повторяется`);
      seen.add(def.key);
      return def;
    });

    const existing = input.id ? this.data.types.find((t) => t.id === input.id) : null;
    const type = {
      id: existing ? existing.id : this.generateTypeId(),
      name,
      prefix,
      group: str(input.group) || 'Прочие документы',
      description: str(input.description),
      fields,
      template
    };

    if (existing) {
      const index = this.data.types.findIndex((t) => t.id === existing.id);
      this.data.types[index] = type;
      for (const doc of this.data.documents.filter((d) => d.typeId === type.id)) {
        doc.fields = this.buildFields(type, null, doc.fields);
      }
    } else {
      this.data.types.push(type);
    }
    this.persist();
    return type;
  }

  deleteType(id) {
    const type = this.findType(id);
    const used = this.data.documents.some((d) => d.typeId === id);
    if (used) throw new Error('Нельзя удалить шаблон: по нему уже есть документы');
    this.data.types = this.data.types.filter((t) => t.id !== id);
    this.persist();
    return type;
  }

  saveSettings(input) {
    const allowed = ['orgName', 'orgDirector', 'orgDirectorBirth', 'orgBasis', 'orgAddress', 'orgInn', 'orgOgrnip', 'orgPassport', 'orgPhone', 'city', 'warnDays', 'markupPercent'];
    for (const key of allowed) {
      if (Object.prototype.hasOwnProperty.call(input, key)) {
        if (key === 'warnDays') {
          this.data.settings.warnDays = Math.min(365, Math.max(1, Number(input.warnDays) || 30));
        } else if (key === 'markupPercent') {
          this.data.settings.markupPercent = Math.min(300, Math.max(0, Number(input.markupPercent) || 0));
        } else {
          this.data.settings[key] = str(input[key]);
        }
      }
    }
    this.persist();
    return this.data.settings;
  }

  exportJson() {
    return {
      app: 'ritual-docs',
      exportedAt: new Date().toISOString(),
      schemaVersion: 1,
      data: clone(this.data)
    };
  }

  importJson(raw) {
    const payload = raw && raw.data ? raw.data : raw;
    if (!payload || !Array.isArray(payload.types) || !Array.isArray(payload.documents)) {
      throw new Error('Файл не похож на резервную копию Ритуал-Док');
    }
    const normalized = normalizeData(clone(payload));
    if (!normalized.types.length) throw new Error('В резервной копии нет шаблонов документов');
    const backupDir = path.join(this.dir, 'backups');
    fs.mkdirSync(backupDir, { recursive: true });
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    fs.copyFileSync(this.file, path.join(backupDir, `data-before-import-${stamp}.json`));
    this.data = normalized;
    this.persist();
    return { documents: this.data.documents.length, types: this.data.types.length };
  }
}

module.exports = {
  Store,
  STATUSES,
  FIELD_TYPES,
  normalizeData
};
