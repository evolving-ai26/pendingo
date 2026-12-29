/* ---------- 14. CALENDAR ---------- */
function renderCalendar() {
  const year = viewDate.getFullYear();
  const month = viewDate.getMonth();
  $('calMonth').textContent = viewDate.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });

  const firstWeekday = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  let html = '<span class="cal-cell cal-blank"></span>'.repeat(firstWeekday);

  for (let day = 1; day <= daysInMonth; day++) {
    const dateStr = toDateStr(new Date(year, month, day));
    const count = tasks.filter(t => t.due === dateStr).length;
    const classes = ['cal-cell', dateStr === toDateStr() ? 'today' : '', dateStr === selectedDate ? 'selected' : ''].join(' ');
    html += `<button type="button" class="${classes}" data-date="${dateStr}">${day}${count ? `<small>${count} task${count > 1 ? 's' : ''}</small>` : ''}</button>`;
  }
  $('calGrid').innerHTML = html;

  const dayTasks = tasks.filter(t => t.due === selectedDate);
  $('selectedDateTitle').textContent = 'Tasks on ' + prettyDate(selectedDate);
  $('selectedDateTasks').innerHTML = dayTasks.length
    ? '<p class="cal-hint">Tip: drag a task onto another day to move it.</p>' + dayTasks.map(t => taskCardHtml(t)).join('')
    : '<p class="empty">No tasks scheduled on this date.</p>';
  $('selectedDateTasks').querySelectorAll('.task').forEach(card => { card.draggable = true; });
  Motion.diff($('selectedDateTasks'));
}

/* ---- Drag a task onto a day to reschedule it ---- */
let dragTaskId = null;
let monthFlipTimer = null;

$('selectedDateTasks')?.addEventListener('dragstart', e => {
  const card = e.target.closest?.('.task');
  if (!card) return;
  dragTaskId = card.dataset.id;
  e.dataTransfer.effectAllowed = 'move';
  e.dataTransfer.setData('text/plain', dragTaskId);   // Firefox needs data set, or the drag won't start
  card.classList.add('dragging');
  $('calGrid').classList.add('drag-active');
});
$('selectedDateTasks')?.addEventListener('dragend', e => {
  e.target.closest?.('.task')?.classList.remove('dragging');
  endCalendarDrag();
});
document.addEventListener('drop', () => { if (dragTaskId) setTimeout(endCalendarDrag); });   // dropped anywhere else

function endCalendarDrag() {
  dragTaskId = null;
  clearTimeout(monthFlipTimer);
  $('calGrid').classList.remove('drag-active');
  $('calGrid').querySelectorAll('.drop-target').forEach(c => c.classList.remove('drop-target'));
}

$('calGrid')?.addEventListener('dragover', e => {
  const cell = e.target.closest('[data-date]');
  if (!dragTaskId || !cell) return;
  e.preventDefault();                                 // "this spot accepts a drop"
  e.dataTransfer.dropEffect = 'move';
  $('calGrid').querySelectorAll('.drop-target').forEach(c => c !== cell && c.classList.remove('drop-target'));
  cell.classList.add('drop-target');
});
$('calGrid')?.addEventListener('dragleave', e => {
  if (!e.currentTarget.contains(e.relatedTarget)) e.currentTarget.querySelectorAll('.drop-target').forEach(c => c.classList.remove('drop-target'));
});
$('calGrid')?.addEventListener('drop', async e => {
  const cell = e.target.closest('[data-date]');
  const id = dragTaskId;
  // Check the drag really carries this task (a month flip can swallow "dragend" and leave a stale id)
  if (!id || !cell || e.dataTransfer.getData('text/plain') !== id) return endCalendarDrag();
  e.preventDefault();
  endCalendarDrag();
  const task = tasks.find(t => t.id === id);
  const from = task?.due;
  const to = cell.dataset.date;
  if (!task || from === to) return;
  try {
    await rescheduleTask(id, to);
    selectedDate = to;                                // follow the task to its new day
    renderCalendar();
    showToast(`Moved to ${prettyDate(to)}`, false, {
      label: 'Undo',
      onClick: async () => {
        try { await rescheduleTask(id, from); selectedDate = from; renderCalendar(); }
        catch (err) { showToast('Could not undo: ' + err.message, true); }
      }
    });
  } catch (err) {
    showToast('Could not move task: ' + err.message, true);
  }
});

// Hold a dragged task over ‹ or › to flip the month
['prevMonth', 'nextMonth'].forEach(id => {
  $(id)?.addEventListener('dragover', e => {
    if (!dragTaskId) return;
    e.preventDefault();
    if (monthFlipTimer) return;
    monthFlipTimer = setTimeout(() => { monthFlipTimer = null; $(id).click(); $('calGrid').classList.add('drag-active'); }, 600);
  });
  $(id)?.addEventListener('dragleave', () => { clearTimeout(monthFlipTimer); monthFlipTimer = null; });
});

$('calGrid')?.addEventListener('click', event => {
  const cell = event.target.closest('[data-date]');
  if (cell) { selectedDate = cell.dataset.date; renderCalendar(); }
});
$('selectedDateTasks')?.addEventListener('click', onLinkedCardClick);
$('prevMonth')?.addEventListener('click', () => { viewDate = new Date(viewDate.getFullYear(), viewDate.getMonth() - 1, 1); renderCalendar(); });
$('nextMonth')?.addEventListener('click', () => { viewDate = new Date(viewDate.getFullYear(), viewDate.getMonth() + 1, 1); renderCalendar(); });
