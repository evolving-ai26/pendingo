/* ---------- 15. AI ASSISTANT (can read AND change tasks) ---------- */
const ASSISTANT_HELP =
  'I can manage your tasks directly:\n' +
  '• "add task call the bank tomorrow at 4pm high priority #personal"\n' +
  '• "complete call the bank" / "reopen call the bank"\n' +
  '• "delete call the bank" (I\'ll ask before deleting)\n' +
  '• "show my tasks", "plan my day", "prioritize my tasks"\n' +
  'Dates: today, tomorrow, or YYYY-MM-DD. Categories: #work #personal #study #health #other.';

/** Pull due date / priority / category out of free text. */
function parseTaskText(raw) {
  let text = ' ' + raw + ' ';
  let due = '';
  let priority = '';
  let category = '';

  const iso = text.match(/\s(?:on|by|due)?\s*(\d{4}-\d{2}-\d{2})\s/i);
  if (iso) { due = iso[1]; text = text.replace(iso[0], ' '); }
  const rel = text.match(/\s(?:due\s+|by\s+)?(today|tonight|tomorrow)\s/i);
  if (!due && rel) { due = /tomorrow/i.test(rel[1]) ? addDays(1) : toDateStr(); text = text.replace(rel[0], ' '); }

  let due_time = '';
  const at = text.match(/\s(?:at|@)\s*(\d{1,2})(?::([0-5]\d))?\s*(am|pm)?\s/i);
  if (at && (at[2] || at[3])) {                       // "at 5" alone is ambiguous, so leave it in the title
    let h = Number(at[1]);
    if (at[3]) h = (h % 12) + (/pm/i.test(at[3]) ? 12 : 0);
    if (h < 24) { due_time = `${String(h).padStart(2, '0')}:${at[2] || '00'}`; text = text.replace(at[0], ' '); }
  }

  const pr = text.match(/\s(?:with\s+)?(?:(high|medium|low)\s+priority|priority\s+(high|medium|low)|(urgent))\s/i);
  if (pr) {
    const word = (pr[1] || pr[2] || 'high').toLowerCase();
    priority = word[0].toUpperCase() + word.slice(1);
    text = text.replace(pr[0], ' ');
  }

  const cat = text.match(/\s#(work|personal|study|health|other)\b/i);
  if (cat) { category = cat[1][0].toUpperCase() + cat[1].slice(1).toLowerCase(); text = text.replace(cat[0], ' '); }

  const title = text.replace(/\s+/g, ' ').replace(/^[\s:,-]+|[\s:,.-]+$/g, '').trim();
  return { title, due, due_time, priority, category };
}

/** Best match for a task by (partial) title. Returns {task} or {matches} when ambiguous. */
function findTask(query, pool = tasks) {
  const q = query.toLowerCase().replace(/^(the\s+)?(task\s+)?["“]?|["”]?$/g, '').trim();
  if (!q) return {};
  const exact = pool.filter(t => t.title.toLowerCase() === q);
  if (exact.length === 1) return { task: exact[0] };
  const partial = pool.filter(t => t.title.toLowerCase().includes(q));
  if (partial.length === 1) return { task: partial[0] };
  if (partial.length > 1) return { matches: partial };
  const words = q.split(/\s+/).filter(w => w.length > 2);
  const scored = pool
    .map(t => ({ t, s: words.filter(w => t.title.toLowerCase().includes(w)).length }))
    .filter(x => x.s > 0)
    .sort((a, b) => b.s - a.s);
  if (scored.length && (scored.length === 1 || scored[0].s > scored[1].s)) return { task: scored[0].t };
  return scored.length ? { matches: scored.map(x => x.t) } : {};
}

const listTitles = list => list.slice(0, 5).map(t => `• ${t.title}`).join('\n');

/** Returns a reply if the message was a task command, otherwise null. */
async function runTaskCommand(message) {
  const msg = message.trim();
  let m;

  if ((m = msg.match(/^(?:please\s+)?(?:add|create)\s+(?:a\s+)?(?:new\s+)?(?:task|todo|to-do)?\s*[:\-]?\s*(.+)$/i)) ||
      (m = msg.match(/^remind me to\s+(.+)$/i))) {
    const parsed = parseTaskText(m[1]);
    if (parsed.title.length < 2) return 'What should the task be called? For example: "add task send invoice tomorrow".';
    const created = await createTask({
      title: parsed.title[0].toUpperCase() + parsed.title.slice(1),
      category: parsed.category || TASK_DEFAULTS.category,
      priority: parsed.priority || TASK_DEFAULTS.priority,
      due: parsed.due || toDateStr(),
      due_time: parsed.due_time
    });
    return `Added "${created.title}" (${created.priority} priority, ${created.category}${created.due ? ', due ' + dueLabel(created) : ''}). It's in My Tasks now.`;
  }

  if ((m = msg.match(/^(?:reopen|undo|uncomplete|mark)\s+(.+?)(?:\s+as\s+(?:pending|not done|open))?$/i)) && /^(reopen|undo|uncomplete)|as (pending|not done|open)$/i.test(msg)) {
    const { task, matches } = findTask(m[1], tasks.filter(t => t.completed));
    if (matches) return `Several completed tasks match. Which one?\n${listTitles(matches)}`;
    if (!task) return `I couldn't find a completed task matching "${m[1]}".`;
    await setTaskCompleted(task.id, false);
    refreshAll();
    return `Reopened "${task.title}".`;
  }

  if ((m = msg.match(/^(?:complete|finish|done|tick off|check off|mark)\s+(.+?)(?:\s+as\s+(?:done|complete(?:d)?|finished))?$/i))) {
    const { task, matches } = findTask(m[1], tasks.filter(t => !t.completed));
    if (matches) return `Several pending tasks match. Which one?\n${listTitles(matches)}`;
    if (!task) return `I couldn't find a pending task matching "${m[1]}".`;
    await setTaskCompleted(task.id, true);
    refreshAll();
    fireConfetti();
    return `Marked "${task.title}" as done.`;
  }

  if ((m = msg.match(/^(?:delete|remove)\s+(?:the\s+)?(?:task\s+)?(.+)$/i))) {
    const { task, matches } = findTask(m[1]);
    if (matches) return `Several tasks match. Which one should I delete?\n${listTitles(matches)}`;
    if (!task) return `I couldn't find a task matching "${m[1]}".`;
    const ok = await Motion.confirm({
      title: 'Delete this task?',
      message: `The Assistant wants to delete “${task.title}”. This can't be undone.`,
      confirmLabel: 'Delete',
      danger: true
    });
    if (!ok) return `Okay, I kept "${task.title}".`;
    await deleteTask(task.id);
    return `Deleted "${task.title}".`;
  }

  if (/^(?:list|show|what are)\b.*\b(tasks?|todos?|pending|to-?dos?)\b/i.test(msg)) {
    const pending = tasks.filter(t => !t.completed)
      .sort((a, b) => dueKey(a).localeCompare(dueKey(b)));
    if (!pending.length) return 'You have no pending tasks.';
    return `You have ${pending.length} pending task${pending.length === 1 ? '' : 's'}:\n` +
      pending.slice(0, 8).map(t => `• ${t.title} [${t.priority}${t.due ? ', due ' + dueLabel(t) : ''}]`).join('\n') +
      (pending.length > 8 ? `\n…and ${pending.length - 8} more.` : '');
  }

  return null;
}

async function getAIResponse(message) {
  try {
    const commandReply = await runTaskCommand(message);
    if (commandReply) return commandReply;
  } catch (err) {
    return `I couldn't do that: ${err.message}`;
  }

  const text = message.toLowerCase();
  const name = getUserDisplayName();
  const pending = tasks.filter(t => !t.completed);
  const byPriority = [...pending].sort((a, b) => (priorityOrder[a.priority] ?? 1) - (priorityOrder[b.priority] ?? 1));

  if (/what can you do|^help\b|commands/.test(text)) return ASSISTANT_HELP;
  if (text.includes('plan')) {
    if (!pending.length) return `Your board is completely clear, ${name}! Add a task and I'll build a game plan.`;
    return `Here is your plan, ${name}:\n` +
      byPriority.slice(0, 4).map((t, i) => `${i + 1}. ${t.title} [${t.priority}]`).join('\n') +
      '\n\nStart the 25-minute Focus Timer on the Dashboard for #1!';
  }
  if (text.includes('prioritize') || text.includes('priority')) {
    if (!pending.length) return 'No pending tasks to prioritize right now.';
    return `Tackle "${byPriority[0].title}" first (${byPriority[0].priority} priority). Clearing overdue or High-priority items early frees up mental bandwidth.`;
  }
  if (text.includes('resolution') || text.includes('new year')) {
    return `Turn each resolution into a small, dated task, e.g. "add task 🎯 30-minute walk tomorrow #health". Big goals get done one task at a time.`;
  }
  if (text.includes('tip') || text.includes('productiv')) {
    return 'Quick wins:\n• Pick 3 non-negotiable tasks per day.\n• Use the 25-minute Pomodoro timer on your Dashboard.\n• Batch small 2-minute tasks together.';
  }
  if (text.includes('time')) {
    return 'Try time-blocking: give each task a due date so it shows on your Calendar, and protect 25-minute blocks with notifications muted.';
  }
  if (/\b(hello|hi|hey)\b/.test(text)) {
    return `Hey ${name}! Happy New Year 🎆 You have ${pending.length} pending task${pending.length === 1 ? '' : 's'}. Want me to plan your day, or add something?`;
  }
  return `I can add, complete, reopen or delete tasks, plan your day, or prioritize your ${pending.length} pending tasks. Ask "what can you do?" for examples.`;
}

function addMessage(text, sender) {
  const div = document.createElement('div');
  div.className = 'msg ' + sender;
  div.textContent = text;
  $('chatMessages').appendChild(div);
  $('chatMessages').scrollTop = $('chatMessages').scrollHeight;
  return div;
}

/* --- Real assistant (Gemini + Gmail + Calendar + tasks) via assistant/server.py ---
   If that server isn't running, the built-in task assistant above answers instead. */
const ASSISTANT_URL = (window.PENDINGO?.assistantUrl || 'http://127.0.0.1:8787').replace(/\/+$/, '');   // set in js/env.js
let botBusy = false;

function setBotStatus(online) {
  const dot = $('botDot');
  if (!dot) return;
  dot.classList.toggle('online', online);
  dot.classList.toggle('offline', !online);
  $('botStatusText').textContent = online
    ? 'Online: email, calendar and tasks'
    : 'Offline mode: tasks only (start assistant/server.py for email & calendar)';
}

async function checkAssistantServer() {
  try {
    const res = await fetch(`${ASSISTANT_URL}/health`);
    setBotStatus(res.ok);
    if (res.ok) refreshGoogleStatus();
    else setGoogleUi(null);
    return res.ok;
  } catch {
    setBotStatus(false);
    setGoogleUi(null);
    return false;
  }
}

/* --- "Connect Google": each user links THEIR OWN Gmail + Calendar --- */
let googlePoll = null;

function setGoogleUi(status) {   // status: null (server off) | {connected, email, ready}
  const text = $('googleStatusText'), connect = $('googleConnectBtn'), disconnect = $('googleDisconnectBtn');
  if (!text) return;
  if (!status) {
    text.textContent = 'Google: needs the assistant server';
    connect.hidden = disconnect.hidden = true;
  } else if (status.connected) {
    text.textContent = 'Google: connected' + (status.email ? ` (${status.email})` : '');
    connect.hidden = true;
    disconnect.hidden = false;
  } else {
    text.textContent = status.ready ? 'Google: not connected' : 'Google: server is missing web_credentials.json';
    connect.hidden = !status.ready;
    disconnect.hidden = true;
  }
}

async function refreshGoogleStatus() {
  try { const status = await botCall('/google/status'); setGoogleUi(status.type === 'error' ? null : status); return status; }
  catch { setGoogleUi(null); }
}

$('googleConnectBtn')?.addEventListener('click', async () => {
  const reply = await botCall('/google/start').catch(() => null);
  if (!reply?.url) return showToast(reply?.text || 'Could not start Google sign-in.', true);
  window.open(reply.url, '_blank', 'noopener');                    // Google's own login page
  clearInterval(googlePoll);
  let tries = 0;
  googlePoll = setInterval(async () => {                           // wait until the other tab finishes
    const status = await refreshGoogleStatus();
    if (status?.connected) { clearInterval(googlePoll); showToast('Google connected'); }
    else if (++tries > 60) clearInterval(googlePoll);              // give up after ~2 minutes
  }, 2000);
});
$('googleDisconnectBtn')?.addEventListener('click', async () => {
  await botCall('/google/disconnect').catch(() => {});
  refreshGoogleStatus();
  showToast('Google disconnected');
});

/** POST to the assistant server with the user's Pendingo login (the server checks it). */
async function botCall(path, body = {}) {
  const res = await fetch(ASSISTANT_URL + path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: pb.token },
    body: JSON.stringify(body)
  });
  return res.json().catch(() => ({ type: 'error', text: `Assistant error (${res.status})` }));
}

function resetAssistantServer() {
  if (pb.token) botCall('/reset').catch(() => {});
}

function addTyping() {
  const typing = addMessage('', 'ai');
  typing.innerHTML = '<span class="typing"><span></span><span></span><span></span></span>';
  return typing;
}

function setBotBusy(busy) {
  botBusy = busy;
  document.querySelector('.bot-hero')?.classList.toggle('thinking', busy);   // star spins while thinking
  const btn = $('chatForm')?.querySelector('button[type="submit"]');
  if (btn) btn.disabled = busy;
}

/** Show the server's answer: a reply, an error, or an Allow / Deny card. */
async function handleBotEvent(event, typing) {
  try {
    while (event.type === 'pending') event = await botCall('/next');   // long job: keep waiting
  } catch {
    event = { type: 'error', text: 'Lost connection to the assistant server.' };
  }
  typing.remove();
  if (event.type === 'confirm') return showConfirmCard(event);        // stays busy until you choose
  if (event.type === 'needs_google') refreshGoogleStatus();
  addMessage(event.text || '(no reply)', event.type === 'error' || event.type === 'needs_google' ? 'ai error' : 'ai');
  setBotBusy(false);
}

function showConfirmCard({ id, action }) {
  const card = addMessage('', 'ai confirm-card');
  const title = document.createElement('div');
  title.textContent = 'The assistant wants to:';
  const what = document.createElement('div');
  what.className = 'confirm-action';
  what.textContent = action;                     // textContent: never run text from emails as HTML
  const buttons = document.createElement('div');
  buttons.className = 'confirm-buttons';
  const allow = Object.assign(document.createElement('button'), { type: 'button', className: 'btn primary sm', textContent: 'Allow' });
  const deny = Object.assign(document.createElement('button'), { type: 'button', className: 'btn sm', textContent: 'Deny' });
  buttons.append(allow, deny);
  card.append(title, what, buttons);
  $('chatMessages').scrollTop = $('chatMessages').scrollHeight;

  const choose = async ok => {
    allow.disabled = deny.disabled = true;
    const result = document.createElement('div');
    result.className = 'confirm-result';
    result.textContent = ok ? '✓ Allowed' : '✕ Denied';
    buttons.replaceWith(result);
    const typing = addTyping();
    let event;
    try { event = await botCall('/confirm', { id, allow: ok }); }
    catch { event = { type: 'error', text: 'Lost connection to the assistant server.' }; }
    handleBotEvent(event, typing);
  };
  allow.addEventListener('click', () => choose(true));
  deny.addEventListener('click', () => choose(false));
}

async function sendMessage(message) {
  if (botBusy) return;
  setBotBusy(true);
  addMessage(message, 'user');
  const typing = addTyping();
  let event;
  try {
    event = await botCall('/chat', { message });
    setBotStatus(true);
  } catch {
    // Server not running: fall back to the built-in task assistant.
    setBotStatus(false);
    await new Promise(resolve => setTimeout(resolve, 300));
    event = { type: 'reply', text: await getAIResponse(message) };
  }
  handleBotEvent(event, typing);
}

$('chatForm')?.addEventListener('submit', event => {
  event.preventDefault();
  const message = $('chatInput').value.trim();
  if (!message || botBusy) return;
  $('chatInput').value = '';
  sendMessage(message);
});
$('suggestedPrompts')?.addEventListener('click', event => {
  if (event.target.classList.contains('chip')) sendMessage(event.target.textContent);
});
$('botFab')?.addEventListener('click', () => {
  showSection('assistant');
  setTimeout(() => $('chatInput')?.focus(), 50);
});
