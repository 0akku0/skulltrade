/* calendar.js — SkullTrade Tab 6: Economic Calendar + Macro Context */

let calendarEvents = [];
let calendarImpactFilter = 'all';
let calendarCurrencyFilter = '';
let nextEventInterval = null;

/* ─── Load calendar ────────────────────────────────────────────── */
async function loadCalendar() {
  const tbody = document.getElementById('calendar-body');
  tbody.innerHTML = '<tr><td colspan="7" class="loading-state">Loading...</td></tr>';
  try {
    const res = await API.get('/api/calendar');
    calendarEvents = res.events || [];
    buildCurrencyFilters(calendarEvents);
    renderCalendar();
    startNextEventTimer();
  } catch (e) {
    tbody.innerHTML = `<tr><td colspan="7" class="empty-state">Calendar unavailable. ${e.message}</td></tr>`;
  }
}

/* ─── Build currency filter buttons ────────────────────────────── */
function buildCurrencyFilters(events) {
  const currencies = [...new Set(events.map(e => e.currency).filter(Boolean))].sort();
  const container = document.getElementById('currency-filters');
  container.innerHTML = `<button class="btn btn-ghost btn-sm active" data-ccy="">All</button>` +
    currencies.map(c =>
      `<button class="btn btn-ghost btn-sm" data-ccy="${c}">${c}</button>`
    ).join('');

  container.addEventListener('click', e => {
    const btn = e.target.closest('[data-ccy]');
    if (!btn) return;
    container.querySelectorAll('[data-ccy]').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    calendarCurrencyFilter = btn.dataset.ccy;
    renderCalendar();
  });
}

/* ─── Impact filter buttons ────────────────────────────────────── */
document.querySelector('.impact-filters').addEventListener('click', e => {
  const btn = e.target.closest('[data-impact]');
  if (!btn) return;
  document.querySelectorAll('.impact-filters [data-impact]').forEach(b => b.classList.remove('active'));
  btn.classList.add('active');
  calendarImpactFilter = btn.dataset.impact;
  renderCalendar();
});

/* ─── Render calendar table ────────────────────────────────────── */
function renderCalendar() {
  const tbody = document.getElementById('calendar-body');
  const now = nowSGT();
  const nowTotal = now.getUTCHours() * 60 + now.getUTCMinutes();

  let events = calendarEvents;

  // Impact filter
  if (calendarImpactFilter !== 'all') {
    events = events.filter(e => e.impact === calendarImpactFilter);
  }

  // Currency filter
  if (calendarCurrencyFilter) {
    events = events.filter(e => e.currency === calendarCurrencyFilter);
  }

  if (!events.length) {
    tbody.innerHTML = '<tr><td colspan="7" class="empty-state">No events match filters.</td></tr>';
    return;
  }

  tbody.innerHTML = events.map(ev => {
    const impactClass = ev.impact === 'High' ? 'impact-high' :
                        ev.impact === 'Medium' ? 'impact-medium' : 'impact-low';
    const impactIcon = ev.impact === 'High' ? '🔴' :
                       ev.impact === 'Medium' ? '🟡' : '🟢';

    // Check imminence (within 30 min of event time)
    let isImminent = false;
    if (ev.time_sgt && ev.time_sgt !== '—') {
      try {
        const [eh, em] = ev.time_sgt.split(':').map(Number);
        const evTotal = eh * 60 + em;
        const diff = evTotal - nowTotal;
        isImminent = diff >= 0 && diff <= 30;
      } catch (_) {}
    }

    return `<tr class="${isImminent ? 'imminent' : ''}">
      <td style="font-variant-numeric:tabular-nums;font-weight:${isImminent ? '700' : '400'};
                 color:${isImminent ? 'var(--orange)' : 'inherit'}">
        ${ev.time_sgt || '—'}
        ${isImminent ? '<span style="font-size:10px;color:var(--orange)"> ⚠️</span>' : ''}
      </td>
      <td><strong>${ev.currency || '—'}</strong></td>
      <td>${ev.title || '—'}</td>
      <td class="${impactClass}">${impactIcon} ${ev.impact || '—'}</td>
      <td class="muted">${ev.forecast || '—'}</td>
      <td class="muted">${ev.previous || '—'}</td>
      <td style="font-weight:600">${ev.actual || '—'}</td>
    </tr>`;
  }).join('');
}

/* ─── Next event countdown ─────────────────────────────────────── */
function startNextEventTimer() {
  if (nextEventInterval) clearInterval(nextEventInterval);

  function update() {
    const now = nowSGT();
    const nowTotal = now.getUTCHours() * 60 + now.getUTCMinutes();
    const badge = document.getElementById('next-event-badge');

    const upcoming = calendarEvents
      .filter(e => e.time_sgt && e.time_sgt !== '—' && e.impact === 'High')
      .map(e => {
        try {
          const [h, m] = e.time_sgt.split(':').map(Number);
          return { ...e, total: h * 60 + m };
        } catch (_) { return null; }
      })
      .filter(e => e && e.total > nowTotal)
      .sort((a, b) => a.total - b.total);

    if (!upcoming.length) {
      badge.textContent = '';
      return;
    }

    const next = upcoming[0];
    const diff = next.total - nowTotal;
    badge.textContent = `🔴 ${next.currency} ${next.title} in ${diff}m`;
    badge.style.display = diff <= 60 ? 'inline-block' : 'none';
  }

  update();
  nextEventInterval = setInterval(update, 60000);
}

/* ─── Macro context section ────────────────────────────────────── */
async function loadMacroSection() {
  const grid = document.getElementById('macro-context-grid');
  grid.innerHTML = '<div class="loading-state">Loading...</div>';
  try {
    const res = await API.get('/api/macro/all');
    const macro = res.macro || {};
    const currencies = ['USD', 'GBP', 'EUR', 'JPY', 'AUD', 'CAD', 'NZD', 'CHF'];

    grid.innerHTML = currencies
      .filter(c => macro[c] && Object.keys(macro[c]).length)
      .map(c => {
        const d = macro[c];
        const stanceClass = d.stance === 'Hawkish' ? 'stance-hawkish' :
                            d.stance === 'Dovish'  ? 'stance-dovish'  : 'stance-neutral';
        return `<div class="macro-ccy-card">
          <div class="macro-ccy-name">${c}</div>
          <div class="macro-ccy-bank muted">${d.central_bank || '—'}</div>
          <div class="macro-ccy-row">
            <span class="muted">Rate</span>
            <span>${d.rate != null ? d.rate + '%' : '—'}</span>
          </div>
          <div class="macro-ccy-row">
            <span class="muted">CPI</span>
            <span>${d.cpi != null ? d.cpi + '%' : '—'}</span>
          </div>
          <div class="macro-ccy-stance">
            <span class="macro-stance ${stanceClass}">${d.stance || '—'}</span>
          </div>
          ${d.notes ? `<div style="font-size:10px;color:var(--text-dim);margin-top:6px;line-height:1.4">${d.notes}</div>` : ''}
        </div>`;
      }).join('');
  } catch (e) {
    grid.innerHTML = '<div class="empty-state">Macro data unavailable.</div>';
  }
}

/* ─── Auto-refresh every 30 min ────────────────────────────────── */
setInterval(() => {
  if (document.getElementById('tab-calendar').classList.contains('active')) {
    loadCalendar();
  }
}, 30 * 60 * 1000);

/* ─── Init ─────────────────────────────────────────────────────── */
window.addEventListener('tabSwitch', e => {
  if (e.detail.tab === 'calendar') {
    if (!calendarEvents.length) loadCalendar();
    loadMacroSection();
  }
});
