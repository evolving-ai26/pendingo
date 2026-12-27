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

$('focusStartBtn')?.addEventListener('click', () => {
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
      showToast(focusIsBreak ? 'Break over. Back to work!' : 'Focus session complete!');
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

// Prototype preview: shows that focus alerts are planned. Nothing rings or notifies yet.
document.querySelectorAll('[data-focus-preview]').forEach(btn => btn.addEventListener('click', () =>
  showToast(`${btn.dataset.focusPreview} when focus ends: prototype preview, not active yet.`)));
