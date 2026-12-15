(async () => {
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const assert = (condition, message) => {
    if (!condition) throw new Error(message);
  };
  const norm = (value) => String(value).replace(/\s+/g, ' ');

  navigate('#/edit/demo-improvement-1');
  await wait(700);
  openChecklistCalculator();
  await wait(400);

  const row = document.querySelector('.modal-estimate-row[data-item-id="laying-60"]');
  assert(row, 'Нет укладки 60×60 в модальном чек-листе');
  row.querySelector('[data-modal-toggle]').click();
  await wait(150);
  const qty = row.querySelector('[data-modal-qty]');
  assert(!qty.disabled, 'Количество не включилось');
  qty.value = '10';
  qty.dispatchEvent(new Event('input', { bubbles: true }));
  await wait(200);

  const total = document.querySelector('#modal-total').textContent;
  assert(norm(total).includes('37 000'), `Неверный итог: ${total}`);

  document.querySelector('#modal-apply').click();
  await wait(300);
  assert(document.querySelector('.modal-head h2').textContent.includes('Поставить цену'),
    'Не появился вопрос «Поставить цену?»');
  document.querySelector('#confirm-yes').click();
  await wait(500);

  const form = document.querySelector('#doc-form');
  const amount = Number(form.querySelector('[name="amount"]').value);
  const workList = form.querySelector('[name="field_workList"]').value;
  assert(amount === 101500, `Неверная сумма: ${amount}`);
  assert(workList.includes('Укладка керамогранита 60×60'), 'Нет работы в перечне');

  return { ok: true, total, amount };
})();
