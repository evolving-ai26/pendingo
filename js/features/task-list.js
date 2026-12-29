/* ---------- 12. TASK LIST UI ---------- */
/** onBoard = the My Tasks page, where tasks are edited. Elsewhere the card links to the board. */
function taskCardHtml(task, onBoard = false) {
  const overdue = isOverdue(task);
  const isNew = unseenTaskIds.has(task.id) || highlightIds.has(task.id);
  return `
    <article class="task ${escapeHtml(task.priority)} ${task.completed ? 'done' : ''}" data-id="${task.id}">
      <input type="checkbox" data-action="toggle" ${task.completed ? 'checked' : ''} aria-label="Mark ${escapeHtml(task.title)} as completed">
      <div class="task-body">
        <div class="task-title">${escapeHtml(task.title)}</div>
        <div class="task-meta">
          ${isNew ? '<span class="tag new">New</span>' : ''}
          <span class="tag">${escapeHtml(task.category || 'Work')}</span>
          <span class="tag">${escapeHtml(task.priority || 'Medium')} priority</span>
          <span class="tag ${overdue ? 'overdue' : ''}">${task.due ? (overdue ? 'Overdue: ' : 'Due ') + escapeHtml(dueLabel(task)) : 'No due date'}</span>
        </div>
      </div>
      ${onBoard ? `<div class="task-actions">
        <button type="button" data-action="edit" aria-label="Edit task">${icon('edit')}</button>
        <button type="button" data-action="delete" aria-label="Delete task">${icon('trash')}</button>
      </div>` : `<button type="button" class="task-open" data-action="open" aria-label="View and modify ${escapeHtml(task.title)} in the Task Board">
        <span>Task added</span>View &amp; modify in Task Board →</button>`}
    </article>`;
}

function renderTasks() {
  const filter = $('taskFilter').value;
  const sort = $('taskSort').value;

  let list = tasks.filter(t => filter === 'all' || (filter === 'completed') === Boolean(t.completed));
  list = list.filter(t => (t.title + ' ' + (t.category || '')).toLowerCase().includes(searchText.toLowerCase()));
  list.sort((a, b) => {
    if (sort === 'priority') return (priorityOrder[a.priority] ?? 1) - (priorityOrder[b.priority] ?? 1);
    return dueKey(a).localeCompare(dueKey(b));
  });

  $('taskList').innerHTML = list.length
    ? list.map(t => taskCardHtml(t, true)).join('')
    : `<p class="empty">${tasks.length ? 'No tasks match your search or filter.' : 'No tasks yet. Add your first task above.'}</p>`;
  Motion.diff($('taskList'));
}

async function toggleTaskStatus(taskId, completed) {
  try {
    await setTaskCompleted(taskId, completed);
    if (completed) fireConfetti();
  } catch (err) {
    showToast('Update failed: ' + err.message, true);
  }
  refreshAll();
}

$('taskList')?.addEventListener('click', async event => {
  const card = event.target.closest('.task');
  const action = event.target.closest('[data-action]')?.dataset.action;
  if (!card || !action) return;
  const task = tasks.find(t => t.id === card.dataset.id);
  if (!task) return;

  if (action === 'toggle') {
    await toggleTaskStatus(task.id, event.target.checked);
  } else if (action === 'delete') {
    const ok = await Motion.confirm({
      title: 'Delete this task?',
      message: `“${task.title}” will be permanently removed.`,
      confirmLabel: 'Delete',
      danger: true
    });
    if (ok) {
      try {
        await deleteTask(task.id, card);
        showToast('Task deleted', false, {
          label: 'Undo',
          onClick: async () => {
            try { await restoreTask(task); showToast('Task restored'); }
            catch (err) { showToast('Could not restore: ' + err.message, true); }
          }
        });
      } catch (err) {
        showToast('Delete failed: ' + err.message, true);
      }
    }
  } else if (action === 'edit') {
    startEdit(task);
  }
});

/** Jump from a dashboard/calendar card to the same task on the board. */
function openOnBoard(taskId) {
  $('taskFilter').value = 'all';
  setSearch('');
  showSection('tasks');
  const card = $('taskList').querySelector(`[data-id="${CSS.escape(taskId)}"]`);
  if (!card) return;
  card.scrollIntoView({ behavior: Motion.reduced() ? 'auto' : 'smooth', block: 'center' });
  card.classList.add('spotlight');
  setTimeout(() => card.classList.remove('spotlight'), 2200);
}

async function onLinkedCardClick(event) {
  const target = event.target.closest('[data-action]');
  if (!target) return;
  const id = target.closest('.task').dataset.id;
  if (target.dataset.action === 'toggle') await toggleTaskStatus(id, target.checked);
  else if (target.dataset.action === 'open') openOnBoard(id);
}

function startEdit(task) {
  $('taskId').value = task.id;
  $('taskTitle').value = task.title;
  $('taskCategory').value = task.category || 'Work';
  $('taskPriority').value = task.priority || 'Medium';
  $('taskDue').value = task.due || '';
  $('taskTime').value = task.due_time || '';
  $('formTitle').textContent = 'Edit task';
  $('taskSubmit').textContent = 'Save changes';
  $('taskCancel').hidden = false;
  showSection('tasks');
  $('taskTitle').focus();
}

function resetTaskForm() {
  $('taskForm').reset();
  $('taskId').value = '';
  $('taskError').textContent = '';
  $('taskDue').value = toDateStr();
  $('formTitle').textContent = 'Add a task';
  $('taskSubmit').textContent = 'Add task';
  $('taskCancel').hidden = true;
}
$('taskCancel')?.addEventListener('click', resetTaskForm);

/** Go to My Tasks with a fresh "Add a task" form, optionally pre-filled, cursor in the title. */
function openNewTaskForm({ title = '', category } = {}) {
  resetTaskForm();                       // clean "Add" mode, even if an edit was half-done
  $('taskTitle').value = title;
  if (category) $('taskCategory').value = category;
  showSection('tasks');
  $('taskForm').scrollIntoView({ behavior: Motion.reduced() ? 'auto' : 'smooth', block: 'center' });
  const input = $('taskTitle');
  input.focus({ preventScroll: true });
  input.setSelectionRange(title.length, title.length);   // cursor at the end
}

$('taskForm')?.addEventListener('submit', guarded(async () => {
  const title = $('taskTitle').value.trim();
  if (title.length < 3) {
    $('taskError').textContent = 'Please enter a task title with at least 3 characters.';
    return;
  }

  const fields = {
    title,
    category: $('taskCategory').value,
    priority: $('taskPriority').value,
    due: $('taskDue').value,
    due_time: $('taskTime').value
  };
  if (fields.due_time && !fields.due) {
    $('taskError').textContent = 'Pick a due date to go with that time.';
    return;
  }

  const editingId = $('taskId').value;
  try {
    if (editingId) {
      const updated = await pb.collection('tasks').update(editingId, fields);
      upsertTask(updated);
      logActivity('edit', updated.title, 'Edited');
      showToast('Task updated');
      warnIfTimeDropped(fields, updated);
    } else {
      await createTask(fields);
      showToast('Task added');
    }
    resetTaskForm();
    refreshAll();
  } catch (err) {
    $('taskError').textContent = 'Save error: ' + err.message;
  }
}));

$('quickAddForm')?.addEventListener('submit', guarded(async () => {
  const title = $('quickTaskInput').value.trim();
  if (title.length < 2) return;
  try {
    await createTask({ title, category: TASK_DEFAULTS.category, priority: $('quickPriority').value, due: toDateStr(), due_time: $('quickTime').value });
    $('quickTaskInput').value = '';
    $('quickTime').value = '';
    showToast('Task added. View or modify it in the Task Board.');
  } catch (err) {
    showToast('Could not add task: ' + err.message, true);
  }
}));

['taskFilter', 'taskSort'].forEach(id => $(id)?.addEventListener('change', renderTasks));

function setSearch(value) {
  searchText = value;
  $('globalSearch').value = value;
  $('taskSearch').value = value;
  renderTasks();
}
$('globalSearch')?.addEventListener('input', e => { setSearch(e.target.value); if (e.target.value) showSection('tasks'); });
$('taskSearch')?.addEventListener('input', e => setSearch(e.target.value));
