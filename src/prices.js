'use strict';

/*
 * Прайс-лист из действующего договора благоустройства места захоронения.
 * Единицы: м², п.м., шт, ч, компл.
 * Цены и единицы можно менять в приложении — они сохраняются в данных.
 */
const DEFAULT_PRICE_CATALOG = [
  {
    group: 'Модели памятников (комплекты)',
    items: [
      { id: 'model-ic004', name: 'Модель IC004', unit: 'компл.', price: 0, markup: true, model: true, specs: 'Стела 1200×700×70; тумба 800×200×140; надгробные плиты 1000×500×30 и 1100×200×50.' },
      { id: 'model-ic019', name: 'Модель IC019', unit: 'компл.', price: 0, markup: true, model: true, specs: 'Основная стела 1100×550×70; колонна 1380×290×90; подставка 900×250×140; надгробная плита 1000×750×30.' },
      { id: 'model-ic017', name: 'Модель IC017', unit: 'компл.', price: 0, markup: true, model: true, specs: 'Стела 1200×600×70; прикладная стела 1300×300×30; подставка 800×140×200; плиты 1200×800×30 и 760×400×30.' },
      { id: 'model-ic001', name: 'Модель IC001', unit: 'компл.', price: 0, markup: true, model: true, specs: 'Стела 1000×500×70 — 2 шт.; колонна 1100×270×90; подставки 1300×200×90 и 1400×240×120; надгробная плита 1000×500×30; цветник в комплекте.' },
      { id: 'model-ic013', name: 'Модель IC013', unit: 'компл.', price: 0, markup: true, model: true, specs: 'Стела 1300×600×70; подставка под колонну 120×120×50; колонна 1200×100×100; подставка 1120×420×90; крыша 1120×430×70; надгробная плита 1200×1000×30.' },
      { id: 'model-ic026', name: 'Модель IC026', unit: 'компл.', price: 0, markup: true, model: true, specs: 'Основная стела 1100×550×70; прикладная стела 1150×250×30; столб 1200×150×90; подставка 900×200×140; плиты 1200×900×30 и фигурная 860×800×30.' },
      { id: 'model-ic025', name: 'Модель IC025', unit: 'компл.', price: 0, markup: true, model: true, specs: 'Основная стела 1100×600×70; прикладная стела 1150×200×50; столб 1100×100×50; подставка 700×200×140; плита 1200×700×30; фигурные плиты 600×400×30 — 2 шт.' },
      { id: 'model-ic031', name: 'Модель IC031', unit: 'компл.', price: 0, markup: true, model: true, specs: 'Основная стела 1200×550×70; прикладная стела 1100×550×50; подставка 700×200×140; плита 1200×700×30; фигурная плита 660×680×30.' },
      { id: 'model-ic040', name: 'Модель IC040', unit: 'компл.', price: 0, markup: true, model: true, specs: 'Комплекс 1490×800×750.' },
      { id: 'model-ic041', name: 'Модель IC041', unit: 'компл.', price: 0, markup: true, model: true, specs: 'Комплекс 1440×800×800.' },
      { id: 'model-ic008', name: 'Модель IC008', unit: 'компл.', price: 0, markup: true, model: true, specs: 'Комплекс 1340×700×1200.' }
    ]
  },
  {
    group: 'Демонтаж и подготовка',
    items: [
      { id: 'demontage', name: 'Демонтажные работы', unit: 'ч', price: 1300 },
      { id: 'planning', name: 'Планировка', unit: 'ч', price: 2900 },
      { id: 'gravel', name: 'Отсыпка щебнем, работа', unit: 'компл.', price: 6000 },
      { id: 'base-100', name: 'Изготовление бетонного основания 100 см', unit: 'шт', price: 3300 },
      { id: 'base-150', name: 'Изготовление бетонного основания 150 см', unit: 'шт', price: 4350 },
      { id: 'base-materials', name: 'Материалы для бетонного основания', unit: 'компл.', price: 4500 }
    ]
  },
  {
    group: 'Плитка, керамогранит и облицовка',
    items: [
      { id: 'glue', name: 'Клей плиточный влагостойкий', unit: 'шт', price: 2000 },
      { id: 'porcelain-30', name: 'Керамогранит 30×30, матовый', unit: 'м²', price: 1900 },
      { id: 'porcelain-60', name: 'Керамогранит 60×60, матовый', unit: 'м²', price: 4500 },
      { id: 'porcelain-60-gloss', name: 'Керамогранит 60×60, глянец', unit: 'м²', price: 5000 },
      { id: 'laying-30', name: 'Укладка керамогранита 30×30', unit: 'м²', price: 2800 },
      { id: 'laying-60', name: 'Укладка керамогранита 60×60', unit: 'м²', price: 3700 },
      { id: 'blind-area', name: 'Бетонная отмостка по основанию могилы', unit: 'п.м.', price: 3000 },
      { id: 'ends-30', name: 'Облицовка торцов 30×30', unit: 'п.м.', price: 1000 },
      { id: 'ends-60', name: 'Облицовка торцов 60×60', unit: 'п.м.', price: 2000 }
    ]
  },
  {
    group: 'Памятник и гравировка',
    items: [
      { id: 'monument', name: 'Памятник (цена по запросу)', unit: 'шт', price: 0, markup: true, specs: 'Цена по запросу; наценка 60% применяется автоматически.' },
      { id: 'stele-install', name: 'Установка стелы и тумбы до 1000', unit: 'шт', price: 9900 },
      { id: 'engraving', name: 'Гравировка стелы до 1 м, стандарт', unit: 'шт', price: 9950 },
      { id: 'epitaph', name: 'Эпитафия, 1 строка (до 4 слов)', unit: 'шт', price: 1500 },
      { id: 'sketch', name: 'Эскиз стелы, шрифт', unit: 'шт', price: 0 }
    ]
  },
  {
    group: 'Оградка, цветник и малые формы',
    items: [
      { id: 'flowerbed', name: 'Цветник (цена по запросу)', unit: 'шт', price: 0 },
      { id: 'flowerbed-install', name: 'Установка цветника, стандарт', unit: 'шт', price: 2900 },
      { id: 'fence', name: 'Оградка (комплект, цена по запросу)', unit: 'компл.', price: 0 },
      { id: 'corner-install', name: 'Установка угла', unit: 'шт', price: 2800 },
      { id: 'fence-ground', name: 'Установка оградки в земельный участок', unit: 'п.м.', price: 600 },
      { id: 'fence-tile', name: 'Установка оградки в плитку с бурением', unit: 'п.м.', price: 1200 },
      { id: 'vase', name: 'Вазон (цена по запросу)', unit: 'шт', price: 0 },
      { id: 'vase-install', name: 'Установка вазона', unit: 'шт', price: 1800 },
      { id: 'bench', name: 'Лавка (цена по запросу)', unit: 'шт', price: 0 },
      { id: 'bench-install', name: 'Установка лавки в плитку с бурением', unit: 'шт', price: 2800 },
      { id: 'table', name: 'Стол (цена по запросу)', unit: 'шт', price: 0 },
      { id: 'table-install', name: 'Установка стола', unit: 'шт', price: 2800 }
    ]
  },
  {
    group: 'Прочие работы и материалы',
    items: [
      { id: 'brick', name: 'Кирпич с рванной поверхностью', unit: 'шт', price: 150 },
      { id: 'brick-laying', name: 'Укладка кирпича с цементом', unit: 'шт', price: 250 },
      { id: 'lawn', name: 'Газон (укладка)', unit: 'м²', price: 3200 },
      { id: 'grave-place', name: 'Место под захоронение', unit: 'шт', price: 5800 },
      { id: 'marble-chip', name: 'Мраморная крошка, мешок 50 кг', unit: 'шт', price: 2200 },
      { id: 'marble-grave', name: 'Мраморная крошка в место захоронения', unit: 'шт', price: 4400 },
      { id: 'frame', name: 'Металлический каркас под памятник', unit: 'шт', price: 5000 },
      { id: 'custom', name: 'Произвольная позиция', unit: 'м²', price: 0, custom: true }
    ]
  }
];

module.exports = { DEFAULT_PRICE_CATALOG };
