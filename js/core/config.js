const PB_URL = (window.PENDINGO?.pbUrl || 'http://127.0.0.1:8090').replace(/\/+$/, '');   // set in js/env.js
// Storage keys keep the app's original prefix so existing users stay signed in.
const AUTH_STORAGE_KEY = 'automate_task_pb_auth';
const SPARKLES_KEY = 'automate_task_sparkles';
const SIDEBAR_KEY = 'pendingo_sidebar';   // 'collapsed' or 'open' (desktop only)
const $ = id => document.getElementById(id);
