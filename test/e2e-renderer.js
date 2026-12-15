(async () => {
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const assert = (condition, message) => {
    if (!condition) throw new Error(message);
  };
  const byAction = (action, root = document) => root.querySelector(`[data-action="${action}"]`);

  navigate('#/new/funeral-services');
  await wait(600);

  let form = document.querySelector('#doc-form');
  assert(form, 'Форма нового документа не открылась');
  form.querySelector('[name="title"]').value = 'E2E договор ритуальных услуг';
  form.querySelector('[name="counterparty"]').value = 'ООО «Тест-Смарт»';
  form.querySelector('[name="endDate"]').value = '2027-01-15';
  form.querySelector('[name="amount"]').value = '125000';
  form.querySelector('[name="field_deceasedName"]').value = 'Петров Пётр Петрович';
  form.querySelector('[name="field_ceremonyDate"]').value = '2026-12-06';
  form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
  await wait(1500);

  const created = state.documents.find((doc) => doc.title === 'E2E договор ритуальных услуг');
  assert(created, 'Документ не создался');
  assert(/^РУ-\d{4}-0002$/.test(created.number), `Неверный номер: ${created.number}`);
  assert(created.versions.length === 1, 'Не создана первая версия');
  assert(location.hash === `#/doc/${created.id}`, 'Не выполнен переход к документу');

  navigate(`#/edit/${created.id}`);
  await wait(600);

  form = document.querySelector('#doc-form');
  assert(form, 'Форма редактирования не открылась');
  form.querySelector('[name="note"]').value = 'Изменено в E2E-проверке';
  form.querySelector('[name="amount"]').value = '130 000';
  form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
  await wait(1500);

  const edited = getDoc(created.id);
  assert(edited.versions.length === 2, `Ожидалось 2 версии, получено ${edited.versions.length}`);
  assert(edited.note.includes('E2E'), 'Примечание не сохранилось');
  assert(edited.amount === 130000, `Сумма не сохранилась: ${edited.amount}`);

  const printResult = await api.printPdf({ docId: edited.id, html: buildPrintHtml(edited) });
  assert(printResult.pdfPath, 'PDF не сформирован');
  replaceDoc(printResult.doc);
  const printedDoc = getDoc(created.id);
  assert(printedDoc.versions.length === 3, 'Печать не создала версию');
  const printedVersion = printedDoc.versions.find((version) => version.id === printResult.versionId);
  assert(printedVersion && printedVersion.pdfPath, 'PDF не привязан к версии');

  navigate(`#/doc/${created.id}`);
  await wait(600);
  const archiveButton = byAction('archive-doc');
  assert(archiveButton, 'Кнопка архива не найдена');
  archiveButton.click();
  await wait(800);
  assert(getDoc(created.id).status === 'archived', 'Документ не перемещён в архив');

  await api.deleteDoc(created.id);

  return {
    ok: true,
    number: created.number,
    versions: printedDoc.versions.length,
    pdfPath: printResult.pdfPath,
    archived: true
  };
})();
