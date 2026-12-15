(async () => {
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const assert = (condition, message) => {
    if (!condition) throw new Error(message);
  };
  const norm = (value) => String(value).replace(/\s+/g, ' ');
  const money = (value) => Number(String(value).replace(/[^\d,.-]/g, '').replace(',', '.'));

  navigate('#/calculator');
  await wait(700);

  const modelRow = document.querySelector('.estimate-row[data-item-id="model-ic004"]');
  assert(modelRow, 'Нет модели IC004 в чек-листе');
  const modelPrice = modelRow.querySelector('[data-price-id="model-ic004"][data-price-field="price"]');
  modelPrice.value = '100000';
  modelPrice.dispatchEvent(new Event('change', { bubbles: true }));
  await wait(500);

  modelRow.querySelector('[data-estimate-toggle]').click();
  await wait(200);
  const modelQty = modelRow.querySelector('[data-estimate-qty]');
  assert(!modelQty.disabled, 'Количество не включилось после выбора');
  modelQty.value = '1';
  modelQty.dispatchEvent(new Event('input', { bubbles: true }));
  await wait(200);

  assert(money(document.querySelector('#estimate-base').textContent) === 100000,
    'Неверная сумма без наценки');
  assert(money(document.querySelector('#estimate-markup').textContent) === 60000,
    'Неверная наценка 60%');
  assert(money(document.querySelector('#estimate-total').textContent) === 160000,
    'Неверный итог с наценкой');

  const serviceRow = document.querySelector('.estimate-row[data-item-id="laying-60"]');
  assert(serviceRow, 'Нет услуги укладки');
  serviceRow.querySelector('[data-estimate-toggle]').click();
  const serviceQty = serviceRow.querySelector('[data-estimate-qty]');
  serviceQty.value = '10';
  serviceQty.dispatchEvent(new Event('input', { bubbles: true }));
  await wait(300);

  assert(money(document.querySelector('#estimate-total').textContent) === 197000,
    'Неверный итог по двум позициям');

  document.querySelector('#estimate-create').click();
  await wait(700);

  assert(location.hash === '#/new/improvement', `Не открылся договор: ${location.hash}`);
  const form = document.querySelector('#doc-form');
  assert(form, 'Нет формы договора');
  const amount = Number(form.querySelector('[name="amount"]').value);
  const prepayment = Number(form.querySelector('[name="field_prepayment"]').value);
  const workList = form.querySelector('[name="field_workList"]').value;

  assert(amount === 197000, `Неверная сумма договора: ${amount}`);
  assert(prepayment === 98500, `Неверный аванс: ${prepayment}`);
  assert(workList.includes('Модель IC004'), 'В договоре нет модели');
  assert(workList.includes('Укладка керамогранита 60×60'), 'В договоре нет услуги');
  assert(norm(workList).includes('160 000'), 'В договоре нет цены модели');

  return { ok: true, amount, prepayment, workList };
})();
