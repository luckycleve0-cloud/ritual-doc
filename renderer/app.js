'use strict';

/* =========================================================================
   Ритуал-Док — учёт договоров и документов ритуальных услуг
   ========================================================================= */

let state = {
  settings: {},
  types: [],
  documents: [],
  priceCatalog: [],
  app: {}
};

const ui = {
  search: '',
  group: 'all',
  status: 'all',
  sort: 'due',
  printing: false,
  draftEstimate: null
};

const MONTHS = [
  'января', 'февраля', 'марта', 'апреля', 'мая', 'июня',
  'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'
];

const STATUS_META = {
  active: { label: 'Действует', cls: 'active' },
  done: { label: 'Исполнен', cls: 'done' },
  terminated: { label: 'Расторгнут', cls: 'terminated' },
  archived: { label: 'Архив', cls: 'archived' }
};

const FIELD_TYPE_LABELS = {
  text: 'Текст',
  textarea: 'Многострочный текст',
  date: 'Дата',
  number: 'Число'
};

/* ---------------------------------- utils -------------------------------- */

const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));

const clone = (value) => JSON.parse(JSON.stringify(value));

function esc(value) {
  return String(value == null ? '' : value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function todayISO(date = new Date()) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function fmtDate(iso) {
  if (!iso) return '—';
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso));
  if (!match) return String(iso);
  return `${match[3]}.${match[2]}.${match[1]}`;
}

function fmtDateLong(iso) {
  if (!iso) return '';
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso));
  if (!match) return String(iso);
  return `«${Number(match[3])}» ${MONTHS[Number(match[2]) - 1]} ${match[1]} г.`;
}

function fmtDateTime(iso) {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return String(iso);
  return date.toLocaleString('ru-RU', {
    day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit'
  });
}

function fmtMoney(value) {
  const number = Number(value);
  if (!Number.isFinite(number)) return String(value == null ? '' : value);
  return number.toLocaleString('ru-RU', { maximumFractionDigits: 2 });
}

function fmtBytes(bytes) {
  const size = Number(bytes) || 0;
  if (size < 1024) return `${size} Б`;
  if (size < 1024 * 1024) return `${(size / 1024).toFixed(0)} КБ`;
  return `${(size / (1024 * 1024)).toFixed(1)} МБ`;
}

function warnDays() {
  return Number(state.settings.warnDays) || 30;
}

function markupPercent() {
  const value = Number(state.settings.markupPercent);
  return Number.isFinite(value) ? Math.min(300, Math.max(0, value)) : 60;
}

function daysLeft(doc) {
  if (!doc || !doc.endDate) return null;
  const end = new Date(`${doc.endDate}T00:00:00`);
  const today = new Date(`${todayISO()}T00:00:00`);
  if (Number.isNaN(end.getTime())) return null;
  return Math.round((end.getTime() - today.getTime()) / 86400000);
}

function expiryState(doc) {
  if (!doc.endDate) return { level: 'none', days: null, text: 'Срок не указан' };
  const days = daysLeft(doc);
  if (doc.status !== 'active') return { level: 'muted', days, text: 'Не в работе' };
  if (days < 0) return { level: 'expired', days, text: `Просрочен на ${Math.abs(days)} дн.` };
  if (days === 0) return { level: 'warning', days, text: 'Истекает сегодня' };
  if (days <= warnDays()) return { level: 'warning', days, text: `Осталось ${days} дн.` };
  return { level: 'ok', days, text: `Осталось ${days} дн.` };
}

function getType(id) {
  return state.types.find((type) => type.id === id) || null;
}

function getDoc(id) {
  return state.documents.find((doc) => doc.id === id) || null;
}

function statusMeta(status) {
  return STATUS_META[status] || STATUS_META.active;
}

function statusBadge(status) {
  const meta = statusMeta(status);
  return `<span class="status-badge is-${meta.cls}"><i></i>${meta.label}</span>`;
}

function replaceDoc(doc) {
  const index = state.documents.findIndex((item) => item.id === doc.id);
  if (index === -1) state.documents.unshift(doc);
  else state.documents[index] = doc;
  updateSidebar();
}

function norm(value) {
  return String(value == null ? '' : value).toLowerCase().replace(/ё/g, 'е');
}

function searchableText(doc) {
  const type = getType(doc.typeId);
  return norm([
    doc.number,
    doc.title,
    doc.counterparty,
    doc.city,
    doc.note,
    (doc.tags || []).join(' '),
    type ? type.name : '',
    type ? type.group : '',
    Object.values(doc.fields || {}).join(' ')
  ].join(' '));
}

function groupNames() {
  return [...new Set(state.types.map((type) => type.group).filter(Boolean))];
}

function nextRouteForDoc(doc) {
  return doc ? `#/doc/${doc.id}` : '#/registry';
}

/* ---------------------------------- icons -------------------------------- */

const ICONS = {
  book: '<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/><path d="M8 7h8M8 11h6"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  archive: '<rect x="3" y="4" width="18" height="4" rx="1"/><path d="M5 8v11a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V8"/><path d="M10 12h4"/>',
  layers: '<path d="m12 3 9 5-9 5-9-5 9-5z"/><path d="m3 13 9 5 9-5"/><path d="m3 18 9 5 9-5"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .34 1.87l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.7 1.7 0 0 0-1.87-.34 1.7 1.7 0 0 0-1 1.55V21a2 2 0 1 1-4 0v-.09a1.7 1.7 0 0 0-1.11-1.55 1.7 1.7 0 0 0-1.87.34l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.7 1.7 0 0 0 4.6 15a1.7 1.7 0 0 0-1.55-1H3a2 2 0 1 1 0-4h.09A1.7 1.7 0 0 0 4.6 8.87a1.7 1.7 0 0 0-.34-1.87l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.7 1.7 0 0 0 1.87.34H9a1.7 1.7 0 0 0 1-1.55V3a2 2 0 1 1 4 0v.09a1.7 1.7 0 0 0 1 1.55 1.7 1.7 0 0 0 1.87-.34l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.7 1.7 0 0 0-.34 1.87V9a1.7 1.7 0 0 0 1.55 1H21a2 2 0 1 1 0 4h-.09a1.7 1.7 0 0 0-1.51 1z"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
  file: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/><path d="M8 13h8M8 17h5"/>',
  plusFile: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/><path d="M9 15h6M12 12v6"/>',
  printer: '<path d="M6 9V3h12v6"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="7" rx="1"/>',
  edit: '<path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4z"/>',
  trash: '<path d="M3 6h18"/><path d="M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/><path d="M10 11v6M14 11v6"/>',
  paperclip: '<path d="m21 12.5-9.2 9.2a6 6 0 0 1-8.5-8.5L13 3.5a4 4 0 0 1 5.7 5.7l-9.2 9.2a2 2 0 0 1-2.8-2.8l8.5-8.5"/>',
  x: '<path d="M18 6 6 18M6 6l12 12"/>',
  check: '<path d="m20 6-11 11-5-5"/>',
  alert: '<path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/><path d="M12 9v4M12 17h.01"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/>',
  chevronRight: '<path d="m9 18 6-6-6-6"/>',
  chevronLeft: '<path d="m15 18-6-6 6-6"/>',
  arrowLeft: '<path d="M19 12H5M12 19l-7-7 7-7"/>',
  folder: '<path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/>',
  download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m7 10 5 5 5-5"/><path d="M12 15V3"/>',
  upload: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m7 8 5-5 5 5"/><path d="M12 3v12"/>',
  refresh: '<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/>',
  calculator: '<rect x="4" y="2" width="16" height="20" rx="2"/><path d="M8 6h8"/><path d="M8 10h.01M12 10h.01M16 10h.01M8 14h.01M12 14h.01M16 14h.01M8 18h.01M12 18h.01M16 18h.01"/>',
  eye: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  copy: '<rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>'
};

function icon(name, size = 18) {
  const body = ICONS[name] || ICONS.file;
  return `<svg class="icon" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
}

/* -------------------------------- shell ---------------------------------- */

function renderShell() {
  const app = $('#app');
  app.innerHTML = `
    <aside class="sidebar">
      <div class="brand">
        <div class="brand-mark">РД</div>
        <div class="brand-text">
          <div class="brand-name">Ритуал-Док</div>
          <div class="brand-sub">учёт документов</div>
        </div>
      </div>

      <nav class="nav">
        <div class="nav-label">Оглавление</div>
        <button class="nav-item" data-action="nav" data-route="#/registry" data-nav="registry">
          ${icon('book')}<span>Все документы</span><span class="nav-badge" data-badge="total"></span>
        </button>
        <button class="nav-item" data-action="nav" data-route="#/expiring" data-nav="expiring">
          ${icon('clock')}<span>Истекают</span><span class="nav-badge is-danger" data-badge="expiring"></span>
        </button>
        <button class="nav-item" data-action="nav" data-route="#/archive" data-nav="archive">
          ${icon('archive')}<span>Архив</span><span class="nav-badge" data-badge="archive"></span>
        </button>

        <div class="nav-label">Инструменты</div>
        <button class="nav-item" data-action="nav" data-route="#/calculator" data-nav="calculator">
          ${icon('calculator')}<span>Калькулятор</span>
        </button>

        <div class="nav-label">Настройка</div>
        <button class="nav-item" data-action="nav" data-route="#/templates" data-nav="templates">
          ${icon('layers')}<span>Шаблоны</span>
        </button>
        <button class="nav-item" data-action="nav" data-route="#/settings" data-nav="settings">
          ${icon('settings')}<span>Настройки</span>
        </button>
      </nav>

      <div class="sidebar-spacer"></div>

      <div class="sidebar-tip">
        <div class="tip-icon">${icon('alert', 16)}</div>
        <div>
          <strong>Контроль сроков</strong>
          <span>Документы подсвечиваются красным за ${warnDays()} дн. до окончания.</span>
        </div>
      </div>

      <div class="sidebar-org" id="sidebar-org"></div>
    </aside>

    <div class="workspace">
      <header class="topbar">
        <div class="search-box">
          ${icon('search', 17)}
          <input id="global-search" type="search" autocomplete="off" placeholder="Поиск: номер, название, контрагент…" value="${esc(ui.search)}">
          <kbd>Ctrl K</kbd>
        </div>
        <div class="topbar-spacer"></div>
        <div class="today-label" id="today-label"></div>
        <button class="btn btn-primary" data-action="new-doc">${icon('plus')}<span>Новый документ</span></button>
      </header>
      <main class="view" id="view"></main>
    </div>
  `;

  const today = new Date();
  $('#today-label').textContent = today.toLocaleDateString('ru-RU', {
    day: 'numeric', month: 'long', year: 'numeric'
  });
}

function updateSidebar() {
  const docs = state.documents || [];
  const active = docs.filter((doc) => doc.status === 'active');
  const expiring = active.filter((doc) => doc.endDate && daysLeft(doc) <= warnDays()).length;
  const archived = docs.filter((doc) => doc.status === 'archived').length;
  const total = docs.filter((doc) => doc.status !== 'archived').length;

  const setBadge = (name, value, danger) => {
    const badge = $(`[data-badge="${name}"]`);
    if (!badge) return;
    badge.textContent = value ? String(value) : '';
    badge.classList.toggle('is-visible', Boolean(value));
    if (danger) badge.classList.toggle('is-danger', true);
  };
  setBadge('total', total, false);
  setBadge('expiring', expiring, true);
  setBadge('archive', archived, false);

  const org = $('#sidebar-org');
  if (org) {
    const settings = state.settings || {};
    const cleaned = String(settings.orgName || 'Ритуальные услуги')
      .replace(/[«»"]/g, '')
      .replace(/\s+/g, ' ')
      .trim();
    const words = cleaned.split(' ').filter((word) => !/^(ООО|ОАО|ЗАО|АО|ПАО|ИП|НКО|ФГУП|МУП|ГУП|Компания|Фирма|Предприятие)$/i.test(word));
    const initials = (words[0] || cleaned).slice(0, 2).toUpperCase();
    org.innerHTML = `
      <div class="org-avatar">${esc(initials)}</div>
      <div class="org-info">
        <strong>${esc(settings.orgName || 'Организация')}</strong>
        <span>${esc(settings.orgPhone || settings.city || '')}</span>
      </div>
    `;
  }

  const tip = $('.sidebar-tip span');
  if (tip) tip.textContent = `Документы подсвечиваются красным за ${warnDays()} дн. до окончания.`;
}

/* -------------------------------- routing -------------------------------- */

function parseHash() {
  const raw = location.hash.replace(/^#\/?/, '');
  const parts = raw.split('/').filter(Boolean);
  if (!parts.length) return { name: 'registry' };
  const name = parts[0];
  if (name === 'doc') return { name: 'doc', id: parts[1] || '' };
  if (name === 'edit') return { name: 'edit', id: parts[1] || '' };
  if (name === 'new') return { name: 'new', typeId: parts[1] || '' };
  if (['registry', 'expiring', 'archive', 'calculator', 'templates', 'settings'].includes(name)) return { name };
  return { name: 'registry' };
}

function navigate(path) {
  if (location.hash === path) {
    renderRoute();
    return;
  }
  location.hash = path;
}

function setActiveNav(name) {
  const map = {
    registry: 'registry',
    expiring: 'expiring',
    archive: 'archive',
    calculator: 'calculator',
    templates: 'templates',
    settings: 'settings',
    doc: 'registry',
    edit: 'registry',
    new: 'registry'
  };
  const active = map[name] || 'registry';
  $$('.nav-item').forEach((item) => {
    item.classList.toggle('is-active', item.dataset.nav === active);
  });
}

function renderRoute() {
  const route = parseHash();
  setActiveNav(route.name);
  const view = $('#view');
  if (!view) return;
  window.scrollTo(0, 0);
  view.scrollTop = 0;

  if (route.name === 'doc') {
    renderDocumentPage(view, route.id);
  } else if (route.name === 'edit') {
    renderEditorPage(view, route.id, null);
  } else if (route.name === 'new') {
    renderEditorPage(view, null, route.typeId);
  } else if (route.name === 'templates') {
    renderTemplatesPage(view);
  } else if (route.name === 'calculator') {
    renderChecklistPage(view);
  } else if (route.name === 'settings') {
    renderSettingsPage(view);
  } else if (route.name === 'expiring') {
    renderRegistryPage(view, 'expiring');
  } else if (route.name === 'archive') {
    renderRegistryPage(view, 'archive');
  } else {
    renderRegistryPage(view, 'registry');
  }
}

/* ------------------------------ notifications ---------------------------- */

function toast(message, type = 'info', duration = 3400) {
  const root = $('#toasts');
  if (!root) return;
  const el = document.createElement('div');
  el.className = `toast is-${type}`;
  const iconName = type === 'error' ? 'alert' : type === 'success' ? 'check' : 'info';
  el.innerHTML = `<span class="toast-icon">${icon(iconName, 17)}</span><span class="toast-text">${esc(message)}</span>`;
  root.appendChild(el);
  requestAnimationFrame(() => el.classList.add('is-visible'));
  setTimeout(() => {
    el.classList.remove('is-visible');
    setTimeout(() => el.remove(), 220);
  }, duration);
}

let confirmResolver = null;

function openModal(html, options = {}) {
  const root = $('#modal-root');
  root.innerHTML = `
    <div class="modal-overlay" data-action="overlay-close">
      <div class="modal ${options.wide ? 'modal-wide' : ''} ${options.small ? 'modal-small' : ''}" role="dialog" aria-modal="true" tabindex="-1">
        ${html}
      </div>
    </div>
  `;
  document.body.classList.add('modal-open');
  const modal = $('.modal', root);
  if (modal) setTimeout(() => modal.focus(), 20);
}

function closeModal() {
  const root = $('#modal-root');
  if (!root) return;
  const hadModal = Boolean(root.innerHTML);
  root.innerHTML = '';
  document.body.classList.remove('modal-open');
  if (confirmResolver) {
    const resolve = confirmResolver;
    confirmResolver = null;
    resolve(false);
  }
  if (hadModal) {
    const search = $('#global-search');
    if (search) search.blur();
  }
}

function confirmDialog(options = {}) {
  return new Promise((resolve) => {
    confirmResolver = resolve;
    openModal(`
      <div class="modal-head">
        <div>
          <div class="eyebrow">Подтверждение</div>
          <h2>${esc(options.title || 'Подтвердите действие')}</h2>
        </div>
        <button class="icon-btn" data-action="close-modal" title="Закрыть">${icon('x')}</button>
      </div>
      <div class="modal-body">
        <p class="confirm-text">${esc(options.message || '')}</p>
      </div>
      <div class="modal-foot">
        <button class="btn" data-action="close-modal">${esc(options.cancelLabel || 'Отмена')}</button>
        <button class="btn ${options.danger === false ? 'btn-primary' : 'btn-danger'}" id="confirm-yes">
          ${esc(options.confirmLabel || 'Удалить')}
        </button>
      </div>
    `, { small: true });

    const yes = $('#confirm-yes');
    if (yes) {
      yes.addEventListener('click', () => {
        const resolveFn = confirmResolver;
        confirmResolver = null;
        closeModal();
        if (resolveFn) resolveFn(true);
      });
    }
  });
}

/* ------------------------------- calculator ------------------------------ */

const CALC_UNITS = ['м²', 'п.м.', 'шт', 'ч', 'компл.'];
let calculatorState = { catalog: [], items: [] };
let fastEstimate = { items: [] };
let estimateState = {};

function calculatorCatalogue() {
  const groups = Array.isArray(state.priceCatalog) ? state.priceCatalog : [];
  return groups.flatMap((group) => group.items.map((item) => ({ ...item, group: group.group })));
}

function calcItem(id) {
  return calculatorState.catalog.find((item) => item.id === id) || null;
}

function calcNumber(value) {
  const number = Number(String(value == null ? '' : value).replace(/\s+/g, '').replace(',', '.'));
  return Number.isFinite(number) ? number : 0;
}

function rubKopecks(value) {
  return Math.round(calcNumber(value) * 100);
}

function kopecksRub(value) {
  return Math.round(value) / 100;
}

function fmtQty(value) {
  const number = Number(value);
  if (!Number.isFinite(number)) return '0';
  return number.toLocaleString('ru-RU', { maximumFractionDigits: 2 });
}

function calcTotal() {
  return calculatorState.items.reduce((sum, line) => sum + line.totalKopecks, 0);
}

function calcLineTotal() {
  const qty = calcNumber($('#calc-qty') ? $('#calc-qty').value : 0);
  const priceKopecks = rubKopecks($('#calc-price') ? $('#calc-price').value : 0);
  return Math.round(Math.max(0, qty) * Math.max(0, priceKopecks));
}

function updateCalcLineTotal() {
  const total = calcLineTotal();
  const target = $('#calc-line-total');
  if (target) target.textContent = `${fmtMoney(kopecksRub(total))} ₽`;
}

function selectCalcItem(id) {
  const item = calcItem(id);
  if (!item) return;
  const name = $('#calc-name');
  const unit = $('#calc-unit-select');
  const price = $('#calc-price');
  if (name) name.value = item.name;
  if (unit) {
    const options = [...new Set([...CALC_UNITS, item.unit])];
    unit.innerHTML = options.map((value) => `<option value="${esc(value)}" ${value === item.unit ? 'selected' : ''}>${esc(value)}</option>`).join('');
  }
  if (price) price.value = item.price ? String(item.price) : '';
  updateCalcLineTotal();
}

function renderCalcLines() {
  const root = $('#calc-lines');
  if (!root) return;
  const items = calculatorState.items;
  root.innerHTML = items.length
    ? items.map((line, index) => `
        <div class="calc-line">
          <div class="calc-line-main">
            <div class="calc-line-title">${esc(line.name)}</div>
            <div class="calc-line-meta">${fmtQty(line.qty)} ${esc(line.unit)} × ${fmtMoney(line.price)} ₽</div>
          </div>
          <div class="calc-line-sum">${fmtMoney(kopecksRub(line.totalKopecks))} ₽</div>
          <button type="button" class="icon-btn is-small" data-action="calc-remove" data-index="${index}" title="Убрать позицию">${icon('x', 14)}</button>
        </div>
      `).join('')
    : '<div class="calc-empty">Смета пока пуста — добавьте работу или материал.</div>';

  const total = calcTotal();
  const count = $('#calc-count');
  const totalEl = $('#calc-total');
  const prepayment = $('#calc-prepayment');
  const apply = $('#calc-apply');
  if (count) count.textContent = String(items.length);
  if (totalEl) totalEl.textContent = `${fmtMoney(kopecksRub(total))} ₽`;
  if (prepayment) prepayment.textContent = `${fmtMoney(kopecksRub(Math.round(total / 2)))} ₽`;
  if (apply) apply.disabled = items.length === 0;
}

function addCalcLine() {
  const name = ($('#calc-name') ? $('#calc-name').value : '').trim();
  const unit = $('#calc-unit-select') ? $('#calc-unit-select').value : 'шт';
  const qty = calcNumber($('#calc-qty') ? $('#calc-qty').value : 0);
  const price = calcNumber($('#calc-price') ? $('#calc-price').value : 0);

  if (!name) {
    toast('Укажите название позиции', 'error');
    return;
  }
  if (!(qty > 0)) {
    toast('Количество должно быть больше нуля', 'error');
    return;
  }
  if (!(price > 0)) {
    toast('Укажите цену больше нуля', 'error');
    return;
  }

  calculatorState.items.push({
    id: `calc_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    name,
    unit,
    qty,
    price,
    totalKopecks: Math.round(qty * rubKopecks(price))
  });
  renderCalcLines();
  $('#calc-qty').value = '1';
  updateCalcLineTotal();
}

function applyCalculatorToForm() {
  const form = $('#doc-form');
  if (!form) {
    toast('Откройте редактор договора, чтобы поставить цену', 'error');
    return;
  }
  if (form.dataset.typeId !== 'improvement') {
    toast('Калькулятор доступен для договора благоустройства с рассрочкой', 'error');
    return;
  }
  const workList = form.querySelector('[name="field_workList"]');
  const amountInput = form.querySelector('[name="amount"]');
  if (!workList || !amountInput) {
    toast('В шаблоне нет поля для перечня работ', 'error');
    return;
  }

  const currentKopecks = rubKopecks(amountInput.value);
  const addKopecks = calcTotal();
  const newKopecks = currentKopecks + addKopecks;
  const existing = workList.value.trim();
  const numbered = (existing.match(/^\s*\d+\./gm) || []).length;
  const start = numbered + 1;
  const lines = calculatorState.items.map((line, index) => (
    `${start + index}. ${line.name} — ${fmtQty(line.qty)} ${line.unit} × ${fmtMoney(line.price)} ₽ = ${fmtMoney(kopecksRub(line.totalKopecks))} ₽`
  ));

  workList.value = existing ? `${existing}\n${lines.join('\n')}` : lines.join('\n');
  amountInput.value = String(kopecksRub(newKopecks));
  const prepayment = form.querySelector('[name="field_prepayment"]');
  const remainder = form.querySelector('[name="field_remainder"]');
  if (prepayment) prepayment.value = String(kopecksRub(Math.round(newKopecks / 2)));
  if (remainder) remainder.value = String(kopecksRub(newKopecks - Math.round(newKopecks / 2)));

  calculatorState.items = [];
  closeModal();
  schedulePreview();
  toast(`Позиции добавлены, цена ${fmtMoney(kopecksRub(addKopecks))} ₽ поставлена в договор`, 'success', 4500);
  setTimeout(() => workList.scrollIntoView({ block: 'center', behavior: 'smooth' }), 80);
}

async function applyCalculator() {
  if (!calculatorState.items.length) {
    toast('Смета пуста', 'info');
    return;
  }
  const form = $('#doc-form');
  if (!form) {
    toast('Откройте редактор договора, чтобы поставить цену', 'error');
    return;
  }
  const currentKopecks = rubKopecks(form.querySelector('[name="amount"]') ? form.querySelector('[name="amount"]').value : 0);
  const addKopecks = calcTotal();
  const ok = await confirmDialog({
    title: 'Поставить цену в договор?',
    message: `Будет добавлено позиций: ${calculatorState.items.length} на сумму ${fmtMoney(kopecksRub(addKopecks))} ₽. Сумма договора: ${fmtMoney(kopecksRub(currentKopecks))} → ${fmtMoney(kopecksRub(currentKopecks + addKopecks))} ₽.`,
    confirmLabel: 'Да, поставить',
    cancelLabel: 'Нет',
    danger: false
  });
  if (!ok) {
    toast('Цена не добавлена в договор', 'info');
    return;
  }
  applyCalculatorToForm();
}

function openCalculator() {
  const form = $('#doc-form');
  if (!form) {
    toast('Калькулятор доступен в редакторе договора', 'error');
    return;
  }
  const catalog = calculatorCatalogue();
  if (!catalog.length) {
    toast('Прайс-лист не найден', 'error');
    return;
  }

  calculatorState = { catalog, items: [] };
  const groups = (state.priceCatalog || []).map((group) => `
    <optgroup label="${esc(group.group)}">
      ${group.items.map((item) => `<option value="${esc(item.id)}">${esc(item.name)}</option>`).join('')}
    </optgroup>
  `).join('');
  const units = CALC_UNITS.map((unit) => `<option value="${esc(unit)}">${esc(unit)}</option>`).join('');

  openModal(`
    <div class="modal-head">
      <div>
        <div class="eyebrow">Прайс-лист заказчика</div>
        <h2>Калькулятор стоимости</h2>
      </div>
      <button class="icon-btn" data-action="close-modal" title="Закрыть">${icon('x')}</button>
    </div>
    <div class="modal-body">
      <p class="muted modal-lead">Выберите работу, укажите количество и цену. Стоимость считается за м², п.м., шт или час. Цену можно изменить вручную.</p>
      <div class="calc-builder">
        <label class="field is-full">
          <span>Работа или материал</span>
          <select id="calc-item">${groups}</select>
        </label>
        <label class="field is-full">
          <span>Название в договоре</span>
          <input id="calc-name" placeholder="Например, укладка керамогранита 60×60">
        </label>
        <label class="field">
          <span>Количество</span>
          <input id="calc-qty" type="number" min="0" step="0.01" value="1">
        </label>
        <label class="field">
          <span>Единица</span>
          <select id="calc-unit-select">${units}</select>
        </label>
        <label class="field">
          <span>Цена за единицу, ₽</span>
          <input id="calc-price" inputmode="decimal" placeholder="0">
        </label>
        <div class="field">
          <span>Стоимость позиции</span>
          <div class="calc-line-total" id="calc-line-total">0 ₽</div>
        </div>
      </div>
      <div class="calc-add-row">
        <button type="button" class="btn" data-action="calc-add">${icon('plus', 15)} Добавить в смету</button>
        <span class="hint">Можно добавить несколько позиций</span>
      </div>
      <div class="calc-lines" id="calc-lines"></div>
      <div class="calc-summary">
        <div><span>Позиций</span><b id="calc-count">0</b></div>
        <div><span>Итого</span><b id="calc-total">0 ₽</b></div>
        <div><span>Аванс 50%</span><b id="calc-prepayment">0 ₽</b></div>
      </div>
    </div>
    <div class="modal-foot">
      <button class="btn" data-action="close-modal">Отмена</button>
      <span class="flex-spacer"></span>
      <button class="btn btn-primary" id="calc-apply" data-action="calc-apply" disabled>Поставить цену в договор</button>
    </div>
  `, { wide: true });

  $('#calc-item').addEventListener('change', (event) => selectCalcItem(event.target.value));
  $('#calc-qty').addEventListener('input', updateCalcLineTotal);
  $('#calc-price').addEventListener('input', updateCalcLineTotal);
  selectCalcItem(catalog[0].id);
  renderCalcLines();
}

/* ----------------------------- price calculator --------------------------- */

function priceStatus(text) {
  const el = $('#price-status');
  if (el) el.textContent = text;
}

function resolveFastLines() {
  const catalog = calculatorCatalogue();
  return fastEstimate.items.map((line) => {
    const item = catalog.find((entry) => entry.id === line.itemId);
    if (!item) return null;
    const price = item.price;
    return {
      ...line,
      name: item.name,
      unit: item.unit,
      price,
      totalKopecks: Math.round(line.qty * rubKopecks(price))
    };
  }).filter(Boolean);
}

function fastTotals() {
  const lines = resolveFastLines();
  return {
    lines,
    totalKopecks: lines.reduce((sum, line) => sum + line.totalKopecks, 0)
  };
}

function updateFastItemDisplay() {
  const item = calculatorCatalogue().find((entry) => entry.id === fastEstimate.selectedId);
  const unit = $('#fast-unit');
  const price = $('#fast-price');
  if (!item) {
    if (unit) unit.textContent = '—';
    if (price) price.textContent = '—';
    return;
  }
  if (unit) unit.textContent = item.unit;
  if (price) price.textContent = `${fmtMoney(item.price)} ₽`;
}

function renderFastLines() {
  const root = $('#fast-lines');
  if (!root) return;
  const { lines, totalKopecks } = fastTotals();
  root.innerHTML = lines.length
    ? lines.map((line, index) => `
        <div class="calc-line">
          <div class="calc-line-main">
            <div class="calc-line-title">${esc(line.name)}</div>
            <div class="calc-line-meta">${fmtQty(line.qty)} ${esc(line.unit)} × ${fmtMoney(line.price)} ₽</div>
          </div>
          <div class="calc-line-sum">${fmtMoney(kopecksRub(line.totalKopecks))} ₽</div>
          <button type="button" class="icon-btn is-small" data-action="fast-remove" data-index="${index}" title="Убрать позицию">${icon('x', 14)}</button>
        </div>
      `).join('')
    : '<div class="calc-empty">Смета пуста. Выберите работу и добавьте количество.</div>';
  const count = $('#fast-count');
  const count2 = $('#fast-count-2');
  const total = $('#fast-total');
  const prepayment = $('#fast-prepayment');
  const create = $('#fast-create');
  if (count) count.textContent = String(lines.length);
  if (count2) count2.textContent = String(lines.length);
  if (total) total.textContent = `${fmtMoney(kopecksRub(totalKopecks))} ₽`;
  if (prepayment) prepayment.textContent = `${fmtMoney(kopecksRub(Math.round(totalKopecks / 2)))} ₽`;
  if (create) create.disabled = lines.length === 0;
}

function renderCalculatorPage(view) {
  const catalog = Array.isArray(state.priceCatalog) ? state.priceCatalog : [];
  let rowNumber = 0;
  const rows = catalog.map((group) => {
    const groupRows = group.items.map((item) => {
      rowNumber += 1;
      return `
        <tr>
          <td class="price-num">${rowNumber}</td>
          <td class="price-name">${esc(item.name)}</td>
          <td>
            <select class="price-unit" data-price-id="${esc(item.id)}" data-price-field="unit">
              ${CALC_UNITS.map((unit) => `<option value="${esc(unit)}" ${unit === item.unit ? 'selected' : ''}>${esc(unit)}</option>`).join('')}
            </select>
          </td>
          <td>
            <div class="price-input-wrap">
              <input class="price-input" data-price-id="${esc(item.id)}" data-price-field="price" inputmode="decimal" value="${esc(item.price)}">
              <span>₽</span>
            </div>
          </td>
        </tr>
      `;
    }).join('');
    return `<tr class="price-group-row"><td colspan="4">${esc(group.group)}</td></tr>${groupRows}`;
  }).join('');

  const options = catalog.map((group) => `
    <optgroup label="${esc(group.group)}">
      ${group.items.map((item) => `<option value="${esc(item.id)}">${esc(item.name)}</option>`).join('')}
    </optgroup>
  `).join('');

  view.innerHTML = `
    <div class="page-head">
      <div>
        <div class="eyebrow">Инструменты</div>
        <h1>Калькулятор и прайс-лист</h1>
        <p class="page-sub">Цены из договора благоустройства. Меняйте цену или единицу измерения — все расчёты и новые сметы сразу используют новые значения.</p>
      </div>
      <div class="page-actions">
        <span class="price-status" id="price-status">Изменения сохраняются автоматически</span>
      </div>
    </div>

    <div class="calc-page-grid">
      <section class="price-panel">
        <div class="price-panel-head">
          <h2>Прайс-лист <span class="count-chip">${rowNumber}</span></h2>
          <span class="hint">Цена в рублях. Единица используется в расчёте.</span>
        </div>
        <div class="price-table-wrap">
          <table class="price-table">
            <thead>
              <tr><th>№</th><th>Работа / материал</th><th>Единица</th><th>Цена</th></tr>
            </thead>
            <tbody>${rows}</tbody>
          </table>
        </div>
      </section>

      <aside class="estimate-panel">
        <div class="side-card-head"><h2>Смета</h2><span class="count-chip" id="fast-count">0</span></div>
        <label class="field">
          <span>Работа или материал</span>
          <select id="fast-item">${options}</select>
        </label>
        <div class="fast-item-meta">
          <span>Цена: <b id="fast-price">—</b></span>
          <span>Единица: <b id="fast-unit">—</b></span>
        </div>
        <label class="field">
          <span>Количество</span>
          <input id="fast-qty" type="number" min="0" step="0.01" value="1">
        </label>
        <button type="button" class="btn btn-block" data-action="fast-add">${icon('plus', 15)} Добавить в смету</button>

        <div class="calc-lines fast-lines" id="fast-lines"></div>
        <div class="calc-summary">
          <div><span>Позиций</span><b id="fast-count-2">0</b></div>
          <div><span>Итого</span><b id="fast-total">0 ₽</b></div>
          <div><span>Аванс 50%</span><b id="fast-prepayment">0 ₽</b></div>
        </div>
        <div class="fast-actions">
          <button type="button" class="btn btn-primary btn-block" id="fast-create" data-action="fast-create" disabled>Создать договор с этой сметой</button>
          <button type="button" class="btn btn-ghost btn-block" data-action="fast-clear">Очистить смету</button>
        </div>
      </aside>
    </div>
  `;

  const select = $('#fast-item');
  if (select) {
    const flat = calculatorCatalogue();
    if (!flat.some((item) => item.id === fastEstimate.selectedId)) {
      fastEstimate.selectedId = flat.length ? flat[0].id : '';
    }
    select.value = fastEstimate.selectedId;
    select.addEventListener('change', (event) => {
      fastEstimate.selectedId = event.target.value;
      updateFastItemDisplay();
    });
  }
  updateFastItemDisplay();
  renderFastLines();
  document.title = 'Калькулятор и прайс-лист — Ритуал-Док';
}

function estimateLine(item) {
  const qty = Math.max(0, Number(estimateState[item.id]) || 0);
  const baseKopecks = Math.round(qty * rubKopecks(item.price));
  const markupKopecks = item.markup ? Math.round(baseKopecks * markupPercent() / 100) : 0;
  const totalKopecks = baseKopecks + markupKopecks;
  return {
    item,
    qty,
    baseKopecks,
    markupKopecks,
    totalKopecks,
    finalUnit: qty > 0 ? kopecksRub(totalKopecks) / qty : 0
  };
}

function estimateTotals() {
  const items = calculatorCatalogue();
  const lines = [];
  for (const [id, qty] of Object.entries(estimateState)) {
    const item = items.find((entry) => entry.id === id);
    if (!item || !(Number(qty) > 0)) continue;
    lines.push(estimateLine(item));
  }
  return {
    lines,
    count: lines.length,
    baseKopecks: lines.reduce((sum, line) => sum + line.baseKopecks, 0),
    markupKopecks: lines.reduce((sum, line) => sum + line.markupKopecks, 0),
    totalKopecks: lines.reduce((sum, line) => sum + line.totalKopecks, 0)
  };
}

function refreshEstimate() {
  const totals = estimateTotals();
  document.querySelectorAll('.estimate-row').forEach((row) => {
    const item = calculatorCatalogue().find((entry) => entry.id === row.dataset.itemId);
    if (!item) return;
    const line = estimateLine(item);
    row.classList.toggle('is-selected', Boolean(estimateState[item.id]));
    const sum = row.querySelector('.estimate-line-sum');
    if (sum) sum.textContent = `${fmtMoney(kopecksRub(line.totalKopecks))} ₽`;
  });
  const set = (id, value) => {
    const el = $(id);
    if (el) el.textContent = value;
  };
  set('#estimate-count', String(totals.count));
  set('#estimate-base', `${fmtMoney(kopecksRub(totals.baseKopecks))} ₽`);
  set('#estimate-markup', `${fmtMoney(kopecksRub(totals.markupKopecks))} ₽`);
  set('#estimate-total', `${fmtMoney(kopecksRub(totals.totalKopecks))} ₽`);
  set('#estimate-prepayment', `${fmtMoney(kopecksRub(Math.round(totals.totalKopecks / 2)))} ₽`);
  const create = $('#estimate-create');
  if (create) create.disabled = totals.count === 0;
}

function renderChecklistPage(view) {
  const catalog = Array.isArray(state.priceCatalog) ? state.priceCatalog : [];
  let rowNumber = 0;
  const rows = catalog.map((group) => {
    const groupRows = group.items.map((item) => {
      rowNumber += 1;
      const line = estimateLine(item);
      const selected = Boolean(estimateState[item.id]);
      const specs = item.specs
        ? `<div class="checklist-specs">${esc(item.specs)}</div>`
        : '';
      return `
        <tr class="estimate-row ${selected ? 'is-selected' : ''}" data-item-id="${esc(item.id)}">
          <td class="checklist-check">
            <label class="check">
              <input type="checkbox" data-estimate-toggle data-id="${esc(item.id)}" ${selected ? 'checked' : ''}>
            </label>
          </td>
          <td>
            <input class="estimate-name" data-price-id="${esc(item.id)}" data-price-field="name" value="${esc(item.name)}">
            ${specs}
          </td>
          <td>
            <select class="estimate-unit" data-price-id="${esc(item.id)}" data-price-field="unit">
              ${CALC_UNITS.map((unit) => `<option value="${esc(unit)}" ${unit === item.unit ? 'selected' : ''}>${esc(unit)}</option>`).join('')}
            </select>
          </td>
          <td>
            <div class="price-input-wrap">
              <input class="price-input" data-price-id="${esc(item.id)}" data-price-field="price" inputmode="decimal" value="${esc(item.price)}">
              <span>₽</span>
            </div>
          </td>
          <td>
            <input class="estimate-qty" data-estimate-qty data-id="${esc(item.id)}" type="number" min="0" step="0.01" value="${selected ? esc(estimateState[item.id]) : ''}" placeholder="—" ${selected ? '' : 'disabled'}>
          </td>
          <td class="estimate-line-sum">${fmtMoney(kopecksRub(line.totalKopecks))} ₽</td>
        </tr>
      `;
    }).join('');
    return `<tr class="price-group-row"><td colspan="6">${esc(group.group)}</td></tr>${groupRows}`;
  }).join('');

  view.innerHTML = `
    <div class="page-head">
      <div>
        <div class="eyebrow">Инструменты</div>
        <h1>Калькулятор и прайс-лист</h1>
        <p class="page-sub">Отметьте нужные позиции галочками и укажите количество. Цена редактируется прямо в строке; наценка на модели — ${markupPercent()}%.</p>
      </div>
      <div class="page-actions">
        <span class="price-status" id="price-status">Изменения цен сохраняются автоматически</span>
      </div>
    </div>

    <section class="checklist-card">
      <div class="checklist-head">
        <div>
          <h2>Смета</h2>
          <span class="hint">Можно выбрать несколько позиций — как в чек-листе</span>
        </div>
        <span class="count-chip">${rowNumber} позиций</span>
      </div>
      <div class="checklist-wrap">
        <table class="checklist-table">
          <thead>
            <tr>
              <th class="checklist-check"></th>
              <th>Работа / модель</th>
              <th>Ед.</th>
              <th>Цена, ₽</th>
              <th>Кол-во</th>
              <th>Сумма</th>
            </tr>
          </thead>
          <tbody>${rows}</tbody>
        </table>
      </div>
      <div class="checklist-footer">
        <div class="estimate-totals">
          <div><span>Выбрано</span><b id="estimate-count">0</b></div>
          <div><span>Без наценки</span><b id="estimate-base">0 ₽</b></div>
          <div><span>Наценка ${markupPercent()}%</span><b id="estimate-markup">0 ₽</b></div>
          <div><span>Итого</span><b id="estimate-total">0 ₽</b></div>
          <div><span>Аванс 50%</span><b id="estimate-prepayment">0 ₽</b></div>
        </div>
        <div class="checklist-actions">
          <button type="button" class="btn" data-action="estimate-edit">Редактировать</button>
          <button type="button" class="btn" data-action="estimate-print">${icon('printer', 15)} Печать сметы</button>
          <button type="button" class="btn btn-primary" id="estimate-create" data-action="estimate-create" disabled>Создать договор</button>
          <button type="button" class="btn btn-ghost" data-action="estimate-clear">Очистить</button>
        </div>
      </div>
    </section>
  `;

  document.title = 'Калькулятор и прайс-лист — Ритуал-Док';
  refreshEstimate();
}

function createEstimateContract() {
  const totals = estimateTotals();
  if (!totals.lines.length) {
    toast('Отметьте хотя бы одну позицию', 'info');
    return;
  }
  const noPrice = totals.lines.filter((line) => !(line.item.price > 0));
  if (noPrice.length) {
    toast(`Укажите цену: ${noPrice.map((line) => line.item.name).join(', ')}`, 'error', 5000);
    return;
  }
  const draft = {
    items: totals.lines.map((line) => ({
      name: line.item.name,
      unit: line.item.unit,
      qty: line.qty,
      price: line.qty > 0 ? kopecksRub(line.totalKopecks) / line.qty : 0,
      totalKopecks: line.totalKopecks
    })),
    totalKopecks: totals.totalKopecks
  };
  ui.draftEstimate = draft;
  estimateState = {};
  navigate('#/new/improvement');
}

function focusEstimateEdit() {
  const target = document.querySelector('.estimate-row.is-selected .estimate-name');
  if (!target) {
    toast('Сначала отметьте позиции галочками', 'info');
    return;
  }
  target.scrollIntoView({ block: 'center', behavior: 'smooth' });
  target.focus();
  toast('Название, единица, цена и количество редактируются прямо в строке', 'info', 3500);
}

function estimatePrintHtml(number, date, customer, object) {
  const { lines, totalKopecks } = estimateTotals();
  const advance = Math.round(totalKopecks / 2);
  const rows = lines.map((line, index) => `
    <tr>
      <td class="num">${index + 1}</td>
      <td>${esc(line.item.name)}</td>
      <td class="center">${esc(line.item.unit)}</td>
      <td class="num">${fmtQty(line.qty)}</td>
      <td class="num">${fmtMoney(line.finalUnit)}</td>
      <td class="num">${fmtMoney(kopecksRub(line.totalKopecks))}</td>
    </tr>
  `).join('');
  return `<!doctype html>
<html lang="ru"><head><meta charset="utf-8"><title>Смета ${esc(number)}</title>
<style>
  @page { size: A4; margin: 15mm 12mm 16mm; }
  * { box-sizing: border-box; }
  body { font-family: "Times New Roman", serif; font-size: 11pt; color: #111; margin: 0; }
  .top { text-align: center; border-bottom: 1.5px solid #333; padding-bottom: 8px; margin-bottom: 14px; }
  .org { font-size: 14pt; font-weight: bold; }
  .org-line { font-size: 9.5pt; color: #444; margin-top: 3px; }
  h1 { font-size: 17pt; margin: 12px 0 2px; text-align: center; text-transform: uppercase; }
  .sub { text-align: center; font-size: 9.5pt; color: #555; margin-bottom: 12px; }
  .meta { display: grid; grid-template-columns: 1fr 1fr; gap: 4px 24px; font-size: 10.5pt; margin-bottom: 10px; }
  .meta div { border-bottom: 1px dotted #999; padding: 2px 0; }
  table { width: 100%; border-collapse: collapse; margin-top: 6px; }
  th { background: #e8eef2; font-size: 9.5pt; padding: 6px 5px; border: 1px solid #444; }
  td { font-size: 10pt; padding: 5px; border: 1px solid #777; vertical-align: top; }
  .num { text-align: right; white-space: nowrap; }
  .center { text-align: center; }
  .total { margin-left: auto; width: 58%; margin-top: 10px; }
  .total td { border: 0; padding: 3px 5px; font-size: 10.5pt; }
  .total .label { text-align: right; color: #333; }
  .total .sum { text-align: right; font-weight: bold; width: 36%; white-space: nowrap; }
  .total .grand td { border-top: 1.5px solid #333; font-size: 12pt; padding-top: 7px; }
  .note { margin-top: 10px; font-size: 9pt; color: #555; }
  .sign { display: flex; justify-content: space-between; gap: 40px; margin-top: 26px; font-size: 10pt; }
  .sign div { width: 48%; }
  .line { border-bottom: 1px solid #333; height: 24px; margin-top: 4px; }
  .small { font-size: 9pt; color: #555; margin-top: 2px; }
</style></head><body>
  <div class="top">
    <div class="org">${esc(state.settings.orgName || 'ИП Булатова Д.С.')}</div>
    <div class="org-line">${esc(state.settings.orgAddress || '')}${state.settings.orgInn ? ` · ИНН ${esc(state.settings.orgInn)}` : ''}${state.settings.orgPhone ? ` · тел. ${esc(state.settings.orgPhone)}` : ''}</div>
  </div>
  <h1>Смета № ${esc(number)}</h1>
  <div class="sub">от ${esc(date)}${state.settings.city ? ` · г. ${esc(state.settings.city)}` : ''}</div>
  <div class="meta">
    <div><b>Заказчик:</b> ${esc(customer || '—')}</div>
    <div><b>Объект:</b> ${esc(object || '—')}</div>
  </div>
  <table>
    <thead><tr><th style="width:34px">№</th><th>Наименование работы / модели</th><th style="width:62px">Ед.</th><th style="width:62px">Кол-во</th><th style="width:92px">Цена, ₽</th><th style="width:102px">Сумма, ₽</th></tr></thead>
    <tbody>${rows || '<tr><td colspan="6" class="center">Смета пуста</td></tr>'}</tbody>
  </table>
  <table class="total">
    <tr><td class="label">Итого:</td><td class="sum">${fmtMoney(kopecksRub(totalKopecks))} ₽</td></tr>
    <tr><td class="label">Аванс 50%:</td><td class="sum">${fmtMoney(kopecksRub(advance))} ₽</td></tr>
    <tr><td class="label">Доплата:</td><td class="sum">${fmtMoney(kopecksRub(totalKopecks - advance))} ₽</td></tr>
    <tr class="grand"><td class="label">Всего к оплате:</td><td class="sum">${fmtMoney(kopecksRub(totalKopecks))} ₽</td></tr>
  </table>
  <div class="sign">
    <div><b>Исполнитель</b><div class="line"></div><div class="small">подпись / расшифровка</div></div>
    <div><b>Заказчик</b><div class="line"></div><div class="small">подпись / расшифровка</div></div>
  </div>
</body></html>`;
}

function openEstimatePrint() {
  const totals = estimateTotals();
  if (!totals.lines.length) {
    toast('Отметьте хотя бы одну позицию', 'info');
    return;
  }
  const year = new Date().getFullYear();
  const number = `СМ-${year}-0001`;
  const date = todayISO();
  const city = state.settings.city || '';
  openModal(`
    <div class="modal-head">
      <div><div class="eyebrow">Печать</div><h2>Смета на бумаге</h2></div>
      <button class="icon-btn" data-action="close-modal" title="Закрыть">${icon('x')}</button>
    </div>
    <div class="modal-body">
      <p class="muted modal-lead">Будет сформирован PDF формата A4. Его можно открыть и отправить на принтер.</p>
      <div class="form-grid">
        <label class="field"><span>Номер сметы</span><input id="est-number" value="${esc(number)}"></label>
        <label class="field"><span>Дата</span><input id="est-date" type="date" value="${esc(date)}"></label>
        <label class="field is-full"><span>Заказчик</span><input id="est-customer" placeholder="ФИО заказчика"></label>
        <label class="field is-full"><span>Объект / место захоронения</span><input id="est-object" placeholder="Кладбище, участок, могила"></label>
      </div>
      <div class="calc-summary">
        <div><span>Позиций</span><b>${totals.count}</b></div>
        <div><span>Итого</span><b>${fmtMoney(kopecksRub(totals.totalKopecks))} ₽</b></div>
        <div><span>Аванс 50%</span><b>${fmtMoney(kopecksRub(Math.round(totals.totalKopecks / 2)))} ₽</b></div>
      </div>
    </div>
    <div class="modal-foot">
      <button class="btn" data-action="close-modal">Отмена</button>
      <span class="flex-spacer"></span>
      <button class="btn btn-primary" data-action="estimate-print-submit">${icon('printer', 15)} Сформировать PDF</button>
    </div>
  `, { wide: false });
}

async function submitEstimatePrint() {
  const number = ($('#est-number') ? $('#est-number').value : '').trim();
  const date = ($('#est-date') ? $('#est-date').value : '').trim();
  const customer = ($('#est-customer') ? $('#est-customer').value : '').trim();
  const object = ($('#est-object') ? $('#est-object').value : '').trim();
  if (!number) {
    toast('Укажите номер сметы', 'error');
    return;
  }
  const html = estimatePrintHtml(number, date, customer, object);
  try {
    const result = await api.printEstimate({ html, number });
    closeModal();
    toast(`Смета сохранена: ${result.pdfPath}`, 'success', 6000);
  } catch (error) {
    toast(error.message || 'Не удалось сформировать смету', 'error', 6000);
  }
}

let modalEstimate = {};

function modalLine(item) {
  const qty = Math.max(0, Number(modalEstimate[item.id]) || 0);
  const baseKopecks = Math.round(qty * rubKopecks(item.price));
  const markupKopecks = item.markup ? Math.round(baseKopecks * markupPercent() / 100) : 0;
  const totalKopecks = baseKopecks + markupKopecks;
  return { item, qty, baseKopecks, markupKopecks, totalKopecks, finalUnit: qty > 0 ? kopecksRub(totalKopecks) / qty : 0 };
}

function modalTotals() {
  const lines = [];
  for (const [id, qty] of Object.entries(modalEstimate)) {
    const item = calculatorCatalogue().find((entry) => entry.id === id);
    if (!item || !(Number(qty) > 0)) continue;
    lines.push(modalLine(item));
  }
  return {
    lines,
    baseKopecks: lines.reduce((sum, line) => sum + line.baseKopecks, 0),
    markupKopecks: lines.reduce((sum, line) => sum + line.markupKopecks, 0),
    totalKopecks: lines.reduce((sum, line) => sum + line.totalKopecks, 0)
  };
}

function modalRefresh() {
  const totals = modalTotals();
  document.querySelectorAll('.modal-estimate-row').forEach((row) => {
    const item = calculatorCatalogue().find((entry) => entry.id === row.dataset.itemId);
    if (!item) return;
    const line = modalLine(item);
    row.classList.toggle('is-selected', Boolean(modalEstimate[item.id]));
    const sum = row.querySelector('.modal-line-sum');
    if (sum) sum.textContent = `${fmtMoney(kopecksRub(line.totalKopecks))} ₽`;
  });
  const set = (id, value) => {
    const el = $(id);
    if (el) el.textContent = value;
  };
  set('#modal-count', String(totals.lines.length));
  set('#modal-base', `${fmtMoney(kopecksRub(totals.baseKopecks))} ₽`);
  set('#modal-markup', `${fmtMoney(kopecksRub(totals.markupKopecks))} ₽`);
  set('#modal-total', `${fmtMoney(kopecksRub(totals.totalKopecks))} ₽`);
  const apply = $('#modal-apply');
  if (apply) apply.disabled = totals.lines.length === 0;
}

function openChecklistCalculator() {
  const form = $('#doc-form');
  if (!form) {
    toast('Калькулятор доступен в редакторе договора', 'error');
    return;
  }
  const catalog = calculatorCatalogue();
  if (!catalog.length) {
    toast('Прайс-лист не найден', 'error');
    return;
  }

  calculatorState = { catalog, items: [] };
  modalEstimate = {};
  let rowNumber = 0;
  const rows = (state.priceCatalog || []).map((group) => {
    const groupRows = group.items.map((item) => {
      rowNumber += 1;
      const line = modalLine(item);
      return `
        <tr class="modal-estimate-row" data-item-id="${esc(item.id)}">
          <td class="checklist-check"><label class="check"><input type="checkbox" data-modal-toggle data-id="${esc(item.id)}"></label></td>
          <td>
            <div class="checklist-name">${esc(item.name)}</div>
            ${item.specs ? `<div class="checklist-specs">${esc(item.specs)}</div>` : ''}
          </td>
          <td class="checklist-unit">${esc(item.unit)}</td>
          <td class="modal-price">${fmtMoney(item.price)} ₽</td>
          <td><input class="estimate-qty" data-modal-qty data-id="${esc(item.id)}" type="number" min="0" step="0.01" value="" placeholder="—" disabled></td>
          <td class="estimate-line-sum modal-line-sum">${fmtMoney(kopecksRub(line.totalKopecks))} ₽</td>
        </tr>
      `;
    }).join('');
    return `<tr class="price-group-row"><td colspan="6">${esc(group.group)}</td></tr>${groupRows}`;
  }).join('');

  openModal(`
    <div class="modal-head">
      <div>
        <div class="eyebrow">Прайс-лист заказчика</div>
        <h2>Калькулятор стоимости</h2>
      </div>
      <button class="icon-btn" data-action="close-modal" title="Закрыть">${icon('x')}</button>
    </div>
    <div class="modal-body">
      <p class="muted modal-lead">Отметьте нужные позиции галочками и укажите количество. Наценка ${markupPercent()}% на модели уже учтена в итоговой сумме.</p>
      <div class="checklist-wrap modal-checklist-wrap">
        <table class="checklist-table modal-checklist-table">
          <thead><tr><th class="checklist-check"></th><th>Работа / модель</th><th>Ед.</th><th>Цена</th><th>Кол-во</th><th>Сумма</th></tr></thead>
          <tbody>${rows}</tbody>
        </table>
      </div>
      <div class="estimate-totals modal-totals">
        <div><span>Выбрано</span><b id="modal-count">0</b></div>
        <div><span>Без наценки</span><b id="modal-base">0 ₽</b></div>
        <div><span>Наценка ${markupPercent()}%</span><b id="modal-markup">0 ₽</b></div>
        <div><span>Итого</span><b id="modal-total">0 ₽</b></div>
      </div>
    </div>
    <div class="modal-foot">
      <button class="btn" data-action="close-modal">Отмена</button>
      <span class="flex-spacer"></span>
      <button class="btn btn-primary" id="modal-apply" data-action="modal-apply" disabled>Поставить цену в договор</button>
    </div>
  `, { wide: true });

  modalRefresh();
}

async function applyModalEstimate() {
  const totals = modalTotals();
  if (!totals.lines.length) {
    toast('Отметьте хотя бы одну позицию', 'info');
    return;
  }
  const noPrice = totals.lines.filter((line) => !(line.item.price > 0));
  if (noPrice.length) {
    toast(`Укажите цену: ${noPrice.map((line) => line.item.name).join(', ')}`, 'error', 5000);
    return;
  }
  calculatorState.items = totals.lines.map((line) => ({
    name: line.item.name,
    unit: line.item.unit,
    qty: line.qty,
    price: line.qty > 0 ? kopecksRub(line.totalKopecks) / line.qty : 0,
    totalKopecks: line.totalKopecks
  }));
  await applyCalculator();
}

async function savePriceField(id, field, value) {
  try {
    const result = await api.savePrice(id, { [field]: value });
    state.priceCatalog = result.catalog;
    priceStatus(`Сохранено в ${new Date().toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })}`);
    const input = document.querySelector(`[data-price-id="${id}"][data-price-field="${field}"]`);
    if (input && field === 'price') input.value = String(result.item.price);
    refreshEstimate();
    toast('Цена обновлена — новые расчёты используют новое значение', 'success', 2600);
  } catch (error) {
    toast(error.message || 'Не удалось сохранить цену', 'error', 5000);
    renderRoute();
  }
}

function addFastLine() {
  const item = calculatorCatalogue().find((entry) => entry.id === fastEstimate.selectedId);
  const qty = calcNumber($('#fast-qty') ? $('#fast-qty').value : 0);
  if (!item) {
    toast('Выберите позицию', 'error');
    return;
  }
  if (!(qty > 0)) {
    toast('Количество должно быть больше нуля', 'error');
    return;
  }
  if (!(item.price > 0)) {
    toast('Сначала укажите цену этой позиции в прайс-листе', 'error');
    return;
  }
  fastEstimate.items.push({
    itemId: item.id,
    qty
  });
  renderFastLines();
  const qtyInput = $('#fast-qty');
  if (qtyInput) qtyInput.value = '1';
}

function createContractFromEstimate() {
  const { lines, totalKopecks } = fastTotals();
  if (!lines.length) {
    toast('Смета пуста', 'info');
    return;
  }
  ui.draftEstimate = {
    items: lines.map((line) => ({ ...line })),
    totalKopecks
  };
  fastEstimate = { items: [], selectedId: fastEstimate.selectedId };
  navigate('#/new/improvement');
}

/* ------------------------------- документы ------------------------------- */

function showTypePicker() {
  const types = state.types.map((type) => {
    const count = state.documents.filter((doc) => doc.typeId === type.id).length;
    return `
      <button class="type-option" data-action="pick-type" data-type-id="${esc(type.id)}">
        <span class="type-prefix">${esc(type.prefix)}</span>
        <span class="type-info">
          <span class="type-name">${esc(type.name)}</span>
          <span class="type-desc">${esc(type.description || type.group || '')}</span>
        </span>
        <span class="type-side">
          <span class="type-count">${count} док.</span>
          ${icon('chevronRight', 16)}
        </span>
      </button>
    `;
  }).join('');

  openModal(`
    <div class="modal-head">
      <div>
        <div class="eyebrow">Новый документ</div>
        <h2>Выберите шаблон</h2>
      </div>
      <button class="icon-btn" data-action="close-modal" title="Закрыть">${icon('x')}</button>
    </div>
    <div class="modal-body">
      <p class="muted modal-lead">Номер документа присвоится автоматически. Неизменяемый текст шаблона подставится сам — заполните только важные поля.</p>
      <div class="type-list">${types || '<p class="muted">Шаблоны не найдены.</p>'}</div>
    </div>
    <div class="modal-foot">
      <button class="btn btn-ghost" data-action="nav" data-route="#/templates">${icon('layers')} Настроить шаблоны</button>
      <span class="flex-spacer"></span>
      <button class="btn" data-action="close-modal">Отмена</button>
    </div>
  `, { wide: true });
}

/* ------------------------------- registry -------------------------------- */

function sortDocs(docs) {
  const sorted = [...docs];
  if (ui.sort === 'updated') {
    return sorted.sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)));
  }
  if (ui.sort === 'number') {
    return sorted.sort((a, b) => String(a.number).localeCompare(String(b.number), 'ru', { numeric: true }));
  }
  if (ui.sort === 'amount') {
    return sorted.sort((a, b) => (Number(b.amount) || 0) - (Number(a.amount) || 0));
  }
  const rank = (doc) => (doc.status === 'active' ? 0 : 1);
  return sorted.sort((a, b) => {
    if (rank(a) !== rank(b)) return rank(a) - rank(b);
    if (rank(a) === 0) {
      const aEnd = a.endDate || '9999-12-31';
      const bEnd = b.endDate || '9999-12-31';
      if (aEnd !== bEnd) return aEnd.localeCompare(bEnd);
    }
    return String(b.updatedAt).localeCompare(String(a.updatedAt));
  });
}

function filterDocs(mode) {
  let docs = state.documents.slice();
  if (mode === 'archive') {
    docs = docs.filter((doc) => doc.status === 'archived');
  } else if (mode === 'expiring') {
    docs = docs.filter((doc) => doc.status === 'active' && doc.endDate && daysLeft(doc) <= warnDays());
  } else {
    docs = docs.filter((doc) => doc.status !== 'archived');
  }

  if (ui.group !== 'all') {
    docs = docs.filter((doc) => {
      const type = getType(doc.typeId);
      return type && type.group === ui.group;
    });
  }

  if (mode === 'registry' && ui.status !== 'all') {
    docs = docs.filter((doc) => doc.status === ui.status);
  }

  const query = norm(ui.search.trim());
  if (query) {
    const words = query.split(/\s+/).filter(Boolean);
    docs = docs.filter((doc) => {
      const haystack = searchableText(doc);
      return words.every((word) => haystack.includes(word));
    });
  }

  return sortDocs(docs);
}

function groupChips(mode) {
  const chips = [`<button class="chip ${ui.group === 'all' ? 'is-active' : ''}" data-action="set-group" data-group="all">Все</button>`];
  for (const group of groupNames()) {
    const count = state.documents.filter((doc) => {
      if (mode === 'archive' && doc.status !== 'archived') return false;
      if (mode === 'expiring' && doc.status !== 'active') return false;
      if (mode !== 'archive' && doc.status === 'archived') return false;
      const type = getType(doc.typeId);
      return type && type.group === group;
    }).length;
    chips.push(`<button class="chip ${ui.group === group ? 'is-active' : ''}" data-action="set-group" data-group="${esc(group)}">${esc(group)} <span>${count}</span></button>`);
  }
  return chips.join('');
}

function statCard(kind, label, value, note, iconName, action) {
  return `
    <button class="stat-card is-${kind}" data-action="set-stat" data-stat="${kind}" data-target="${action}">
      <span class="stat-icon">${icon(iconName, 20)}</span>
      <span class="stat-info">
        <span class="stat-label">${label}</span>
        <span class="stat-value">${value}</span>
        <span class="stat-note">${note}</span>
      </span>
    </button>
  `;
}

function termCell(doc) {
  if (!doc.endDate) return '<span class="muted">—</span>';
  const exp = expiryState(doc);
  if (exp.level === 'expired' || exp.level === 'warning') {
    return `
      <div class="term">
        <span class="term-date is-danger">${fmtDate(doc.endDate)}</span>
        <span class="term-pill is-danger">${esc(exp.text)}</span>
      </div>
    `;
  }
  return `<div class="term"><span class="term-date">${fmtDate(doc.endDate)}</span></div>`;
}

function registryRow(doc) {
  const type = getType(doc.typeId);
  const exp = expiryState(doc);
  const rowClass = exp.level === 'expired'
    ? 'row-expired'
    : exp.level === 'warning'
      ? 'row-warning'
      : '';
  const tags = (doc.tags || []).slice(0, 2)
    .map((tag) => `<span class="mini-tag">${esc(tag)}</span>`)
    .join('');
  const printed = Boolean(doc.lastPrintedAt);
  return `
    <tr class="doc-row ${rowClass}" data-action="open-doc" data-id="${esc(doc.id)}">
      <td class="cell-doc">
        <div class="doc-number">${esc(doc.number)}</div>
        <div class="doc-title">${esc(doc.title)}</div>
        <div class="doc-sub">
          <span>${esc(type ? type.name : 'Документ')}</span>
          ${tags ? `<span class="dot">·</span>${tags}` : ''}
        </div>
      </td>
      <td class="cell-party">${doc.counterparty ? esc(doc.counterparty) : '<span class="muted">—</span>'}</td>
      <td class="cell-amount">${doc.amount ? `${fmtMoney(doc.amount)} ₽` : '<span class="muted">—</span>'}</td>
      <td class="cell-term">${termCell(doc)}</td>
      <td class="cell-status">${statusBadge(doc.status)}</td>
      <td class="cell-versions">
        <span class="version-count" title="Сохранённых версий">v${doc.versions.length}</span>
        ${printed ? `<span class="printed-mark" title="Есть напечатанная версия">${icon('printer', 14)}</span>` : ''}
      </td>
      <td class="cell-actions">
        <button class="icon-btn" data-action="print-doc" data-id="${esc(doc.id)}" title="Печать / PDF">${icon('printer', 17)}</button>
        <button class="icon-btn" data-action="edit-doc" data-id="${esc(doc.id)}" title="Редактировать">${icon('edit', 17)}</button>
        <span class="row-chevron">${icon('chevronRight', 16)}</span>
      </td>
    </tr>
  `;
}

function renderRegistryPage(view, mode) {
  const docs = filterDocs(mode);
  const active = state.documents.filter((doc) => doc.status === 'active');
  const stats = {
    total: state.documents.filter((doc) => doc.status !== 'archived').length,
    active: active.length,
    warning: active.filter((doc) => doc.endDate && daysLeft(doc) >= 0 && daysLeft(doc) <= warnDays()).length,
    expired: active.filter((doc) => doc.endDate && daysLeft(doc) < 0).length
  };

  const titles = {
    registry: {
      eyebrow: 'Реестр',
      title: 'Оглавление документов',
      sub: 'Все договоры и документы в одном месте. Нажмите на строку, чтобы открыть документ.'
    },
    expiring: {
      eyebrow: 'Контроль сроков',
      title: `Истекают в ближайшие ${warnDays()} дней`,
      sub: 'Договоры, до окончания которых осталось меньше месяца, и уже просроченные документы.'
    },
    archive: {
      eyebrow: 'Архив',
      title: 'Архив документов',
      sub: 'Документы, снятые с текущего учёта. Их можно открыть, распечатать или вернуть в работу.'
    }
  };
  const head = titles[mode];

  let banner = '';
  if (mode === 'registry') {
    const demoCount = state.documents.filter((doc) => doc.demo).length;
    const demoNotice = demoCount
      ? `<div class="notice is-info">
          ${icon('info')}
          <div><strong>Демонстрационные документы (${demoCount}).</strong><span>Это примеры для знакомства с приложением. Удалите их, чтобы начать вести реальный учёт.</span></div>
          <button class="btn btn-sm" data-action="clear-demo">Удалить примеры</button>
        </div>`
      : '';
    banner = `
      ${demoNotice}
      <div class="stats-grid">
        ${statCard('total', 'Всего документов', stats.total, 'без учёта архива', 'file', 'registry')}
        ${statCard('active', 'Действуют', stats.active, 'активные договоры', 'check', 'registry')}
        ${statCard('warning', 'Истекают', stats.warning, `в ближайшие ${warnDays()} дн.`, 'clock', 'expiring')}
        ${statCard('expired', 'Просрочены', stats.expired, 'требуют внимания', 'alert', 'expiring')}
      </div>
    `;
  } else if (mode === 'expiring') {
    banner = stats.warning + stats.expired === 0
      ? `<div class="notice is-ok">${icon('check')}<div><strong>Срочных документов нет.</strong><span>Все договоры действуют и сроки в порядке.</span></div></div>`
      : `<div class="notice is-danger">${icon('alert')}<div><strong>${stats.warning} истекают и ${stats.expired} просрочены.</strong><span>Проверьте сроки и продлите договоры заранее.</span></div></div>`;
  } else {
    banner = `<div class="notice is-info">${icon('archive')}<div><strong>${docs.length} документ(ов) в архиве.</strong><span>Архивные документы не участвуют в контроле сроков.</span></div></div>`;
  }

  const statusOptions = [
    ['all', 'Все статусы'],
    ['active', 'Действует'],
    ['done', 'Исполнен'],
    ['terminated', 'Расторгнут']
  ].map(([value, label]) => `<option value="${value}" ${ui.status === value ? 'selected' : ''}>${label}</option>`).join('');

  const sortOptions = [
    ['due', 'Сначала срочные'],
    ['updated', 'Недавно изменённые'],
    ['number', 'По номеру'],
    ['amount', 'По сумме']
  ].map(([value, label]) => `<option value="${value}" ${ui.sort === value ? 'selected' : ''}>${label}</option>`).join('');

  view.innerHTML = `
    <div class="page-head">
      <div>
        <div class="eyebrow">${head.eyebrow}</div>
        <h1>${head.title}</h1>
        <p class="page-sub">${head.sub}</p>
      </div>
      <div class="page-actions">
        <button class="btn btn-primary" data-action="new-doc">${icon('plus')} Новый документ</button>
      </div>
    </div>

    ${banner}

    <div class="toolbar">
      <div class="chips">${groupChips(mode)}</div>
      <div class="toolbar-right">
        ${mode === 'registry' ? `<select class="select" data-filter="status" aria-label="Статус">${statusOptions}</select>` : ''}
        <select class="select" data-filter="sort" aria-label="Сортировка">${sortOptions}</select>
        <span class="result-count">${docs.length} ${docs.length === 1 ? 'документ' : docs.length < 5 && docs.length > 1 ? 'документа' : 'документов'}</span>
      </div>
    </div>

    <div class="table-card">
      ${docs.length ? `
        <table class="registry-table">
          <thead>
            <tr>
              <th>Документ</th>
              <th>Контрагент</th>
              <th>Сумма</th>
              <th>Срок</th>
              <th>Статус</th>
              <th>Версии</th>
              <th aria-label="Действия"></th>
            </tr>
          </thead>
          <tbody>${docs.map(registryRow).join('')}</tbody>
        </table>
      ` : emptyState(
        mode === 'archive' ? 'Архив пуст' : ui.search ? 'Ничего не найдено' : 'Документов пока нет',
        mode === 'archive'
          ? 'Сюда попадают документы, которые вы переместите в архив.'
          : ui.search
            ? 'Попробуйте изменить запрос или сбросить фильтры.'
            : 'Создайте первый документ — номер присвоится автоматически.',
        ui.search
          ? '<button class="btn" data-action="clear-search">Сбросить поиск</button>'
          : '<button class="btn btn-primary" data-action="new-doc">Создать документ</button>'
      )}
    </div>
  `;

  document.title = `${head.title} — Ритуал-Док`;
}

function emptyState(title, text, action) {
  return `
    <div class="empty-state">
      <div class="empty-icon">${icon('file', 30)}</div>
      <h3>${esc(title)}</h3>
      <p>${esc(text)}</p>
      ${action || ''}
    </div>
  `;
}

/* ------------------------------ document page ---------------------------- */

function renderDocumentPage(view, id) {
  const doc = getDoc(id);
  if (!doc) {
    view.innerHTML = `
      <div class="page-head">
        <div><div class="eyebrow">Документ</div><h1>Документ не найден</h1></div>
      </div>
      ${emptyState('Такого документа нет', 'Возможно, он был удалён. Вернитесь к оглавлению.', '<button class="btn btn-primary" data-action="go-registry">К оглавлению</button>')}
    `;
    return;
  }

  const type = getType(doc.typeId);
  const exp = expiryState(doc);

  view.innerHTML = `
    <div class="doc-page">
      <button class="back-btn" data-action="go-registry">${icon('arrowLeft', 16)} К оглавлению</button>

      <div class="doc-header">
        <div class="doc-header-text">
          <div class="eyebrow">${esc(type ? type.name : 'Документ')} · ${esc(doc.number)}</div>
          <h1>${esc(doc.title)}</h1>
          <div class="doc-header-meta">
            ${statusBadge(doc.status)}
            ${(doc.tags || []).map((tag) => `<span class="mini-tag">${esc(tag)}</span>`).join('')}
            <span class="muted small">Обновлён ${fmtDateTime(doc.updatedAt)}</span>
          </div>
        </div>
        <div class="doc-header-actions">
          <button class="btn" data-action="attach" data-id="${esc(doc.id)}">${icon('paperclip')} Вложение</button>
          <button class="btn" data-action="edit-doc" data-id="${esc(doc.id)}">${icon('edit')} Редактировать</button>
          <button class="btn btn-primary" data-action="print-doc" data-id="${esc(doc.id)}">${icon('printer')} Печать / PDF</button>
          <button class="icon-btn" data-action="archive-doc" data-id="${esc(doc.id)}" title="${doc.status === 'archived' ? 'Вернуть из архива' : 'В архив'}">
            ${icon('archive', 18)}
          </button>
          <button class="icon-btn is-danger" data-action="delete-doc" data-id="${esc(doc.id)}" title="Удалить документ">${icon('trash', 18)}</button>
        </div>
      </div>

      <div class="doc-layout">
        <div class="paper-viewport">
          ${renderPaper(doc)}
        </div>

        <aside class="doc-side">
          ${expiryCard(doc, exp)}
          ${detailsCard(doc, type)}
          ${fieldsCard(doc, type)}
          ${attachmentsCard(doc)}
          ${doc.note ? noteCard(doc) : ''}
          ${versionsCard(doc)}
        </aside>
      </div>
    </div>
  `;

  document.title = `${doc.title} — Ритуал-Док`;
}

function expiryCard(doc, exp) {
  if (!doc.endDate) {
    return `
      <section class="side-card expiry-card is-none">
        <div class="side-card-head"><h3>Срок действия</h3>${icon('clock', 18)}</div>
        <div class="expiry-big">Не указан</div>
        <p class="muted small">Укажите дату окончания при редактировании, чтобы включить контроль срока.</p>
      </section>
    `;
  }

  if (doc.status !== 'active') {
    return `
      <section class="side-card expiry-card is-none">
        <div class="side-card-head"><h3>Срок действия</h3>${icon('clock', 18)}</div>
        <div class="expiry-big">${statusMeta(doc.status).label}</div>
        <div class="expiry-dates">${fmtDate(doc.startDate)} — ${fmtDate(doc.endDate)}</div>
        <p class="muted small">Документ не участвует в контроле сроков.</p>
      </section>
    `;
  }

  const totalDays = Math.max(1, Math.round((new Date(doc.endDate) - new Date(doc.startDate || doc.endDate)) / 86400000));
  const passed = Math.min(totalDays, Math.max(0, Math.round((Date.now() - new Date(doc.startDate || doc.endDate)) / 86400000)));
  const percent = Math.round((passed / totalDays) * 100);

  const levelClass = exp.level === 'expired' ? 'is-expired' : exp.level === 'warning' ? 'is-warning' : 'is-ok';
  const title = exp.level === 'expired'
    ? exp.text
    : exp.level === 'warning'
      ? exp.text
      : 'Действует';

  return `
    <section class="side-card expiry-card ${levelClass}">
      <div class="side-card-head"><h3>Срок действия</h3>${icon('clock', 18)}</div>
      <div class="expiry-big">${esc(title)}</div>
      <div class="expiry-dates">${fmtDate(doc.startDate)} — <strong>${fmtDate(doc.endDate)}</strong></div>
      <div class="meter"><span style="width:${Math.max(3, percent)}%"></span></div>
      <p class="expiry-note">${exp.level === 'expired'
        ? 'Срок договора истёк. Свяжитесь с контрагентом или продлите договор.'
        : exp.level === 'warning'
          ? (exp.days === 0 ? 'Сегодня последний день действия договора.' : `До окончания осталось ${exp.days} дн. Напоминание включено за ${warnDays()} дн.`)
          : `До окончания осталось ${exp.days} дн.`}</p>
    </section>
  `;
}

function detailsCard(doc, type) {
  return `
    <section class="side-card">
      <div class="side-card-head"><h3>Сведения</h3></div>
      <div class="kv"><span>Тип</span><b>${esc(type ? type.name : '—')}</b></div>
      <div class="kv"><span>Номер</span><b>${esc(doc.number)}</b></div>
      <div class="kv"><span>Контрагент</span><b>${esc(doc.counterparty || '—')}</b></div>
      <div class="kv"><span>Сумма</span><b>${doc.amount ? `${fmtMoney(doc.amount)} ₽` : '—'}</b></div>
      <div class="kv"><span>Город</span><b>${esc(doc.city || '—')}</b></div>
      <div class="kv"><span>Создан</span><b>${fmtDate(String(doc.createdAt).slice(0, 10))}</b></div>
    </section>
  `;
}

function fieldDisplayValue(field, value) {
  if (!value) return '';
  if (field.type === 'date') return fmtDate(value);
  if (field.type === 'number') return fmtMoney(value);
  return String(value);
}

function fieldsCard(doc, type) {
  if (!type || !type.fields.length) return '';
  const rows = type.fields
    .filter((field) => doc.fields && doc.fields[field.key])
    .map((field) => `<div class="kv"><span>${esc(field.label)}</span><b>${esc(fieldDisplayValue(field, doc.fields[field.key]))}</b></div>`)
    .join('');
  if (!rows) return '';
  return `
    <section class="side-card">
      <div class="side-card-head"><h3>Данные документа</h3></div>
      ${rows}
    </section>
  `;
}

function attachmentsCard(doc) {
  const items = (doc.attachments || []).map((file) => `
    <div class="att-item">
      <span class="att-icon">${icon('file', 18)}</span>
      <button class="att-name" data-action="open-attachment" data-path="${esc(file.path)}" title="Открыть файл">
        <strong>${esc(file.name)}</strong>
        <span>${fmtBytes(file.size)}</span>
      </button>
      <button class="icon-btn is-small" data-action="remove-attachment" data-id="${esc(doc.id)}" data-attachment="${esc(file.id)}" title="Удалить вложение">${icon('x', 14)}</button>
    </div>
  `).join('');

  return `
    <section class="side-card">
      <div class="side-card-head">
        <h3>Вложения <span class="count-chip">${doc.attachments.length}</span></h3>
        <button class="link-btn" data-action="attach" data-id="${esc(doc.id)}">+ Добавить</button>
      </div>
      ${items || '<p class="muted small">Прикрепите сканы, PDF или другие файлы — они сохранятся в папке данных.</p>'}
    </section>
  `;
}

function noteCard(doc) {
  return `
    <section class="side-card note-card">
      <div class="side-card-head"><h3>Примечание</h3></div>
      <p class="note-text">${esc(doc.note)}</p>
    </section>
  `;
}

function versionsCard(doc) {
  const versions = [...doc.versions].sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
  return `
    <section class="side-card versions-card">
      <div class="side-card-head">
        <h3>История версий <span class="count-chip">${versions.length}</span></h3>
      </div>
      <div class="version-list">
        ${versions.map((version) => {
          const number = doc.versions.indexOf(version) + 1;
          return `
            <div class="version-item">
              <span class="version-dot ${version.printedAt ? 'is-printed' : ''}"></span>
              <div class="version-body">
                <div class="version-top">
                  <strong>Версия ${number}</strong>
                  ${version.printedAt ? `<span class="version-tag">${icon('printer', 12)} PDF</span>` : ''}
                </div>
                <div class="version-meta">${fmtDateTime(version.createdAt)} · ${esc(version.comment)}</div>
                <div class="version-actions">
                  <button class="link-btn" data-action="open-version" data-id="${esc(doc.id)}" data-version="${esc(version.id)}">Открыть</button>
                  ${version.pdfPath ? `<button class="link-btn" data-action="open-pdf" data-path="${esc(version.pdfPath)}">PDF</button>` : ''}
                  <button class="link-btn" data-action="restore-version" data-id="${esc(doc.id)}" data-version="${esc(version.id)}">Восстановить</button>
                </div>
              </div>
            </div>
          `;
        }).join('')}
      </div>
      <p class="versions-hint">При сохранении изменений и печати создаётся новая версия — старые остаются в истории.</p>
    </section>
  `;
}

function showVersionModal(docId, versionId) {
  const doc = getDoc(docId);
  if (!doc) return;
  const version = doc.versions.find((item) => item.id === versionId);
  if (!version) return;
  const snapshot = { ...version.data, id: doc.id };
  const number = doc.versions.indexOf(version) + 1;
  openModal(`
    <div class="modal-head">
      <div>
        <div class="eyebrow">История версий · ${esc(doc.number)}</div>
        <h2>Версия ${number} от ${fmtDateTime(version.createdAt)}</h2>
      </div>
      <button class="icon-btn" data-action="close-modal" title="Закрыть">${icon('x')}</button>
    </div>
    <div class="modal-body version-preview-body">
      <div class="version-preview">${renderPaper(snapshot)}</div>
    </div>
    <div class="modal-foot">
      ${version.pdfPath ? `<button class="btn" data-action="open-pdf" data-path="${esc(version.pdfPath)}">${icon('printer')} Открыть PDF</button>` : ''}
      <span class="flex-spacer"></span>
      <button class="btn" data-action="restore-version" data-id="${esc(doc.id)}" data-version="${esc(version.id)}">Восстановить версию</button>
      <button class="btn btn-primary" data-action="close-modal">Закрыть</button>
    </div>
  `, { wide: true });
}

/* -------------------------------- editor --------------------------------- */

function renderEditorPage(view, id, typeId) {
  const existing = id ? getDoc(id) : null;
  if (id && !existing) {
    view.innerHTML = emptyState('Документ не найден', 'Вернитесь к оглавлению и попробуйте снова.', '<button class="btn btn-primary" data-action="go-registry">К оглавлению</button>');
    return;
  }
  const type = getType(existing ? existing.typeId : typeId);
  if (!type) {
    view.innerHTML = emptyState('Шаблон не найден', 'Выберите другой шаблон документа.', '<button class="btn btn-primary" data-action="new-doc">Выбрать шаблон</button>');
    return;
  }

  const defaults = {
    number: '',
    title: type.name,
    counterparty: '',
    amount: '',
    startDate: todayISO(),
    endDate: '',
    city: state.settings.city || '',
    status: 'active',
    tags: [],
    note: '',
    fields: Object.fromEntries((type.fields || []).map((field) => [field.key, field.default || '']))
  };
  if (!existing && type.id === 'improvement' && ui.draftEstimate && ui.draftEstimate.items.length) {
    const draft = ui.draftEstimate;
    const lines = draft.items.map((line, index) => (
      `${index + 1}. ${line.name} — ${fmtQty(line.qty)} ${line.unit} × ${fmtMoney(line.price)} ₽ = ${fmtMoney(kopecksRub(line.totalKopecks))} ₽`
    ));
    defaults.amount = kopecksRub(draft.totalKopecks);
    defaults.fields.workList = lines.join('\n');
    const half = Math.round(draft.totalKopecks / 2);
    defaults.fields.prepayment = String(kopecksRub(half));
    defaults.fields.remainder = String(kopecksRub(draft.totalKopecks - half));
    ui.draftEstimate = null;
  }
  const source = existing ? { ...existing } : defaults;

  const statusOptions = Object.entries(STATUS_META)
    .filter(([key]) => key !== 'archived' || source.status === 'archived')
    .map(([key, meta]) => `<option value="${key}" ${source.status === key ? 'selected' : ''}>${meta.label}</option>`)
    .join('');

  const typeFields = (type.fields || []).map((field) => fieldControl(field, source.fields ? source.fields[field.key] : '')).join('');

  view.innerHTML = `
    <div class="editor-page">
      <div class="page-head is-compact">
        <div class="editor-head-left">
          <button class="back-btn" data-action="cancel-edit" data-id="${existing ? esc(existing.id) : ''}">${icon('arrowLeft', 16)} ${existing ? 'К документу' : 'К оглавлению'}</button>
          <div>
            <div class="eyebrow">${existing ? 'Редактирование' : 'Новый документ'} · ${esc(type.group)}</div>
            <h1>${existing ? esc(existing.title) : esc(type.name)}</h1>
          </div>
        </div>
        <div class="page-actions">
          <span class="type-chip">${esc(type.prefix)} · ${esc(type.name)}</span>
        </div>
      </div>

      <form id="doc-form" data-form="doc" data-type-id="${esc(type.id)}" data-doc-id="${existing ? esc(existing.id) : ''}" class="editor-grid">
        <div class="editor-main">
          <section class="form-card">
            <div class="form-card-head">
              <h2>Основные сведения</h2>
              <span class="hint">${existing ? 'Все изменения сохраняются как новая версия' : 'Номер присвоится после сохранения'}</span>
            </div>
            <div class="form-grid">
              <label class="field">
                <span>Номер</span>
                <input name="number" value="${esc(source.number || '')}" placeholder="Автоматически">
              </label>
              <label class="field">
                <span>Дата начала</span>
                <input type="date" name="startDate" value="${esc(source.startDate || '')}">
              </label>
              <label class="field is-full">
                <span>Название документа</span>
                <input name="title" required value="${esc(source.title || type.name)}" placeholder="Например, Договор займа под залог автомобиля">
              </label>
              <label class="field">
                <span>Контрагент</span>
                <input name="counterparty" ${type.id === 'other' ? '' : 'required'} value="${esc(source.counterparty || '')}" placeholder="ООО, ИП или ФИО">
              </label>
              <label class="field">
                <span>Сумма, ₽</span>
                <input name="amount" inputmode="decimal" value="${esc(source.amount || '')}" placeholder="0">
              </label>
              <label class="field">
                <span>Дата окончания</span>
                <input type="date" name="endDate" value="${esc(source.endDate || '')}">
              </label>
              <label class="field">
                <span>Город</span>
                <input name="city" value="${esc(source.city || '')}" placeholder="Красноярск">
              </label>
              <label class="field">
                <span>Статус</span>
                <select name="status">${statusOptions}</select>
              </label>
              <label class="field">
                <span>Теги</span>
                <input name="tags" value="${esc((source.tags || []).join(', '))}" placeholder="залог, авто">
              </label>
              <label class="field is-full">
                <span>Примечание</span>
                <textarea name="note" rows="3" placeholder="Внутренние заметки, детали договора">${esc(source.note || '')}</textarea>
              </label>
            </div>
          </section>

          ${type.fields.length ? `
            <section class="form-card">
              <div class="form-card-head">
                <h2>Данные документа</h2>
                <div class="head-tools">
                  ${type.id === 'improvement' ? `<button type="button" class="btn btn-sm" data-action="open-calculator">${icon('calculator', 15)} Калькулятор</button>` : ''}
                  <span class="hint">Поля из шаблона «${esc(type.name)}»</span>
                </div>
              </div>
              <div class="form-grid">${typeFields}</div>
            </section>
          ` : ''}

          <div class="editor-note">
            ${icon('info', 17)}
            <span>Неизменяемый текст договора берётся из шаблона. Изменения формы попадут в новую версию, а напечатанные PDF сохранятся в истории.</span>
          </div>
        </div>

        <aside class="editor-side">
          <div class="preview-card">
            <div class="preview-head">
              <span>Предпросмотр</span>
              <span class="hint">A4 · обновляется автоматически</span>
            </div>
            <div class="preview-body paper-preview" id="editor-preview"></div>
          </div>

          <div class="editor-actions">
            <button type="submit" class="btn btn-primary btn-block">${icon('check')} Сохранить</button>
            <button type="button" class="btn btn-block" data-action="save-print">${icon('printer')} Сохранить и напечатать</button>
            <button type="button" class="btn btn-ghost btn-block" data-action="cancel-edit" data-id="${existing ? esc(existing.id) : ''}">Отмена</button>
          </div>

          ${existing ? `
            <div class="editor-meta-card">
              <div class="kv"><span>Сохранённых версий</span><b>${existing.versions.length}</b></div>
              <div class="kv"><span>Последнее изменение</span><b>${fmtDateTime(existing.updatedAt)}</b></div>
            </div>
          ` : ''}
        </aside>
      </form>
    </div>
  `;

  updateEditorPreview();
  document.title = `${existing ? 'Редактирование' : 'Новый документ'} — Ритуал-Док`;
}

function fieldControl(field, value) {
  const full = field.full || field.type === 'textarea' ? 'is-full' : '';
  const label = `<span>${esc(field.label)}${field.required ? ' *' : ''}</span>`;
  const placeholder = field.placeholder ? ` placeholder="${esc(field.placeholder)}"` : '';
  if (field.type === 'textarea') {
    return `
      <label class="field ${full}">
        ${label}
        <textarea name="field_${esc(field.key)}" rows="4"${placeholder}>${esc(value || '')}</textarea>
      </label>
    `;
  }
  if (field.type === 'date') {
    return `
      <label class="field ${full}">
        ${label}
        <input type="date" name="field_${esc(field.key)}" value="${esc(value || '')}">
      </label>
    `;
  }
  if (field.type === 'number') {
    return `
      <label class="field ${full}">
        ${label}
        <input name="field_${esc(field.key)}" inputmode="decimal" value="${esc(value || '')}"${placeholder}>
      </label>
    `;
  }
  return `
    <label class="field ${full}">
      ${label}
      <input name="field_${esc(field.key)}" value="${esc(value || '')}"${placeholder}>
    </label>
  `;
}

function readEditorForm(form) {
  const type = getType(form.dataset.typeId);
  const data = new FormData(form);
  const fields = {};
  for (const field of (type ? type.fields : [])) {
    fields[field.key] = data.get(`field_${field.key}`) || '';
  }
  return {
    typeId: form.dataset.typeId,
    number: data.get('number') || '',
    title: data.get('title') || '',
    counterparty: data.get('counterparty') || '',
    amount: data.get('amount') || '',
    startDate: data.get('startDate') || '',
    endDate: data.get('endDate') || '',
    city: data.get('city') || '',
    status: data.get('status') || 'active',
    tags: data.get('tags') || '',
    note: data.get('note') || '',
    fields
  };
}

let previewTimer = null;

function schedulePreview() {
  clearTimeout(previewTimer);
  previewTimer = setTimeout(updateEditorPreview, 160);
}

function updateEditorPreview() {
  const form = $('#doc-form');
  const container = $('#editor-preview');
  if (!form || !container) return;
  const payload = readEditorForm(form);
  const previewDoc = {
    ...payload,
    tags: String(payload.tags).split(',').map((tag) => tag.trim()).filter(Boolean),
    amount: payload.amount
  };
  container.innerHTML = renderPaper(previewDoc);
}

async function submitEditor(andPrint) {
  const form = $('#doc-form');
  if (!form) return;
  if (!form.reportValidity()) return;

  const payload = readEditorForm(form);
  const docId = form.dataset.docId;
  const buttons = $$('button', form);
  buttons.forEach((button) => { button.disabled = true; });

  try {
    let doc;
    if (docId) {
      const result = await api.updateDoc(docId, payload, { comment: 'Изменения в документе' });
      doc = result.doc;
      replaceDoc(doc);
      toast(result.changed ? 'Изменения сохранены — создана новая версия' : 'Изменений нет — версия не создавалась', result.changed ? 'success' : 'info');
    } else {
      doc = await api.createDoc(payload);
      state.documents.unshift(doc);
      updateSidebar();
      toast(`Документ ${doc.number} создан`, 'success');
    }

    if (andPrint) {
      navigate(`#/doc/${doc.id}`);
      await printDoc(doc);
    } else {
      navigate(`#/doc/${doc.id}`);
    }
  } catch (error) {
    toast(error.message || 'Не удалось сохранить документ', 'error', 6000);
    buttons.forEach((button) => { button.disabled = false; });
  }
}

/* --------------------------------- print --------------------------------- */

const PRINT_CSS = `
  @page { size: A4; margin: 17mm 15mm 17mm 20mm; }
  * { box-sizing: border-box; }
  html, body { margin: 0; padding: 0; background: #fff; }
  body { font-family: "Times New Roman", "Liberation Serif", Georgia, serif; color: #000; }
  .paper { width: auto; min-height: 0; padding: 0; margin: 0; border: 0; box-shadow: none; background: #fff; font-size: 12pt; line-height: 1.5; }
  .paper-org { text-align: center; border-bottom: 1px solid #777; padding-bottom: 6px; margin-bottom: 18px; }
  .paper-org-name { font-size: 11.5pt; font-weight: 700; letter-spacing: 0.02em; }
  .paper-org-meta { font-size: 8.5pt; color: #333; margin-top: 2px; }
  .paper-title { text-align: center; font-size: 15pt; font-weight: 700; letter-spacing: 0.06em; text-transform: uppercase; margin: 0 0 18px; }
  .paper-title.is-long { font-size: 12pt; letter-spacing: 0.02em; }
  .paper-meta { display: flex; justify-content: space-between; margin-bottom: 16px; font-size: 12pt; }
  .paper-body { text-align: justify; }
  .paper-body p { margin: 0 0 0.5em; white-space: pre-wrap; text-align: justify; overflow-wrap: break-word; }
  .paper-body p:last-child { margin-bottom: 0; }
  .paper-body .section-title { margin-top: 0.9em; break-after: avoid; }
`;

function buildPrintHtml(doc) {
  const title = `${doc.title || 'Документ'}${doc.number ? ` № ${doc.number}` : ''}`;
  return `<!doctype html>
<html lang="ru">
<head>
<meta charset="utf-8">
<title>${esc(title)}</title>
<style>${PRINT_CSS}</style>
</head>
<body>${renderPaper(doc)}</body>
</html>`;
}

async function printDoc(doc) {
  if (!doc || ui.printing) return;
  ui.printing = true;
  toast('Формируем PDF и сохраняем версию…', 'info', 2600);
  try {
    const html = buildPrintHtml(doc);
    const result = await api.printPdf({ docId: doc.id, html });
    replaceDoc(result.doc);
    toast('PDF сохранён в истории версий. Открываем для печати…', 'success', 4200);
    try {
      await api.openPath(result.pdfPath);
    } catch (error) {
      toast('PDF сохранён, но не открылся автоматически. Откройте его из истории версий.', 'error', 6000);
    }
    renderRoute();
  } catch (error) {
    toast(`Не удалось сформировать PDF: ${error.message}`, 'error', 6500);
  } finally {
    ui.printing = false;
  }
}

/* ------------------------------- paper render ---------------------------- */

function buildContext(doc, type) {
  const settings = state.settings || {};
  const context = {
    ...settings,
    number: doc.number || '',
    title: doc.title || '',
    counterparty: doc.counterparty || '',
    amount: doc.amount === 0 || doc.amount ? fmtMoney(doc.amount) : '',
    city: doc.city || settings.city || '',
    dateStart: fmtDate(doc.startDate),
    dateEnd: fmtDate(doc.endDate),
    dateStartLong: fmtDateLong(doc.startDate),
    dateEndLong: fmtDateLong(doc.endDate),
    today: fmtDate(todayISO()),
    todayLong: fmtDateLong(todayISO()),
    status: statusMeta(doc.status).label,
    tags: (doc.tags || []).join(', '),
    note: doc.note || ''
  };

  for (const field of (type.fields || [])) {
    const raw = doc.fields && Object.prototype.hasOwnProperty.call(doc.fields, field.key)
      ? doc.fields[field.key]
      : field.default;
    if (field.type === 'date') context[field.key] = raw ? fmtDate(raw) : '';
    else if (field.type === 'number') context[field.key] = raw === '' || raw == null ? '' : fmtMoney(raw);
    else context[field.key] = raw == null ? '' : String(raw);
  }

  return context;
}

function interpolate(template, context) {
  return esc(template).replace(/\{\{\s*([A-Za-z0-9_]+)\s*\}\}/g, (_match, key) => {
    if (!Object.prototype.hasOwnProperty.call(context, key)) return '—';
    const value = context[key] == null ? '' : String(context[key]);
    return esc(value);
  });
}

function renderPaper(doc) {
  const type = getType(doc.typeId) || { name: 'Документ', template: '', fields: [] };
  const settings = state.settings || {};
  const context = buildContext(doc, type);
  const rawBody = interpolate(type.template || '', context);
  const body = rawBody
    .split(/\n{2,}/)
    .map((block) => block.replace(/^\n+|\n+$/g, ''))
    .filter(Boolean)
    .map((block) => {
      const isSectionTitle = /^\d+(?:\.\d+)*\.\s+[А-ЯЁ][А-ЯЁ\s,"«»().-]+$/.test(block);
      return `<p${isSectionTitle ? ' class="section-title"' : ''}>${block}</p>`;
    })
    .join('');
  const title = `${doc.title || type.name}${doc.number ? ` № ${doc.number}` : ''}`;
  const titleClass = title.length > 48 ? ' is-long' : '';
  const orgMeta = [
    settings.orgAddress,
    settings.orgInn ? `ИНН ${settings.orgInn}` : '',
    settings.orgPhone ? `тел. ${settings.orgPhone}` : ''
  ].filter(Boolean).join(' · ');

  return `
    <article class="paper">
      <header class="paper-org">
        <div class="paper-org-name">${esc(settings.orgName || 'Организация')}</div>
        ${orgMeta ? `<div class="paper-org-meta">${esc(orgMeta)}</div>` : ''}
      </header>
      <h1 class="paper-title${titleClass}">${esc(title)}</h1>
      <div class="paper-meta">
        <span>г. ${esc(doc.city || settings.city || '')}</span>
        <span>${esc(fmtDateLong(doc.startDate || todayISO()))}</span>
      </div>
      <div class="paper-body">${body}</div>
    </article>
  `;
}

/* ------------------------------- templates ------------------------------- */

function renderTemplatesPage(view) {
  const cards = state.types.map((type) => {
    const count = state.documents.filter((doc) => doc.typeId === type.id).length;
    return `
      <article class="template-card">
        <div class="template-top">
          <span class="prefix-badge">${esc(type.prefix)}</span>
          <span class="template-group">${esc(type.group)}</span>
        </div>
        <h3>${esc(type.name)}</h3>
        <p class="template-desc">${esc(type.description || 'Описание не заполнено')}</p>
        <div class="template-meta">
          <span>${icon('file', 14)} ${count} док.</span>
          <span>${icon('layers', 14)} ${type.fields.length} полей</span>
        </div>
        <div class="template-actions">
          <button class="btn btn-sm" data-action="edit-type" data-id="${esc(type.id)}">${icon('edit', 15)} Изменить</button>
          <button class="btn btn-sm btn-primary" data-action="pick-type" data-type-id="${esc(type.id)}">${icon('plus', 15)} Создать</button>
        </div>
      </article>
    `;
  }).join('');

  view.innerHTML = `
    <div class="page-head">
      <div>
        <div class="eyebrow">Настройка</div>
        <h1>Шаблоны документов</h1>
        <p class="page-sub">Неизменяемый текст хранится в шаблоне, а форма заполняет только важные поля. Подстановки записываются в двойных фигурных скобках.</p>
      </div>
      <div class="page-actions">
        <button class="btn btn-primary" data-action="new-type">${icon('plus')} Новый шаблон</button>
      </div>
    </div>

    <div class="template-grid">
      ${cards}
      <button class="template-card is-add" data-action="new-type">
        <span class="add-icon">${icon('plus', 26)}</span>
        <strong>Добавить шаблон</strong>
        <span class="muted small">Создайте форму для нового вида документов</span>
      </button>
    </div>
  `;

  document.title = 'Шаблоны документов — Ритуал-Док';
}

function placeholderList(fields) {
  const common = [
    'number', 'title', 'counterparty', 'amount', 'dateStart', 'dateEnd', 'city',
    'orgName', 'orgDirector', 'orgAddress', 'orgInn', 'orgPhone'
  ];
  const keys = [...common, ...fields.map((field) => field.key)];
  return [...new Set(keys)].filter(Boolean);
}

function fieldRowHtml(field = {}) {
  const typeOptions = Object.entries(FIELD_TYPE_LABELS)
    .map(([value, label]) => `<option value="${value}" ${field.type === value ? 'selected' : ''}>${label}</option>`)
    .join('');
  return `
    <div class="field-row">
      <input class="fr-key" value="${esc(field.key || '')}" placeholder="ключ">
      <input class="fr-label" value="${esc(field.label || '')}" placeholder="Подпись поля">
      <select class="fr-type">${typeOptions}</select>
      <input class="fr-default" value="${esc(field.default || '')}" placeholder="По умолчанию">
      <label class="check" title="На всю ширину формы"><input type="checkbox" class="fr-full" ${field.full ? 'checked' : ''}> шире</label>
      <button type="button" class="icon-btn is-small" data-action="remove-field-row" title="Удалить поле">${icon('x', 14)}</button>
    </div>
  `;
}

function openTypeEditor(typeId) {
  const type = typeId ? getType(typeId) : null;
  const fields = type ? type.fields : [{ key: '', label: '', type: 'text', default: '', full: false }];
  const placeholders = placeholderList(fields)
    .map((key) => `<button type="button" class="placeholder-chip" data-action="insert-placeholder" data-placeholder="{{${esc(key)}}}">{{${esc(key)}}}</button>`)
    .join('');

  openModal(`
    <div class="modal-head">
      <div>
        <div class="eyebrow">Шаблоны документов</div>
        <h2>${type ? 'Изменить шаблон' : 'Новый шаблон'}</h2>
      </div>
      <button class="icon-btn" data-action="close-modal" title="Закрыть">${icon('x')}</button>
    </div>

    <div class="modal-body type-editor-body">
      <form id="type-form" data-form="type" data-id="${type ? esc(type.id) : ''}">
        <div class="form-grid">
          <label class="field">
            <span>Название</span>
            <input name="name" required value="${esc(type ? type.name : '')}" placeholder="Договор оказания услуг">
          </label>
          <label class="field">
            <span>Префикс номера</span>
            <input name="prefix" required maxlength="10" value="${esc(type ? type.prefix : '')}" placeholder="ДОГ">
          </label>
          <label class="field">
            <span>Раздел</span>
            <input name="group" list="group-list" value="${esc(type ? type.group : 'Прочие документы')}">
            <datalist id="group-list">${groupNames().map((group) => `<option value="${esc(group)}">`).join('')}</datalist>
          </label>
          <label class="field">
            <span>Описание</span>
            <input name="description" value="${esc(type ? type.description : '')}" placeholder="Коротко о назначении">
          </label>
        </div>

        <div class="form-section-head">
          <h3>Поля формы</h3>
          <button type="button" class="btn btn-sm" data-action="add-field-row">${icon('plus', 14)} Добавить поле</button>
        </div>
        <div class="field-rows" id="field-rows">
          ${fields.map(fieldRowHtml).join('')}
        </div>
        <p class="hint">Ключ — латиницей, без пробелов. Он используется в тексте шаблона: <code>{{ключ}}</code>.</p>

        <div class="form-section-head">
          <h3>Текст документа</h3>
          <span class="hint">Подстановки заменяются данными формы</span>
        </div>
        <textarea id="template-text" name="template" class="template-textarea" required placeholder="Введите неизменяемый текст договора…">${esc(type ? type.template : '')}</textarea>
        <div class="placeholder-bar">${placeholders}</div>
        <p class="hint">Пустые поля печатаются как пропуски. Неизвестная подстановка заменяется на «—».</p>
      </form>
    </div>

    <div class="modal-foot">
      ${type ? `<button class="btn btn-danger-ghost" data-action="delete-type" data-id="${esc(type.id)}">${icon('trash', 15)} Удалить</button>` : ''}
      <span class="flex-spacer"></span>
      <button class="btn" data-action="close-modal">Отмена</button>
      <button class="btn btn-primary" type="submit" form="type-form">Сохранить шаблон</button>
    </div>
  `, { wide: true });
}

function insertPlaceholder(button) {
  const textarea = $('#template-text');
  if (!textarea) return;
  const text = button.dataset.placeholder || '';
  const start = typeof textarea.selectionStart === 'number' ? textarea.selectionStart : textarea.value.length;
  const end = typeof textarea.selectionEnd === 'number' ? textarea.selectionEnd : start;
  textarea.value = textarea.value.slice(0, start) + text + textarea.value.slice(end);
  textarea.focus();
  textarea.selectionStart = textarea.selectionEnd = start + text.length;
}

function readTypeForm(form) {
  const data = new FormData(form);
  const fields = $$('.field-row', form).map((row) => ({
    key: $('.fr-key', row).value.trim(),
    label: $('.fr-label', row).value.trim(),
    type: $('.fr-type', row).value,
    default: $('.fr-default', row).value,
    full: $('.fr-full', row).checked
  })).filter((field) => field.key || field.label);

  return {
    id: form.dataset.id || '',
    name: data.get('name') || '',
    prefix: data.get('prefix') || '',
    group: data.get('group') || '',
    description: data.get('description') || '',
    fields,
    template: data.get('template') || ''
  };
}

async function submitTypeForm(form) {
  if (!form.reportValidity()) return;
  try {
    const payload = readTypeForm(form);
    const type = await api.saveType(payload);
    state = await api.load();
    closeModal();
    updateSidebar();
    toast(`Шаблон «${type.name}» сохранён`, 'success');
    renderRoute();
  } catch (error) {
    toast(error.message || 'Не удалось сохранить шаблон', 'error', 6000);
  }
}

/* -------------------------------- settings ------------------------------- */

function renderSettingsPage(view) {
  const settings = state.settings || {};
  const app = state.app || {};

  view.innerHTML = `
    <div class="page-head">
      <div>
        <div class="eyebrow">Настройка</div>
        <h1>Настройки</h1>
        <p class="page-sub">Реквизиты организации подставляются в документы, а срок напоминания управляет красной подсветкой.</p>
      </div>
    </div>

    <form id="settings-form" data-form="settings" class="settings-grid">
      <section class="form-card">
        <div class="form-card-head"><h2>Организация</h2><span class="hint">Печатается в шапке документов</span></div>
        <div class="form-grid">
          <label class="field is-full">
            <span>Название организации</span>
            <input name="orgName" value="${esc(settings.orgName || '')}">
          </label>
          <label class="field">
            <span>Руководитель</span>
            <input name="orgDirector" value="${esc(settings.orgDirector || '')}">
          </label>
          <label class="field">
            <span>Дата рождения руководителя</span>
            <input name="orgDirectorBirth" value="${esc(settings.orgDirectorBirth || '')}" placeholder="08.12.1991">
          </label>
          <label class="field">
            <span>Действует на основании</span>
            <input name="orgBasis" value="${esc(settings.orgBasis || '')}" placeholder="свидетельства № … от …">
          </label>
          <label class="field is-full">
            <span>Адрес</span>
            <input name="orgAddress" value="${esc(settings.orgAddress || '')}">
          </label>
          <label class="field">
            <span>ИНН</span>
            <input name="orgInn" value="${esc(settings.orgInn || '')}">
          </label>
          <label class="field">
            <span>ОГРНИП</span>
            <input name="orgOgrnip" value="${esc(settings.orgOgrnip || '')}">
          </label>
          <label class="field is-full">
            <span>Паспорт ИП</span>
            <input name="orgPassport" value="${esc(settings.orgPassport || '')}" placeholder="серия, номер, кем и когда выдан">
          </label>
          <label class="field">
            <span>Телефон</span>
            <input name="orgPhone" value="${esc(settings.orgPhone || '')}">
          </label>
          <label class="field">
            <span>Город по умолчанию</span>
            <input name="city" value="${esc(settings.city || '')}">
          </label>
        </div>
        <div class="form-actions">
          <button type="submit" class="btn btn-primary">${icon('check')} Сохранить настройки</button>
        </div>
      </section>

      <section class="form-card">
        <div class="form-card-head"><h2>Контроль сроков</h2><span class="hint">Подсветка в оглавлении</span></div>
        <label class="field">
          <span>Напоминать за N дней до окончания</span>
          <input type="number" name="warnDays" min="1" max="365" value="${Number(settings.warnDays) || 30}">
        </label>
        <label class="field">
          <span>Наценка на модели памятников, %</span>
          <input type="number" name="markupPercent" min="0" max="300" value="${markupPercent()}">
        </label>
        <div class="notice is-info is-compact">
          ${icon('clock')}
          <div><strong>Красная подсветка</strong><span>Строки договоров, до окончания которых осталось не больше ${warnDays()} дней, выделяются красным. Просроченные — тоже.</span></div>
        </div>

        <div class="side-card-head settings-subhead"><h3>Данные и резервные копии</h3></div>
        <div class="settings-row">
          <div>
            <strong>Папка данных</strong>
            <code>${esc(app.dataDir || '')}</code>
          </div>
          <button type="button" class="btn btn-sm" data-action="open-data-folder">${icon('folder', 15)} Открыть</button>
        </div>
        <div class="settings-row">
          <div>
            <strong>Резервная копия</strong>
            <span class="muted small">Документы, версии и настройки в JSON. Сами PDF и вложения включает полная копия папки.</span>
          </div>
          <div class="row-buttons">
            <button type="button" class="btn btn-sm" data-action="export-backup">${icon('download', 15)} Экспорт</button>
            <button type="button" class="btn btn-sm" data-action="import-backup">${icon('upload', 15)} Импорт</button>
          </div>
        </div>
        <div class="settings-row">
          <div>
            <strong>Полная копия папки</strong>
            <span class="muted small">Включая сохранённые PDF и вложения</span>
          </div>
          <button type="button" class="btn btn-sm" data-action="export-full">${icon('folder', 15)} Копировать</button>
        </div>
      </section>

      <section class="form-card is-full">
        <div class="form-card-head"><h2>О приложении</h2><span class="hint">Версия ${esc(app.version || '1.0.0')}</span></div>
        <div class="about-grid">
          <div><span>Папка данных</span><code>${esc(app.dataDir || '')}</code></div>
          <div><span>Electron</span><b>${esc(app.electron || '—')}</b></div>
          <div><span>Платформа</span><b>${esc(app.platform || '—')}</b></div>
          <div><span>Документов</span><b>${state.documents.length}</b></div>
        </div>
        <p class="muted small about-note">Данные хранятся локально. Приложение не отправляет документы в интернет. Делайте резервные копии перед заменой компьютера.</p>
      </section>
    </form>
  `;

  document.title = 'Настройки — Ритуал-Док';
}

async function submitSettings(form) {
  const data = new FormData(form);
  try {
    const settings = await api.saveSettings({
      orgName: data.get('orgName') || '',
      orgDirector: data.get('orgDirector') || '',
      orgDirectorBirth: data.get('orgDirectorBirth') || '',
      orgBasis: data.get('orgBasis') || '',
      orgAddress: data.get('orgAddress') || '',
      orgInn: data.get('orgInn') || '',
      orgOgrnip: data.get('orgOgrnip') || '',
      orgPassport: data.get('orgPassport') || '',
      orgPhone: data.get('orgPhone') || '',
      city: data.get('city') || '',
      warnDays: data.get('warnDays') || 30,
      markupPercent: data.get('markupPercent') || 0
    });
    state.settings = settings;
    updateSidebar();
    toast('Настройки сохранены', 'success');
    renderRoute();
  } catch (error) {
    toast(error.message || 'Не удалось сохранить настройки', 'error', 6000);
  }
}

/* ------------------------------- actions --------------------------------- */

async function handleAction(action, element, event) {
  switch (action) {
    case 'overlay-close': {
      if (event.target === element) closeModal();
      break;
    }
    case 'close-modal':
      closeModal();
      break;

    case 'nav':
      closeModal();
      navigate(element.dataset.route);
      break;

    case 'go-registry':
      navigate('#/registry');
      break;

    case 'new-doc':
      closeModal();
      showTypePicker();
      break;

    case 'open-calculator':
      openChecklistCalculator();
      break;

    case 'calc-add':
      addCalcLine();
      break;

    case 'calc-remove': {
      const index = Number(element.dataset.index);
      if (Number.isInteger(index) && index >= 0) {
        calculatorState.items.splice(index, 1);
        renderCalcLines();
      }
      break;
    }

    case 'calc-apply':
      await applyCalculator();
      break;

    case 'fast-add':
      addFastLine();
      break;

    case 'fast-remove': {
      const index = Number(element.dataset.index);
      if (Number.isInteger(index) && index >= 0) {
        fastEstimate.items.splice(index, 1);
        renderFastLines();
      }
      break;
    }

    case 'fast-clear':
      fastEstimate.items = [];
      renderFastLines();
      break;

    case 'fast-create':
      createContractFromEstimate();
      break;

    case 'estimate-create':
      createEstimateContract();
      break;

    case 'estimate-edit':
      focusEstimateEdit();
      break;

    case 'estimate-print':
      openEstimatePrint();
      break;

    case 'estimate-print-submit':
      await submitEstimatePrint();
      break;

    case 'estimate-clear':
      estimateState = {};
      renderRoute();
      break;

    case 'modal-apply':
      await applyModalEstimate();
      break;

    case 'pick-type':
      closeModal();
      navigate(`#/new/${element.dataset.typeId}`);
      break;

    case 'open-doc':
      navigate(`#/doc/${element.dataset.id}`);
      break;

    case 'edit-doc':
      navigate(`#/edit/${element.dataset.id}`);
      break;

    case 'set-group':
      ui.group = element.dataset.group || 'all';
      renderRoute();
      break;

    case 'set-stat': {
      const target = element.dataset.target;
      if (element.dataset.stat === 'active') {
        ui.status = 'active';
      } else if (element.dataset.stat === 'total') {
        ui.status = 'all';
      }
      if (target === 'expiring') navigate('#/expiring');
      else navigate('#/registry');
      break;
    }

    case 'clear-search': {
      ui.search = '';
      ui.group = 'all';
      ui.status = 'all';
      const input = $('#global-search');
      if (input) input.value = '';
      renderRoute();
      break;
    }

    case 'clear-demo': {
      const demoCount = state.documents.filter((doc) => doc.demo).length;
      const ok = await confirmDialog({
        title: 'Удалить демонстрационные документы?',
        message: `Будет удалено примеров: ${demoCount}. Шаблоны и настройки останутся. Это действие нельзя отменить.`,
        confirmLabel: 'Удалить примеры'
      });
      if (!ok) break;
      const result = await api.clearDemo();
      state.documents = state.documents.filter((doc) => !doc.demo);
      updateSidebar();
      toast(`Удалено демонстрационных документов: ${result.removed}`, 'success');
      renderRoute();
      break;
    }

    case 'cancel-edit': {
      const id = element.dataset.id;
      navigate(id ? `#/doc/${id}` : '#/registry');
      break;
    }

    case 'save-print':
      await submitEditor(true);
      break;

    case 'print-doc': {
      const doc = getDoc(element.dataset.id);
      if (doc) await printDoc(doc);
      break;
    }

    case 'archive-doc': {
      const doc = getDoc(element.dataset.id);
      if (!doc) break;
      const toArchive = doc.status !== 'archived';
      const result = await api.updateDoc(doc.id, { status: toArchive ? 'archived' : 'active' }, {
        comment: toArchive ? 'Перемещено в архив' : 'Возвращено из архива'
      });
      replaceDoc(result.doc);
      toast(toArchive ? 'Документ перемещён в архив' : 'Документ возвращён в работу', 'success');
      renderRoute();
      break;
    }

    case 'delete-doc': {
      const doc = getDoc(element.dataset.id);
      if (!doc) break;
      const ok = await confirmDialog({
        title: 'Удалить документ?',
        message: `Документ ${doc.number} «${doc.title}» будет удалён вместе с историей версий и вложениями. Это действие нельзя отменить.`,
        confirmLabel: 'Удалить'
      });
      if (!ok) break;
      await api.deleteDoc(doc.id);
      state.documents = state.documents.filter((item) => item.id !== doc.id);
      updateSidebar();
      toast('Документ удалён', 'success');
      navigate('#/registry');
      renderRoute();
      break;
    }

    case 'attach': {
      const result = await api.attachFiles(element.dataset.id);
      if (result.canceled) break;
      replaceDoc(result.doc);
      toast(result.added.length === 1 ? 'Вложение добавлено' : `Добавлено файлов: ${result.added.length}`, 'success');
      renderRoute();
      break;
    }

    case 'remove-attachment': {
      const ok = await confirmDialog({
        title: 'Удалить вложение?',
        message: 'Файл будет удалён из папки данных. Если он нужен, сохраните копию заранее.',
        confirmLabel: 'Удалить'
      });
      if (!ok) break;
      const doc = await api.removeAttachment(element.dataset.id, element.dataset.attachment);
      replaceDoc(doc);
      toast('Вложение удалено', 'success');
      renderRoute();
      break;
    }

    case 'open-attachment':
      await api.openPath(element.dataset.path);
      break;

    case 'open-pdf':
      await api.openPath(element.dataset.path);
      break;

    case 'open-version':
      showVersionModal(element.dataset.id, element.dataset.version);
      break;

    case 'restore-version': {
      const doc = getDoc(element.dataset.id);
      if (!doc) break;
      const version = doc.versions.find((item) => item.id === element.dataset.version);
      if (!version) break;
      const ok = await confirmDialog({
        title: 'Восстановить версию?',
        message: `Текущее содержимое будет заменено данными версии от ${fmtDateTime(version.createdAt)}. Перед заменой автоматически создастся новая версия с текущим текстом.`,
        confirmLabel: 'Восстановить',
        danger: false
      });
      if (!ok) break;
      const result = await api.updateDoc(doc.id, version.data, {
        comment: `Восстановлена версия от ${fmtDateTime(version.createdAt)}`,
        forceVersion: true
      });
      replaceDoc(result.doc);
      closeModal();
      toast('Версия восстановлена — создана новая запись в истории', 'success');
      navigate(`#/doc/${doc.id}`);
      renderRoute();
      break;
    }

    case 'new-type':
      closeModal();
      openTypeEditor(null);
      break;

    case 'edit-type':
      closeModal();
      openTypeEditor(element.dataset.id);
      break;

    case 'add-field-row': {
      const rows = $('#field-rows');
      if (rows) rows.insertAdjacentHTML('beforeend', fieldRowHtml({ type: 'text' }));
      break;
    }

    case 'remove-field-row': {
      const row = element.closest('.field-row');
      if (row) row.remove();
      break;
    }

    case 'insert-placeholder':
      insertPlaceholder(element);
      break;

    case 'delete-type': {
      const type = getType(element.dataset.id);
      if (!type) break;
      const ok = await confirmDialog({
        title: 'Удалить шаблон?',
        message: `Шаблон «${type.name}» будет удалён. Если по нему уже есть документы, удаление будет заблокировано.`,
        confirmLabel: 'Удалить шаблон'
      });
      if (!ok) break;
      await api.deleteType(type.id);
      state = await api.load();
      closeModal();
      updateSidebar();
      toast('Шаблон удалён', 'success');
      renderRoute();
      break;
    }

    case 'export-backup': {
      const result = await api.exportBackup();
      if (!result.canceled) toast('Резервная копия сохранена', 'success', 5000);
      break;
    }

    case 'export-full': {
      const result = await api.exportFullBackup();
      if (!result.canceled) toast('Полная копия папки сохранена', 'success', 5000);
      break;
    }

    case 'import-backup': {
      const ok = await confirmDialog({
        title: 'Импортировать резервную копию?',
        message: 'Текущие документы, версии и настройки будут заменены данными из копии. Перед импортом автоматически сохраняется резервная копия текущих данных.',
        confirmLabel: 'Импортировать',
        danger: false
      });
      if (!ok) break;
      const result = await api.importBackup();
      if (result.canceled) break;
      state = await api.load();
      updateSidebar();
      toast(`Импортировано: ${result.stats.documents} документ(ов), ${result.stats.types} шаблон(ов)`, 'success', 6000);
      navigate('#/registry');
      renderRoute();
      break;
    }

    case 'open-data-folder':
      await api.openDataFolder();
      break;

    case 'noop':
      break;

    default:
      break;
  }
}

function onClick(event) {
  const element = event.target.closest('[data-action]');
  if (!element) return;
  handleAction(element.dataset.action, element, event).catch((error) => {
    console.error(error);
    toast(error.message || 'Что-то пошло не так', 'error', 6000);
  });
}

function onChange(event) {
  if (event.target.matches('[data-modal-toggle]')) {
    const id = event.target.dataset.id;
    if (event.target.checked) {
      modalEstimate[id] = 1;
      const row = event.target.closest('.modal-estimate-row');
      const qty = row ? row.querySelector('[data-modal-qty]') : null;
      if (qty) {
        qty.disabled = false;
        qty.value = '1';
      }
    } else {
      delete modalEstimate[id];
      const row = event.target.closest('.modal-estimate-row');
      const qty = row ? row.querySelector('[data-modal-qty]') : null;
      if (qty) {
        qty.disabled = true;
        qty.value = '';
      }
    }
    modalRefresh();
    return;
  }
  if (event.target.matches('[data-estimate-toggle]')) {
    const id = event.target.dataset.id;
    if (event.target.checked) {
      estimateState[id] = 1;
      const row = event.target.closest('.estimate-row');
      const qty = row ? row.querySelector('[data-estimate-qty]') : null;
      if (qty) {
        qty.disabled = false;
        qty.value = '1';
      }
    } else {
      delete estimateState[id];
      const row = event.target.closest('.estimate-row');
      const qty = row ? row.querySelector('[data-estimate-qty]') : null;
      if (qty) {
        qty.disabled = true;
        qty.value = '';
      }
    }
    refreshEstimate();
    return;
  }
  const priceId = event.target.dataset.priceId;
  if (priceId) {
    savePriceField(priceId, event.target.dataset.priceField, event.target.value);
    return;
  }
  const filter = event.target.dataset.filter;
  if (filter === 'status') {
    ui.status = event.target.value;
    renderRoute();
    return;
  }
  if (filter === 'sort') {
    ui.sort = event.target.value;
    renderRoute();
    return;
  }
}

function onInput(event) {
  if (event.target.matches('[data-modal-qty]')) {
    const id = event.target.dataset.id;
    const qty = calcNumber(event.target.value);
    modalEstimate[id] = Math.max(0, qty);
    modalRefresh();
    return;
  }
  if (event.target.matches('[data-estimate-qty]')) {
    const id = event.target.dataset.id;
    const qty = calcNumber(event.target.value);
    estimateState[id] = Math.max(0, qty);
    refreshEstimate();
    return;
  }
  if (event.target.id === 'global-search') {
    ui.search = event.target.value;
    const route = parseHash().name;
    if (!['registry', 'expiring', 'archive'].includes(route)) {
      navigate('#/registry');
    } else {
      renderRoute();
    }
    return;
  }
  if (event.target.closest('#doc-form')) schedulePreview();
}

function onSubmit(event) {
  const form = event.target;
  if (form.dataset.form === 'doc') {
    event.preventDefault();
    submitEditor(false);
    return;
  }
  if (form.dataset.form === 'type') {
    event.preventDefault();
    submitTypeForm(form);
    return;
  }
  if (form.dataset.form === 'settings') {
    event.preventDefault();
    submitSettings(form);
  }
}

function onKeydown(event) {
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
    event.preventDefault();
    const input = $('#global-search');
    if (input) {
      input.focus();
      input.select();
    }
    return;
  }
  if (event.key === 'Escape') {
    const modal = $('#modal-root');
    if (modal && modal.innerHTML) closeModal();
  }
}

/* ---------------------------------- boot --------------------------------- */

async function boot() {
  try {
    state = await api.load();
  } catch (error) {
    $('#app').innerHTML = `
      <div class="fatal-error">
        <h1>Не удалось запустить приложение</h1>
        <p>${esc(error.message || String(error))}</p>
        <p class="muted">Попробуйте перезапустить Ритуал-Док. Если ошибка повторяется — проверьте папку данных.</p>
      </div>
    `;
    return;
  }

  renderShell();
  updateSidebar();
  renderRoute();

  window.addEventListener('hashchange', () => {
    closeModal();
    renderRoute();
  });
  document.addEventListener('click', onClick);
  document.addEventListener('change', onChange);
  document.addEventListener('input', onInput);
  document.addEventListener('submit', onSubmit);
  document.addEventListener('keydown', onKeydown);
}

boot();
