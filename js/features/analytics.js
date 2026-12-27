/* ---------- 16. ANALYTICS ---------- */
function progressRow(label, done, total) {
  const percent = total ? Math.round((done / total) * 100) : 0;
  return `<div class="progress-row"><div><span>${label}</span><span>${done}/${total} (${percent}%)</span></div>
    <div class="progress"><div class="progress-fill" style="width:${percent}%"></div></div></div>`;
}

function renderAnalytics() {
  const total = tasks.length;
  const done = tasks.filter(t => t.completed).length;
  $('anDone').textContent = done;
  $('anPercent').textContent = (total ? Math.round((done / total) * 100) : 0) + '%';
  $('anToday').textContent = tasks.filter(t => completedOn(t) === toDateStr()).length;

  const days = [];
  for (let i = 6; i >= 0; i--) { const d = new Date(); d.setDate(d.getDate() - i); days.push(d); }
  const counts = days.map(d => tasks.filter(t => completedOn(t) === toDateStr(d)).length);
  const max = Math.max(...counts, 1);
  $('weekChart').innerHTML = days.map((d, i) => `
    <div class="week-col"><span>${counts[i]}</span>
      <div class="week-bar" style="height:${(counts[i] / max) * 80}%"></div>
      <span>${d.toLocaleDateString('en-US', { weekday: 'short' })}</span></div>`).join('');

  $('priorityBars').innerHTML = ['High', 'Medium', 'Low'].map(p => {
    const group = tasks.filter(t => t.priority === p);
    return progressRow(p + ' priority', group.filter(t => t.completed).length, group.length);
  }).join('');
}
