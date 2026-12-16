const { app, BrowserWindow, Menu } = require('electron');
const path = require('node:path');

const website = 'https://project-blue-fe.onrender.com/';
const origin = new URL(website).origin;
const offlinePage = 'data:text/html;charset=utf-8,' + encodeURIComponent(`
  <!doctype html><html lang="en"><meta charset="utf-8">
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'">
  <title>Priority Desk</title>
  <style>body{font:16px system-ui;color:#14213d;background:#f7f8fb;padding:48px}
    a{display:inline-block;padding:10px 16px;background:#246bfe;color:white;border-radius:8px;text-decoration:none}</style>
  <h1>Couldn't reach Priority Desk</h1>
  <p>Check your internet connection and try again.</p>
  <a href="${website}">Try again</a></html>
`);

function openWindow() {
  const window = new BrowserWindow({
    title: 'Priority Desk',
    width: 1280,
    height: 850,
    minWidth: 360,
    minHeight: 540,
    icon: path.join(__dirname, 'assets', 'priority-desk.ico'),
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true
    }
  });
  const contents = window.webContents;
  function restrictNavigation(event) {
    if (URL.parse(event.url)?.origin !== origin) event.preventDefault();
  }
  contents.on('will-navigate', restrictNavigation);
  contents.on('will-redirect', restrictNavigation);
  contents.setWindowOpenHandler(() => ({ action: 'deny' }));
  contents.session.setPermissionRequestHandler((_, permission, callback) => callback(false));
  contents.session.setPermissionCheckHandler(() => false);
  contents.on('did-fail-load', (_, code, description, url, isMainFrame) => {
    if (isMainFrame && code !== -3 && URL.parse(url)?.origin === origin) {
      window.loadURL(offlinePage).catch(() => {});
    }
  });
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    { label: 'File', submenu: [{ role: 'quit' }] },
    {
      label: 'View',
      submenu: [
        { label: 'Reload Priority Desk', accelerator: 'Ctrl+R', click: () => window.loadURL(website).catch(() => {}) },
        { type: 'separator' }, { role: 'resetZoom' }, { role: 'zoomIn' }, { role: 'zoomOut' }
      ]
    }
  ]));
  window.loadURL(website).catch(() => {});
}

if (require('electron-squirrel-startup') || !app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.setAppUserModelId('com.squirrel.PriorityDesk.PriorityDesk');
  app.whenReady().then(openWindow);
  app.on('second-instance', () => {
    const [window] = BrowserWindow.getAllWindows();
    if (window?.isMinimized()) window.restore();
    window?.focus();
  });
  app.on('window-all-closed', () => app.quit());
}
