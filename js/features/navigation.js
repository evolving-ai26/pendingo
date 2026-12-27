/* ---------- 9. NAVIGATION & SHORTCUTS ---------- */
let currentSection = 'dashboard';

function showSection(name) {
  const wasActive = $(name).classList.contains('active');
  if (currentSection === 'tasks' && name !== 'tasks') highlightIds = new Set();
  currentSection = name;
  document.querySelectorAll('.page').forEach(p => p.classList.toggle('active', p.id === name));
  document.querySelectorAll('.nav-item').forEach(b => b.classList.toggle('active', b.dataset.section === name));
  $('sidebar').classList.remove('open');
  $('sidebarBackdrop').classList.remove('show');
  window.scrollTo(0, 0);
  $('botFab')?.classList.toggle('is-hidden', name === 'assistant');   // no need for the shortcut on its own page
  if (name === 'assistant') checkAssistantServer();
  if (name === 'tasks' && unseenTaskIds.size) {
    highlightIds = new Set([...highlightIds, ...unseenTaskIds]);
    unseenTaskIds.clear();
    updateTasksBadge();
    renderTasks();
  }
  if (!wasActive) Motion.revealPage($(name));
}

document.querySelectorAll('.nav-item').forEach(btn => btn.addEventListener('click', () => showSection(btn.dataset.section)));
document.querySelectorAll('[data-jump]').forEach(btn => btn.addEventListener('click', () => showSection(btn.dataset.jump)));

$('menuToggle')?.addEventListener('click', () => {
  $('sidebar').classList.toggle('open');
  $('sidebarBackdrop').classList.toggle('show');
});
$('sidebarBackdrop')?.addEventListener('click', () => {
  $('sidebar').classList.remove('open');
  $('sidebarBackdrop').classList.remove('show');
});

document.addEventListener('keydown', e => {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
    e.preventDefault();
    $('globalSearch')?.focus();
  }
});
