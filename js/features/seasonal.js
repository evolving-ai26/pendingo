/* ---------- 3. NEW YEAR SPARKLES (background) ---------- */
let startSparkles = () => {};      // set by initSparkles; the loop stops while sparkles are off
let sparklesEnabled = localStorage.getItem(SPARKLES_KEY) !== 'off';

function setSparkles(on) {
  sparklesEnabled = on;
  try { localStorage.setItem(SPARKLES_KEY, on ? 'on' : 'off'); } catch {}
  syncSparkleControls();
  if (on) startSparkles();
}

function syncSparkleControls() {
  const auth = $('authSparkleToggle');
  const app = $('appSparkleToggle');
  if (auth) { auth.textContent = sparklesEnabled ? 'Sparkles on' : 'Sparkles off'; auth.setAttribute('aria-pressed', sparklesEnabled); }
  if (app) { app.textContent = sparklesEnabled ? 'Sparkles: on' : 'Sparkles: off'; app.setAttribute('aria-pressed', sparklesEnabled); }
  if ($('setSparkles')) $('setSparkles').checked = sparklesEnabled;
}

function initSparkles() {
  const canvas = $('sparkleCanvas');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  const resize = () => fitCanvas(canvas);
  resize();
  window.addEventListener('resize', resize);

  const flecks = Array.from({ length: 46 }, () => ({
    x: Math.random() * innerWidth,
    y: Math.random() * innerHeight,
    r: 1 + Math.random() * 2.2,
    vy: 0.25 + Math.random() * 0.6,
    drift: (Math.random() - 0.5) * 0.4,
    phase: Math.random() * Math.PI * 2,
    gold: Math.random() < 0.65
  }));

  let last = 0;
  function step(t) {
    const dt = Math.min(3, (t - last) / 16.7);   // same speed on every screen
    last = t;
    ctx.clearRect(0, 0, innerWidth, innerHeight);
    if (sparklesEnabled && !Motion.reduced()) {
      const dark = document.documentElement.dataset.theme === 'dark';
      for (const f of flecks) {
        f.y += f.vy * dt;
        f.x += (f.drift + Math.sin(f.y * 0.012) * 0.2) * dt;
        if (f.y > innerHeight + 10) { f.y = -10; f.x = Math.random() * innerWidth; }
        if (f.x > innerWidth + 10) f.x = -10;
        if (f.x < -10) f.x = innerWidth + 10;
        const twinkle = 0.35 + 0.65 * Math.abs(Math.sin(t / 700 + f.phase));
        // gold + second colour, per theme
        const rgb = dark ? (f.gold ? '252, 211, 77' : '196, 181, 253') : (f.gold ? '190, 125, 10' : '185, 83, 47');
        ctx.fillStyle = `rgba(${rgb}, ${twinkle * (dark ? 0.8 : 0.6)})`;
        // four-point star glint
        ctx.beginPath();
        ctx.moveTo(f.x, f.y - f.r * 2);
        ctx.lineTo(f.x + f.r * 0.5, f.y);
        ctx.lineTo(f.x, f.y + f.r * 2);
        ctx.lineTo(f.x - f.r * 0.5, f.y);
        ctx.closePath();
        ctx.moveTo(f.x - f.r * 2, f.y);
        ctx.lineTo(f.x, f.y + f.r * 0.5);
        ctx.lineTo(f.x + f.r * 2, f.y);
        ctx.lineTo(f.x, f.y - f.r * 0.5);
        ctx.closePath();
        ctx.fill();
      }
    }
    raf = sparklesEnabled && !Motion.reduced() ? requestAnimationFrame(step) : 0;
  }
  let raf = 0;
  startSparkles = () => { if (!raf) raf = requestAnimationFrame(step); };
  startSparkles();
}

$('authSparkleToggle')?.addEventListener('click', () => setSparkles(!sparklesEnabled));
$('appSparkleToggle')?.addEventListener('click', () => {
  setSparkles(!sparklesEnabled);
  showToast(sparklesEnabled ? 'Sparkles turned on' : 'Sparkles paused');
});

/* ---------- 4. NEW YEAR COUNTDOWN ---------- */
// Counts down to Jan 1. During the first week of January it switches to a "Happy New Year" message.
function getNewYearState(now = new Date()) {
  const celebrating = now.getMonth() === 0 && now.getDate() <= 7;
  const year = celebrating ? now.getFullYear() : now.getFullYear() + 1;
  return { celebrating, year, target: new Date(year, 0, 1, 0, 0, 0) };
}

function updateNewYearCountdown() {
  const { celebrating, year, target } = getNewYearState();
  const diff = celebrating ? 0 : Math.max(0, target.getTime() - Date.now());
  const parts = {
    Days: String(Math.floor(diff / 86400000)).padStart(2, '0'),
    Hours: String(Math.floor((diff / 3600000) % 24)).padStart(2, '0'),
    Mins: String(Math.floor((diff / 60000) % 60)).padStart(2, '0'),
    Secs: String(Math.floor((diff / 1000) % 60)).padStart(2, '0')
  };
  for (const [k, v] of Object.entries(parts)) {
    if ($('auth' + k)) $('auth' + k).textContent = v;
    if ($('app' + k)) $('app' + k).textContent = v;
  }

  const title = celebrating ? `🎉 Happy New Year ${year}!` : `Countdown to ${year}`;
  if ($('authNyTitle') && $('authNyTitle').textContent !== title) {
    $('authNyTitle').textContent = title;
    $('authNyMessage').textContent = celebrating
      ? `Welcome to ${year}. Sign in and turn your resolutions into a plan.`
      : 'New year, clean slate. Plan your first wins before the clock strikes midnight.';
    $('nyEventTitle').textContent = celebrating ? `Fresh Start Sprint · Happy ${year}!` : `Fresh Start Sprint · Countdown to ${year}`;
    $('appNyLabel').textContent = celebrating ? `🎉 ${year} has begun. Make it count:` : 'Time until New Year (Jan 1):';
  }
}

updateNewYearCountdown();
setInterval(updateNewYearCountdown, 1000);

$('authCelebrateBtn')?.addEventListener('click', () => {
  fireFireworks();
  $('authForm').closest('.auth-card')?.classList.toggle('festive-pulse');
  showToast(`🥂 Happy New Year! Here's to a productive ${getNewYearState().year}.`);
});

/* ---------- 5. GREETINGS ---------- */
function getGreetingData(name) {
  const hour = new Date().getHours();
  const year = getNewYearState().year;
  const pools = {
    lateNight: [
      { tag: 'Midnight Plans', title: `Late-night focus, ${name}. Quietly building ${year}.` },
      { tag: 'Night Owl', title: `Still going, ${name}? Let's wrap up clean.` },
      { tag: 'Last Light', title: `Big ideas brewing for ${year}, ${name}.` }
    ],
    morning: [
      { tag: 'Fresh Start', title: `Good morning, ${name}! New day, clear plan.` },
      { tag: 'Goal Mode', title: `Morning, ${name}. Pick one resolution and start it today.` },
      { tag: 'Kickoff', title: `Rise and plan, ${name}. Make today count.` }
    ],
    afternoon: [
      { tag: 'Momentum', title: `Afternoon flow, ${name}. Keep the momentum.` },
      { tag: 'Steady Wins', title: `Locked in, ${name}. Check off the big one.` },
      { tag: 'On Track', title: `You're cruising, ${name}. One task at a time.` }
    ],
    evening: [
      { tag: 'Evening Wrap', title: `Evening wrap-up, ${name}. Finish strong.` },
      { tag: 'Year-End Glow', title: `Good evening, ${name}. Great pace today.` },
      { tag: 'Reflect & Reset', title: `Review today, plan tomorrow, ${name}.` }
    ]
  };

  let bucket = pools.evening;
  if (hour < 5 || hour >= 23) bucket = pools.lateNight;
  else if (hour < 12) bucket = pools.morning;
  else if (hour < 18) bucket = pools.afternoon;

  return bucket[Math.floor(Math.random() * bucket.length)];
}

function updateGreeting() {
  const g = getGreetingData(getUserDisplayName());
  $('greetingTag').textContent = g.tag;
  $('dashTitle').textContent = g.title;
}

$('shuffleGreeting')?.addEventListener('click', updateGreeting);

/* ---------- 6. NEW YEAR EVENT CARD ---------- */
const nyMoods = [
  "Here's to a productive year!",
  'Cheers to small daily wins 🥂',
  'Resolutions → real tasks',
  'Fireworks for every finish!',
  'New year, sharper focus'
];
let fireworksLaunched = 0;
const isResolution = t => (t.title || '').startsWith('🎯');

$('fireworksBtn')?.addEventListener('click', () => {
  fireworksLaunched++;
  const art = $('nyArt');
  if (art) {
    art.classList.remove('bounce');
    void art.offsetWidth;
    art.classList.add('bounce');
  }
  $('nyMood').textContent = nyMoods[fireworksLaunched % nyMoods.length];
  fireFireworks();
  showToast(`🎆 Happy New Year! Here's to ${getNewYearState().year}.`);
});

$('addResolutionBtn')?.addEventListener('click', guarded(async () => {
  if (!pb.isValid) return;
  const ideas = [
    '🎯 Write down my top 3 goals for the year',
    '🎯 Set up a weekly review routine',
    '🎯 Plan a monthly learning goal',
    '🎯 Schedule a health check-in habit',
    '🎯 Clear the backlog before the first sprint'
  ];
  const existing = new Set(tasks.map(t => t.title));
  const title = ideas.find(i => !existing.has(i)) || ideas[tasks.length % ideas.length];
  try {
    await createTask({ title, category: 'Personal', priority: 'Medium', due: addDays(1) });
    fireConfetti();
    showToast('Resolution added as a task!');
  } catch (err) {
    showToast('Could not add resolution: ' + err.message, true);
  }
}));
