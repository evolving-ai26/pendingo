/* ---------- 18. NOTIFICATIONS (bell) ---------- */
// Opening the bell marks everything in it as seen; seen items are gone once it closes.
const seenKey = () => 'seen_alerts_' + pb.record?.id;
function loadSeen() {
  try { return new Set(JSON.parse(localStorage.getItem(seenKey())) || []); } catch { return new Set(); }
}

function currentAlerts() {
  const today = toDateStr();
  const prefs = loadPrefs();
  const fresh = prefs.newTaskAlerts
    ? tasks.filter(t => unseenTaskIds.has(t.id)).map(t => ({ key: `new:${t.id}`, text: `New task: ${t.title}` }))
    : [];
  // The key includes the state, so a task you saw as "due today" alerts again once it is overdue.
  const due = prefs.notifications
    ? tasks.filter(t => !t.completed && t.due && t.due <= today).map(t => {
        const late = isOverdue(t);
        return { key: `${late ? 'late' : 'today'}:${t.id}:${dueKey(t)}`, text: `${late ? 'Overdue' : 'Due today'}: ${t.title}${t.due_time ? ' (' + formatTime(t.due_time) + ')' : ''}` };
      })
    : [];
  return [...fresh, ...due];
}

const notifOpen = () => !$('notifPanel').classList.contains('hidden');

function renderNotifications() {
  const seen = loadSeen();
  const alerts = currentAlerts().filter(a => !seen.has(a.key));
  $('notifCount').textContent = alerts.length;
  $('notifCount').hidden = notifOpen() || alerts.length === 0;
  $('notifPanel').innerHTML = alerts.length
    ? alerts.map(a => `<p>${escapeHtml(a.text)}</p>`).join('')
    : `<p>${loadPrefs().notifications ? "You're all caught up." : 'Due-date reminders are turned off in Settings.'}</p>`;
}

function toggleNotifications(open) {
  if (open === notifOpen()) return;
  $('notifPanel').classList.toggle('hidden', !open);
  // Replacing the list (not appending) also drops keys of tasks that no longer alert.
  if (!open && pb.isValid) try { localStorage.setItem(seenKey(), JSON.stringify(currentAlerts().map(a => a.key))); } catch {}
  renderNotifications();
}

$('notifBtn')?.addEventListener('click', () => toggleNotifications(!notifOpen()));
document.addEventListener('click', event => {
  if (!event.target.closest('.notif-wrap')) toggleNotifications(false);
});
document.addEventListener('keydown', e => { if (e.key === 'Escape') toggleNotifications(false); });
setInterval(() => { if (pb.isValid) renderNotifications(); }, 60000);   // timed tasks can become overdue
