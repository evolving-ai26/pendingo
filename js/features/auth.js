/* ---------- 8. AUTHENTICATION FLOW ---------- */
document.querySelectorAll('.auth-tab').forEach(tab => {
  tab.addEventListener('click', () => {
    authMode = tab.dataset.authMode;
    document.querySelectorAll('.auth-tab').forEach(t => {
      t.classList.toggle('active', t === tab);
      t.setAttribute('aria-pressed', String(t === tab));
    });
    const isSignup = authMode === 'signup';
    $('authNameWrap').hidden = !isSignup;
    $('authPassword').autocomplete = isSignup ? 'new-password' : 'current-password';
    $('authHeading').textContent = isSignup ? 'Create your account' : 'Welcome back';
    $('authSubtext').textContent = isSignup
      ? `Join Pendingo and start ${getNewYearState().year} with a clear plan.`
      : 'Sign in to sync your tasks, focus sessions, and analytics.';
    $('authSubmitBtn').querySelector('span').textContent = isSignup ? 'Create Account' : 'Sign In';
    $('authError').textContent = '';
    $('authForm').closest('.auth-card')?.classList.toggle('festive-pulse', isSignup);
  });
});

$('togglePass')?.addEventListener('click', () => {
  const inp = $('authPassword');
  inp.type = inp.type === 'password' ? 'text' : 'password';
});

$('authForm')?.addEventListener('submit', async e => {
  e.preventDefault();
  const email = $('authEmail').value.trim();
  const password = $('authPassword').value;
  const name = $('authName').value.trim();
  const errEl = $('authError');
  const btn = $('authSubmitBtn');
  errEl.textContent = '';

  if (!email || password.length < 8) {
    errEl.textContent = 'Enter a valid email and a password of at least 8 characters.';
    return;
  }

  btn.disabled = true;
  btn.classList.add('is-loading');
  btn.setAttribute('aria-busy', 'true');
  btn.querySelector('span').textContent = authMode === 'signup' ? 'Creating...' : 'Signing in...';

  let finishTransition = null;
  try {
    if (authMode === 'signup') {
      await pb.collection('users').create({
        email,
        password,
        passwordConfirm: password,
        name: name || email.split('@')[0]
      });
    }
    await pb.collection('users').authWithPassword(email, password);
    $('authForm').reset();
    fireConfetti();
    finishTransition = await Motion.beginEnter();
    await enterWorkspace();
  } catch (err) {
    errEl.textContent = err.message || 'Sign-in failed. Please try again.';
  } finally {
    if (finishTransition) await finishTransition();
    btn.classList.remove('is-loading');
    btn.removeAttribute('aria-busy');
    btn.disabled = false;
    btn.querySelector('span').textContent = authMode === 'signup' ? 'Create Account' : 'Sign In';
  }
});

async function logout(message = 'Signed out') {
  resetAssistantServer();   // forget this user's server-side chat history
  realtime.stop();
  pb.clear();
  tasks = [];
  unseenTaskIds.clear();
  highlightIds = new Set();
  activity = [];
  await Motion.leaveApp(() => {
    $('chatMessages').innerHTML = '';
    renderActivity();
    updateTasksBadge();
    showSection('dashboard');
    $('appShell').classList.add('hidden');
    $('authScreen').classList.remove('hidden');
  });
  showToast(message, message !== 'Signed out');
}
$('logoutBtn')?.addEventListener('click', () => logout());
