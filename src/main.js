// Главная часть программы: открывает окно и хранит сквиши на компьютере.
const { app, BrowserWindow, ipcMain, Menu } = require('electron');
const path = require('path');
const fs = require('fs');

// Сквиши лежат в папке пользователя, а не рядом с кодом.
// Поэтому при обновлении программы они НЕ пропадают.
const dataFile = () => path.join(app.getPath('userData'), 'squishes.json');

function loadData() {
  try {
    return JSON.parse(fs.readFileSync(dataFile(), 'utf8'));
  } catch {
    return { version: 1, squishes: [] };
  }
}

function saveData(data) {
  const file = dataFile();
  fs.mkdirSync(path.dirname(file), { recursive: true });
  // Сначала делаем запасную копию, потом записываем новое.
  if (fs.existsSync(file)) fs.copyFileSync(file, file + '.backup');
  const tmp = file + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2), 'utf8');
  fs.renameSync(tmp, file);
}

ipcMain.handle('squish:load', () => loadData());
ipcMain.handle('squish:save', (_e, data) => {
  saveData(data);
  return true;
});

function createWindow() {
  const win = new BrowserWindow({
    width: 1100,
    height: 720,
    minWidth: 900,
    minHeight: 600,
    title: 'Squish',
    backgroundColor: '#fff4fb',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
    },
  });
  win.loadFile(path.join(__dirname, 'index.html'));
}

Menu.setApplicationMenu(null);
app.whenReady().then(createWindow);
app.on('window-all-closed', () => app.quit());
