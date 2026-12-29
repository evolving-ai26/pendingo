/* ---------- 9. NAVIGATION & SHORTCUTS ---------- */
let currentSection = 'dashboard';

function showSection(name) {
  const wasActive = $(name).classList.contains('active');
  if (currentSection === 'tasks' && name !== 'tasks') highlightIds = new Set();
  currentSection = name;
  document.querySelectorAll('.page').forEach(p => p.classList.toggle('active', p.id === name));
  document.querySelectorAll('.nav-item').forEach(b => b.classList.toggle('active', b.dataset.section === name));
  closeDrawer();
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

/* Sidebar: folds to an icon rail on desktop, slides in as a drawer on phones */
const isPhoneLayout = () => matchMedia('(max-width: 900px)').matches;

function setSidebarCollapsed(collapsed) {
  document.body.classList.toggle('sidebar-collapsed', collapsed);
  $('menuToggle')?.setAttribute('aria-expanded', String(!collapsed));
  try { localStorage.setItem(SIDEBAR_KEY, collapsed ? 'collapsed' : 'open'); } catch {}
}

// Hover tooltips, so icons still say what they are when the labels are hidden
document.querySelectorAll('.nav-item, #logoutBtn').forEach(b => { b.title = b.textContent.trim().replace(/\s*\d+$/, ''); });
setSidebarCollapsed(localStorage.getItem(SIDEBAR_KEY) === 'collapsed');

/** Phone drawer open/closed. aria-expanded tells screen readers the state. */
function setDrawerOpen(open) {
  $('sidebar').classList.toggle('open', open);
  $('sidebarBackdrop').classList.toggle('show', open);
  if (isPhoneLayout()) $('menuToggle')?.setAttribute('aria-expanded', String(open));
}
function closeDrawer() { setDrawerOpen(false); }

$('menuToggle')?.addEventListener('click', () => {
  if (isPhoneLayout()) setDrawerOpen(!$('sidebar').classList.contains('open'));
  else setSidebarCollapsed(!document.body.classList.contains('sidebar-collapsed'));
});
$('sidebarBackdrop')?.addEventListener('click', closeDrawer);

// Resizing between phone and desktop: drop a leftover drawer and show the right button state
matchMedia('(max-width: 900px)').addEventListener('change', e => {
  closeDrawer();
  $('menuToggle')?.setAttribute('aria-expanded', String(!e.matches && !document.body.classList.contains('sidebar-collapsed')));
});
if (isPhoneLayout()) $('menuToggle')?.setAttribute('aria-expanded', 'false');

const isTyping = el => el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName));

document.addEventListener('keydown', e => {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
    e.preventDefault();
    $('globalSearch')?.focus();
  } else if (e.key === 'Escape') {
    closeDrawer();
  } else if (e.key.toLowerCase() === 'n' && !e.ctrlKey && !e.metaKey && !e.altKey
             && !isTyping(document.activeElement) && pb.isValid && !document.querySelector('.dialog-backdrop.show, .veil.show')) {
    e.preventDefault();
    openNewTaskForm();   // "N" = new task, from anywhere in the app
  }
});
