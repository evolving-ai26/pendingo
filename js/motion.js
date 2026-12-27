/* =====================================================================
   MOTION SYSTEM  (presentation only — no auth/task/business logic)
   Exposes window.Motion for the few hooks the js/features files need.
   Load BEFORE the other js files.
   ===================================================================== */
(() => {
  'use strict';

  const root = document.documentElement;
  const $ = id => document.getElementById(id);
  const mqReduce = matchMedia('(prefers-reduced-motion: reduce)');
  const mqFine = matchMedia('(hover: hover) and (pointer: fine)');
  const reduced = () => mqReduce.matches;
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  const smooth = t => t * t * (3 - 2 * t);

  // Mirrors the CSS tokens in motion.css
  const EASE = {
    out: 'cubic-bezier(0.16, 1, 0.3, 1)',
    inOut: 'cubic-bezier(0.65, 0, 0.35, 1)'
  };

  function replay(el, cls) {
    if (!el) return;
    el.classList.remove(cls);
    void el.offsetWidth;
    el.classList.add(cls);
  }

  /* ---------------- THEME ---------------- */
  const THEME_KEY = 'automate_task_theme';

  const TOGGLE_SVG = id => `
    <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <mask id="ttm-${id}">
        <rect x="-6" y="-6" width="36" height="36" fill="#fff"/>
        <circle class="tt-cut" cx="17" cy="7" r="6.5" fill="#000"/>
      </mask>
      <g mask="url(#ttm-${id})"><circle class="tt-core" cx="12" cy="12" r="5"/></g>
      <g class="tt-rays">
        <path d="M12 1.5v2.2M12 20.3v2.2M1.5 12h2.2M20.3 12h2.2M4.6 4.6l1.6 1.6M17.8 17.8l1.6 1.6M4.6 19.4l1.6-1.6M17.8 6.2l1.6-1.6"/>
      </g>
    </svg>`;

  function syncToggles() {
    const dark = theme.get() === 'dark';
    document.querySelectorAll('[data-theme-toggle]').forEach(btn => {
      btn.setAttribute('aria-label', dark ? 'Switch to light mode' : 'Switch to dark mode');
      btn.title = dark ? 'Switch to light mode' : 'Switch to dark mode';
    });
  }

  function applyTheme(next) {
    root.dataset.theme = next;
    syncToggles();
    document.dispatchEvent(new CustomEvent('themechange', { detail: next }));
  }

  const theme = {
    get: () => (root.dataset.theme === 'dark' ? 'dark' : 'light'),
    set(next, origin) {
      try { localStorage.setItem(THEME_KEY, next); } catch {}
      if (next === theme.get()) return applyTheme(next);
      transition(next, origin);
    },
    toggle(origin) { theme.set(theme.get() === 'dark' ? 'light' : 'dark', origin); }
  };

  function transition(next, origin) {
    if (reduced()) return applyTheme(next);

    if (document.startViewTransition) {
      const r = (origin || document.body).getBoundingClientRect();
      const x = origin ? r.left + r.width / 2 : innerWidth / 2;
      const y = origin ? r.top + r.height / 2 : innerHeight / 2;
      const radius = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
      const vt = document.startViewTransition(() => applyTheme(next));
      vt.ready.then(() => {
        root.animate(
          { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${radius}px at ${x}px ${y}px)`] },
          { duration: 550, easing: EASE.inOut, pseudoElement: '::view-transition-new(root)' }
        );
      }).catch(() => {});
    } else {
      root.classList.add('theme-switching');
      applyTheme(next);
      setTimeout(() => root.classList.remove('theme-switching'), 450);
    }
  }

  document.querySelectorAll('[data-theme-toggle]').forEach((btn, i) => {
    btn.type = 'button';
    btn.classList.add('theme-toggle');
    btn.innerHTML = TOGGLE_SVG(i);
    btn.addEventListener('click', () => theme.toggle(btn));
  });
  syncToggles();

  /* ---------------- SPOKE SPINNERS ---------------- */
  document.querySelectorAll('.spoke').forEach(el => {
    el.innerHTML = Array.from({ length: 12 }, (_, n) => `<i style="--n:${n}"></i>`).join('');
  });

  /* ---------------- SPRING PHYSICS ---------------- */
  function createSpring(init, apply, k = 170, c = 19) {
    const p = { ...init }, v = {}, t = { ...init };
    for (const key in p) v[key] = 0;
    let raf = 0, last = 0;
    function tick(now) {
      const dt = Math.min((now - last) / 1000, 1 / 30);
      last = now;
      let moving = false;
      for (const key in p) {
        v[key] += (-k * (p[key] - t[key]) - c * v[key]) * dt;
        p[key] += v[key] * dt;
        if (Math.abs(v[key]) > 0.005 || Math.abs(p[key] - t[key]) > 0.005) moving = true;
        else { p[key] = t[key]; v[key] = 0; }
      }
      apply(p);
      raf = moving ? requestAnimationFrame(tick) : 0;
    }
    return {
      p,
      to(next) {
        Object.assign(t, next);
        if (!raf) { last = performance.now(); raf = requestAnimationFrame(tick); }
      }
    };
  }

  const REST = { x: 0, y: 0, r: 0, s: 1 };
  const paint = el => p => {
    el.style.transform = `translate3d(${p.x.toFixed(2)}px,${p.y.toFixed(2)}px,0) rotate(${p.r.toFixed(2)}deg) scale(${p.s.toFixed(4)})`;
  };

  /* ---------------- MAGNETIC + RUNAWAY BUTTONS ---------------- */
  const items = [];
  let pointer = null, frame = 0, pressed = false;

  function register(el, type) {
    const it = { el, type, sp: createSpring(REST, paint(el)) };
    items.push(it);
    el.addEventListener('pointerdown', e => {
      if (e.pointerType !== 'mouse') return;
      pressed = true;
      if (type === 'mag') it.sp.to({ ...REST, s: 0.96 });
    });
    el.addEventListener('focus', () => { if (el.matches(':focus-visible')) it.sp.to(REST); });
    return it;
  }
  const release = () => { pressed = false; };
  addEventListener('pointerup', release);
  addEventListener('pointercancel', release);

  function updateItems() {
    frame = 0;
    if (!pointer || !mqFine.matches || reduced()) return;
    const { x: px, y: py } = pointer;

    for (const it of items) {
      const { el, sp } = it;
      if (!el.offsetParent) continue;                       // not on screen
      if (el.disabled) { sp.to(REST); continue; }
      const r = el.getBoundingClientRect();
      const inside = px >= r.left && px <= r.right && py >= r.top && py <= r.bottom;

      if (it.type === 'mag') {
        if (pressed && inside) continue;
        const cx = r.left + r.width / 2 - sp.p.x, cy = r.top + r.height / 2 - sp.p.y;
        const dx = px - cx, dy = py - cy;
        const d = Math.hypot(dx / (r.width / 2 + 70), dy / (r.height / 2 + 70));
        if (d >= 1) { sp.to(REST); continue; }
        const f = smooth(1 - d);
        sp.to({ x: clamp(dx * 0.3, -12, 12) * f, y: clamp(dy * 0.4, -8, 8) * f, r: 0, s: 1 + 0.03 * f });
        if (inside) {
          el.style.setProperty('--px', `${px - r.left}px`);
          el.style.setProperty('--py', `${py - r.top}px`);
        }
      } else {
        // Runaway: drift away from the cursor, but only inside the free space of its container.
        if (inside || pressed) continue;                    // never move under the cursor
        const cx = r.left + r.width / 2 - sp.p.x, cy = r.top + r.height / 2 - sp.p.y;
        const dx = px - cx, dy = py - cy;
        const d = Math.hypot(dx / (r.width / 2 + 56), dy / (r.height / 2 + 56));
        if (d >= 1) { sp.to(REST); continue; }
        const f = smooth(1 - d), dist = Math.hypot(dx, dy) || 1;
        const cont = el.parentElement.getBoundingClientRect();
        const prev = el.previousElementSibling, next = el.nextElementSibling;
        const baseL = r.left - sp.p.x, baseR = r.right - sp.p.x;
        const baseT = r.top - sp.p.y, baseB = r.bottom - sp.p.y;
        const minX = (prev ? prev.getBoundingClientRect().right : cont.left) - baseL;
        const maxX = (next ? next.getBoundingClientRect().left : cont.right) - baseR;
        const x = clamp((-dx / dist) * f * 10, Math.min(minX, 0), Math.max(maxX, 0));
        const y = clamp((-dy / dist) * f * 8, Math.min(cont.top - baseT, 0), Math.max(cont.bottom - baseB, 0));
        sp.to({ x, y, r: x * 0.35, s: 1 - 0.03 * f });
      }
    }
  }

  addEventListener('pointermove', e => {
    if (e.pointerType !== 'mouse') return;
    pointer = { x: e.clientX, y: e.clientY };
    if (!frame) frame = requestAnimationFrame(updateItems);
    followBlob();
  }, { passive: true });
  document.documentElement.addEventListener('mouseleave', () => {
    pointer = null;
    items.forEach(it => it.sp.to(REST));
  });

  const submitBtn = $('authSubmitBtn');
  if (submitBtn) register(submitBtn, 'mag');
  document.querySelectorAll('[data-runaway]').forEach(el => register(el, 'run'));

  /* ---------------- LIQUID CURSOR BLOB ---------------- */
  const authScreen = $('authScreen');
  const blob = authScreen && authScreen.querySelector('.orb-4');
  const blobSpring = blob && createSpring({ x: 0, y: 0 }, p => {
    blob.style.transform = `translate3d(${p.x.toFixed(1)}px,${p.y.toFixed(1)}px,0)`;
  }, 28, 9);
  function followBlob() {
    if (!blob || !pointer || !mqFine.matches || reduced() || !authScreen.offsetParent) return;
    authScreen.classList.add('pointer-live');
    blobSpring.to({ x: pointer.x - 70, y: pointer.y - 70 });
  }

  /* ---------------- FORM FEEDBACK ---------------- */
  const authInputs = ['authEmail', 'authPassword'].map($).filter(Boolean);
  authInputs.forEach(inp => inp.addEventListener('input', () => inp.removeAttribute('aria-invalid')));

  document.querySelectorAll('.form-error').forEach(el => {
    new MutationObserver(() => {
      const has = el.textContent.trim().length > 0;
      if (has && !reduced()) replay(el, 'err-in');
      if (el.id === 'authError') {
        authInputs.forEach(inp => has ? inp.setAttribute('aria-invalid', 'true') : inp.removeAttribute('aria-invalid'));
        if (has && !reduced()) {
          $('authForm').animate(
            { transform: ['none', 'translateX(-8px)', 'translateX(7px)', 'translateX(-5px)', 'translateX(3px)', 'none'] },
            { duration: 420, easing: 'ease-out' }
          );
        }
      }
    }).observe(el, { childList: true, characterData: true, subtree: true });
  });

  document.querySelectorAll('.auth-tab').forEach(tab => tab.addEventListener('click', () => {
    if (reduced()) return;
    replay($('authHeading'), 'swap-in');
    replay($('authSubtext'), 'swap-in');
  }));

  const eye = $('togglePass');
  eye?.addEventListener('click', () => {
    eye.setAttribute('aria-pressed', String($('authPassword').type === 'text'));
    if (!reduced()) replay(eye, 'pop');
  });

  /* ---------------- PAGE / APP TRANSITIONS ---------------- */
  function revealPage(page) {
    if (!page || reduced()) return;
    replay(page, 'reveal');
    clearTimeout(page._rv);
    page._rv = setTimeout(() => page.classList.remove('reveal'), 1100);
  }

  function appEnter() {
    const shell = $('appShell');
    if (!reduced()) {
      shell.classList.add('app-enter');
      clearTimeout(shell._ae);
      shell._ae = setTimeout(() => shell.classList.remove('app-enter'), 1400);
    }
    revealPage(document.querySelector('.page.active'));
  }

  /** Called right after successful auth. Resolves once the auth card has left;
   *  returns finish(), to be awaited when the workspace is ready. */
  async function beginEnter() {
    const t0 = performance.now();
    const veil = $('transitionVeil');
    const card = authScreen.querySelector('.auth-card');
    veil.classList.add('show');
    let exitAnim = null;
    if (!reduced()) {
      exitAnim = card.animate(
        [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateY(-18px) scale(0.96)' }],
        { duration: 260, easing: EASE.inOut, fill: 'forwards' }
      );
      await exitAnim.finished.catch(() => {});
    }
    return async function finish() {
      // Keep the veil just long enough to avoid a flash, never longer.
      await sleep(Math.max(0, 380 - (performance.now() - t0)));
      exitAnim?.cancel();
      appEnter();
      veil.classList.remove('show');
    };
  }

  /** Plays the app exit, runs swap() while invisible, then restores. */
  async function leaveApp(swap) {
    seen = new WeakMap();
    const shell = $('appShell');
    let a = null;
    if (!reduced()) {
      a = shell.animate(
        [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateY(10px) scale(0.99)' }],
        { duration: 240, easing: EASE.inOut, fill: 'forwards' }
      );
      await a.finished.catch(() => {});
    }
    swap();
    a?.cancel();
  }

  /* ---------------- LISTS: ENTER / CHANGE / EXIT ---------------- */
  let seen = new WeakMap();
  function diff(container) {
    if (!container) return;
    const prev = seen.get(container) || new Map();
    const next = new Map();
    let i = 0;
    container.querySelectorAll('.task').forEach(el => {
      const id = el.dataset.id, done = el.classList.contains('done');
      next.set(id, done);
      if (!prev.has(id)) { el.classList.add('is-new'); el.style.setProperty('--i', Math.min(i++, 8)); }
      else if (prev.get(id) !== done) el.classList.add('is-changed');
      else return;
      setTimeout(() => el.classList.remove('is-new', 'is-changed'), 1200);
    });
    seen.set(container, next);
  }

  async function exit(el) {
    if (!el || reduced()) return;
    const h = el.offsetHeight;
    el.style.overflow = 'hidden';
    try {
      await el.animate(
        { opacity: [1, 0], transform: ['none', 'translateX(28px) scale(0.97)'] },
        { duration: 200, easing: EASE.inOut, fill: 'forwards' }
      ).finished;
      await el.animate(
        { height: [`${h}px`, '0px'], paddingTop: [null, '0px'], paddingBottom: [null, '0px'], borderTopWidth: [null, '0px'], borderBottomWidth: [null, '0px'], marginBottom: ['0px', '-10px'] },
        { duration: 180, easing: EASE.out, fill: 'forwards' }
      ).finished;
    } catch {}
  }

  const skeleton = n => Array.from({ length: n }, () => '<div class="skeleton-row" aria-hidden="true"></div>').join('');

  function num(el, target, suffix = '') {
    const to = Number(target);
    const from = parseFloat(el.textContent) || 0;
    cancelAnimationFrame(el._n);
    if (reduced() || !isFinite(to) || from === to) { el.textContent = to + suffix; return; }
    const t0 = performance.now(), dur = 600;
    (function step(now) {
      const p = clamp((now - t0) / dur, 0, 1);
      el.textContent = Math.round(from + (to - from) * (1 - Math.pow(1 - p, 3))) + suffix;
      if (p < 1) el._n = requestAnimationFrame(step);
    })(t0);
  }

  /* ---------------- ACCESSIBLE CONFIRM DIALOG ---------------- */
  function confirmDialog({ title = 'Are you sure?', message = '', confirmLabel = 'Confirm', cancelLabel = 'Cancel', danger = false } = {}) {
    return new Promise(resolve => {
      const prev = document.activeElement;
      const wrap = document.createElement('div');
      wrap.className = 'dialog-backdrop';
      wrap.innerHTML = `
        <div class="dialog" role="alertdialog" aria-modal="true" aria-labelledby="dlgTitle" aria-describedby="dlgMsg">
          <h2 id="dlgTitle"></h2><p class="muted" id="dlgMsg"></p>
          <div class="btn-row dialog-actions">
            <button type="button" class="btn" data-ok="0"></button>
            <button type="button" class="btn primary${danger ? ' danger' : ''}" data-ok="1"></button>
          </div>
        </div>`;
      wrap.querySelector('#dlgTitle').textContent = title;
      wrap.querySelector('#dlgMsg').textContent = message;
      const [cancelBtn, okBtn] = wrap.querySelectorAll('button');
      cancelBtn.textContent = cancelLabel;
      okBtn.textContent = confirmLabel;
      document.body.appendChild(wrap);
      requestAnimationFrame(() => wrap.classList.add('show'));
      cancelBtn.focus();

      const close = ok => {
        document.removeEventListener('keydown', onKey, true);
        wrap.classList.remove('show');
        setTimeout(() => { wrap.remove(); prev?.focus?.(); }, reduced() ? 0 : 240);
        resolve(ok);
      };
      const onKey = e => {
        if (e.key === 'Escape') { e.preventDefault(); close(false); }
        else if (e.key === 'Tab') {
          e.preventDefault();
          (document.activeElement === okBtn ? cancelBtn : okBtn).focus();
        }
      };
      document.addEventListener('keydown', onKey, true);
      wrap.addEventListener('click', e => {
        if (e.target === wrap) close(false);
        else if (e.target.dataset.ok) close(e.target.dataset.ok === '1');
      });
    });
  }

  window.Motion = { theme, revealPage, appEnter, beginEnter, leaveApp, diff, exit, skeleton, num, confirm: confirmDialog, reduced };
})();
