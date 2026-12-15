'use strict';

const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { Store, normalizeData } = require('../src/store');
const { todayISO, addDaysISO } = require('../src/model');

const dir = path.join(os.tmpdir(), `ritual-docs-test-${Date.now()}`);
let failures = 0;

function test(name, fn) {
  try {
    fn();
    console.log(`  ✓ ${name}`);
  } catch (error) {
    failures += 1;
    console.error(`  ✗ ${name}`);
    console.error(`    ${error.message}`);
  }
}

try {
  const store = new Store(dir).init();

  test('инициализация создаёт демонстрационные данные', () => {
    assert.strictEqual(store.getTypes().length, 9);
    assert.strictEqual(store.getDocuments().length, 7);
    assert.ok(fs.existsSync(path.join(dir, 'data.json')));
  });

  test('новый документ получает номер и первую версию', () => {
    const year = new Date().getFullYear();
    const doc = store.createDocument({
      typeId: 'credit-pledge',
      title: 'Тестовый договор займа',
      counterparty: 'ООО «Тест»',
      amount: '125 000,50',
      startDate: todayISO(),
      endDate: addDaysISO(todayISO(), 14),
      fields: { pledgeSubject: 'Автомобиль', pledgeValue: '300000' }
    });
    assert.match(doc.number, new RegExp(`^КЗ-${year}-\\d{4}$`));
    assert.strictEqual(doc.versions.length, 1);
    assert.strictEqual(doc.amount, 125000.5);
    assert.strictEqual(doc.versions[0].comment, 'Создан документ');
    store.__doc = doc;
  });

  test('изменения создают новую версию, повторное сохранение — нет', () => {
    const doc = store.__doc;
    const first = store.updateDocument(doc.id, { note: 'Проверено' }, { comment: 'Изменения' });
    assert.strictEqual(first.changed, true);
    assert.strictEqual(first.doc.versions.length, 2);
    const second = store.updateDocument(doc.id, { note: 'Проверено' }, { comment: 'Изменения' });
    assert.strictEqual(second.changed, false);
    assert.strictEqual(second.doc.versions.length, 2);
  });

  test('печать закрепляет PDF за версией', () => {
    const doc = store.findDoc(store.__doc.id);
    const { version } = store.addPrintVersion(doc.id);
    const printed = store.markVersionPrinted(doc.id, version.id, 'C:\\tmp\\file.pdf');
    const saved = printed.versions.find((item) => item.id === version.id);
    assert.ok(saved.printedAt);
    assert.strictEqual(saved.pdfPath, 'C:\\tmp\\file.pdf');
  });

  test('нельзя создать документ с существующим номером', () => {
    const doc = store.findDoc(store.__doc.id);
    assert.throws(() => store.createDocument({
      typeId: 'credit-pledge',
      number: doc.number,
      title: 'Дубликат'
    }), /уже есть/);
  });

  test('вложения добавляются и удаляются', () => {
    const doc = store.findDoc(store.__doc.id);
    store.addAttachments(doc.id, [{ id: 'a1', name: 'scan.pdf', path: 'C:\\tmp\\scan.pdf', size: 10 }]);
    assert.strictEqual(store.findDoc(doc.id).attachments.length, 1);
    store.removeAttachment(doc.id, 'a1');
    assert.strictEqual(store.findDoc(doc.id).attachments.length, 0);
  });

  test('нельзя удалить используемый шаблон', () => {
    assert.throws(() => store.deleteType('credit-pledge'), /есть документы/);
  });

  test('создание и удаление свободного шаблона', () => {
    const type = store.saveType({
      name: 'Справка',
      prefix: 'СПР',
      group: 'Прочие документы',
      template: 'Справка выдана {{counterparty}}.',
      fields: [{ key: 'counterparty', label: 'Получатель', type: 'text', default: '' }]
    });
    assert.strictEqual(type.id.startsWith('type_'), true);
    const doc = store.createDocument({ typeId: type.id, counterparty: 'Иванов', endDate: addDaysISO(todayISO(), 5) });
    assert.match(doc.number, /^СПР-\d{4}-0001$/);
    store.deleteDocument(doc.id);
    store.deleteType(type.id);
    assert.strictEqual(store.getTypes().some((item) => item.id === type.id), false);
  });

  test('номер учитывает год даты начала договора', () => {
    const doc = store.createDocument({
      typeId: 'other',
      title: 'Документ прошлого года',
      startDate: '2025-05-01',
      fields: { body: 'Текст' }
    });
    assert.match(doc.number, /^ДОК-2025-0001$/);
    store.deleteDocument(doc.id);
  });

  test('миграция старого шаблона благоустройства и реквизитов ИП', () => {
    const migrated = normalizeData({
      settings: {
        orgName: 'Компания «Вознесение»',
        orgDirector: '________________________',
        orgBasis: 'Устава',
        orgAddress: 'г. Железногорск, ул. Курчатова, 3',
        orgInn: '',
        orgPhone: '+7 (913) 517-71-71',
        city: 'Железногорск',
        warnDays: 30
      },
      types: [{
        id: 'improvement',
        name: 'Договор на благоустройство захоронения',
        prefix: 'БЛ',
        group: 'Памятники и благоустройство',
        fields: [],
        template: '1.2. Перечень работ: {{workList}}.'
      }],
      documents: []
    });
    const type = migrated.types.find((item) => item.id === 'improvement');
    assert.strictEqual(type.name, 'Договор благоустройства с рассрочкой');
    assert.ok(type.template.includes('ДОГОВОР РАССРОЧКИ'));
    assert.strictEqual(migrated.settings.orgInn, '245214242007');
    assert.strictEqual(migrated.settings.orgDirector, 'Булатова Дарья Степановна');
  });

  test('прайс-лист сохраняется и обновляет цену позиции', () => {
    const catalogItems = store.getPriceCatalog().flatMap((group) => group.items);
    assert.ok(catalogItems.some((item) => item.id === 'model-ic004'));
    const before = catalogItems
      .find((item) => item.id === 'laying-60');
    assert.ok(before);
    const result = store.savePriceItem('laying-60', { price: '4 250,50', unit: 'м²' });
    const after = result.catalog
      .flatMap((group) => group.items)
      .find((item) => item.id === 'laying-60');
    assert.strictEqual(after.price, 4250.5);
    assert.strictEqual(after.unit, 'м²');

    const reopened = new Store(dir);
    reopened.init();
    const persisted = reopened.getPriceCatalog()
      .flatMap((group) => group.items)
      .find((item) => item.id === 'laying-60');
    assert.strictEqual(persisted.price, 4250.5);
  });

  test('экспорт и импорт резервной копии', () => {
    const backup = store.exportJson();
    assert.ok(backup.data.documents.length >= 5);
    store.createDocument({ typeId: 'other', title: 'Временный', fields: { body: 'Текст' } });
    assert.ok(store.getDocuments().some((doc) => doc.title === 'Временный'));
    const stats = store.importJson(backup);
    assert.ok(stats.documents >= 5);
    assert.strictEqual(store.getDocuments().some((doc) => doc.title === 'Временный'), false);
  });

  test('настройки сохраняются с ограничением warnDays', () => {
    const settings = store.saveSettings({ warnDays: 999, markupPercent: 999, orgName: 'Тестовая организация' });
    assert.strictEqual(settings.warnDays, 365);
    assert.strictEqual(settings.markupPercent, 300);
    assert.strictEqual(settings.orgName, 'Тестовая организация');
  });

  test('данные перечитываются с диска', () => {
    const reopened = new Store(dir).init();
    assert.strictEqual(reopened.getSettings().orgName, 'Тестовая организация');
    assert.ok(reopened.getDocuments().length >= 5);
  });
} finally {
  setTimeout(() => {
    try { fs.rmSync(dir, { recursive: true, force: true }); } catch (_) { /* ignore */ }
  }, 10);
}

if (failures) {
  console.error(`\nПровалено тестов: ${failures}`);
  process.exit(1);
} else {
  console.log('\nВсе тесты хранилища пройдены.');
}
