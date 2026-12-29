/* ---------- 7. APP STATE & PREFERENCES ---------- */
let tasks = [];
let viewDate = new Date();
let selectedDate = toDateStr();
let searchText = '';
let authMode = 'login';

// New-task notifications (sidebar badge + "New" tags + activity feed)
const unseenTaskIds = new Set();   // added while you were not looking at My Tasks
let highlightIds = new Set();      // shown with a "New" tag during the current My Tasks visit
let activity = [];                 // [{icon, text, meta, at}], kept per user in localStorage
let localWrites = 0;               // creates in flight from this tab (to tell "you" from "Assistant")

function getUserDisplayName() {
  const rec = pb.record;
  if (!rec) return 'User';
  if (rec.name && rec.name.trim()) return rec.name.trim();
  if (rec.email) return rec.email.split('@')[0];
  return 'User';
}

const DEFAULT_PREFS = {
  notifications: true,
  newTaskAlerts: true,
  celebrations: true,
  focusAlarm: false,    // focus timer: play a sound at 00:00
  focusNotify: false    // focus timer: desktop notification at 00:00
};

const TASK_DEFAULTS = { category: 'Work', priority: 'Medium' };

function getPrefsKey() {
  return 'prefs_' + (pb.record?.id || 'guest');
}

function loadPrefs() {
  try {
    return { ...DEFAULT_PREFS, ...(JSON.parse(localStorage.getItem(getPrefsKey())) || {}) };
  } catch {
    return { ...DEFAULT_PREFS };
  }
}

function savePrefs(prefs) {
  localStorage.setItem(getPrefsKey(), JSON.stringify(prefs));
}
