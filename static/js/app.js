/* app.js — SkullTrade global: clock, killzone timer, icon rail nav, tab switching */

/* ─── Constants ─────────────────────────────────────────────────── */
const SESSIONS = {
  Asia:    { start: 22, end: 7,  color: 'session-asia',   label: 'Asia Killzone' },
  London:  { start: 14, end: 17, color: 'session-london', label: 'London Killzone' },
  NewYork: { start: 19, end: 22, color: 'session-ny',     label: 'New York Killzone' },
};

const SILVER_BULLETS = [
  { session: 'London',  start: 15, end: 16, label: '⚡ Silver Bullet 3–4 PM' },
  { session: 'NewYork', start: 20, end: 21, label: '⚡ Silver Bullet 8–9 PM' },
];

/* ─── SGT helpers ──────────────────────────────────────────────── */
function nowSGT() {
  const now = new Date();
  return new Date(now.getTime() + 8 * 60 * 60 * 1000); // UTC+8
}
function sgtHour()   { return nowSGT().getUTCHours(); }
function sgtMinute() { return nowSGT().getUTCMinutes(); }
function sgtSecond() { return nowSGT().getUTCSeconds(); }

/* ─── Clock ────────────────────────────────────────────────────── */
function updateClock() {
  const sgt = nowSGT();
  const h = String(sgt.getUTCHours()).padStart(2, '0');
  const m = String(sgt.getUTCMinutes()).padStart(2, '0');
  const s = String(sgt.getUTCSeconds()).padStart(2, '0');
  document.getElementById('clock-time').textContent = `${h}:${m}:${s} SGT`;

  const days   = ['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
  const months = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
  const day   = days[sgt.getUTCDay()];
  const date  = sgt.getUTCDate();
  const month = months[sgt.getUTCMonth()];
  const year  = sgt.getUTCFullYear();
  document.getElementById('clock-date').textContent = `${day}  ${date} ${month} ${year}`;
}

/* ─── Killzone detection ───────────────────────────────────────── */
function getActiveSession() {
  const h = sgtHour();
  const min = sgtMinute();
  const total = h * 60 + min;
  if (total >= 22 * 60 || total < 7 * 60)                   return { key: 'Asia',    session: SESSIONS.Asia };
  if (total >= 14 * 60 && total < 17 * 60)                  return { key: 'London',  session: SESSIONS.London };
  if (total >= 19 * 60 && total < 22 * 60)                  return { key: 'NewYork', session: SESSIONS.NewYork };
  return null;
}

function getActiveSilverBullet() {
  const h = sgtHour();
  return SILVER_BULLETS.find(sb => h >= sb.start && h < sb.end) || null;
}

function minutesUntilSession(key) {
  const now = sgtHour() * 60 + sgtMinute();
  const starts = { Asia: 22 * 60, London: 14 * 60, NewYork: 19 * 60 };
  let diff = starts[key] - now;
  if (diff < 0) diff += 24 * 60;
  return diff;
}

function minutesRemaining(session) {
  const now = sgtHour() * 60 + sgtMinute();
  let end = session.end * 60;
  if (session.start > session.end) {
    end = now >= session.start * 60 ? 7 * 60 + 24 * 60 : 7 * 60;
  }
  return end - now;
}

function formatCountdown(totalMins) {
  if (totalMins <= 0) return '0m';
  const h = Math.floor(totalMins / 60);
  const m = totalMins % 60;
  return h > 0 ? `${h}h ${m}m` : `${m}m`;
}

/* ─── Session display update ───────────────────────────────────── */
const SESSION_ORDER = ['Asia', 'London', 'NewYork'];

function updateSessionDisplay() {
  const active    = getActiveSession();
  const sessionEl = document.getElementById('session-current');
  const nextEl    = document.getElementById('session-next');
  const sb        = getActiveSilverBullet();

  sessionEl.className = 'session-current';

  if (active) {
    const rem  = minutesRemaining(active.session);
    let text   = `${active.session.label} — ${formatCountdown(rem)} remaining`;
    if (sb) text += `  ${sb.label}`;
    sessionEl.textContent = text;
    sessionEl.classList.add(active.session.color);

    const idx     = SESSION_ORDER.indexOf(active.key);
    const nextKey = SESSION_ORDER[(idx + 1) % SESSION_ORDER.length];
    nextEl.textContent = `Next: ${SESSIONS[nextKey].label.replace(' Killzone', '')} in ${formatCountdown(minutesUntilSession(nextKey))}`;
  } else {
    sessionEl.textContent = 'Off Hours';
    sessionEl.classList.add('session-off');
    const sorted = SESSION_ORDER
      .map(k => ({ key: k, mins: minutesUntilSession(k) }))
      .sort((a, b) => a.mins - b.mins);
    nextEl.textContent = `Next: ${SESSIONS[sorted[0].key].label} in ${formatCountdown(sorted[0].mins)}`;
  }
}

/* ─── Icon Rail navigation ─────────────────────────────────────── */
let currentTab = localStorage.getItem('skull-active-tab') || 'home';

function switchTab(tab) {
  document.querySelectorAll('.tab-section').forEach(s => s.classList.remove('active'));
  document.querySelectorAll('.icon-rail-btn').forEach(b => b.classList.remove('active'));

  const section = document.getElementById(`tab-${tab}`);
  if (section) section.classList.add('active');

  const btn = document.querySelector(`.icon-rail-btn[data-tab="${tab}"]`);
  if (btn) btn.classList.add('active');

  currentTab = tab;
  localStorage.setItem('skull-active-tab', tab);

  window.dispatchEvent(new CustomEvent('tabSwitch', { detail: { tab } }));
}

document.querySelectorAll('.icon-rail-btn').forEach(btn => {
  btn.addEventListener('click', () => switchTab(btn.dataset.tab));
});

// Restore last tab on load
switchTab(currentTab);

/* ─── Global API helpers ───────────────────────────────────────── */
window.API = {
  async get(path) {
    const res = await fetch(path);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.json();
  },
  async post(path, body) {
    const res = await fetch(path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.json();
  },
  async put(path, body) {
    const res = await fetch(path, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.json();
  },
  async del(path) {
    const res = await fetch(path, { method: 'DELETE' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.json();
  },
};

/* ─── Price formatting ─────────────────────────────────────────── */
window.fmt = function(v, decimals = 5) {
  if (v == null || v === '') return '—';
  const n = parseFloat(v);
  if (isNaN(n)) return v;
  return n.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: decimals });
};

/* ─── Toast notifications ──────────────────────────────────────── */
window.toast = function(msg, type = 'info') {
  const el = document.createElement('div');
  el.style.cssText = `
    position:fixed; bottom:20px; right:20px; z-index:9999;
    padding:10px 18px; border-radius:8px; font-size:13px; font-weight:600;
    box-shadow: 0 8px 32px rgba(0,0,0,0.6);
    background: ${type === 'success' ? '#001f17' : type === 'error' ? '#1f0000' : '#111'};
    border: 1px solid ${type === 'success' ? '#00c896' : type === 'error' ? '#ff4444' : '#333'};
    color: ${type === 'success' ? '#00c896' : type === 'error' ? '#ff4444' : '#fff'};
  `;
  el.textContent = msg;
  document.body.appendChild(el);
  setTimeout(() => el.remove(), 3500);
};

/* ─── Confirm dialog ───────────────────────────────────────────── */
window.confirmAction = function(msg) { return window.confirm(msg); };

/* ─── Exports ──────────────────────────────────────────────────── */
window.SkullTrade = { nowSGT, getActiveSession, formatCountdown };

/* ─── Init ─────────────────────────────────────────────────────── */
updateClock();
updateSessionDisplay();
setInterval(() => { updateClock(); updateSessionDisplay(); }, 1000);

console.log('%c💀 SkullTrade', 'font-size:20px;font-weight:bold;color:#00c896');
