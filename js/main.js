/* ---------- 19. START-UP ---------- */
function refreshAll() {
  renderTasks();
  renderDashboard();
  renderCalendar();
  renderAnalytics();
  renderNotifications();
  if ($('infoTaskCount')) $('infoTaskCount').textContent = tasks.length;
}

async function enterWorkspace() {
  $('authScreen').classList.add('hidden');
  $('appShell').classList.remove('hidden');
  $('currentDate').textContent = new Date().toLocaleDateString('en-US', {
    weekday: 'long', month: 'long', day: 'numeric', year: 'numeric'
  });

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
