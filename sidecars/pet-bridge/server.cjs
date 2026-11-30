'use strict';

const http = require('node:http');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawn } = require('node:child_process');

const PROJECT_ROOT = path.resolve(__dirname, '..', '..');
const ASSETS_DIR = path.join(PROJECT_ROOT, 'assets');
const CONFIG_PATH = path.join(ASSETS_DIR, 'config.json');
const TODOS_PATH = path.join(ASSETS_DIR, 'todos.json');
const RUNTIME_BRIDGE_PATH = path.join(PROJECT_ROOT, 'runtime_bridge.json');
const UI_HTML_PATH = path.join(__dirname, 'ui.html');

const HOST = '127.0.0.1';
const PREFERRED_PORT = Number(process.env.ANTIGRAVITY_PET_PORT || process.env.PORT || 17340);

let activePort = PREFERRED_PORT;
let petProcess = null;
const sseClients = new Set();

const state = {
  workState: 'idle', // idle | think | wait | happy
  activeTitle: '',
  projectName: '',
  waitingCount: 0,
  waitingProject: '',
  runningCount: 0,
  lastTransitionAt: Date.now(),
  petRunning: false,
  lastBubble: '',
  connectedClients: 0,
  antigravityConnected: false,
  quotaRemainingPct: null,
  quotaUsedPct: null,
  contextPct: null,
  modelLabel: '',
};

function readTodos() {
  try {
    const arr = JSON.parse(fs.readFileSync(TODOS_PATH, 'utf-8'));
    return Array.isArray(arr) ? arr : [];
  } catch {
    return [];
  }
}

function saveTodos(list) {
  fs.mkdirSync(path.dirname(TODOS_PATH), { recursive: true });
  fs.writeFileSync(TODOS_PATH, JSON.stringify(list, null, 2) + '\n', 'utf-8');
  broadcast('todos', list);
  return list;
}

function parseTodoText(raw) {
  let text = String(raw || '').trim();
  let dueAt = null;
  // Support leading time shorthand like "30m 交实验报告", "1.5h 开会", "15分钟 喝水"
  const m = text.match(/^(\d+(?:\.\d+)?)\s*(m|min|分钟|分|h|hr|小时|时)\s+(.+)$/i);
  if (m) {
    const val = parseFloat(m[1]);
    const unit = m[2].toLowerCase();
    const ms = unit.startsWith('h') || unit.includes('时') ? val * 3600000 : val * 60000;
    dueAt = Date.now() + Math.round(ms);
    text = m[3].trim();
  }
  return { text, dueAt };
}

let prevRunningCount = 0;
let happyUntil = 0;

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
  const current = readConfig();
  const next = { ...current, ...patch };
  fs.mkdirSync(path.dirname(CONFIG_PATH), { recursive: true });
  fs.writeFileSync(CONFIG_PATH, JSON.stringify(next, null, 2) + '\n', 'utf-8');
  broadcast('config', next);
  return next;
}

function listAvailableAssets() {
  const spritesDir = path.join(ASSETS_DIR, 'sprites');
  const webmDir = path.join(ASSETS_DIR, 'webm');
  const sprites = fs.existsSync(spritesDir)
    ? fs.readdirSync(spritesDir).filter((f) => /\.(png|webp|gif)$/i.test(f))
    : [];
  const webm = fs.existsSync(webmDir)
    ? fs.readdirSync(webmDir).filter((f) => /\.(webm|mov)$/i.test(f))
    : [];
  return { sprites, webm };
}

function broadcast(event, payload) {
  const msg = `event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`;
  for (const res of sseClients) {
    try {
      res.write(msg);
    } catch {
      sseClients.delete(res);
    }
  }
  state.connectedClients = sseClients.size;
}

function findElectronBinary() {
  const localExe = path.join(
    PROJECT_ROOT,
    'node_modules',
    'electron',
    'dist',
    process.platform === 'win32' ? 'electron.exe' : 'electron'
  );
  if (fs.existsSync(localExe)) return { bin: localExe, useShell: false };
  try {
    const resolved = require(path.join(PROJECT_ROOT, 'node_modules', 'electron'));
    if (typeof resolved === 'string' && fs.existsSync(resolved)) {
      return { bin: resolved, useShell: false };
    }
  } catch {}
  return { bin: null, useShell: false };
}

function launchPet() {
  if (petProcess && !petProcess.killed) {
    state.petRunning = true;
    return { ok: true, alreadyRunning: true, pid: petProcess.pid };
  }
  const { bin, useShell } = findElectronBinary();
  if (!bin) {
    return { ok: false, error: 'Electron binary not found. Please run `node node_modules/electron/install.js` first.' };
  }
  const mainJs = path.join(PROJECT_ROOT, 'runtime', 'main.js');
  const env = {
    ...process.env,
    ANTIGRAVITY_PET_BRIDGE_URL: `http://${HOST}:${activePort}`,
  };
  delete env.ELECTRON_RUN_AS_NODE;

  try {
    petProcess = spawn(bin, [mainJs], {
      cwd: PROJECT_ROOT,
      env,
      shell: useShell,
      detached: false,
      stdio: 'ignore',
      windowsHide: false,
    });
  } catch (err) {
    petProcess = null;
    state.petRunning = false;
    return { ok: false, error: String(err) };
  }

  state.petRunning = true;
  petProcess.on('exit', () => {
    petProcess = null;
    state.petRunning = false;
    broadcast('state', state);
  });
  petProcess.on('error', () => {
    petProcess = null;
    state.petRunning = false;
    broadcast('state', state);
  });

  broadcast('state', state);
  return { ok: true, pid: petProcess.pid };
}

function stopPet() {
  if (petProcess && !petProcess.killed) {
    try {
      petProcess.kill();
    } catch {}
    petProcess = null;
  }
  state.petRunning = false;
  broadcast('state', state);
  return { ok: true };
}

function httpPostJson(urlStr, headers, bodyObj, timeoutMs = 1800) {
  return new Promise((resolve) => {
    try {
      const u = new URL(urlStr);
      const data = JSON.stringify(bodyObj || {});
      const req = http.request(
        {
          hostname: u.hostname,
          port: u.port,
          path: u.pathname + u.search,
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Content-Length': Buffer.byteLength(data),
            ...headers,
          },
          timeout: timeoutMs,
        },
        (res) => {
          let raw = '';
          res.setEncoding('utf-8');
          res.on('data', (c) => (raw += c));
          res.on('end', () => {
            try {
              resolve({ ok: res.statusCode >= 200 && res.statusCode < 300, data: JSON.parse(raw) });
            } catch {
              resolve({ ok: false, data: null });
            }
          });
        }
      );
      req.on('error', () => resolve({ ok: false, data: null }));
      req.on('timeout', () => {
        req.destroy();
        resolve({ ok: false, data: null });
      });
      req.write(data);
      req.end();
    } catch {
      resolve({ ok: false, data: null });
    }
  });
}

function httpGetJson(urlStr, headers = {}, timeoutMs = 1500) {
  return new Promise((resolve) => {
    try {
      const u = new URL(urlStr);
      const req = http.request(
        {
          hostname: u.hostname,
          port: u.port,
          path: u.pathname + u.search,
          method: 'GET',
          headers,
          timeout: timeoutMs,
        },
        (res) => {
          let raw = '';
          res.setEncoding('utf-8');
          res.on('data', (c) => (raw += c));
          res.on('end', () => {
            try {
              resolve({ ok: res.statusCode >= 200 && res.statusCode < 300, data: JSON.parse(raw) });
            } catch {
              resolve({ ok: false, data: null });
            }
          });
        }
      );
      req.on('error', () => resolve({ ok: false, data: null }));
      req.on('timeout', () => {
        req.destroy();
        resolve({ ok: false, data: null });
      });
      req.end();
    } catch {
      resolve({ ok: false, data: null });
    }
  });
}

async function pollAntigravityState() {
  let runningCount = 0;
  let waitingCount = 0;
  let activeTitle = '';
  let connected = false;

  // 1. Official Antigravity Language Server ConversationService
  const lsAddr = (process.env.ANTIGRAVITY_LS_ADDRESS || '').trim();
  const csrf = (process.env.ANTIGRAVITY_CSRF_TOKEN || '').trim();
  if (lsAddr && csrf) {
    const res = await httpPostJson(
      `http://${lsAddr}/product.v1.ConversationService/ListConversations`,
      {
        'Connect-Protocol-Version': '1',
        'x-antigravity-csrf-token': csrf,
      },
      { pageSize: 10, includeArchived: false }
    );
    if (res.ok && res.data && Array.isArray(res.data.conversations)) {
      connected = true;
      for (const conv of res.data.conversations) {
        const rs = conv?.state?.runState || '';
        if (rs === 'RUN_STATE_RUNNING') {
          runningCount++;
          if (!activeTitle) {
            activeTitle = conv?.annotations?.title || conv?.state?.summary || '对话进行中';
          }
        }
      }
    }
  }

  // 2. Passive read from gemini-neko-cockpit /api/hud-summary (gives exact isThinking, waitingProjects, contextPct, quota)
  let waitingProject = '';
  let projectName = '';
  try {
    const nekoRuntimePath = path.join(os.homedir(), '.gemini', 'config', 'plugins', 'gemini-neko-cockpit', 'runtime_server.json');
    if (fs.existsSync(nekoRuntimePath)) {
      const info = JSON.parse(fs.readFileSync(nekoRuntimePath, 'utf-8'));
      if (info && info.port) {
        const headers = info.token ? { 'X-Sidecar-Token': info.token } : {};
        const r = await httpGetJson(`http://${info.host || '127.0.0.1'}:${info.port}/api/hud-summary`, headers, 1200);
        if (r.ok && r.data && r.data.ok) {
          connected = true;
          const hud = r.data;
          if (Array.isArray(hud.waitingProjects) && hud.waitingProjects.length > 0) {
            waitingCount = hud.waitingProjects.length;
            const first = hud.waitingProjects[0];
            waitingProject = typeof first === 'string' ? first : (first?.projectName || first?.title || 'Antigravity');
          }
          if (hud.conv) {
            if (hud.conv.isThinking) runningCount = Math.max(runningCount, 1);
            if (hud.conv.waitState) waitingCount = Math.max(waitingCount, 1);
            if (hud.conv.title) activeTitle = String(hud.conv.title);
            if (hud.conv.projectName) projectName = String(hud.conv.projectName);
            if (typeof hud.conv.contextPct === 'number') state.contextPct = Number(hud.conv.contextPct.toFixed(1));
            if (hud.conv.modelLabel) state.modelLabel = String(hud.conv.modelLabel);
          }
          if (hud.quota && Array.isArray(hud.quota.groups) && hud.quota.groups.length > 0) {
            const gem = hud.quota.groups.find((g) => g.key === 'gemini') || hud.quota.groups[0];
            if (gem && typeof gem.maxUsedPct === 'number') {
              state.quotaUsedPct = Number(gem.maxUsedPct.toFixed(1));
              state.quotaRemainingPct = Number(Math.max(0, 100 - gem.maxUsedPct).toFixed(1));
            }
          }
        }
      }
    }
  } catch {}

  const now = Date.now();
  let nextWorkState = 'idle';
  if (waitingCount > 0) {
    nextWorkState = 'wait';
  } else if (runningCount > 0) {
    nextWorkState = 'think';
  } else if (prevRunningCount > 0 && runningCount === 0) {
    happyUntil = now + 5000;
    nextWorkState = 'happy';
  } else if (now < happyUntil) {
    nextWorkState = 'happy';
  }

  prevRunningCount = runningCount;

  const changed =
    state.workState !== nextWorkState ||
    state.waitingCount !== waitingCount ||
    state.waitingProject !== waitingProject ||
    state.runningCount !== runningCount ||
    state.antigravityConnected !== connected ||
    state.activeTitle !== activeTitle;

  state.workState = nextWorkState;
  state.waitingCount = waitingCount;
  state.waitingProject = waitingProject;
  state.projectName = projectName;
  state.runningCount = runningCount;
  state.activeTitle = activeTitle;
  state.antigravityConnected = connected;

  if (changed) {
    state.lastTransitionAt = now;
    broadcast('state', state);
  }
}

function readJsonBody(req) {
  return new Promise((resolve) => {
    let raw = '';
    req.setEncoding('utf-8');
    req.on('data', (c) => {
      raw += c;
      if (raw.length > 1024 * 1024) req.destroy();
    });
    req.on('end', () => {
      try {
        resolve(raw ? JSON.parse(raw) : {});
      } catch {
        resolve({});
      }
    });
    req.on('error', () => resolve({}));
  });
}

function sendJson(res, status, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
    'Cache-Control': 'no-store',
  });
  res.end(body);
}

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.webm': 'video/webm',
  '.mov': 'video/quicktime',
  '.wav': 'audio/wav',
};

const server = http.createServer(async (req, res) => {
  const urlObj = new URL(req.url || '/', `http://${HOST}:${activePort}`);
  const pathname = decodeURIComponent(urlObj.pathname);

  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET,POST,OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type,X-Sidecar-Token',
    });
    res.end();
    return;
  }

  if (pathname === '/' || pathname === '/ui.html') {
    try {
      const html = fs.readFileSync(UI_HTML_PATH, 'utf-8');
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
      res.end(html);
    } catch (e) {
      sendJson(res, 500, { error: String(e) });
    }
    return;
  }

  if (pathname === '/health' || pathname === '/api/health') {
    sendJson(res, 200, { ok: true, port: activePort, pid: process.pid });
    return;
  }

  if (pathname === '/api/state' && req.method === 'GET') {
    sendJson(res, 200, { ...state, config: readConfig(), assets: listAvailableAssets(), todos: readTodos() });
    return;
  }

  if (pathname === '/api/todos' && req.method === 'GET') {
    sendJson(res, 200, { ok: true, todos: readTodos() });
    return;
  }

  if (pathname === '/api/todos' && req.method === 'POST') {
    const body = await readJsonBody(req);
    const parsed = parseTodoText(body.text);
    if (!parsed.text) return sendJson(res, 400, { ok: false, error: 'text is required' });
    const list = readTodos();
    const item = {
      id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
      text: parsed.text,
      dueAt: body.dueAt || parsed.dueAt || null,
      done: false,
      reminded: false,
      createdAt: Date.now(),
    };
    list.unshift(item);
    saveTodos(list.slice(0, 20));
    sendJson(res, 200, { ok: true, item, todos: list.slice(0, 20) });
    return;
  }

  if (pathname === '/api/todos/remove' && req.method === 'POST') {
    const body = await readJsonBody(req);
    const id = String(body.id || '');
    const list = readTodos().filter((t) => t.id !== id);
    saveTodos(list);
    sendJson(res, 200, { ok: true, todos: list });
    return;
  }

  if (pathname === '/api/chat' && req.method === 'POST') {
    const body = await readJsonBody(req);
    const message = String(body.message || '').trim();
    if (!message) return sendJson(res, 400, { ok: false, error: 'message is required' });

    const lsAddr = (process.env.ANTIGRAVITY_LS_ADDRESS || '').trim();
    const csrf = (process.env.ANTIGRAVITY_CSRF_TOKEN || '').trim();
    if (lsAddr && csrf) {
      const r = await httpPostJson(
        `http://${lsAddr}/product.v1.ConversationService/CreateConversation`,
        {
          'Connect-Protocol-Version': '1',
          'x-antigravity-csrf-token': csrf,
        },
        {
          title: message.slice(0, 28),
          prompt: [{ text: message }],
        },
        4000
      );
      if (r.ok) {
        sendJson(res, 200, { ok: true, dispatched: true, conversationId: r.data?.conversation?.id || '' });
        return;
      }
    }
    sendJson(res, 200, {
      ok: true,
      dispatched: false,
      note: '已记下指令（从 Antigravity 侧边栏拉起状态桥时可直接派发后台新对话）',
    });
    return;
  }

  if (pathname === '/api/assets' && req.method === 'GET') {
    sendJson(res, 200, listAvailableAssets());
    return;
  }

  if (pathname === '/api/config' && req.method === 'GET') {
    sendJson(res, 200, readConfig());
    return;
  }

  if (pathname === '/api/config' && req.method === 'POST') {
    const patch = await readJsonBody(req);
    const next = saveConfig(patch);
    sendJson(res, 200, { ok: true, config: next });
    return;
  }

  if (pathname === '/api/say' && req.method === 'POST') {
    const body = await readJsonBody(req);
    const text = String(body.text || '').trim();
    if (!text) return sendJson(res, 400, { ok: false, error: 'text is required' });
    state.lastBubble = text;
    broadcast('say', { text, durationMs: Number(body.durationMs) || readConfig().bubbleDurationMs || 5500 });
    sendJson(res, 200, { ok: true });
    return;
  }

  if (pathname === '/api/action' && req.method === 'POST') {
    const body = await readJsonBody(req);
    const action = String(body.action || 'idle').trim().toLowerCase();
    const durationMs = Number(body.durationMs) || 4500;
    broadcast('action', { action, durationMs });
    sendJson(res, 200, { ok: true, action });
    return;
  }

  if (pathname === '/api/pet/launch' && req.method === 'POST') {
    sendJson(res, 200, launchPet());
    return;
  }

  if (pathname === '/api/pet/stop' && req.method === 'POST') {
    sendJson(res, 200, stopPet());
    return;
  }

  if (pathname === '/api/events' && req.method === 'GET') {
    res.writeHead(200, {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'Access-Control-Allow-Origin': '*',
    });
    res.write(`event: hello\ndata: ${JSON.stringify({ state, config: readConfig(), assets: listAvailableAssets(), todos: readTodos() })}\n\n`);
    sseClients.add(res);
    state.connectedClients = sseClients.size;
    req.on('close', () => {
      sseClients.delete(res);
      state.connectedClients = sseClients.size;
    });
    return;
  }

  if (pathname.startsWith('/assets/')) {
    const rel = pathname.replace(/^\/assets\//, '');
    const full = path.resolve(ASSETS_DIR, rel);
    if (!full.startsWith(ASSETS_DIR) || !fs.existsSync(full) || !fs.statSync(full).isFile()) {
      res.writeHead(404);
      res.end('Not Found');
      return;
    }
    const ext = path.extname(full).toLowerCase();
    res.writeHead(200, {
      'Content-Type': MIME[ext] || 'application/octet-stream',
      'Access-Control-Allow-Origin': '*',
      'Cache-Control': 'no-cache',
    });
    fs.createReadStream(full).pipe(res);
    return;
  }

  sendJson(res, 404, { error: 'Not Found' });
});

function startServer(port) {
  server.listen(port, HOST, () => {
    activePort = server.address().port;
    try {
      fs.writeFileSync(
        RUNTIME_BRIDGE_PATH,
        JSON.stringify({ host: HOST, port: activePort, pid: process.pid, url: `http://${HOST}:${activePort}` }),
        'utf-8'
      );
    } catch {}
    console.log(`[antigravity-pet] Bridge listening on http://${HOST}:${activePort}`);
    setInterval(pollAntigravityState, 1500);
    pollAntigravityState();

    // Auto-launch transparent pet window when started by Antigravity Sidecar (not manual .bat)
    if (!process.env.ANTIGRAVITY_PET_MANUAL && readConfig().autoLaunchWithAntigravity !== false) {
      setTimeout(() => {
        if (sseClients.size === 0 && !petProcess) {
          launchPet();
        }
      }, 1600);
    }
  });
}

server.on('error', (err) => {
  if (err && err.code === 'EADDRINUSE' && PREFERRED_PORT !== 0) {
    startServer(0);
  } else {
    console.error('[antigravity-pet] Server error:', err);
    process.exit(1);
  }
});

process.on('SIGINT', () => {
  stopPet();
  process.exit(0);
});
process.on('SIGTERM', () => {
  stopPet();
  process.exit(0);
});

startServer(PREFERRED_PORT);
