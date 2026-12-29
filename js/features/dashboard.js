/* ---------- 13. DASHBOARD & FOCUS TIMER ---------- */
function renderDashboard() {
  const total = tasks.length;
  const done = tasks.filter(t => t.completed).length;
  const overdueCount = tasks.filter(isOverdue).length;
  const score = total ? Math.max(0, Math.round((done / total) * 100) - overdueCount * 5) : 0;

  Motion.num($('statTotal'), total);
  Motion.num($('statDone'), done);
  Motion.num($('statPending'), total - done);
  Motion.num($('statScore'), score, '%');
  $('dashSubtitle').textContent = total - done
    ? `You have ${total - done} pending task${total - done === 1 ? '' : 's'} waiting.`
    : 'Zero pending tasks. Enjoy the clean slate!';

  const resolutions = tasks.filter(isResolution).length;
  $('resolutionCounter').textContent = `${resolutions} resolution${resolutions === 1 ? '' : 's'} planned`;

  const upcoming = tasks.filter(t => !t.completed)
    .sort((a, b) => dueKey(a).localeCompare(dueKey(b))).slice(0, 4);
  $('upcomingList').innerHTML = upcoming.length
    ? upcoming.map(t => taskCardHtml(t)).join('')
    : '<p class="empty">Nothing pending. Use the quick-add bar above to start!</p>';
  Motion.diff($('upcomingList'));
}

$('upcomingList')?.addEventListener('click', onLinkedCardClick);

let focusSeconds = 25 * 60;
let focusIsBreak = false;
let focusInterval = null;
let focusEndsAt = 0;

function renderFocusClock() {
  const mins = String(Math.floor(focusSeconds / 60)).padStart(2, '0');
  const secs = String(focusSeconds % 60).padStart(2, '0');
  $('focusClock').textContent = `${mins}:${secs}`;
}

/* ---- Timer-end alerts: Alarm (sound) and Notify (desktop notification) ---- */
let audioCtx = null;
// Browsers only allow sound after a click, so the audio engine is created/woken during one.
function unlockAudio() {
  try {
    audioCtx ||= new (window.AudioContext || window.webkitAudioContext)();
    if (audioCtx.state === 'suspended') audioCtx.resume();
  } catch {}
}

/** Three soft beeps, made in code (no sound file needed). */
function playChime(beeps = 3) {
  if (!audioCtx) return;
  const t0 = audioCtx.currentTime + 0.05;
  for (let i = 0; i < beeps; i++) {
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = 'sine';
    osc.frequency.value = i === beeps - 1 ? 1046 : 784;          // G5, G5, then C6
    const start = t0 + i * 0.28;
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(0.25, start + 0.02);   // quick fade in/out = no clicks
    gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.24);
    osc.connect(gain).connect(audioCtx.destination);
    osc.start(start);
    osc.stop(start + 0.26);
  }
}

function syncFocusAlertButtons() {
  const prefs = loadPrefs();
  const notifyOk = 'Notification' in window && Notification.permission === 'granted';
  $('focusAlarmBtn')?.setAttribute('aria-pressed', String(prefs.focusAlarm));
  $('focusNotifyBtn')?.setAttribute('aria-pressed', String(prefs.focusNotify && notifyOk));
}

function setFocusPref(key, value) {
  const prefs = loadPrefs();
  prefs[key] = value;
  savePrefs(prefs);
  syncFocusAlertButtons();
}

$('focusAlarmBtn')?.addEventListener('click', () => {
  const on = !loadPrefs().focusAlarm;
  setFocusPref('focusAlarm', on);
  if (on) { unlockAudio(); playChime(1); }                       // a short preview so you know the volume
  showToast(on ? 'Alarm on: a chime plays when the timer ends' : 'Alarm off');
});

$('focusNotifyBtn')?.addEventListener('click', async () => {
  if (!('Notification' in window)) return showToast('This browser does not support notifications.', true);
  if (loadPrefs().focusNotify && Notification.permission === 'granted') {
    setFocusPref('focusNotify', false);
    return showToast('Notifications off');
  }
  const permission = Notification.permission === 'default' ? await Notification.requestPermission() : Notification.permission;
  if (permission !== 'granted') {
    setFocusPref('focusNotify', false);
    return showToast('Notifications are blocked. Allow them in your browser\'s site settings.', true);
  }
  setFocusPref('focusNotify', true);
  showToast('Notify on: you\'ll get a desktop alert when the timer ends');
});

function alertFocusEnd(wasBreak) {
  const prefs = loadPrefs();
  const text = wasBreak ? 'Break over. Back to work!' : 'Focus session complete! Time for a break.';
  if (prefs.focusAlarm) playChime();
  if (prefs.focusNotify && 'Notification' in window && Notification.permission === 'granted') {
    try {
      const n = new Notification('Pendingo', { body: text, tag: 'pendingo-focus', icon: 'assets/logo.svg' });
      n.onclick = () => { window.focus(); showSection('dashboard'); n.close(); };
    } catch {}
  }
  return text;
}

$('focusStartBtn')?.addEventListener('click', () => {
  unlockAudio();
  if (focusInterval) {
    clearInterval(focusInterval);
    focusInterval = null;
    $('focusStartBtn').textContent = 'Resume';
    return;
  }
  $('focusStartBtn').textContent = 'Pause';
  // Use the clock, not a tick count: browsers slow down timers in background tabs.
  focusEndsAt = Date.now() + focusSeconds * 1000;
  focusInterval = setInterval(() => {
    focusSeconds = Math.max(0, Math.ceil((focusEndsAt - Date.now()) / 1000));
    renderFocusClock();
    if (focusSeconds <= 0) {
      clearInterval(focusInterval);
      focusInterval = null;
      focusSeconds = (focusIsBreak ? 5 : 25) * 60;
      renderFocusClock();
      $('focusStartBtn').textContent = 'Start';
      fireConfetti();
      showToast(alertFocusEnd(focusIsBreak));
    }
  }, 1000);
});

$('focusResetBtn')?.addEventListener('click', () => {
  clearInterval(focusInterval);
  focusInterval = null;
  focusSeconds = (focusIsBreak ? 5 : 25) * 60;
  $('focusStartBtn').textContent = 'Start';
  renderFocusClock();
});

$('focusModeSwitch')?.addEventListener('click', () => {
  clearInterval(focusInterval);
  focusInterval = null;
  focusIsBreak = !focusIsBreak;
  focusSeconds = (focusIsBreak ? 5 : 25) * 60;
  $('focusModeLabel').textContent = focusIsBreak ? 'Short Break (5m)' : 'Deep Focus (25m)';
  $('focusModeSwitch').textContent = focusIsBreak ? 'Focus 25m' : 'Break 5m';
  $('focusStartBtn').textContent = 'Start';
  renderFocusClock();
});
