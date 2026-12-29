/* ---------- 17. SETTINGS & PROFILE ---------- */
let saveStateTimer;
function flashSaved(text = 'Saved') {
  const el = $('saveState');
  if (!el) return;
  el.textContent = '✓ ' + text;
  el.classList.add('show');
  clearTimeout(saveStateTimer);
  saveStateTimer = setTimeout(() => el.classList.remove('show'), 1800);
}

function syncThemeRadios() {
  const current = Motion.theme.get();
  document.querySelectorAll('input[name="themePref"]').forEach(r => { r.checked = r.value === current; });
}

function applyUserAndSettings() {
  const rec = pb.record;
  const name = getUserDisplayName();
  const email = rec?.email || '';
  const initial = name.charAt(0).toUpperCase();
  const prefs = loadPrefs();

  $('sideName').textContent = name;
  $('topName').textContent = name;
  $('sideEmail').textContent = email;
  ['sideAvatar', 'topAvatar', 'setAvatar'].forEach(id => { $(id).textContent = initial; });

  $('setName').value = name;
  $('setEmail').value = email;
  $('setSummaryName').textContent = name;
  $('setSummaryEmail').textContent = email;
  $('setMemberSince').textContent = rec?.created
    ? 'Member since ' + new Date(rec.created.replace(' ', 'T')).toLocaleDateString('en-US', { month: 'long', year: 'numeric' })
    : '';

  syncThemeRadios();
  syncSparkleControls();
  $('setCelebrate').checked = prefs.celebrations;
  $('setNotif').checked = prefs.notifications;
  $('setNewTaskAlerts').checked = prefs.newTaskAlerts;
  syncFocusAlertButtons();
  $('infoServer').textContent = PB_URL.replace(/^https?:\/\//, '');
  if (!$('taskId').value) resetTaskForm();
}

// Theme is global (not per-user) and persisted by Motion.theme.
document.querySelectorAll('input[name="themePref"]').forEach(r =>
  r.addEventListener('change', () => { if (r.checked) { Motion.theme.set(r.value, r.closest('label')); flashSaved(); } }));
document.addEventListener('themechange', syncThemeRadios);

$('setSparkles')?.addEventListener('change', e => { setSparkles(e.target.checked); flashSaved(); });

// Per-user preferences: saved as soon as they change.
[
  ['setCelebrate', 'celebrations', 'checked'],
  ['setNotif', 'notifications', 'checked'],
  ['setNewTaskAlerts', 'newTaskAlerts', 'checked']
].forEach(([id, key, prop]) => $(id)?.addEventListener('change', e => {
  const prefs = loadPrefs();
  prefs[key] = e.target[prop];
  savePrefs(prefs);
  if (key === 'newTaskAlerts' && !prefs.newTaskAlerts) { unseenTaskIds.clear(); updateTasksBadge(); }
  renderNotifications();
  flashSaved();
}));

$('settingsForm')?.addEventListener('submit', async event => {
  event.preventDefault();
  const newName = $('setName').value.trim();
  if (!newName) {
    $('settingsError').textContent = 'Please enter your display name.';
    return;
  }
  $('settingsError').textContent = '';
  const btn = $('saveProfileBtn');
  btn.disabled = true;

  try {
    const updatedUser = await pb.collection('users').update(pb.record.id, { name: newName });
    pb.saveAuth(pb.token, { ...pb.record, ...updatedUser, name: newName });
    applyUserAndSettings();
    updateGreeting();
    flashSaved('Profile saved');
    showToast('Profile saved');
  } catch (err) {
    $('settingsError').textContent = 'Could not update your name: ' + err.message;
  } finally {
    btn.disabled = false;
  }
});

// Settings menu follows the scroll position; clicking a link scrolls to its card.
const settingsLinks = [...document.querySelectorAll('.settings-nav a')];
let spyLockTimer = null;   // set while a click-triggered scroll is running

function setActiveSetting(link) {
  if (link.classList.contains('active')) return;
  settingsLinks.forEach(a => {
    a.classList.toggle('active', a === link);
    if (a === link) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current');
  });
  const nav = link.parentElement;    // on phones the menu is a sideways strip
  if (nav.scrollWidth > nav.clientWidth) nav.scrollTo({ left: link.offsetLeft - 16, behavior: Motion.reduced() ? 'auto' : 'smooth' });
}

function lockSpy(ms) {
  clearTimeout(spyLockTimer);
  spyLockTimer = setTimeout(() => { spyLockTimer = null; }, ms);
}

function spySettings() {
  if (currentSection !== 'settings') return;
  if (spyLockTimer) return lockSpy(150);
  const line = window.innerHeight * 0.3;
  const atEnd = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4;
  let current = settingsLinks[0];
  for (const a of settingsLinks) {
    if (document.querySelector(a.getAttribute('href')).getBoundingClientRect().top <= line) current = a;
  }
  setActiveSetting(atEnd ? settingsLinks.at(-1) : current);
}
window.addEventListener('scroll', spySettings, { passive: true });

settingsLinks.forEach(a => a.addEventListener('click', e => {
  e.preventDefault();
  setActiveSetting(a);
  lockSpy(400);
  document.querySelector(a.getAttribute('href')).scrollIntoView({ behavior: Motion.reduced() ? 'auto' : 'smooth', block: 'start' });
}));

function download(filename, content, type) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const a = Object.assign(document.createElement('a'), { href: url, download: filename });
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const exportRows = () => tasks.map(t => ({
  title: t.title, category: t.category, priority: t.priority, due: t.due, time: t.due_time || '',
  completed: Boolean(t.completed), completedOn: completedOn(t), created: t.created
}));

$('exportJsonBtn')?.addEventListener('click', () => {
  download(`pendingo-tasks-${toDateStr()}.json`, JSON.stringify(exportRows(), null, 2), 'application/json');
  showToast(`Exported ${tasks.length} tasks`);
});
$('exportCsvBtn')?.addEventListener('click', () => {
  const rows = exportRows();
  const cols = ['title', 'category', 'priority', 'due', 'time', 'completed', 'completedOn', 'created'];
  // A leading = + - @ would run as a formula in Excel, so neutralise it.
  const cell = v => `"${String(v ?? '').replace(/^[=+\-@\t\r]/, "'$&").replace(/"/g, '""')}"`;
  const csv = [cols.join(','), ...rows.map(r => cols.map(c => cell(r[c])).join(','))].join('\r\n');
  download(`pendingo-tasks-${toDateStr()}.csv`, csv, 'text/csv');
  showToast(`Exported ${tasks.length} tasks`);
});
$('settingsLogoutBtn')?.addEventListener('click', () => logout());
