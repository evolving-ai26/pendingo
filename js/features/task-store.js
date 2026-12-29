/* ---------- 10. TASK STORE (shared by UI, Assistant and real-time sync) ---------- */
const priorityOrder = { High: 0, Medium: 1, Low: 2 };
const dueKey = t => (t.due || '9999-12-31') + ' ' + (t.due_time || '23:59');   // sortable date + time
function nowKey() { return toDateStr() + ' ' + new Date().toTimeString().slice(0, 5); }
function isOverdue(task) { return Boolean(!task.completed && task.due && dueKey(task) < nowKey()); }
function formatTime(hhmm) {
  if (!hhmm) return '';
  const [h, m] = hhmm.split(':').map(Number);
  return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
}
const dueLabel = t => t.due + (t.due_time ? ', ' + formatTime(t.due_time) : '');

/** Insert or replace a task by id. Returns true if it was new. */
function upsertTask(record) {
  const i = tasks.findIndex(t => t.id === record.id);
  if (i === -1) { tasks.unshift(record); return true; }
  tasks[i] = { ...tasks[i], ...record };
  return false;
}

function logActivity(icon, text, meta = '') {
  // The same change can be reported twice (local response + real-time event): keep one.
  if (activity.some(a => a.icon === icon && a.text === text && Date.now() - a.at < 4000)) return;
  activity.unshift({ icon, text, meta, at: Date.now() });
  activity = activity.slice(0, 50);
  saveActivity();
  renderActivity();
}

const activityKey = () => 'activity_' + pb.record?.id;
function saveActivity() {
  if (!pb.isValid) return;
  try { localStorage.setItem(activityKey(), JSON.stringify(activity)); } catch {}
}
function loadActivity() {
  try { activity = JSON.parse(localStorage.getItem(activityKey())) || []; } catch { activity = []; }
  renderActivity();
}
$('clearActivityBtn')?.addEventListener('click', () => { activity = []; saveActivity(); renderActivity(); });

const ACTIVITY_ICONS = new Set(['plus', 'edit', 'trash', 'tasks', 'undo']);
function renderActivity() {
  const list = $('activityList');
  if (!list) return;
  list.innerHTML = activity.length
    ? activity.map((a, i) => `
        <li class="activity-item${i === 0 ? ' fresh' : ''}">
          <span class="activity-icon" aria-hidden="true">${icon(ACTIVITY_ICONS.has(a.icon) ? a.icon : 'clock')}</span>
          <span class="activity-body"><span class="activity-text">${escapeHtml(a.text)}</span>
          <small>${escapeHtml(a.meta)}</small></span>
          <time datetime="${new Date(a.at).toISOString()}">${timeAgo(a.at)}</time>
        </li>`).join('')
    : '<li class="empty">No activity yet. Task changes appear here in real time.</li>';
}
setInterval(() => { if (activity.length) renderActivity(); }, 60000);

function updateTasksBadge() {
  const badge = $('navTasksBadge');
  if (!badge) return;
  const n = unseenTaskIds.size;
  badge.hidden = n === 0;
  badge.textContent = n > 9 ? '9+' : String(n);
  badge.setAttribute('aria-label', `${n} new task${n === 1 ? '' : 's'}`);
  $('navTasksBadge').parentElement.setAttribute('aria-label', n ? `My Tasks, ${n} new` : 'My Tasks');
}

/** Tell the user a task was added: sidebar badge, "New" tag, activity feed, toast. */
function announceNewTask(task, source) {
  const prefs = loadPrefs();
  if (currentSection === 'tasks') highlightIds.add(task.id);
  else if (prefs.newTaskAlerts) unseenTaskIds.add(task.id);
  updateTasksBadge();
  logActivity('plus', task.title, source === 'you' ? 'Added by you' : 'Added via Assistant / sync');
  if (prefs.newTaskAlerts && source !== 'you') showToast(`New task: ${task.title}`);
}

/** PocketBase silently ignores unknown fields, so say so if the due_time migration hasn't run. */
function warnIfTimeDropped(sent, saved) {
  if (sent.due_time && !saved.due_time) {
    setTimeout(() => showToast('Time was not saved. Restart the server to turn on task times.', true), 50);
  }
}

async function createTask(fields, source = 'you') {
  const payload = {
    title: fields.title,
    category: fields.category || 'Work',
    priority: fields.priority || 'Medium',
    due: fields.due ?? '',
    due_time: fields.due_time || '',
    completed: false,
    completed_At: '',
    owner: pb.record.id
  };
  localWrites++;
  try {
    const created = await pb.collection('tasks').create(payload);
    if (upsertTask(created)) announceNewTask(created, source);
    refreshAll();
    warnIfTimeDropped(payload, created);
    return created;
  } finally {
    setTimeout(() => localWrites--, 1500);
  }
}

async function setTaskCompleted(taskId, completed) {
  const task = tasks.find(t => t.id === taskId);
  if (!task) return null;
  const updated = await pb.collection('tasks').update(taskId, { completed, completed_At: completed ? toDateStr() : '' });
  upsertTask(updated);
  logActivity(completed ? 'tasks' : 'undo', task.title, completed ? 'Completed' : 'Reopened');
  return updated;
}

async function deleteTask(taskId, cardEl) {
  const task = tasks.find(t => t.id === taskId);
  await pb.collection('tasks').delete(taskId);
  if (cardEl) await Motion.exit(cardEl);
  tasks = tasks.filter(t => t.id !== taskId);
  unseenTaskIds.delete(taskId);
  updateTasksBadge();
  if ($('taskId').value === taskId) resetTaskForm();
  if (task) logActivity('trash', task.title, 'Deleted');
  refreshAll();
}

/** Undo a delete: re-create the task with its old fields (and its old id when the server allows). */
async function restoreTask(task) {
  const payload = {
    title: task.title, category: task.category, priority: task.priority,
    due: task.due || '', due_time: task.due_time || '',
    completed: Boolean(task.completed), completed_At: completedOn(task), owner: pb.record.id
  };
  localWrites++;                         // so the real-time echo isn't announced as "from the Assistant"
  try {
    let created;
    try { created = await pb.collection('tasks').create({ ...payload, id: task.id }); }
    catch { created = await pb.collection('tasks').create(payload); }   // id refused: new id, same task
    upsertTask(created);
    logActivity('undo', created.title, 'Restored');
    refreshAll();
    return created;
  } finally {
    setTimeout(() => localWrites--, 1500);
  }
}

/** Move a task to another day (calendar drag & drop). */
async function rescheduleTask(taskId, due) {
  const task = tasks.find(t => t.id === taskId);
  if (!task || task.due === due) return null;
  const updated = await pb.collection('tasks').update(taskId, { due });
  upsertTask(updated);
  logActivity('edit', task.title, 'Moved to ' + prettyDate(due));
  refreshAll();
  return updated;
}

async function fetchTasksFromPB({ silent = false } = {}) {
  if (!pb.isValid) return;
  const userId = pb.record.id;
  if (!silent) {
    $('taskList').innerHTML = Motion.skeleton(3);
    $('upcomingList').innerHTML = Motion.skeleton(3);
  }
  try {
    const loaded = await pb.collection('tasks').getFullList({ sort: '-created' });
    if (pb.record?.id !== userId) return;          // signed out while loading
    tasks = loaded;
    refreshAll();
  } catch (err) {
    if (silent || pb.record?.id !== userId) return;
    // Never show "no tasks yet" when they simply failed to load.
    const html = `<div class="load-error" role="alert"><p>${escapeHtml(err.message)}</p><button type="button" class="btn sm" data-retry>Try again</button></div>`;
    $('taskList').innerHTML = html;
    $('upcomingList').innerHTML = html;
  }
}
document.addEventListener('click', e => { if (e.target.closest('[data-retry]')) openSession(); });

/** An expired token makes PocketBase return an empty list, not an error, so check it explicitly. */
async function openSession() {
  try {
    const data = await pb.request('/api/collections/users/auth-refresh', { method: 'POST' });
    if (!pb.isValid) return;
    pb.saveAuth(data.token, data.record);
    applyUserAndSettings();
  } catch (err) {
    if (err.status === 401 || err.status === 403 || err.status === 404) return logout('Your session expired. Please sign in again.');
  }
  if (!realtime.connected) realtime.start();
  await fetchTasksFromPB();
}
