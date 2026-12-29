/* ---------- 19. START-UP ---------- */
function refreshAll() {
  renderTasks();
  renderDashboard();
  renderCalendar();
  renderAnalytics();
  renderNotifications();
  if ($('infoTaskCount')) $('infoTaskCount').textContent = tasks.length;
}

function renderTopbarDate() {
  $('currentDate').textContent = new Date().toLocaleDateString('en-US', {
    weekday: 'long', month: 'long', day: 'numeric', year: 'numeric'
  });
}

/* Keep "today" and "overdue" true while the tab stays open (past midnight, or a due time passing).
   Re-renders only when something actually changed, so the page doesn't flicker every minute. */
let lastDay = toDateStr();
let lastOverdue = '';
setInterval(() => {
  if (!pb.isValid) return;
  const day = toDateStr();
  const overdue = tasks.filter(isOverdue).map(t => t.id).join();
  if (day === lastDay && overdue === lastOverdue) return;
  if (day !== lastDay) {
    if (selectedDate === lastDay) selectedDate = day;   // calendar follows "today" if you were on it
    lastDay = day;
    renderTopbarDate();
    updateGreeting();
  }
  lastOverdue = overdue;
  refreshAll();
}, 60000);

async function enterWorkspace() {
  $('authScreen').classList.add('hidden');
  $('appShell').classList.remove('hidden');
  renderTopbarDate();

  applyUserAndSettings();
  updateGreeting();
  renderFocusClock();
  loadActivity();

  if (!$('chatMessages').children.length) {
    addMessage(`Hey ${getUserDisplayName()}! Happy New Year 🎆 I can plan your day, and add, complete or delete tasks for you. Try "add task review goals tomorrow".`, 'ai');
  }

  await openSession();
}

$('footerYear').textContent = new Date().getFullYear();
initSparkles();
syncSparkleControls();

if (pb.isValid) {
  enterWorkspace();
  Motion.appEnter();
} else {
  $('authScreen').classList.remove('hidden');
  $('appShell').classList.add('hidden');
}
