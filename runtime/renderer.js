(() => {
  'use strict';

  const petRoot = document.getElementById('pet-root');
  const petVisual = document.getElementById('pet-visual');
  const petImg = document.getElementById('pet-img');
  const petVideo = document.getElementById('pet-video');
  petVideo.addEventListener('ended', () => {
    if (petVideo.style.display !== 'none') {
      petVideo.currentTime = 0;
      petVideo.play().catch(() => {});
    }
  });
  const fxCanvas = document.getElementById('fx-canvas');
  const fxCtx = fxCanvas ? fxCanvas.getContext('2d') : null;
  const bubbleEl = document.getElementById('bubble');
  const statusPill = document.getElementById('status-pill');
  const todoStrip = document.getElementById('todo-strip');
  const quickBox = document.getElementById('quick-box');
  const qbInput = document.getElementById('qb-input');
  const qbSend = document.getElementById('qb-send');
  const qbClose = document.getElementById('qb-close');
  const qbTabs = document.querySelectorAll('.qb-tab');

  let config = {
    size: 196,
    opacity: 1,
    roamEnabled: true,
    physicsEnabled: true,
    soundEnabled: true,
    soundVolume: 0.3,
    bubbleOpacity: 0.74,
    bubbleFontSize: 12.5,
    notifyEnabled: true,
    multiMonitor: true,
    dndMode: false,
    savedPos: null,
    bubbleDurationMs: 5500,
    chatterIntervalSec: 55,
    gravity: 1550,
    bounce: 0.42,
    friction: 0.94,
    lines: {},
  };

  let role = 'main';
  let assets = { sprites: {}, webm: {}, sounds: {} };
  let bridgeUrl = 'http://127.0.0.1:17340';
  let workArea = { x: 0, y: 0, width: 1920, height: 1040 };
  let desktopGeo = { primary: workArea, union: workArea, displays: [workArea] };

  const FISH_LINES = {
    idle: [
      '咕噜咕噜~ 大肥鱼今天也很努力！🐋',
      '别让 Gemini 猫娘发现我藏在这里…',
      '思考深度 +100%，摸鱼深度 +200%！',
      '吐个泡泡 ○ o 。',
    ],
    happy: ['好耶！被主人摸尾巴了好开心~ 🐋', '咕噜咕噜✨'],
    drag: ['呜哇！大肥鱼离水啦！快放我下去！', '鲸鱼尾巴要打结了啦！'],
    panic: ['救命啊！！Gemini 娘又来啃我尾巴了！！💦', '猫吃鱼违法的！！快跑！！🐋💨'],
    sleep: ['Zzz… 深海里好安静…', '呼噜呼噜… 梦里没有猫娘…'],
  };
  let lastBridgeState = {};
  let todos = [];
  let quickMode = 'todo';
  let lastQuotaTier = '';
  let notifiedTodoIds = new Set();

  // Window position in screen coordinates
  let winW = 306;
  let winH = 316;
  let x = 1400;
  let y = 700;
  let lastSentX = -9999;
  let lastSentY = -9999;
  let lastSentW = 0;
  let lastSentH = 0;

  let vx = 0;
  let vy = 0;
  let isFalling = false; // Only falls under gravity when thrown fast
  const THROW_SPEED_THRESHOLD = 420; // px/s: slower drag stays placed, faster drag falls/bounces
  let facing = 1;
  let squashX = 1;
  let squashY = 1;
  let tiltDeg = 0;

  let currentAction = '';
  let workState = 'idle';
  let sleeping = false;
  let overrideAction = null;
  let overrideUntil = 0;

  // Drag & Click
  let isDragging = false;
  let pointerMoved = false;
  let dragStartScreenX = 0;
  let dragStartScreenY = 0;
  let dragStartWinX = 0;
  let dragStartWinY = 0;
  let velSamples = [];
  let pokeCount = 0;
  let lastPokeAt = 0;

  // Roam & Meme Showcase & Blink
  let roamMode = 'idle';
  let roamDir = 1;
  let nextRoamDecisionAt = Date.now() + 4000;
  let nextMemeActionAt = Date.now() + 26000;
  let blinkUntil = 0;
  let nextBlinkAt = Date.now() + 3400;
  let windowShakeUntil = 0;
  let shakeOriginX = 0;
  let shakeOriginY = 0;
  let bubbleTimer = null;
  let nextChatterAt = Date.now() + 30000;
  let audioCtx = null;

  function playPalmStrikeSound() {
    if (!config.soundEnabled) return;
    try {
      if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      if (audioCtx.state === 'suspended') audioCtx.resume();
      const now = audioCtx.currentTime;
      // Sharp cat hiss burst + deep earth-shattering sub boom
      const osc1 = audioCtx.createOscillator();
      const g1 = audioCtx.createGain();
      osc1.type = 'sawtooth';
      osc1.frequency.setValueAtTime(520, now);
      osc1.frequency.exponentialRampToValueAtTime(120, now + 0.14);
      g1.gain.setValueAtTime(0.08, now);
      g1.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
      osc1.connect(g1);
      g1.connect(audioCtx.destination);
      osc1.start(now);
      osc1.stop(now + 0.17);

      const osc2 = audioCtx.createOscillator();
      const g2 = audioCtx.createGain();
      osc2.type = 'triangle';
      osc2.frequency.setValueAtTime(150, now + 0.06);
      osc2.frequency.exponentialRampToValueAtTime(38, now + 0.42);
      g2.gain.setValueAtTime(0.16, now + 0.06);
      g2.gain.exponentialRampToValueAtTime(0.001, now + 0.44);
      osc2.connect(g2);
      g2.connect(audioCtx.destination);
      osc2.start(now + 0.06);
      osc2.stop(now + 0.45);
    } catch {}
  }

  function playSound(name, fallbackTone) {
    if (!config.soundEnabled || config.dndMode) return;
    const vol = Math.max(0, Math.min(1, Number(config.soundVolume ?? 0.75)));
    if (vol <= 0.01) return;
    const url = assets.sounds && assets.sounds[name];
    if (url) {
      try {
        const audio = new Audio(url);
        audio.volume = vol;
        audio.play().catch(() => {});
        return;
      } catch {}
    }
    if (fallbackTone) fallbackTone();
  }

  function playTone(freqStart, freqEnd, duration = 0.12, type = 'sine', gainVal = 0.08) {
    if (!config.soundEnabled || config.dndMode) return;
    const vol = Math.max(0, Math.min(1, Number(config.soundVolume ?? 0.75)));
    if (vol <= 0.01) return;
    try {
      if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      if (audioCtx.state === 'suspended') audioCtx.resume();
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freqStart, audioCtx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(freqEnd, audioCtx.currentTime + duration);
      gain.gain.setValueAtTime(gainVal * vol, audioCtx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + duration);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start();
      osc.stop(audioCtx.currentTime + duration);
    } catch {}
  }

  const TIME_LINES = {
    morning: [
      '早上好呀主人！今天也元气满满地开始吧 ☀️',
      '早安喵~ 伸个大懒腰，记得吃早饭哦！',
      '新的一天，新的零 bug 奇迹 ✨',
    ],
    meal: [
      '干饭时间到啦！再忙也要按时吃饭喵 🍱',
      '肚子咕噜噜了…主人去吃饭吧，别啃吐司鞋垫了！',
      '检测到饭点！快去补充碳水能量~',
    ],
    afternoon: [
      '下午有点犯困吗？喝口水活动一下肩膀喵 💧',
      '午后星辰待机中…需要帮忙随时戳我！',
    ],
    evening: [
      '晚上好喵~ 今晚是写代码、剪片还是打游戏？✨',
      '夜幕降临，反重力星辰充能完毕！',
    ],
    latenight: [
      '都过零点啦！主人快去睡觉觉，熬夜会掉头发的喵 🌙',
      '深夜护肝提醒：明天再接着弄吧，猫娘也要困倒了…',
      '这么晚还不睡，我要发动催眠危机了哦 Zzz…',
    ],
  };

  function getTimeSlot() {
    const h = new Date().getHours();
    if (h >= 6 && h < 10) return 'morning';
    if ((h >= 11 && h <= 13) || (h >= 17 && h <= 19)) return 'meal';
    if (h >= 14 && h < 17) return 'afternoon';
    if (h >= 20 && h <= 23) return 'evening';
    return 'latenight';
  }

  function pickLine(category) {
    if (role === 'fish') {
      const pool = FISH_LINES[category] || FISH_LINES.idle;
      return pool[Math.floor(Math.random() * pool.length)];
    }
    if (category === 'idle' && Math.random() < 0.58) {
      const tPool = TIME_LINES[getTimeSlot()] || [];
      if (tPool.length) return tPool[Math.floor(Math.random() * tPool.length)];
    }
    const pool = (config.lines && config.lines[category]) || (config.lines && config.lines.idle) || [];
    if (!pool.length) return '';
    return pool[Math.floor(Math.random() * pool.length)];
  }

  function showBubble(text, durationMs, isAlert = false) {
    if (!text) return;
    bubbleEl.textContent = text;
    bubbleEl.classList.toggle('alert', !!isAlert);
    bubbleEl.classList.add('show');
    clearTimeout(bubbleTimer);
    bubbleTimer = setTimeout(() => bubbleEl.classList.remove('show'), durationMs || config.bubbleDurationMs || 5500);
  }

  function spawnParticles(emojis = ['✦', '★', '♥'], count = 4) {
    const r = petRoot.getBoundingClientRect();
    const cx = r.left + r.width * 0.5;
    const cy = r.top + r.height * 0.25;
    for (let i = 0; i < count; i++) {
      const p = document.createElement('div');
      p.className = 'particle';
      p.textContent = emojis[Math.floor(Math.random() * emojis.length)];
      p.style.left = `${cx + (Math.random() * 54 - 27)}px`;
      p.style.top = `${cy + (Math.random() * 22 - 11)}px`;
      p.style.color = i % 2 === 0 ? '#f472b6' : '#fbbf24';
      p.style.setProperty('--dx', `${(Math.random() - 0.5) * 90}px`);
      p.style.setProperty('--dy', `${-40 - Math.random() * 52}px`);
      document.body.appendChild(p);
      setTimeout(() => p.remove(), 880);
    }
  }

  function setVisualAction(action) {
    if (currentAction === action) return;
    currentAction = action;

    const webmUrl = assets.webm[action];
    const spriteUrl = assets.sprites[action] || assets.sprites.idle || '';

    petVisual.className = '';
    if (webmUrl) {
      petImg.style.display = 'none';
      petVideo.style.display = 'block';
      petVideo.loop = true;
      petVideo.muted = true;
      if (petVideo.src !== webmUrl) {
        petVideo.src = webmUrl;
        petVideo.load();
      }
      if (petVideo.paused || petVideo.ended) {
        petVideo.play().catch(() => {});
      }
    } else {
      petVideo.pause();
      petVideo.style.display = 'none';
      petImg.style.display = 'block';
      if (spriteUrl && petImg.src !== spriteUrl) {
        petImg.src = spriteUrl;
      }
      if (action === 'idle' || action === 'idle_blink') petVisual.classList.add('anim-idle');
      // walk gliding bob + flip + tilt are driven smoothly in JS so scaleX(-1) is never overridden by CSS keyframes!
      else if (action === 'think') petVisual.classList.add('anim-think');
      else if (action === 'wait' || action === 'sign_qu' || action === 'toast') petVisual.classList.add('anim-wait');
      else if (action === 'sleep') petVisual.classList.add('anim-sleep');
      else if (action === 'angry' || action === 'bonk') petVisual.classList.add('anim-angry');
      else if (action === 'wu_palm') petVisual.classList.add('anim-palm');
      else if (action === 'cry') petVisual.classList.add('anim-cry');
      else if (action === 'eat_token' || action === 'eat_fish') petVisual.classList.add('anim-eat');
      else if (action === 'happy') petVisual.classList.add('anim-wait');
    }
  }

  function pushBounds(force = false) {
    const rx = Math.round(x);
    const ry = Math.round(y);
    if (!force && rx === lastSentX && ry === lastSentY && winW === lastSentW && winH === lastSentH) return;
    lastSentX = rx;
    lastSentY = ry;
    lastSentW = winW;
    lastSentH = winH;
    window.petHost.setBounds({ x: rx, y: ry, width: winW, height: winH });
  }

  function getActiveBounds() {
    if (config.multiMonitor !== false && desktopGeo && desktopGeo.union) {
      return desktopGeo.union;
    }
    return (desktopGeo && desktopGeo.primary) || workArea;
  }

  function getFloorYForCenter(cx) {
    const displays = (desktopGeo && desktopGeo.displays) || [workArea];
    for (const d of displays) {
      if (cx >= d.x && cx <= d.x + d.width) {
        return d.y + d.height - winH;
      }
    }
    const b = getActiveBounds();
    return b.y + b.height - winH;
  }

  function getEdgeMargins() {
    const baseSz = Math.max(96, Math.min(340, Number(config.size) || 196));
    const sz = role === 'fish' ? Math.round(baseSz * 0.92) : baseSz;
    const sidePad = Math.round((winW - sz * 0.58) * 0.5); // allows pet body to flush-dock right against left/right screen edges
    const topPad = Math.round(winH - sz * 0.92);          // allows pet head to reach top screen edge
    return { sidePad, topPad };
  }

  function clampPosition() {
    const b = getActiveBounds();
    const { sidePad, topPad } = getEdgeMargins();
    const minX = b.x - sidePad;
    const maxX = b.x + b.width - winW + sidePad;
    const minY = b.y - topPad;
    const maxY = getFloorYForCenter(x + winW * 0.5);
    if (x < minX) x = minX;
    if (x > maxX) x = maxX;
    if (y < minY) y = minY;
    if (y > maxY) y = maxY;
  }

  let savePosTimer = null;
  function scheduleSavePos() {
    clearTimeout(savePosTimer);
    savePosTimer = setTimeout(() => {
      const pos = { x: Math.round(x), y: Math.round(y) };
      config.savedPos = pos;
      window.petHost.saveConfig({ savedPos: pos });
    }, 550);
  }

  function applyConfig(next) {
    config = { ...config, ...next };
    const baseSz = Math.max(96, Math.min(340, Number(config.size) || 196));
    const sz = role === 'fish' ? Math.round(baseSz * 0.92) : baseSz;
    winW = sz + 220;
    winH = sz + 174;
    petRoot.style.width = `${sz}px`;
    petRoot.style.height = `${sz}px`;
    const effOpacity = config.dndMode ? Math.min(0.52, Number(config.opacity ?? 1)) : Number(config.opacity ?? 1);
    petRoot.style.opacity = String(effOpacity);
    if (config.dndMode) {
      bubbleEl.classList.remove('show');
      roamMode = 'idle';
    }
    // Live hot-reload bubble opacity & font size via CSS variables (no restart needed!)
    const bAlpha = Math.max(0.35, Math.min(0.96, Number(config.bubbleOpacity ?? 0.74)));
    const bFont = Math.max(10.5, Math.min(17, Number(config.bubbleFontSize ?? 12.5)));
    document.documentElement.style.setProperty('--bubble-alpha', String(bAlpha));
    document.documentElement.style.setProperty('--bubble-font-size', `${bFont}px`);
    clampPosition();
    pushBounds(true);
    resizeFxCanvas();
  }

  // ===== Antigravity Starlight Trail & Particle System (60fps Canvas) =====
  const fxParticles = [];
  const trailRibbonA = [];
  const trailRibbonB = [];
  let fxSpawnAcc = 0;
  let fxGlowAlpha = 0;

  function resizeFxCanvas() {
    if (!fxCanvas) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = Math.max(1, window.innerWidth);
    const h = Math.max(1, window.innerHeight);
    if (fxCanvas.width !== Math.round(w * dpr) || fxCanvas.height !== Math.round(h * dpr)) {
      fxCanvas.width = Math.round(w * dpr);
      fxCanvas.height = Math.round(h * dpr);
      if (fxCtx) fxCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
  }
  window.addEventListener('resize', resizeFxCanvas);

  function drawFourPointStar(ctx, cx, cy, r, color, alpha, rot) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(rot);
    ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
    ctx.fillStyle = color;
    ctx.shadowColor = color;
    ctx.shadowBlur = r * 2.4;
    ctx.beginPath();
    const inner = r * 0.26;
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4;
      const rad = i % 2 === 0 ? r : inner;
      const px = Math.cos(a) * rad;
      const py = Math.sin(a) * rad;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function spawnFxParticle(originX, originY, dirX, dirY, intense = false) {
    const palette = ['#b79dff', '#f497d0', '#fce5a8', '#8db6ff', '#e7c6ff', '#ffffff'];
    const color = palette[Math.floor(Math.random() * palette.length)];
    const roll = Math.random();
    const kind = roll < (intense ? 0.44 : 0.30) ? 'star' : (roll < 0.56 ? 'ring' : 'dot');
    fxParticles.push({
      x: originX + (Math.random() - 0.5) * 48,
      y: originY + (Math.random() - 0.5) * 58,
      vx: dirX * (48 + Math.random() * 78) + (Math.random() - 0.5) * 30,
      vy: dirY * (24 + Math.random() * 38) - (16 + Math.random() * 28),
      size: kind === 'star' ? (intense ? 6.0 + Math.random() * 6.5 : 4.2 + Math.random() * 4.2) : (kind === 'ring' ? 3.5 + Math.random() * 3.5 : 2.2 + Math.random() * 3.0),
      life: 0,
      maxLife: 0.62 + Math.random() * 0.65,
      color,
      kind,
      rot: Math.random() * Math.PI,
      vrot: (Math.random() - 0.5) * 3.6,
    });
    if (fxParticles.length > 130) fxParticles.shift();
  }

  function drawRibbon(ctx, pts, colorRgbaFn, baseWidth) {
    if (pts.length < 2) return;
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1];
      const b = pts[i];
      const t = i / pts.length;
      const alpha = t * Math.max(0, 1 - b.life / 0.52) * 0.68;
      if (alpha <= 0.01) continue;
      ctx.save();
      const col = colorRgbaFn(alpha);
      ctx.strokeStyle = col;
      ctx.shadowColor = col;
      ctx.shadowBlur = 10;
      ctx.lineWidth = 1.6 + t * baseWidth;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
      ctx.restore();
    }
  }

  function updateAndRenderFx(dt, nowSec) {
    if (!fxCtx || !fxCanvas) return;
    resizeFxCanvas();
    const w = window.innerWidth;
    const h = window.innerHeight;
    fxCtx.clearRect(0, 0, w, h);

    const r = petRoot.getBoundingClientRect();
    const cx = r.left + r.width * 0.5;
    const cy = r.top + r.height * 0.54;
    const footY = r.bottom - 12;

    const gliding = roamMode === 'walk' && !sleeping && !isDragging;
    const flying = isFalling && Math.hypot(vx, vy) > 120;
    const activeAura = gliding || flying || isDragging;

    fxGlowAlpha += ((activeAura ? 1 : 0) - fxGlowAlpha) * Math.min(1, dt * 6);

    // 1. Multi-layer Antigravity Halo + Orbiting Star Satellites + Rising Light Streaks
    if (fxGlowAlpha > 0.02) {
      fxCtx.save();
      const pulse = 1 + Math.sin(nowSec * 5.2) * 0.06;
      const rx = r.width * 0.40 * pulse;
      const ry = r.width * 0.115 * pulse;

      // Deep lavender-pink nebula underglow
      const grad = fxCtx.createRadialGradient(cx, footY, 4, cx, footY, rx * 1.45);
      grad.addColorStop(0, `rgba(192, 156, 255, ${(0.44 * fxGlowAlpha).toFixed(3)})`);
      grad.addColorStop(0.5, `rgba(244, 151, 208, ${(0.24 * fxGlowAlpha).toFixed(3)})`);
      grad.addColorStop(1, 'rgba(130, 100, 255, 0)');
      fxCtx.fillStyle = grad;
      fxCtx.beginPath();
      fxCtx.ellipse(cx, footY, rx * 1.45, ry * 2.0, 0, 0, Math.PI * 2);
      fxCtx.fill();

      // Outer luminous lavender ring
      fxCtx.shadowColor = 'rgba(196, 168, 255, 0.9)';
      fxCtx.shadowBlur = 10;
      fxCtx.strokeStyle = `rgba(208, 184, 255, ${(0.84 * fxGlowAlpha).toFixed(3)})`;
      fxCtx.lineWidth = 1.8;
      fxCtx.beginPath();
      fxCtx.ellipse(cx, footY, rx, ry, 0, 0, Math.PI * 2);
      fxCtx.stroke();

      // Inner spinning champagne-gold dashed orbit
      fxCtx.setLineDash([7, 7]);
      fxCtx.lineDashOffset = -nowSec * 42;
      fxCtx.shadowColor = 'rgba(250, 224, 150, 0.85)';
      fxCtx.strokeStyle = `rgba(252, 228, 164, ${(0.82 * fxGlowAlpha).toFixed(3)})`;
      fxCtx.lineWidth = 1.4;
      fxCtx.beginPath();
      fxCtx.ellipse(cx, footY, rx * 0.72, ry * 0.72, 0, 0, Math.PI * 2);
      fxCtx.stroke();
      fxCtx.setLineDash([]);

      // Two orbiting glowing star satellites along the outer ring
      for (let k = 0; k < 2; k++) {
        const ang = nowSec * 3.4 + k * Math.PI;
        const sx = cx + Math.cos(ang) * rx;
        const sy = footY + Math.sin(ang) * ry;
        drawFourPointStar(fxCtx, sx, sy, 6.2, k === 0 ? '#fce6a6' : '#f4a2d8', fxGlowAlpha * 0.95, nowSec * 2);
      }

      // Delicate rising antigravity light streaks around feet
      for (let s = 0; s < 4; s++) {
        const phase = (nowSec * 1.4 + s * 0.25) % 1;
        const offsetX = Math.sin(s * 2.1 + nowSec * 0.9) * rx * 0.78;
        const sy0 = footY - phase * 48;
        const streakLen = 14 + (1 - phase) * 16;
        const sa = Math.sin(phase * Math.PI) * 0.55 * fxGlowAlpha;
        fxCtx.strokeStyle = s % 2 === 0 ? `rgba(206, 182, 255, ${sa.toFixed(3)})` : `rgba(250, 224, 164, ${sa.toFixed(3)})`;
        fxCtx.lineWidth = 1.3;
        fxCtx.beginPath();
        fxCtx.moveTo(cx + offsetX, sy0);
        fxCtx.lineTo(cx + offsetX, sy0 - streakLen);
        fxCtx.stroke();
      }
      fxCtx.restore();
    }

    // 2. Dual Intertwined Comet Starlight Ribbons behind the pet
    if (gliding || flying) {
      const trailDir = gliding ? -roamDir : (vx >= 0 ? -1 : 1);
      const waveA = Math.sin(nowSec * 7.5) * 11;
      const waveB = Math.cos(nowSec * 7.5) * 11;
      trailRibbonA.push({ x: cx + trailDir * 14, y: cy + 8 + waveA, life: 0 });
      trailRibbonB.push({ x: cx + trailDir * 14, y: cy + 16 + waveB, life: 0 });
      if (trailRibbonA.length > 26) trailRibbonA.shift();
      if (trailRibbonB.length > 26) trailRibbonB.shift();
    }
    for (const arr of [trailRibbonA, trailRibbonB]) {
      for (let i = arr.length - 1; i >= 0; i--) {
        const pt = arr[i];
        pt.life += dt;
        if (gliding) pt.x -= roamDir * 110 * dt;
        else if (flying) {
          pt.x -= Math.max(-260, Math.min(260, vx * 0.30)) * dt;
          pt.y -= Math.max(-260, Math.min(260, vy * 0.30)) * dt;
        }
        if (pt.life > 0.52) arr.splice(i, 1);
      }
    }
    drawRibbon(fxCtx, trailRibbonA, (a) => `rgba(184, 152, 255, ${a.toFixed(3)})`, 6.2);
    drawRibbon(fxCtx, trailRibbonB, (a) => `rgba(246, 168, 222, ${(a * 0.85).toFixed(3)})`, 4.4);

    // 3. Emit rich starlight particles
    const spawnRate = flying ? 52 : gliding ? 36 : (isDragging ? 24 : (sleeping ? 0 : 2.0));
    fxSpawnAcc += spawnRate * dt;
    while (fxSpawnAcc >= 1) {
      fxSpawnAcc -= 1;
      if (gliding) {
        spawnFxParticle(cx - roamDir * 18, cy + 12, -roamDir, 0, true);
      } else if (flying) {
        const spd = Math.hypot(vx, vy) || 1;
        spawnFxParticle(cx, cy, -vx / spd, -vy / spd, true);
      } else if (isDragging) {
        spawnFxParticle(cx, footY - 12, 0, 0.6, true);
      } else {
        spawnFxParticle(cx, cy - 10, 0, -0.3, false);
      }
    }

    // 4. Update & Draw Particles (Stars, Hollow Rings, Stardust)
    for (let i = fxParticles.length - 1; i >= 0; i--) {
      const p = fxParticles[i];
      p.life += dt;
      if (p.life >= p.maxLife) {
        fxParticles.splice(i, 1);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= Math.pow(0.95, dt * 60);
      p.vy -= 18 * dt;
      p.rot += p.vrot * dt;

      const progress = p.life / p.maxLife;
      const alpha = progress < 0.18 ? (progress / 0.18) : (1 - (progress - 0.18) / 0.82);
      const sz = p.size * (1 - progress * 0.30);

      if (p.kind === 'star') {
        drawFourPointStar(fxCtx, p.x, p.y, sz, p.color, alpha * 0.95, p.rot);
      } else if (p.kind === 'ring') {
        fxCtx.save();
        fxCtx.globalAlpha = Math.max(0, alpha * 0.78);
        fxCtx.strokeStyle = p.color;
        fxCtx.shadowColor = p.color;
        fxCtx.shadowBlur = 6;
        fxCtx.lineWidth = 1.2;
        fxCtx.beginPath();
        fxCtx.arc(p.x, p.y, sz, 0, Math.PI * 2);
        fxCtx.stroke();
        fxCtx.restore();
      } else {
        fxCtx.save();
        fxCtx.globalAlpha = Math.max(0, alpha * 0.88);
        fxCtx.fillStyle = p.color;
        fxCtx.shadowColor = p.color;
        fxCtx.shadowBlur = sz * 2.8;
        fxCtx.beginPath();
        fxCtx.arc(p.x, p.y, sz, 0, Math.PI * 2);
        fxCtx.fill();
        fxCtx.restore();
      }
    }
  }

  function resetToBottomRight() {
    const pri = (desktopGeo && desktopGeo.primary) || workArea;
    const { sidePad } = getEdgeMargins();
    x = role === 'fish' ? pri.x + 120 : pri.x + pri.width - winW + sidePad - 12;
    y = pri.y + pri.height - winH;
    vx = 0;
    vy = 0;
    isFalling = false;
    facing = role === 'fish' ? 1 : -1;
    squashX = 1.15;
    squashY = 0.85;
    pushBounds(true);
    scheduleSavePos();
  }

  function syncInteractiveRegions() {
    const regions = [];
    if (quickBox && quickBox.classList.contains('open')) {
      const r = quickBox.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) regions.push({ x: r.left, y: r.top, w: r.width, h: r.height });
    }
    if (todoStrip && todoStrip.classList.contains('has-items')) {
      const r = todoStrip.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) regions.push({ x: r.left, y: r.top, w: r.width, h: r.height });
    }
    if (window.petHost && window.petHost.setInputState) {
      window.petHost.setInputState({ dragging: isDragging, regions });
    }
  }

  // Dragging using screenX/screenY (smooth and jitter-free when moving Electron window!)
  petRoot.addEventListener('mousedown', (e) => {
    if (e.button === 2) return;
    isDragging = true;
    isFalling = false;
    pointerMoved = false;
    dragStartScreenX = e.screenX;
    dragStartScreenY = e.screenY;
    dragStartWinX = x;
    dragStartWinY = y;
    vx = 0;
    vy = 0;
    velSamples = [];
    petRoot.classList.add('dragging');
    syncInteractiveRegions();
  });

  window.addEventListener('mousemove', (e) => {
    if (!isDragging) return;
    const dx = e.screenX - dragStartScreenX;
    const dy = e.screenY - dragStartScreenY;
    if (!pointerMoved && Math.hypot(dx, dy) > 6) {
      pointerMoved = true;
      if (sleeping) sleeping = false;
      setVisualAction('drag');
      playTone(420, 660, 0.1, 'triangle', 0.06);
      if (Math.random() < 0.65) showBubble(pickLine('drag'), 3200);
    }
    if (pointerMoved) {
      const nx = dragStartWinX + dx;
      const ny = dragStartWinY + dy;
      const now = performance.now();
      velSamples.push({ x: nx, y: ny, t: now });
      if (velSamples.length > 6) velSamples.shift();
      tiltDeg = Math.max(-22, Math.min(22, (nx - x) * 1.4));
      x = nx;
      y = ny;
      clampPosition();
      pushBounds();
    }
  });

  window.addEventListener('mouseup', () => {
    if (!isDragging) return;
    isDragging = false;
    petRoot.classList.remove('dragging');
    tiltDeg = 0;
    syncInteractiveRegions();

    if (!pointerMoved) {
      handlePoke();
    } else if (config.physicsEnabled && velSamples.length >= 2) {
      const first = velSamples[0];
      const last = velSamples[velSamples.length - 1];
      const dt = Math.max(0.016, (last.t - first.t) / 1000);
      const releaseVx = (last.x - first.x) / dt;
      const releaseVy = (last.y - first.y) / dt;
      const speed = Math.hypot(releaseVx, releaseVy);
      if (speed >= THROW_SPEED_THRESHOLD) {
        // Fast drag / throw -> enter gravity & bounce physics
        vx = Math.max(-1800, Math.min(1800, releaseVx));
        vy = Math.max(-1800, Math.min(1800, releaseVy));
        isFalling = true;
      } else {
        // Gentle drag -> stay peacefully right where the user placed her
        vx = 0;
        vy = 0;
        isFalling = false;
        squashX = 1.12;
        squashY = 0.90;
        scheduleSavePos();
      }
    } else {
      vx = 0;
      vy = 0;
      isFalling = false;
    }
  });

  petRoot.addEventListener('contextmenu', (e) => {
    e.preventDefault();
    window.petHost.showMenu(config);
  });

  window.addEventListener('keydown', (e) => {
    if (document.activeElement === qbInput) {
      if (e.key === 'Escape') closeQuickBox();
      return;
    }
    if (e.key === 's' || e.key === 'S') toggleSleep();
    else if (e.key === 't' || e.key === 'T') openQuickBox();
    else if (e.key === 'd' || e.key === 'D') {
      const nextDnd = !config.dndMode;
      applyConfig({ dndMode: nextDnd });
      window.petHost.saveConfig({ dndMode: nextDnd });
      if (!nextDnd) showBubble('免打扰已关闭，猫娘回来陪你啦 ✨', 3200);
    }
  });

  function openQuickBox(mode) {
    if (mode) setQuickMode(mode);
    quickBox.classList.add('open');
    requestAnimationFrame(() => {
      syncInteractiveRegions();
      qbInput.focus();
    });
  }

  function closeQuickBox() {
    quickBox.classList.remove('open');
    qbInput.blur();
    requestAnimationFrame(syncInteractiveRegions);
  }

  function setQuickMode(mode) {
    quickMode = mode === 'chat' ? 'chat' : 'todo';
    qbTabs.forEach((t) => t.classList.toggle('active', t.dataset.mode === quickMode));
    qbInput.placeholder = quickMode === 'todo' ? '如: 30m 交报告 或 直接写待办…' : '输入要派给 Antigravity 的任务…';
  }

  qbTabs.forEach((t) => { t.onclick = () => setQuickMode(t.dataset.mode); });
  qbClose.onclick = closeQuickBox;

  async function submitQuickBox() {
    const val = qbInput.value.trim();
    if (!val) return closeQuickBox();
    qbInput.value = '';
    closeQuickBox();
    if (quickMode === 'todo') {
      try {
        const r = await fetch(`${bridgeUrl}/api/todos`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ text: val }),
        }).then((res) => res.json());
        if (r.todos) renderTodos(r.todos);
        showBubble(`📌 已记下待办：${r.item?.text || val}`, 4200);
        playTone(540, 760, 0.12);
      } catch {
        showBubble('状态桥未连接，暂时无法保存待办喵', 3500);
      }
    } else {
      try {
        const r = await fetch(`${bridgeUrl}/api/chat`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ message: val }),
        }).then((res) => res.json());
        if (r.dispatched) {
          overrideAction = 'think';
          overrideUntil = Date.now() + 3500;
          showBubble(`⚡ 已派发给 Antigravity：${val.slice(0, 20)}`, 4800);
        } else {
          showBubble(r.note || '已收到消息喵~', 4800);
        }
      } catch {
        showBubble('状态桥未连接，无法派发给 Antigravity', 3500);
      }
    }
  }

  qbSend.onclick = submitQuickBox;
  qbInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') submitQuickBox(); });

  function formatRemaining(dueAt) {
    if (!dueAt) return '';
    const diffMin = Math.ceil((dueAt - Date.now()) / 60000);
    if (diffMin <= 0) return '到期!';
    if (diffMin < 60) return `${diffMin}m`;
    return `${(diffMin / 60).toFixed(1)}h`;
  }

  function renderTodos(list) {
    todos = Array.isArray(list) ? list : [];
    todoStrip.innerHTML = '';
    const visible = todos.slice(0, 3);
    todoStrip.classList.toggle('has-items', visible.length > 0);
    for (const item of visible) {
      const chip = document.createElement('div');
      const isDue = item.dueAt && item.dueAt <= Date.now();
      chip.className = 'todo-chip' + (isDue ? ' due' : '');
      chip.title = '点击完成并移除';
      const timeStr = formatRemaining(item.dueAt);
      chip.innerHTML = `<span>📌 ${item.text.replace(/</g, '&lt;')}</span>${timeStr ? `<span class="todo-time">${timeStr}</span>` : ''}`;
      chip.onclick = async () => {
        try {
          const r = await fetch(`${bridgeUrl}/api/todos/remove`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ id: item.id }),
          }).then((res) => res.json());
          renderTodos(r.todos || []);
          overrideAction = 'happy';
          overrideUntil = Date.now() + 2400;
          playTone(580, 880, 0.12);
          showBubble(`✅ 完成待办「${item.text}」！真棒喵~`, 3800);
        } catch {}
      };
      todoStrip.appendChild(chip);
    }
    requestAnimationFrame(syncInteractiveRegions);
  }

  function checkDueTodos() {
    const now = Date.now();
    let changed = false;
    for (const item of todos) {
      if (item.dueAt && item.dueAt <= now && !notifiedTodoIds.has(item.id)) {
        notifiedTodoIds.add(item.id);
        changed = true;
        sleeping = false;
        overrideAction = 'wait';
        overrideUntil = now + 6000;
        playTone(720, 960, 0.16, 'triangle', 0.08);
        showBubble(`⏰ 待办到期啦：${item.text}！`, 7000, true);
        if (config.notifyEnabled !== false) {
          window.petHost.notify('⏰ Gemini 猫娘待办提醒', `主人，「${item.text}」到时间啦！`);
        }
      }
    }
    if (changed || todos.some((t) => t.dueAt)) renderTodos(todos);
  }
  setInterval(checkDueTodos, 15000);

  function reactToQuota(manual = false) {
    const rem = lastBridgeState.quotaRemainingPct;
    const ctx = lastBridgeState.contextPct;
    const ctxPart = typeof ctx === 'number' ? ` · 上下文 ${ctx}%` : '';
    if (typeof rem !== 'number') {
      if (manual) showBubble('暂未读到额度数据（确认 Antigravity 正在运行即可）', 4200);
      return;
    }
    let tier = 'normal';
    let act = 'idle';
    let msg = `📊 Gemini 剩余额度 ${rem}%${ctxPart}`;
    let alert = false;

    if (rem >= 70) {
      tier = 'rich';
      act = assets.sprites.eat_token ? 'eat_token' : 'happy';
      msg = `✨ 额度满满！剩余 ${rem}%${ctxPart}，随便造喵~`;
    } else if (rem >= 30) {
      tier = 'normal';
      act = 'happy';
      msg = `📊 Gemini 剩余额度 ${rem}%${ctxPart}，状态良好~`;
    } else if (rem >= 10) {
      tier = 'low';
      act = 'wait';
      alert = true;
      msg = `⚠️ 额度告急！仅剩 ${rem}%${ctxPart}，省着点花喵！`;
    } else {
      tier = 'empty';
      act = assets.sprites.bonk ? 'bonk' : 'angry';
      alert = true;
      msg = `💦 额度快见底啦（仅剩 ${rem}%）！！要饿晕了喵 QAQ`;
    }

    if (manual || (tier !== lastQuotaTier && (tier === 'low' || tier === 'empty'))) {
      lastQuotaTier = tier;
      sleeping = false;
      overrideAction = act;
      overrideUntil = Date.now() + 4800;
      showBubble(msg, 6000, alert);
      if (!manual && alert && config.notifyEnabled !== false) {
        window.petHost.notify('⚠️ Gemini 额度提醒', msg);
      }
    } else {
      lastQuotaTier = tier;
    }
  }

  function handlePoke() {
    const now = Date.now();
    if (sleeping) {
      sleeping = false;
      overrideAction = 'happy';
      overrideUntil = now + 2200;
      squashX = 1.18;
      squashY = 0.84;
      playTone(520, 780, 0.14);
      showBubble('唔姆…被主人叫醒啦！', 3500);
      return;
    }

    if (now - lastPokeAt < 2200) pokeCount++;
    else pokeCount = 1;
    lastPokeAt = now;

    squashX = 1.24;
    squashY = 0.78;

    if (pokeCount >= 5 && role !== 'fish') {
      // 5-hit combo ultimate: Hiss + 老吴撼地掌!!
      pokeCount = 0;
      overrideAction = 'wu_palm';
      overrideUntil = now + 4200;
      squashX = 1.32;
      squashY = 0.74;
      shakeOriginX = x;
      shakeOriginY = y;
      windowShakeUntil = now + 520;
      playSound('palm', playPalmStrikeSound);
      spawnParticles(['💥', '⚡', '💢', '✦'], 10);
      showBubble(pickLine('wu_palm') || '哈——！！吃我一记【老吴撼地掌】！！💥', 5000, true);
    } else if (pokeCount === 4 && role !== 'fish') {
      overrideAction = 'angry';
      overrideUntil = now + 2600;
      playSound('hiss', () => playTone(720, 280, 0.18, 'sawtooth', 0.06));
      spawnParticles(['💢', '⚡'], 5);
      showBubble('再戳一下…我真的要使出老吴撼地掌了喵！！💢', 3200, true);
    } else if (pokeCount === 3) {
      overrideAction = role === 'fish' ? 'panic' : 'angry';
      overrideUntil = now + 3000;
      playSound('hiss', () => playTone(680, 320, 0.18, 'sawtooth', 0.05));
      spawnParticles(['💢', '✦'], 5);
      showBubble(pickLine(role === 'fish' ? 'panic' : 'angry') || '哈——！不要一直戳啦！', 3800);
    } else {
      overrideAction = 'happy';
      overrideUntil = now + 1800;
      playSound('nya', () => playTone(560, 840, 0.11, 'sine', 0.07));
      spawnParticles(role === 'fish' ? ['🫧', '🐋', '✦'] : ['✦', '★', '♥'], 4);
      showBubble(pickLine(workState === 'idle' ? 'idle' : workState), 4200);
    }
  }

  function toggleSleep() {
    sleeping = !sleeping;
    if (sleeping) {
      vx = 0;
      vy = 0;
      overrideAction = null;
      showBubble(pickLine('sleep') || '晚安喵… Zzz', 3600);
      playTone(440, 290, 0.18);
    } else {
      overrideAction = 'happy';
      overrideUntil = Date.now() + 2000;
      showBubble('早安！满血复活啦！', 3200);
      playTone(440, 680, 0.14);
    }
  }

  let lastFrame = performance.now();
  function tick(now) {
    const dt = Math.min(0.05, (now - lastFrame) / 1000);
    lastFrame = now;
    const activeBounds = getActiveBounds();
    const { sidePad, topPad } = getEdgeMargins();
    const minX = activeBounds.x - sidePad;
    const maxX = activeBounds.x + activeBounds.width - winW + sidePad;
    const minY = activeBounds.y - topPad;
    const floorY = getFloorYForCenter(x + winW * 0.5);
    const nowMs = Date.now();

    squashX += (1 - squashX) * Math.min(1, dt * 12);
    squashY += (1 - squashY) * Math.min(1, dt * 12);

    if (!isDragging) {
      if (config.physicsEnabled && isFalling) {
        vy += (config.gravity || 1550) * dt;
        x += vx * dt;
        y += vy * dt;

        if (x <= minX) {
          x = minX;
          vx = Math.abs(vx) * (config.bounce || 0.42);
          squashX = 0.84;
          squashY = 1.16;
        } else if (x >= maxX) {
          x = maxX;
          vx = -Math.abs(vx) * (config.bounce || 0.42);
          squashX = 0.84;
          squashY = 1.16;
        }

        if (y <= minY) {
          y = minY;
          vy = Math.abs(vy) * 0.35;
        }

        if (y >= floorY) {
          y = floorY;
          if (Math.abs(vy) > 180) {
            vy = -Math.abs(vy) * (config.bounce || 0.42);
            squashX = 1.22;
            squashY = 0.78;
            playSound('land', () => playTone(220, 140, 0.08, 'sine', 0.04));
          } else {
            vy = 0;
          }
          vx *= Math.pow(config.friction || 0.94, dt * 60);
          if (vy === 0 && Math.abs(vx) < 12) {
            vx = 0;
            isFalling = false;
          }
        }
      }

      const canRoam =
        config.roamEnabled &&
        !config.dndMode &&
        !sleeping &&
        !isFalling &&
        workState === 'idle' &&
        (!overrideAction || nowMs >= overrideUntil) &&
        Math.abs(vx) < 10 &&
        Math.abs(vy) < 10 &&
        y >= floorY - 4;

      if (canRoam) {
        if (nowMs >= nextRoamDecisionAt) {
          if (roamMode === 'idle' && Math.random() < 0.55) {
            roamMode = 'walk';
            roamDir = x < workArea.x + workArea.width * 0.2 ? 1 : x > workArea.x + workArea.width * 0.75 ? -1 : Math.random() < 0.5 ? -1 : 1;
            facing = roamDir;
            nextRoamDecisionAt = nowMs + 2800 + Math.random() * 4200;
          } else {
            roamMode = 'idle';
            nextRoamDecisionAt = nowMs + 4500 + Math.random() * 7000;
          }
        }
        if (roamMode === 'walk') {
          x += roamDir * 78 * dt;
          if (x <= minX + 12) {
            x = minX + 12;
            roamDir = 1;
            facing = 1;
          } else if (x >= maxX - 12) {
            x = maxX - 12;
            roamDir = -1;
            facing = -1;
          }
        }
      } else {
        roamMode = 'idle';
      }

      // Earth-shattering palm window shake
      if (nowMs < windowShakeUntil) {
        const amp = 10 * ((windowShakeUntil - nowMs) / 520);
        x = shakeOriginX + (Math.random() - 0.5) * 2 * amp;
        y = shakeOriginY + (Math.random() - 0.5) * 2 * amp;
      } else if (windowShakeUntil > 0) {
        windowShakeUntil = 0;
        x = shakeOriginX;
        y = shakeOriginY;
        clampPosition();
      }

      // Random meme showcase while idle
      if (
        !config.dndMode &&
        !sleeping &&
        !isFalling &&
        workState === 'idle' &&
        roamMode === 'idle' &&
        (!overrideAction || nowMs >= overrideUntil) &&
        nowMs >= nextMemeActionAt
      ) {
        nextMemeActionAt = nowMs + 28000 + Math.random() * 24000;
        const candidates = ['eat_token', 'toast', 'bonk', 'eat_fish', 'sign_qu'].filter((k) => assets.sprites[k] || assets.webm[k]);
        if (candidates.length > 0 && Math.random() < 0.72) {
          const picked = candidates[Math.floor(Math.random() * candidates.length)];
          overrideAction = picked;
          overrideUntil = nowMs + 5200;
          showBubble(pickLine(picked), 5000);
        }
      }

      let desired = 'idle';
      if (sleeping) desired = 'sleep';
      else if (overrideAction && nowMs < overrideUntil) desired = overrideAction;
      else if (workState !== 'idle') desired = workState;
      else if (isFalling && y < floorY - 24 && Math.abs(vy) > 120) desired = 'drag';
      else if (roamMode === 'walk') desired = 'walk';

      // Multi-frame side-view walk cycle (walk_1..walk_4) if available
      if (desired === 'walk' && !assets.webm.walk) {
        const walkFrames = ['walk_1', 'walk_2', 'walk_3', 'walk_4'].filter((k) => assets.sprites[k]);
        if (walkFrames.length >= 2) {
          desired = walkFrames[Math.floor(nowMs / 145) % walkFrames.length];
        }
      }

      // Natural blinking during idle (when using PNG frames)
      if (desired === 'idle' && !assets.webm.idle && assets.sprites.idle_blink) {
        if (nowMs >= nextBlinkAt) {
          blinkUntil = nowMs + 145;
          nextBlinkAt = nowMs + (Math.random() < 0.25 ? 320 : 3200 + Math.random() * 2600);
        }
        if (nowMs < blinkUntil) desired = 'idle_blink';
      }

      setVisualAction(desired);

      if (nowMs >= nextChatterAt) {
        const intervalMs = Math.max(20, Number(config.chatterIntervalSec) || 55) * 1000;
        nextChatterAt = nowMs + intervalMs * (0.8 + Math.random() * 0.5);
        if (config.dndMode) {
          // Stay completely silent during focus / gaming DND mode
        } else if (sleeping) {
          if (Math.random() < 0.45) showBubble(pickLine('sleep'), 3500);
        } else if (workState === 'idle') {
          showBubble(pickLine('idle'), 5000);
        }
      }

      pushBounds();
    }

    const nowSec = now / 1000;
    const isGliding = currentAction === 'walk' && !isDragging && !sleeping;
    const flip = currentAction === 'walk' ? facing : 1;
    const glideBobY = isGliding ? (-10 + Math.sin(nowSec * 4.2) * 6.5) : 0;
    const glideTilt = isGliding ? facing * 6.5 : 0;
    const activeTilt = isDragging ? tiltDeg : glideTilt;
    const isNeutralTransform =
      flip === 1 &&
      Math.abs(glideBobY) < 0.2 &&
      Math.abs(squashX - 1) < 0.004 &&
      Math.abs(squashY - 1) < 0.004 &&
      Math.abs(activeTilt) < 0.1;

    if (isNeutralTransform) {
      if (petVisual.style.transform !== '') petVisual.style.transform = '';
    } else {
      // Apply translateY & rotate BEFORE scaleX(flip) so tilt leans forward in both left & right directions!
      petVisual.style.transform = `translateY(${glideBobY.toFixed(1)}px) rotate(${activeTilt.toFixed(1)}deg) scaleX(${(flip * squashX).toFixed(3)}) scaleY(${squashY.toFixed(3)})`;
    }
    updateAndRenderFx(dt, nowSec);
    requestAnimationFrame(tick);
  }

  function connectBridge() {
    let es = null;
    try {
      es = new EventSource(`${bridgeUrl}/api/events`);
    } catch {
      setTimeout(connectBridge, 4000);
      return;
    }

    es.addEventListener('hello', (e) => {
      try {
        const data = JSON.parse(e.data);
        if (data.config) applyConfig(data.config);
        if (data.todos) renderTodos(data.todos);
        if (data.state) handleBridgeState(data.state);
      } catch {}
    });
    es.addEventListener('state', (e) => { try { handleBridgeState(JSON.parse(e.data)); } catch {} });
    es.addEventListener('todos', (e) => { try { renderTodos(JSON.parse(e.data)); } catch {} });
    es.addEventListener('say', (e) => {
      try {
        const { text, durationMs } = JSON.parse(e.data);
        showBubble(text, durationMs);
      } catch {}
    });
    es.addEventListener('action', (e) => {
      try {
        const { action, durationMs } = JSON.parse(e.data);
        if (action === 'sleep') sleeping = true;
        else {
          sleeping = false;
          overrideAction = action;
          overrideUntil = Date.now() + (durationMs || 4500);
        }
      } catch {}
    });
    es.addEventListener('config', (e) => { try { applyConfig(JSON.parse(e.data)); } catch {} });
    es.onerror = () => {
      es.close();
      setTimeout(connectBridge, 5000);
    };
  }

  function handleBridgeState(s) {
    lastBridgeState = s || {};
    const prev = workState;
    workState = s.workState || 'idle';
    const titleLabel = s.waitingProject || s.activeTitle || 'Antigravity';

    if (workState === 'think') {
      statusPill.textContent = typeof s.contextPct === 'number' ? `思考中 ${s.contextPct}%` : '思考中';
      statusPill.className = 'show';
      if (prev !== 'think' && !sleeping) showBubble(pickLine('think'), 3800);
    } else if (workState === 'wait') {
      statusPill.textContent = '待确认!';
      statusPill.className = 'show wait';
      if (prev !== 'wait') {
        sleeping = false;
        playTone(720, 960, 0.16, 'triangle', 0.08);
        showBubble(`⁉️【${titleLabel}】等你确认权限或回答问题啦！`, 6500, true);
        if (config.notifyEnabled !== false) {
          window.petHost.notify(`⁉️ ${titleLabel} 请求确认`, 'Gemini 猫娘提醒：有命令审批或提问等待你处理喵！');
        }
      }
    } else if (workState === 'happy') {
      statusPill.textContent = '完成 ✨';
      statusPill.className = 'show';
      if (prev !== 'happy' && !sleeping) {
        playTone(523, 784, 0.16, 'sine', 0.07);
        const remStr = typeof s.quotaRemainingPct === 'number' ? `（剩余额度 ${s.quotaRemainingPct}%）` : '';
        showBubble(`${pickLine('happy') || '搞定啦！'}${remStr}`, 5200);
        if (config.notifyEnabled !== false && prev === 'think') {
          window.petHost.notify(`✨ ${titleLabel} 已完成`, `本轮任务跑完啦！${remStr}`);
        }
      }
    } else {
      statusPill.className = '';
    }

    reactToQuota(false);
  }

  window.petHost.onHostCommand((cmd) => {
    if (!cmd) return;
    if (cmd.type === 'reset-pos') resetToBottomRight();
    else if (cmd.type === 'toggle-sleep') toggleSleep();
    else if (cmd.type === 'poke') handlePoke();
    else if (cmd.type === 'chatter') showBubble(pickLine('idle'), 5000);
    else if (cmd.type === 'check-quota') reactToQuota(true);
    else if (cmd.type === 'open-quick-box') openQuickBox();
    else if (cmd.type === 'cat-eat-fish') {
      sleeping = false;
      overrideAction = assets.sprites.eat_fish ? 'eat_fish' : 'happy';
      overrideUntil = Date.now() + 4500;
      squashX = 1.25;
      squashY = 0.80;
      playSound('nom');
      spawnParticles(['🐟', '♥', '✦', '✨'], 8);
      showBubble('啊呜！逮到大肥鱼了，猫吃鱼天经地义喵！🐟', 5200, true);
    } else if (cmd.type === 'flee-from-cat') {
      sleeping = false;
      const dir = Number(cmd.pushDir) || 1;
      overrideAction = assets.sprites.panic ? 'panic' : 'drag';
      overrideUntil = Date.now() + 3600;
      vx = dir * 680;
      vy = -560;
      isFalling = true;
      facing = dir;
      spawnParticles(['💦', '🫧', '🐋'], 8);
      showBubble('救命啊！！Gemini 娘又来啃我尾巴了！！💦', 4800, true);
    } else if (cmd.type === 'config' && cmd.config) applyConfig(cmd.config);
    else if (cmd.type === 'action' && cmd.action) {
      if (cmd.action === 'sleep') sleeping = true;
      else {
        sleeping = false;
        overrideAction = cmd.action;
        overrideUntil = Date.now() + 5000;
        if (cmd.action === 'bonk') playSound('bonk');
        else if (cmd.action === 'wu_palm') playSound('palm');
        else if (cmd.action === 'angry') playSound('hiss');
        else if (cmd.action === 'eat_fish') playSound('nom');
        showBubble(pickLine(cmd.action), 3500);
      }
    } else if (cmd.type === 'size-delta') {
      const nextSize = Math.max(110, Math.min(320, (Number(config.size) || 196) + Number(cmd.delta || 0)));
      applyConfig({ size: nextSize });
      window.petHost.saveConfig({ size: nextSize });
    }
  });

  window.petHost.onAssetsUpdated((nextAssets) => {
    assets = nextAssets;
    currentAction = '';
    showBubble('素材已重新加载喵！', 3000);
  });

  window.petHost.onDesktopChanged((geo) => {
    if (geo) {
      desktopGeo = geo;
      if (geo.primary) workArea = geo.primary;
    }
    clampPosition();
    pushBounds(true);
  });

  async function init() {
    const boot = await window.petHost.bootstrap();
    role = boot.role || 'main';
    assets = boot.assets || { sprites: {}, webm: {}, sounds: {} };
    bridgeUrl = boot.bridgeUrl || bridgeUrl;
    if (boot.desktop) desktopGeo = boot.desktop;
    if (boot.workArea) workArea = boot.workArea;
    if (boot.bounds) {
      x = boot.bounds.x;
      y = boot.bounds.y;
      winW = boot.bounds.width;
      winH = boot.bounds.height;
    }
    applyConfig(boot.config || {});
    if (boot.config && boot.config.savedPos && typeof boot.config.savedPos.x === 'number' && typeof boot.config.savedPos.y === 'number') {
      x = boot.config.savedPos.x;
      y = boot.config.savedPos.y;
      clampPosition();
      pushBounds(true);
    } else {
      resetToBottomRight();
    }
    setVisualAction('idle');
    if (!config.dndMode) {
      showBubble(pickLine('idle') || '主人！Gemini 猫娘已降落桌面喵~ ✨', 5500);
    }
    connectBridge();
    requestAnimationFrame(tick);
  }

  init();
})();
