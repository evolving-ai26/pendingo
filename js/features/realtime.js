/* ---------- 11. REAL-TIME SYNC (PocketBase SSE) ---------- */
// Tasks created/changed elsewhere (the desktop Assistant, another tab or device) appear instantly.
const realtime = {
  es: null,
  connected: false,
  dropped: false,
  start() {
    this.stop();
    if (!pb.isValid || typeof EventSource === 'undefined') return;
    const es = new EventSource(`${PB_URL}/api/realtime`);
    this.es = es;
    es.addEventListener('PB_CONNECT', async e => {
      try {
        const { clientId } = JSON.parse(e.data);
        await pb.request('/api/realtime', { method: 'POST', body: { clientId, subscriptions: ['tasks'] } });
        this.setStatus(true);
        if (this.dropped) fetchTasksFromPB({ silent: true });   // catch up on changes missed while offline
        this.dropped = false;
      } catch {
        this.setStatus(false);
      }
    });
    es.addEventListener('tasks', e => {
      try { this.handle(JSON.parse(e.data)); } catch {}
    });
    es.onerror = () => { this.dropped = true; this.setStatus(false); };   // EventSource reconnects on its own
  },
  stop() {
    this.es?.close();
    this.es = null;
    this.dropped = false;
    this.setStatus(false);
  },
  setStatus(on) {
    this.connected = on;
    const pill = $('livePill');
    if (pill) {
      pill.textContent = on ? 'Live' : 'Offline';
      pill.classList.toggle('on', on);
    }
    if ($('infoSync')) $('infoSync').textContent = on ? 'Connected · updates arrive instantly' : 'Offline · refresh to sync';
  },
  handle({ action, record }) {
    if (!record || record.owner !== pb.record?.id) return;
    if (action === 'create') {
      if (upsertTask(record)) announceNewTask(record, localWrites > 0 ? 'you' : 'external');
    } else if (action === 'update') {
      const before = tasks.find(t => t.id === record.id);
      const wasDone = before?.completed;
      upsertTask(record);
      if (before && wasDone !== record.completed) {
        logActivity(record.completed ? 'tasks' : 'undo', record.title, record.completed ? 'Completed' : 'Reopened');
      }
    } else if (action === 'delete') {
      if (tasks.some(t => t.id === record.id)) {
        tasks = tasks.filter(t => t.id !== record.id);
        unseenTaskIds.delete(record.id);
        updateTasksBadge();
        if ($('taskId').value === record.id) resetTaskForm();
        logActivity('trash', record.title, 'Deleted');
      }
    }
    refreshAll();
  }
};
