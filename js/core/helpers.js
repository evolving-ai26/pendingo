/* ---------- 2. HELPERS & CONFETTI ---------- */
function toDateStr(d = new Date()) {
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}

/** '2026-12-29' → 'Tue, Dec 29, 2026'. Built in local time (new Date('2026-12-29') would be UTC). */
function prettyDate(dateStr) {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' });
}

function addDays(n) {
  const d = new Date();
  d.setDate(d.getDate() + n);
  return toDateStr(d);
}

const HTML_ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
/** Safe for text AND quoted attributes. Task titles can come from the Assistant (e.g. out of an email). */
function escapeHtml(text) {
  return String(text ?? '').replace(/[&<>"']/g, c => HTML_ESCAPES[c]);
}

const icon = name => `<svg class="ico" aria-hidden="true"><use href="#i-${name}"/></svg>`;

/** Ignore repeat submits while the first one is still saving (prevents duplicate tasks). */
function guarded(handler) {
  let running = false;
  return async event => {
    event.preventDefault();
    if (running) return;
    running = true;
    try { await handler(event); } finally { running = false; }
  };
}

function timeAgo(date) {
  const s = Math.round((Date.now() - date) / 1000);
  if (s < 45) return 'just now';
  if (s < 3600) return Math.round(s / 60) + ' min ago';
  if (s < 86400) return Math.round(s / 3600) + ' h ago';
  return new Date(date).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

// The PocketBase field is `completed_At` (older app code wrote `completedAt`, which PocketBase ignored).
const completedOn = task => task.completed_At || task.completedAt || '';

let toastTimer;
/** action = { label, onClick } adds a button (e.g. Undo) and keeps the toast up longer. */
function showToast(message, isError = false, action = null) {
  const toast = $('toast');
  toast.textContent = message;
  toast.className = 'toast show' + (isError ? ' error' : '') + (action ? ' has-action' : '');
  if (action) {
    const btn = Object.assign(document.createElement('button'), { type: 'button', className: 'toast-action', textContent: action.label });
    btn.addEventListener('click', () => { hideToast(); action.onClick(); }, { once: true });
    toast.append(btn);
  }
  clearTimeout(toastTimer);
  toastTimer = setTimeout(hideToast, action ? 6000 : 2800);
}
function hideToast() {
  const toast = $('toast');
  toast.classList.remove('show', 'has-action');
  toast.querySelector('.toast-action')?.remove();   // a hidden button must not stay clickable/focusable
}

/* ---------- CELEBRATION EFFECTS (confetti + fireworks) ----------
   One list of particles and one draw loop, so two effects can overlap safely.
   Change the colours here: each theme has its own set, chosen to show up on its background. */
const FX_COLORS = {
  light: ['#b9532f', '#e07a3f', '#c98a12', '#2f7f79', '#8c3a5b'],
  dark: ['#a78bfa', '#60a5fa', '#fcd34d', '#f0abfc', '#ffffff']
};
const fxColors = () => FX_COLORS[Motion.theme.get()];
const fxPick = list => list[Math.floor(Math.random() * list.length)];
let fxParticles = [];
let fxFrame = 0;
let fxLast = 0;

function fxDraw(now) {
  const canvas = $('confettiCanvas');
  const ctx = canvas.getContext('2d');
  const step = Math.min(3, (now - fxLast) / 16.7);   // same speed on 60Hz and 120Hz screens
  fxLast = now;
  ctx.clearRect(0, 0, innerWidth, innerHeight);
  // On dark, overlapping sparks add up and glow. On light that would wash out to white.
  const glow = Motion.theme.get() === 'dark' ? 'lighter' : 'source-over';

  fxParticles = fxParticles.filter(p => (p.age += step) < p.life);
  for (const p of fxParticles) {
    if (p.age < 0) continue;                          // delayed burst, not started yet
    p.vx *= p.drag ** step;
    p.vy = p.vy * p.drag ** step + p.gravity * step;
    p.x += p.vx * step;
    p.y += p.vy * step;
    ctx.globalAlpha = Math.min(1, (1 - p.age / p.life) * 2);   // fade out over the second half
    if (p.spark) {
      ctx.globalCompositeOperation = glow;
      ctx.strokeStyle = p.color;
      ctx.lineWidth = p.size;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(p.x - p.vx * 3, p.y - p.vy * 3);
      ctx.lineTo(p.x, p.y);
      ctx.stroke();
    } else {
      ctx.globalCompositeOperation = 'source-over';
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.age * p.spin);
      ctx.scale(1, Math.cos(p.age * 0.15));           // paper-like flutter
      ctx.fillStyle = p.color;
      ctx.fillRect(-p.size / 2, -p.size / 3, p.size, p.size * 0.65);
      ctx.restore();
    }
  }
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';
  if (fxParticles.length) fxFrame = requestAnimationFrame(fxDraw);
  else { fxFrame = 0; ctx.clearRect(0, 0, innerWidth, innerHeight); }
}

function fxAdd(list) {
  fxParticles.push(...list);
  if (fxFrame) return;
  const canvas = $('confettiCanvas');
  fitCanvas(canvas);
  fxLast = performance.now();
  fxFrame = requestAnimationFrame(fxDraw);
}

// Match the canvas to the screen's real pixels, so shapes stay sharp on high-DPI displays.
function fitCanvas(canvas) {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = innerWidth * dpr;
  canvas.height = innerHeight * dpr;
  canvas.getContext('2d').setTransform(dpr, 0, 0, dpr, 0, 0);
}
window.addEventListener('resize', () => { if (fxFrame) fitCanvas($('confettiCanvas')); });

function fireConfetti() {
  if (!loadPrefs().celebrations || Motion.reduced()) return;
  const colors = fxColors();
  fxAdd(Array.from({ length: 80 }, () => ({
    x: innerWidth * (0.3 + Math.random() * 0.4), y: innerHeight * 0.45,
    vx: (Math.random() - 0.5) * 14, vy: -Math.random() * 11 - 4,
    drag: 0.985, gravity: 0.28, size: 6 + Math.random() * 5,
    spin: (Math.random() - 0.5) * 0.3, color: fxPick(colors), age: 0, life: 90 + Math.random() * 50
  })));
}

// Runs only from a button the user pressed, so it ignores the "Celebration effects" switch.
function fireFireworks() {
  if (Motion.reduced()) return;
  const colors = fxColors();
  for (let b = 0; b < 5; b++) {
    const x = innerWidth * (0.15 + Math.random() * 0.7);
    const y = innerHeight * (0.15 + Math.random() * 0.3);
    const main = fxPick(colors);
    const accent = fxPick(colors.filter(c => c !== main));
    fxAdd(Array.from({ length: 56 }, (_, i) => {
      const angle = (i / 56) * Math.PI * 2;
      const speed = (i % 2 ? 7.5 : 4.5) + Math.random() * 1.2;   // two rings
      return {
        spark: true, x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed,
        drag: 0.96, gravity: 0.05, size: 2.4, color: i % 2 ? main : accent,
        age: -b * 16, life: 60 + Math.random() * 25
      };
    }));
  }
}
