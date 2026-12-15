'use strict';

const { app, BrowserWindow, ipcMain, dialog, shell, Menu } = require('electron');
const path = require('path');
const fs = require('fs');
const { Store } = require('./src/store');
const { uid } = require('./src/model');

app.setName('Ритуал-Док');
// Приложение работает только с локальными файлами. В части окружений Windows
// (терминальные сессии, виртуальные машины) Chromium sandbox не стартует,
// поэтому отключаем его, чтобы приложение запускалось стабильно.
app.commandLine.appendSwitch('no-sandbox');
if (process.env.RITUAL_USER_DATA) {
  app.setPath('userData', path.resolve(process.env.RITUAL_USER_DATA));
}

const APP_TITLE = 'Ритуал-Док — учёт документов';
const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

let store = null;
let mainWindow = null;

function dataDir() {
  return path.join(app.getPath('userData'), 'library');
}

function isInsideStore(target) {
  const root = path.resolve(store.dir) + path.sep;
  const resolved = path.resolve(String(target || ''));
  return resolved.startsWith(root);
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1480,
    height: 940,
    minWidth: 1120,
    minHeight: 680,
    backgroundColor: '#f3f5f9',
    title: APP_TITLE,
    show: false,
    autoHideMenuBar: true,
    icon: path.join(__dirname, 'assets', 'icon.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: true
    }
  });

  Menu.setApplicationMenu(null);
  mainWindow.loadFile(path.join(__dirname, 'renderer', 'index.html'));

  mainWindow.once('ready-to-show', () => mainWindow.show());
  mainWindow.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  mainWindow.webContents.on('will-navigate', (event, url) => {
    if (!url.startsWith('file://')) event.preventDefault();
  });

  setupTestMode(mainWindow);
}

function setupTestMode(win) {
  const shot = process.env.RITUAL_SHOT;
  if (!shot) return;

  win.webContents.once('did-finish-load', async () => {
    try {
      const route = process.env.RITUAL_ROUTE;
      if (route) {
        await win.webContents.executeJavaScript(`location.hash = ${JSON.stringify(route)}; true`);
      }
      await delay(450);
      let evalCode = process.env.RITUAL_EVAL || '';
      if (process.env.RITUAL_EVAL_FILE) {
        evalCode = fs.readFileSync(path.resolve(process.env.RITUAL_EVAL_FILE), 'utf8');
      }
      if (evalCode) {
        const result = await win.webContents.executeJavaScript(evalCode);
        if (process.env.RITUAL_EVAL_OUT) {
          fs.writeFileSync(process.env.RITUAL_EVAL_OUT, JSON.stringify(result, null, 2), 'utf8');
        }
      }
      await delay(Number(process.env.RITUAL_WAIT || 1600));
      const image = await win.webContents.capturePage();
      fs.mkdirSync(path.dirname(path.resolve(shot)), { recursive: true });
      fs.writeFileSync(path.resolve(shot), image.toPNG());

      if (process.env.RITUAL_PRINT_TEST) {
        const result = await win.webContents.executeJavaScript(`(async () => {
          const doc = state.documents[0];
          const res = await api.printPdf({ docId: doc.id, html: buildPrintHtml(doc) });
          return res;
        })()`);
        fs.writeFileSync(process.env.RITUAL_PRINT_TEST, JSON.stringify(result, null, 2), 'utf8');
      }
      app.exit(0);
    } catch (err) {
      console.error('TEST MODE FAILED:', err);
      app.exit(1);
    }
  });
}

async function buildPdf(html, pdfPath) {
  const win = new BrowserWindow({
    show: false,
    width: 1000,
    height: 1400,
    webPreferences: {
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false
    }
  });
  try {
    await win.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(html));
    await win.webContents
      .executeJavaScript('(document.fonts && document.fonts.ready) ? document.fonts.ready.then(() => true) : true')
      .catch(() => {});
    await delay(120);
    const pdf = await win.webContents.printToPDF({
      printBackground: true,
      preferCSSPageSize: true,
      displayHeaderFooter: true,
      headerTemplate: '<div></div>',
      footerTemplate: '<div style="width:100%; text-align:center; font-family:\'Times New Roman\', serif; font-size:8pt; color:#666;">Страница <span class="pageNumber"></span> из <span class="totalPages"></span></div>'
    });
    fs.writeFileSync(pdfPath, pdf);
  } finally {
    if (!win.isDestroyed()) win.destroy();
  }
}

function registerIpc() {
  ipcMain.handle('data:load', () => ({
    settings: store.getSettings(),
    types: store.getTypes(),
    documents: store.getDocuments(),
    priceCatalog: store.getPriceCatalog(),
    app: {
      name: app.getName(),
      version: app.getVersion(),
      dataDir: store.dir,
      electron: process.versions.electron,
      platform: process.platform
    }
  }));

  ipcMain.handle('doc:create', (_event, payload) => {
    const doc = store.createDocument(payload || {});
    return doc;
  });

  ipcMain.handle('doc:update', (_event, id, payload, options) => {
    const result = store.updateDocument(String(id), payload || {}, options || {});
    return { doc: result.doc, changed: result.changed };
  });

  ipcMain.handle('doc:delete', (_event, id) => {
    const doc = store.deleteDocument(String(id));
    for (const dir of [
      path.join(store.dir, 'versions', doc.id),
      path.join(store.dir, 'attachments', doc.id)
    ]) {
      fs.rmSync(dir, { recursive: true, force: true });
    }
    return true;
  });

  ipcMain.handle('demo:clear', () => {
    const removed = store.deleteDemoDocuments();
    for (const doc of removed) {
      for (const dir of [
        path.join(store.dir, 'versions', doc.id),
        path.join(store.dir, 'attachments', doc.id)
      ]) {
        fs.rmSync(dir, { recursive: true, force: true });
      }
    }
    return { removed: removed.length };
  });

  ipcMain.handle('doc:attach', async (_event, docId) => {
    const doc = store.findDoc(String(docId));
    const result = await dialog.showOpenDialog(mainWindow, {
      title: 'Прикрепить документ',
      buttonLabel: 'Прикрепить',
      properties: ['openFile', 'multiSelections'],
      filters: [
        { name: 'Документы и изображения', extensions: ['pdf', 'doc', 'docx', 'xls', 'xlsx', 'rtf', 'odt', 'txt', 'jpg', 'jpeg', 'png', 'tif', 'tiff'] },
        { name: 'Все файлы', extensions: ['*'] }
      ]
    });
    if (result.canceled || !result.filePaths.length) return { canceled: true, doc };

    const dir = path.join(store.dir, 'attachments', doc.id);
    fs.mkdirSync(dir, { recursive: true });
    const added = [];
    for (const source of result.filePaths) {
      const stat = fs.statSync(source);
      if (stat.size > 80 * 1024 * 1024) {
        throw new Error(`Файл «${path.basename(source)}» больше 80 МБ`);
      }
      const safeName = path.basename(source).replace(/[\\/:*?"<>|]/g, '_');
      const target = path.join(dir, `${uid('file')}_${safeName}`);
      fs.copyFileSync(source, target);
      added.push({
        id: uid('att'),
        name: path.basename(source),
        path: target,
        originalPath: source,
        size: stat.size,
        addedAt: new Date().toISOString()
      });
    }
    const updated = store.addAttachments(doc.id, added);
    return { canceled: false, doc: updated, added };
  });

  ipcMain.handle('doc:remove-attachment', (_event, docId, attachmentId) => {
    const { doc, removed } = store.removeAttachment(String(docId), String(attachmentId));
    try { fs.rmSync(removed.path, { force: true }); } catch (_) { /* ignore */ }
    return doc;
  });

  ipcMain.handle('file:open', async (_event, target) => {
    if (!isInsideStore(target) || !fs.existsSync(target)) throw new Error('Файл не найден в папке данных');
    const error = await shell.openPath(target);
    if (error) throw new Error(error);
    return true;
  });

  ipcMain.handle('file:reveal', (_event, target) => {
    if (!isInsideStore(target) || !fs.existsSync(target)) throw new Error('Файл не найден в папке данных');
    shell.showItemInFolder(target);
    return true;
  });

  ipcMain.handle('print:pdf', async (_event, payload) => {
    const docId = String((payload && payload.docId) || '');
    const html = String((payload && payload.html) || '');
    if (!docId) throw new Error('Не указан документ для печати');
    if (!html || html.length > 8 * 1024 * 1024) throw new Error('Некорректное содержимое документа');

    const { doc, version } = store.addPrintVersion(docId);
    const dir = path.join(store.dir, 'versions', docId);
    fs.mkdirSync(dir, { recursive: true });
    const pdfPath = path.join(dir, `${version.id}.pdf`);
    try {
      await buildPdf(html, pdfPath);
    } catch (error) {
      store.removeVersion(doc.id, version.id);
      throw error;
    }
    const updated = store.markVersionPrinted(docId, version.id, pdfPath);
    return { doc: updated, versionId: version.id, pdfPath };
  });

  ipcMain.handle('estimate:print', async (_event, payload) => {
    const html = String((payload && payload.html) || '');
    if (!html || html.length > 8 * 1024 * 1024) throw new Error('Некорректное содержимое сметы');
    const dir = path.join(store.dir, 'estimates');
    fs.mkdirSync(dir, { recursive: true });
    const rawName = String((payload && payload.number) || 'Смета')
      .replace(/[\\/:*?"<>|]/g, '_')
      .slice(0, 80) || 'Смета';
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    const pdfPath = path.join(dir, `${rawName}_${stamp}.pdf`);
    await buildPdf(html, pdfPath);
    const openError = await shell.openPath(pdfPath);
    return { pdfPath, openError: openError || '' };
  });

  ipcMain.handle('type:save', (_event, payload) => store.saveType(payload || {}));
  ipcMain.handle('type:delete', (_event, id) => store.deleteType(String(id)));
  ipcMain.handle('settings:save', (_event, payload) => store.saveSettings(payload || {}));
  ipcMain.handle('price:save', (_event, id, patch) => store.savePriceItem(String(id), patch || {}));

  ipcMain.handle('backup:export', async () => {
    const result = await dialog.showSaveDialog(mainWindow, {
      title: 'Сохранить резервную копию',
      defaultPath: path.join(app.getPath('documents'), `ritual-doc-backup-${new Date().toISOString().slice(0, 10)}.json`),
      filters: [{ name: 'Резервная копия', extensions: ['json'] }]
    });
    if (result.canceled || !result.filePath) return { canceled: true };
    fs.writeFileSync(result.filePath, JSON.stringify(store.exportJson(), null, 2), 'utf8');
    return { canceled: false, path: result.filePath };
  });

  ipcMain.handle('backup:export-full', async () => {
    const result = await dialog.showOpenDialog(mainWindow, {
      title: 'Выберите папку для полной копии',
      buttonLabel: 'Сохранить копию сюда',
      properties: ['openDirectory', 'createDirectory']
    });
    if (result.canceled || !result.filePaths.length) return { canceled: true };
    const stamp = new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-');
    const target = path.join(result.filePaths[0], `Ритуал-Док-backup-${stamp}`);
    if (path.resolve(target).startsWith(path.resolve(store.dir) + path.sep)) {
      throw new Error('Выберите папку вне папки данных приложения');
    }
    fs.cpSync(store.dir, target, { recursive: true });
    return { canceled: false, path: target };
  });

  ipcMain.handle('backup:import', async () => {
    const result = await dialog.showOpenDialog(mainWindow, {
      title: 'Выберите резервную копию',
      properties: ['openFile'],
      filters: [{ name: 'Резервная копия', extensions: ['json'] }]
    });
    if (result.canceled || !result.filePaths.length) return { canceled: true };
    const raw = JSON.parse(fs.readFileSync(result.filePaths[0], 'utf8'));
    const stats = store.importJson(raw);
    return { canceled: false, stats };
  });

  ipcMain.handle('data:open-folder', async () => {
    const error = await shell.openPath(store.dir);
    if (error) throw new Error(error);
    return true;
  });
}

const gotLock = app.requestSingleInstanceLock();
if (!gotLock && !process.env.RITUAL_SHOT) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });

  app.whenReady().then(() => {
    try {
      store = new Store(dataDir());
      store.init();
    } catch (error) {
      dialog.showErrorBox('Не удалось открыть базу документов', error.message);
      app.quit();
      return;
    }
    registerIpc();
    createWindow();

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow();
    });
  });
}

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
