(async () => {
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const assert = (condition, message) => {
    if (!condition) throw new Error(message);
  };
  navigate('#/calculator');
  await wait(700);

  const model = document.querySelector('.estimate-row[data-item-id="model-ic004"]');
  const price = model.querySelector('[data-price-id="model-ic004"][data-price-field="price"]');
  price.value = '100000';
  price.dispatchEvent(new Event('change', { bubbles: true }));
  await wait(500);
  model.querySelector('[data-estimate-toggle]').click();
  await wait(150);

  const service = document.querySelector('.estimate-row[data-item-id="laying-60"]');
  service.querySelector('[data-estimate-toggle]').click();
  const qty = service.querySelector('[data-estimate-qty]');
  qty.value = '10';
  qty.dispatchEvent(new Event('input', { bubbles: true }));
  await wait(300);

  const html = estimatePrintHtml('СМ-2026-0001', '14.12.2026', 'Иванов И.И.', 'Кладбище, участок 1');
  assert(html.includes('Модель IC004'), 'В PDF-смете нет модели');
  assert(html.replace(/\s+/g, ' ').includes('160 000'), 'В PDF-смете нет суммы модели');
  assert(html.replace(/\s+/g, ' ').includes('197 000'), 'В PDF-смете нет общего итога');

  const result = await api.printEstimate({ html, number: 'СМ-2026-0001' });
  assert(result.pdfPath, 'Не получен путь PDF');
  return { ok: true, pdfPath: result.pdfPath, openError: result.openError || '' };
})();
