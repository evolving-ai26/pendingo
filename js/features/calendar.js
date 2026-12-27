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
  $('selectedDateTitle').textContent = 'Tasks on ' + selectedDate;
  $('selectedDateTasks').innerHTML = dayTasks.length ? dayTasks.map(t => taskCardHtml(t)).join('') : '<p class="empty">No tasks scheduled on this date.</p>';
  Motion.diff($('selectedDateTasks'));
}

$('calGrid')?.addEventListener('click', event => {
  const cell = event.target.closest('[data-date]');
  if (cell) { selectedDate = cell.dataset.date; renderCalendar(); }
});
$('selectedDateTasks')?.addEventListener('click', onLinkedCardClick);
$('prevMonth')?.addEventListener('click', () => { viewDate = new Date(viewDate.getFullYear(), viewDate.getMonth() - 1, 1); renderCalendar(); });
$('nextMonth')?.addEventListener('click', () => { viewDate = new Date(viewDate.getFullYear(), viewDate.getMonth() + 1, 1); renderCalendar(); });
