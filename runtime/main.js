'use strict';

const { app, BrowserWindow, ipcMain, screen, Tray, Menu, nativeImage, shell, Notification } = require('electron');
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const PROJECT_ROOT = path.resolve(__dirname, '..');
const ASSETS_DIR = path.join(PROJECT_ROOT, 'assets');
const CONFIG_PATH = path.join(ASSETS_DIR, 'config.json');
const RUNTIME_BRIDGE_PATH = path.join(PROJECT_ROOT, 'runtime_bridge.json');
const DEBUG_LOG_PATH = path.join(PROJECT_ROOT, 'pet_debug.log');
const START_VBS_PATH = path.join(PROJECT_ROOT, 'scripts', 'launch_silent.vbs');
const RUN_REG_KEY = 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Run';
const RUN_REG_NAME = 'AntigravityPet';

/** @type {Map<string, BrowserWindow>} */
const windows = new Map();
/** @type {Map<string, boolean>} */
const windowIgnoreState = new Map();
/** @type {Map<string, {dragging:boolean, regions:Array<{x:number,y:number,w:number,h:number}>}>} */
const inputStateMap = new Map();
let tray = null;
let isQuitting = false;
let alwaysOnTop = true;

function logDebug(msg) {
  try {
    fs.appendFileSync(DEBUG_LOG_PATH, `[${new Date().toISOString()}] ${msg}\n`, 'utf-8');
  } catch {}
}

process.on('uncaughtException', (err) => logDebug('UNCAUGHT: ' + ((err && err.stack) || err)));
process.on('unhandledRejection', (err) => logDebug('UNHANDLED: ' + ((err && err.stack) || err)));

function getBridgeUrl() {
  if (process.env.ANTIGRAVITY_PET_BRIDGE_URL) {
    return process.env.ANTIGRAVITY_PET_BRIDGE_URL;
  }
  try {
    if (fs.existsSync(RUNTIME_BRIDGE_PATH)) {
      const info = JSON.parse(fs.readFileSync(RUNTIME_BRIDGE_PATH, 'utf-8'));
      if (info && info.url) return info.url;
    }
  } catch {}
  return 'http://127.0.0.1:17340';
}

function readConfig() {
  try {
    return JSON.parse(fs.readFileSync(CONFIG_PATH, 'utf-8'));
  } catch {
    return {
      petName: 'Gemini 娘',
      size: 196,
      opacity: 1.0,
      roamEnabled: true,
      physicsEnabled: true,
      soundEnabled: true,
      soundVolume: 0.3,
      bubbleOpacity: 0.74,
      bubbleFontSize: 12.5,
      notifyEnabled: true,
      multiMonitor: true,
      bubbleDurationMs: 5500,
      chatterIntervalSec: 55,
      gravity: 1550,
      bounce: 0.42,
      friction: 0.94,
      alwaysOnTop: true,
      lines: {},
    };
  }
}

function saveConfig(patch) {
  const next = { ...readConfig(), ...patch };
  try {
    fs.writeFileSync(CONFIG_PATH, JSON.stringify(next, null, 2) + '\n', 'utf-8');
  } catch {}
  return next;
}

function isAutoStartEnabled() {
  if (process.platform !== 'win32') return false;
  try {
    execFileSync('reg', ['query', RUN_REG_KEY, '/v', RUN_REG_NAME], { stdio: 'ignore', windowsHide: true });
    return true;
  } catch {
    return false;
  }
}

function setAutoStartEnabled(enabled) {
  if (process.platform !== 'win32') return false;
  try {
    if (enabled) {
      const cmd = `wscript.exe "${START_VBS_PATH}"`;
      execFileSync('reg', ['add', RUN_REG_KEY, '/v', RUN_REG_NAME, '/t', 'REG_SZ', '/d', cmd, '/f'], {
        stdio: 'ignore',
        windowsHide: true,
      });
    } else {
      execFileSync('reg', ['delete', RUN_REG_KEY, '/v', RUN_REG_NAME, '/f'], {
        stdio: 'ignore',
        windowsHide: true,
      });
    }
    return isAutoStartEnabled();
  } catch (err) {
    logDebug('AUTOSTART_ERR: ' + String(err));
    return false;
  }
}

function scanAssetsForRole(role) {
  const spritesDir = role === 'fish' ? path.join(ASSETS_DIR, 'fish') : path.join(ASSETS_DIR, 'sprites');
  const webmDir = role === 'fish' ? path.join(ASSETS_DIR, 'fish_webm') : path.join(ASSETS_DIR, 'webm');
  const soundsDir = path.join(ASSETS_DIR, 'sounds');
  const sprites = {};
  const webm = {};
  const sounds = {};

  if (fs.existsSync(spritesDir)) {
    for (const f of fs.readdirSync(spritesDir)) {
      const m = f.match(/^(.+)\.(png|webp|gif)$/i);
      if (m) sprites[m[1].toLowerCase()] = pathToFileURL(path.join(spritesDir, f)).href;
    }
  }
  if (fs.existsSync(webmDir)) {
    for (const f of fs.readdirSync(webmDir)) {
      const m = f.match(/^(.+)\.(webm|mov)$/i);
      if (m) webm[m[1].toLowerCase()] = pathToFileURL(path.join(webmDir, f)).href;
    }
  }
  if (fs.existsSync(soundsDir)) {
    for (const f of fs.readdirSync(soundsDir)) {
      const m = f.match(/^(.+)\.(wav|mp3|ogg)$/i);
      if (m) sounds[m[1].toLowerCase()] = pathToFileURL(path.join(soundsDir, f)).href;
    }
  }
  return { sprites, webm, sounds };
}

function getDesktopGeometry() {
  const all = screen.getAllDisplays();
  const primary = screen.getPrimaryDisplay();
  const areas = all.map((d) => ({ ...d.workArea, id: d.id, isPrimary: d.id === primary.id }));
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const a of areas) {
    if (a.x < minX) minX = a.x;
    if (a.y < minY) minY = a.y;
    if (a.x + a.width > maxX) maxX = a.x + a.width;
    if (a.y + a.height > maxY) maxY = a.y + a.height;
  }
  return {
    primary: primary.workArea,
    union: { x: minX, y: minY, width: maxX - minX, height: maxY - minY },
    displays: areas,
  };
}

function computeWinSize(petSize) {
  const sz = Math.max(96, Math.min(340, Number(petSize) || 196));
  return {
    width: sz + 220,
    height: sz + 174,
  };
}

function createPetWindow(role = 'main') {
  if (windows.has(role)) {
    const existing = windows.get(role);
    if (existing && !existing.isDestroyed()) {
      existing.showInactive();
      existing.setAlwaysOnTop(true, 'screen-saver');
      return existing;
    }
  }

  const cfg = readConfig();
  const geo = getDesktopGeometry();
  const wa = geo.primary;
  const sz = role === 'fish' ? Math.round((cfg.size || 196) * 0.92) : (cfg.size || 196);
  const { width, height } = computeWinSize(sz);
  const startX = role === 'fish'
    ? Math.max(wa.x, wa.x + 120)
    : Math.max(wa.x, wa.x + wa.width - width - 16);
  const startY = Math.max(wa.y, wa.y + wa.height - height);

  const w = new BrowserWindow({
    x: Math.round(startX),
    y: Math.round(startY),
    width,
    height,
    transparent: true,
    frame: false,
    hasShadow: false,
    resizable: false,
    maximizable: false,
    minimizable: false,
    skipTaskbar: true,
    alwaysOnTop: true,
    focusable: true,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      backgroundThrottling: false,
    },
  });

  w.setAlwaysOnTop(true, 'screen-saver');
  w.setIgnoreMouseEvents(true, { forward: true });
  windowIgnoreState.set(role, true);
  inputStateMap.set(role, { dragging: false, regions: [] });

  w.once('ready-to-show', () => {
    w.showInactive();
    w.setAlwaysOnTop(true, 'screen-saver');
    logDebug(`READY[${role}] bounds=${JSON.stringify(w.getBounds())}`);
  });

  w.loadFile(path.join(__dirname, 'index.html'), { query: { role } });
  windows.set(role, w);

  w.on('closed', () => {
    windows.delete(role);
    windowIgnoreState.delete(role);
    inputStateMap.delete(role);
    refreshTrayMenu();
  });

  refreshTrayMenu();
  return w;
}

function updateClickThroughForAll() {
  let cursor;
  try {
    cursor = screen.getCursorScreenPoint();
  } catch {
    return;
  }
  const cfg = readConfig();
  const petSz = Math.max(96, Math.min(340, Number(cfg.size) || 196));

  for (const [role, w] of windows.entries()) {
    if (!w || w.isDestroyed() || !w.isVisible()) continue;
    const ist = inputStateMap.get(role) || { dragging: false, regions: [] };
    if (ist.dragging) {
      if (windowIgnoreState.get(role) !== false) {
        w.setIgnoreMouseEvents(false);
        windowIgnoreState.set(role, false);
      }
      continue;
    }

    const b = w.getBounds();
    const rx = cursor.x - b.x;
    const ry = cursor.y - b.y;
    let hit = false;

    if (rx >= 0 && rx <= b.width && ry >= 0 && ry <= b.height) {
      // Tight hitbox around actual chibi character body (centered horizontally, anchored at bottom)
      const bodyW = petSz * 0.62;
      const bodyH = petSz * 0.88;
      const bodyLeft = (b.width - bodyW) * 0.5;
      const bodyTop = b.height - 10 - bodyH;
      if (rx >= bodyLeft && rx <= bodyLeft + bodyW && ry >= bodyTop && ry <= bodyTop + bodyH) {
        hit = true;
      }

      // Also capture clicks on active interactive UI (quick input box / todo chips)
      if (!hit && Array.isArray(ist.regions)) {
        for (const r of ist.regions) {
          if (rx >= r.x && rx <= r.x + r.w && ry >= r.y && ry <= r.y + r.h) {
            hit = true;
            break;
          }
        }
      }
    }

    const wantIgnore = !hit;
    if (windowIgnoreState.get(role) !== wantIgnore) {
      if (wantIgnore) w.setIgnoreMouseEvents(true, { forward: true });
      else w.setIgnoreMouseEvents(false);
      windowIgnoreState.set(role, wantIgnore);
    }
  }
}

function broadcastToAllWindows(channel, payload) {
  for (const w of windows.values()) {
    if (w && !w.isDestroyed()) {
      w.webContents.send(channel, payload);
    }
  }
}

function showNativeContextMenu(role, cfgSnapshot) {
  const targetWin = windows.get(role);
  if (!targetWin || targetWin.isDestroyed()) return;

  const actions = [
    ['idle', '✨ 待机'],
    ['walk', '🌌 反重力滑行'],
    ['think', '🔮 思考'],
    ['wait', '⁉️ 举牌确认'],
    ['happy', '🎉 庆祝'],
    ['angry', '💢 炸毛哈气'],
    ['wu_palm', '💥 老吴撼地掌'],
    ['eat_token', '🍪 狂炫 Token'],
    ['toast', '🍞 吐司鞋垫'],
    ['bonk', '🔨 BONK 敲头'],
    ['sign_qu', '🪧 举「区」牌'],
    ['drag', '💦 悬空挣扎'],
    ['sleep', '🌙 趴地睡觉'],
  ];

  const menu = Menu.buildFromTemplate([
    {
      label: '🎭 点播动作',
      submenu: actions.map(([act, label]) => ({
        label,
        click: () => targetWin.webContents.send('host-command', { type: 'action', action: act }),
      })),
    },
    {
      label: '📊 查看额度与上下文',
      click: () => targetWin.webContents.send('host-command', { type: 'check-quota' }),
    },
    {
      label: '📌 记待办 / 发给 Antigravity (T)',
      click: () => {
        targetWin.focus();
        targetWin.webContents.send('host-command', { type: 'open-quick-box' });
      },
    },
    {
      label: '💬 随机碎碎念',
      click: () => targetWin.webContents.send('host-command', { type: 'chatter' }),
    },
    {
      label: '🌙 睡觉 / 叫醒',
      click: () => targetWin.webContents.send('host-command', { type: 'toggle-sleep' }),
    },
    { type: 'separator' },
    {
      label: '🔇 专注 / 游戏免打扰 (D)',
      type: 'checkbox',
      checked: !!cfgSnapshot?.dndMode,
      click: (item) => {
        const next = saveConfig({ dndMode: item.checked });
        broadcastToAllWindows('host-command', { type: 'config', config: next });
        refreshTrayMenu();
      },
    },
    {
      label: '🐾 自主漫游',
      type: 'checkbox',
      checked: !!cfgSnapshot?.roamEnabled,
      click: (item) => {
        const next = saveConfig({ roamEnabled: item.checked });
        broadcastToAllWindows('host-command', { type: 'config', config: next });
      },
    },
    {
      label: '🖥️ 多屏自由串门',
      type: 'checkbox',
      checked: cfgSnapshot?.multiMonitor !== false,
      click: (item) => {
        const next = saveConfig({ multiMonitor: item.checked });
        broadcastToAllWindows('host-command', { type: 'config', config: next });
      },
    },
    {
      label: '🏀 拖拽甩抛物理',
      type: 'checkbox',
      checked: !!cfgSnapshot?.physicsEnabled,
      click: (item) => {
        const next = saveConfig({ physicsEnabled: item.checked });
        broadcastToAllWindows('host-command', { type: 'config', config: next });
      },
    },
    {
      label: '🔔 后台任务系统通知',
      type: 'checkbox',
      checked: cfgSnapshot?.notifyEnabled !== false,
      click: (item) => {
        const next = saveConfig({ notifyEnabled: item.checked });
        broadcastToAllWindows('host-command', { type: 'config', config: next });
      },
    },
    {
      label: '🚀 开机自动启动',
      type: 'checkbox',
      checked: isAutoStartEnabled(),
      click: (item) => {
        setAutoStartEnabled(item.checked);
        refreshTrayMenu();
      },
    },
    {
      label: '🔍 放大一点',
      click: () => targetWin.webContents.send('host-command', { type: 'size-delta', delta: 24 }),
    },
    {
      label: '🔎 缩小一点',
      click: () => targetWin.webContents.send('host-command', { type: 'size-delta', delta: -24 }),
    },
    {
      label: '📍 回到默认位置',
      click: () => targetWin.webContents.send('host-command', { type: 'reset-pos' }),
    },
    { type: 'separator' },
    {
      label: '⚙️ 打开控制台 (热调气泡/音量)',
      click: () => shell.openExternal(getBridgeUrl()),
    },
    {
      label: '📁 打开素材与音效目录',
      click: () => shell.openPath(ASSETS_DIR),
    },
    {
      label: '🔄 重新扫描素材',
      click: () => targetWin.webContents.send('assets-updated', scanAssetsForRole(role)),
    },
    { type: 'separator' },
    {
      label: '✖ 退出桌宠',
      click: () => {
        isQuitting = true;
        app.quit();
      },
    },
  ]);

  menu.popup({ window: targetWin });
}

function refreshTrayMenu() {
  if (!tray) return;
  const cfg = readConfig();
  const menu = Menu.buildFromTemplate([
    {
      label: '显示 / 隐藏猫娘',
      click: () => {
        const anyVisible = [...windows.values()].some((w) => w && !w.isDestroyed() && w.isVisible());
        for (const w of windows.values()) {
          if (!w || w.isDestroyed()) continue;
          if (anyVisible) w.hide();
          else {
            w.showInactive();
            w.setAlwaysOnTop(true, 'screen-saver');
          }
        }
      },
    },
    {
      label: '🔇 专注 / 游戏免打扰',
      type: 'checkbox',
      checked: !!cfg.dndMode,
      click: (item) => {
        const next = saveConfig({ dndMode: item.checked });
        broadcastToAllWindows('host-command', { type: 'config', config: next });
        refreshTrayMenu();
      },
    },
    {
      label: '🚀 开机自动启动',
      type: 'checkbox',
      checked: isAutoStartEnabled(),
      click: (item) => {
        setAutoStartEnabled(item.checked);
        refreshTrayMenu();
      },
    },
    {
      label: '📍 全部归位',
      click: () => broadcastToAllWindows('host-command', { type: 'reset-pos' }),
    },
    {
      label: '⚙️ 打开控制台 (气泡/音量热更新)',
      click: () => shell.openExternal(getBridgeUrl()),
    },
    { type: 'separator' },
    {
      label: '退出桌宠',
      click: () => {
        isQuitting = true;
        app.quit();
      },
    },
  ]);
  tray.setContextMenu(menu);
}

function createTray() {
  const iconPath = path.join(ASSETS_DIR, 'sprites', 'idle.png');
  let icon = nativeImage.createEmpty();
  if (fs.existsSync(iconPath)) {
    icon = nativeImage.createFromPath(iconPath).resize({ width: 32, height: 32 });
  }
  tray = new Tray(icon);
  tray.setToolTip('Gemini 猫娘桌宠 (Antigravity Pet)');
  refreshTrayMenu();
  tray.on('click', () => {
    const mainWin = windows.get('main');
    if (!mainWin || mainWin.isDestroyed()) return;
    if (!mainWin.isVisible()) mainWin.showInactive();
    mainWin.setAlwaysOnTop(true, 'screen-saver');
    mainWin.webContents.send('host-command', { type: 'poke' });
  });
}

function roleFromEvent(evt) {
  for (const [r, w] of windows.entries()) {
    if (w && !w.isDestroyed() && w.webContents === evt.sender) return r;
  }
  return 'main';
}

ipcMain.handle('pet:bootstrap', (evt) => {
  const role = roleFromEvent(evt);
  const cfg = readConfig();
  const geo = getDesktopGeometry();
  const w = windows.get(role);
  const bounds = w && !w.isDestroyed()
    ? w.getBounds()
    : { x: geo.primary.x + 200, y: geo.primary.y + 200, ...computeWinSize(cfg.size) };
  return {
    role,
    config: cfg,
    assets: scanAssetsForRole(role),
    bridgeUrl: getBridgeUrl(),
    desktop: geo,
    workArea: geo.primary,
    bounds,
  };
});

ipcMain.on('pet:set-bounds', (evt, b) => {
  const role = roleFromEvent(evt);
  const w = windows.get(role);
  if (!w || w.isDestroyed() || !b) return;
  const x = Math.round(Number(b.x) || 0);
  const y = Math.round(Number(b.y) || 0);
  const width = Math.round(Number(b.width) || w.getBounds().width);
  const height = Math.round(Number(b.height) || w.getBounds().height);
  w.setBounds({ x, y, width, height }, false);
});

ipcMain.on('pet:set-ignore-mouse', (evt, ignore) => {
  const role = roleFromEvent(evt);
  const w = windows.get(role);
  if (!w || w.isDestroyed()) return;
  const want = !!ignore;
  if (want) w.setIgnoreMouseEvents(true, { forward: true });
  else w.setIgnoreMouseEvents(false);
  windowIgnoreState.set(role, want);
});

ipcMain.on('pet:input-state', (evt, payload) => {
  const role = roleFromEvent(evt);
  const cur = inputStateMap.get(role) || { dragging: false, regions: [] };
  if (typeof payload?.dragging === 'boolean') cur.dragging = payload.dragging;
  if (Array.isArray(payload?.regions)) cur.regions = payload.regions;
  inputStateMap.set(role, cur);
  updateClickThroughForAll();
});

ipcMain.on('pet:show-menu', (evt, cfgSnapshot) => {
  showNativeContextMenu(roleFromEvent(evt), cfgSnapshot);
});

ipcMain.on('pet:notify', (_evt, payload) => {
  try {
    if (!Notification.isSupported()) return;
    const iconPath = path.join(ASSETS_DIR, 'sprites', 'idle.png');
    const n = new Notification({
      title: String(payload?.title || 'Gemini 猫娘提醒'),
      body: String(payload?.body || ''),
      icon: fs.existsSync(iconPath) ? iconPath : undefined,
      silent: false,
    });
    n.show();
  } catch (err) {
    logDebug('NOTIFY_ERR: ' + String(err));
  }
});

ipcMain.handle('pet:save-config', (_evt, patch) => {
  const next = saveConfig(patch);
  if (typeof patch?.alwaysOnTop === 'boolean') {
    alwaysOnTop = patch.alwaysOnTop;
    for (const w of windows.values()) {
      if (w && !w.isDestroyed()) w.setAlwaysOnTop(alwaysOnTop, 'screen-saver');
    }
  }
  return next;
});

ipcMain.handle('pet:rescan-assets', (evt) => scanAssetsForRole(roleFromEvent(evt)));
ipcMain.on('pet:open-assets', () => shell.openPath(ASSETS_DIR));
ipcMain.on('pet:open-console', () => shell.openExternal(getBridgeUrl()));
ipcMain.on('pet:quit', () => {
  isQuitting = true;
  app.quit();
});

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    const mainWin = windows.get('main');
    if (mainWin && !mainWin.isDestroyed()) {
      if (!mainWin.isVisible()) mainWin.showInactive();
      mainWin.setAlwaysOnTop(true, 'screen-saver');
      mainWin.webContents.send('host-command', { type: 'reset-pos' });
    }
  });

  app.whenReady().then(() => {
    createPetWindow('main');
    createTray();

    const syncDisplays = () => {
      broadcastToAllWindows('desktop-changed', getDesktopGeometry());
    };
    screen.on('display-metrics-changed', syncDisplays);
    screen.on('display-added', syncDisplays);
    screen.on('display-removed', syncDisplays);

    setInterval(() => {
      updateClickThroughForAll();
    }, 55);

    setInterval(() => {
      if (!alwaysOnTop) return;
      for (const w of windows.values()) {
        if (w && !w.isDestroyed() && w.isVisible()) {
          w.setAlwaysOnTop(true, 'screen-saver');
        }
      }
    }, 4000);
  });

  app.on('window-all-closed', () => {
    if (isQuitting) app.quit();
  });
}
