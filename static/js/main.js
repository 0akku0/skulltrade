/* main.js — SkullTrade Tab 1: Home dashboard */

const SETUP_TV_SYMBOLS = {
  'EUR/USD': 'FX:EURUSD', 'GBP/USD': 'FX:GBPUSD',
  'XAU/USD': 'TVC:GOLD',  'GBP/JPY': 'FX:GBPJPY',
  'USD/JPY': 'FX:USDJPY', 'NAS100':  'NASDAQ:NDX',
  'AUD/USD': 'FX:AUDUSD', 'AUD/CAD': 'FX:AUDCAD',
  'BTC/USD': 'BITSTAMP:BTCUSD',
};

const PIP_VALUES = {
  'EUR/USD': { pip: 0.0001, val: 10 }, 'GBP/USD': { pip: 0.0001, val: 10 },
  'XAU/USD': { pip: 0.01,   val: 1  }, 'GBP/JPY': { pip: 0.01,   val: 7  },
  'USD/JPY': { pip: 0.01,   val: 7  }, 'NAS100':  { pip: 1.0,    val: 1  },
  'AUD/USD': { pip: 0.0001, val: 10 }, 'AUD/CAD': { pip: 0.0001, val: 10 },
  'BTC/USD': { pip: 1.0,    val: 1  },
};

/* ─── AMD Phase display ────────────────────────────────────────── */
function updateAMDDisplay() {
  const h = nowSGT().getUTCHours();
  let phase, session, color;
  if (h >= 22 || h < 7)        { phase = 'Accumulation';  session = 'Asia Session';     color = '#4488ff'; }
  else if (h >= 14 && h < 17)  { phase = 'Manipulation';  session = 'London Session';   color = '#ff9900'; }
  else if (h >= 19 && h < 22)  { phase = 'Distribution';  session = 'New York Session'; color = '#888888'; }
  else                          { phase = 'Transitional';  session = 'Between Sessions'; color = '#444444'; }

  const phaseEl = document.getElementById('amd-phase');
  phaseEl.textContent = phase;
  phaseEl.style.color = color;
  document.getElementById('amd-session').textContent = session;
}

/* ─── Confluence Checklist ─────────────────────────────────────── */
let confluenceScore = 0;

function initConfluenceChecklist() {
  const boxes     = document.querySelectorAll('#confluence-list input[type="checkbox"]');
  const scoreEl   = document.getElementById('confluence-score');
  const verdictEl = document.getElementById('confluence-verdict');

  function updateScore() {
    confluenceScore = Array.from(boxes).filter(c => c.checked).length;
    scoreEl.textContent = `${confluenceScore}/7`;

    if (confluenceScore >= 2) {
      verdictEl.textContent = '✅ Trade valid';
      verdictEl.className   = 'confluence-verdict';
      scoreEl.style.color   = 'var(--green)';
    } else {
      verdictEl.textContent = '❌ Insufficient';
      verdictEl.className   = 'confluence-verdict invalid';
      scoreEl.style.color   = 'var(--red)';
    }
    updateConfluenceBorderState();
  }

  boxes.forEach(cb => cb.addEventListener('change', updateScore));
  updateScore();
}

/* ─── Confluence Border State Machine ──────────────────────────── */
let _confNotificationCleared = false;
let _lastConfState = 'neutral';

function getConfluenceBorderState() {
  const active    = getActiveSession();
  const h         = sgtHour();
  const min       = sgtMinute();
  const totalMins = h * 60 + min;

  // Within 30 min of session start?
  const SESSION_STARTS = [22 * 60, 14 * 60, 19 * 60];
  const approaching = SESSION_STARTS.some(start => {
    let diff = start - totalMins;
    if (diff < 0) diff += 24 * 60;
    return diff >= 0 && diff <= 30;
  });

  if (active) {
    return confluenceScore >= 2 ? 'white' : 'red';
  }
  if (approaching) return 'green';
  return 'neutral';
}

function updateConfluenceBorderState() {
  const card    = document.getElementById('card-confluence');
  const clearBtn = document.getElementById('btn-clear-notification');
  const newState = getConfluenceBorderState();

  // Detect transition that should trigger flash
  const isTransition = (
    (_lastConfState === 'neutral' && newState === 'green') ||
    (_lastConfState === 'green'   && newState === 'white') ||
    newState !== _lastConfState
  );

  card.classList.remove('state-green','state-white','state-red','flash-green','flash-white','flash-red');

  if (newState === 'neutral') {
    card.style.border = '';
    card.style.boxShadow = '';
    clearBtn.style.display = 'none';
    _confNotificationCleared = false;
  } else {
    const stateClass = `state-${newState}`;
    card.classList.add(stateClass);

    if (isTransition && !_confNotificationCleared) {
      _confNotificationCleared = false;
    }

    if (!_confNotificationCleared && (isTransition || _lastConfState === newState)) {
      card.classList.add(`flash-${newState}`);
      clearBtn.style.display = 'inline-flex';
    } else if (_confNotificationCleared) {
      clearBtn.style.display = 'none';
    }
  }

  _lastConfState = newState;
}

document.getElementById('btn-clear-notification').addEventListener('click', () => {
  _confNotificationCleared = true;
  const card = document.getElementById('card-confluence');
  card.classList.remove('flash-green','flash-white','flash-red');
  document.getElementById('btn-clear-notification').style.display = 'none';
});

/* ─── Pre-Session Checklist ────────────────────────────────────── */
function initPreSessionChecklist() {
  const checks  = document.querySelectorAll('.pre-check');
  const readyEl = document.getElementById('pre-ready');
  checks.forEach(c => c.addEventListener('change', () => {
    readyEl.style.display = Array.from(checks).every(c => c.checked) ? 'block' : 'none';
  }));
}

/* ─── Live Prices & Signal Cards ───────────────────────────────── */
let livePricesData  = {};
let _quietMode      = false;
let _focusMode      = false;
let _focusSigId     = null;
let _signalCardKey  = '';
let _pairFilter     = localStorage.getItem('skull-pair-filter') || 'ALL';

const APPROACHING_THRESHOLD = {
  'EUR/USD': 0.0005, 'GBP/USD': 0.0005, 'AUD/USD': 0.0005, 'AUD/CAD': 0.0005,
  'GBP/JPY': 0.05,  'USD/JPY': 0.05,
  'XAU/USD': 0.50,
  'NAS100':  10.0,
  'BTC/USD': 50.0,
};

const SESSION_END_SGT = {
  'Asia':       { h: 12, m: 0 },
  'London':     { h: 17, m: 0 },
  'NY AM':      { h: 22, m: 0 },
  'Off Hours':  null,
};

async function fetchLivePrices() {
  try {
    const res = await API.get('/api/live-prices');
    livePricesData = res.prices || {};
    updateApproachingBadges();
    document.querySelectorAll('.pair-live-badge[data-pair]').forEach(el => {
      const p    = livePricesData[el.dataset.pair];
      const pair = el.dataset.pair;
      if (p) el.textContent = p.toFixed(pair === 'BTC/USD' || pair === 'NAS100' ? 2 : 5);
    });
  } catch (e) {
    console.warn('[fetchLivePrices]', e);
  }
}

function updateApproachingBadges() {
  document.querySelectorAll('.sig-card[data-entry-price][data-pair]').forEach(card => {
    const pair  = card.dataset.pair;
    const entry = parseFloat(card.dataset.entryPrice);
    const live  = livePricesData[pair];
    const dot   = card.querySelector('.approaching-dot');
    if (!dot) return;
    if (live && entry) {
      const threshold = APPROACHING_THRESHOLD[pair] || 0.001;
      const close     = Math.abs(live - entry) <= threshold;
      dot.classList.toggle('approaching-active', close);
      dot.title = close ? 'Price approaching entry!' : `Live: ${live}`;
    }
  });
}

function renderBiasStrip(signals) {
  const strip = document.getElementById('bias-strip');
  const inner = document.getElementById('bias-strip-inner');
  if (!strip || !inner) return;
  if (!signals.length) { strip.style.display = 'none'; return; }

  const byPair = {};
  signals.forEach(s => {
    if (!byPair[s.pair] || (s.confluence_score || 0) > (byPair[s.pair].confluence_score || 0))
      byPair[s.pair] = s;
  });

  const pairs = ['EUR/USD','GBP/USD','XAU/USD','GBP/JPY','USD/JPY','AUD/USD','AUD/CAD','NAS100','BTC/USD'];
  const pills = pairs.map(pair => {
    const sig = byPair[pair];
    if (!sig) return '';
    const bias  = sig.htf_bias || 'NEUTRAL';
    const arrow = bias === 'Bullish' ? '↑' : bias === 'Bearish' ? '↓' : '–';
    const cls   = bias === 'Bullish' ? 'bias-bull' : bias === 'Bearish' ? 'bias-bear' : 'bias-neutral';
    const lp    = livePricesData[pair];
    const priceStr = lp ? lp.toFixed(pair === 'BTC/USD' || pair === 'NAS100' ? 0 : 4) : '';
    return `<div class="bias-pill ${cls}">
      <span class="bias-pair">${pair}</span>
      <span class="bias-arrow">${arrow}</span>
      ${priceStr ? `<span class="pair-live-badge muted text-sm" data-pair="${pair}">${priceStr}</span>` : ''}
    </div>`;
  }).filter(Boolean).join('');

  inner.innerHTML = pills || '<span class="muted text-sm">No bias data yet</span>';
  strip.style.display = 'block';
}

function getSessionTimeRemaining(session) {
  const end = SESSION_END_SGT[session];
  if (!end) return null;
  const now   = nowSGT();
  const endMs = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), end.h, end.m, 0);
  const diff  = endMs - now.getTime();
  if (diff <= 0) return null;
  const totalMin = Math.floor(diff / 60000);
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  return h > 0 ? `${h}h ${m}m left` : `${m}m left`;
}

function buildSignalCard(sig, rank) {
  const pv       = PIP_VALUES[sig.pair] || { pip: 0.0001, val: 10 };
  const dirEmoji = sig.direction === 'Long' ? '🟢' : '🔴';
  const dirCls   = sig.direction === 'Long' ? 'long' : 'short';

  const slPips = (sig.entry_price && sig.sl_price)
    ? Math.round(Math.abs(sig.entry_price - sig.sl_price) / pv.pip * 10) / 10 : null;
  const rr = (sig.tp1_price && sig.entry_price && sig.sl_price && slPips)
    ? (Math.abs(sig.tp1_price - sig.entry_price) / Math.abs(sig.sl_price - sig.entry_price)).toFixed(1) : '—';

  const elapsed  = sig.sessions_elapsed || 0;
  const ageCls   = elapsed === 0 ? 'age-fresh' : elapsed === 1 ? 'age-1' : 'age-2';
  const ageLabel = elapsed === 0 ? 'Fresh' : elapsed === 1 ? '1 session ago' : '2 sessions ago';

  const timeLeft = getSessionTimeRemaining(sig.session);
  const cd = (typeof sig.confluences_detail === 'object' && sig.confluences_detail) ? sig.confluences_detail : {};
  const hasNewsRisk   = cd.c7_news === 0;
  const newsFlagHtml  = hasNewsRisk ? `<span class="news-flag" title="News risk — check ForexFactory">🔴 News</span>` : '';
  const confDots = ['c1_dol','c2_smt','c3_choch','c4_fvg','c5_avp','c6_killzone','c7_news']
    .map((k, i) => `<span class="conf-dot ${cd[k] ? 'hit' : 'miss'}" title="C${i+1}"></span>`).join('');

  const livePrice = livePricesData[sig.pair];
  const livePriceStr = livePrice
    ? `(${livePrice.toFixed(sig.pair === 'BTC/USD' || sig.pair === 'NAS100' ? 2 : 4)})`
    : '';

  return `<div class="sig-card ${ageCls}"
      data-sig-id="${sig.id}"
      data-pair="${sig.pair}"
      data-entry-price="${sig.entry_price || ''}"
      data-sl-pips="${slPips || 0}">
    <div class="sig-card-header">
      <span class="sig-rank muted text-sm">#${rank}</span>
      <span class="sig-pair">${sig.pair}</span>
      ${livePriceStr ? `<span class="sig-live-price muted text-sm">${livePriceStr}</span>` : ''}
      <span class="sig-dir ${dirCls}">${dirEmoji} ${sig.direction}</span>
      <span class="sig-score-badge score-${sig.confluence_score >= 3 ? 'high' : 'mid'}">Core ${sig.confluence_score}/5</span>
      ${newsFlagHtml}
      <span class="approaching-dot" title="Approaching check"></span>
      <span class="sig-age-label muted text-sm" style="margin-left:4px">${ageLabel}</span>
      <div class="conf-dots" style="margin-left:auto">${confDots}</div>
    </div>
    <div class="sig-card-body">
      <div class="sig-levels">
        <div class="sig-level-item"><span class="slabel">Entry</span><strong>${fmt(sig.entry_price, 4)}</strong></div>
        <div class="sig-level-item">
          <span class="slabel">SL</span><strong class="red">${fmt(sig.sl_price, 4)}</strong>
          ${slPips ? `<span class="muted text-sm">(${slPips}p)</span>` : ''}
        </div>
        <div class="sig-level-item"><span class="slabel">TP1</span><strong class="green">${fmt(sig.tp1_price, 4)}</strong></div>
        <div class="sig-level-item"><span class="slabel">TP2</span><strong class="green">${fmt(sig.tp2_price, 4)}</strong></div>
        <div class="sig-level-item"><span class="slabel">RR</span><strong>${rr}:1</strong></div>
        <div class="sig-level-item"><span class="slabel">Lot</span><strong id="slotsize-${sig.id}">—</strong></div>
      </div>
      <div class="sig-card-meta">
        <span class="muted text-sm">${sig.session || '—'} · ${sig.amd_phase || '—'} · ${sig.htf_bias || '—'}</span>
        ${timeLeft ? `<span class="sig-time-left ${elapsed >= 1 ? 'orange' : 'green'}">${timeLeft}</span>` : ''}
      </div>
      ${sig.ai_reasoning && !sig.ai_reasoning.includes('429')
        ? `<div class="sig-reasoning">"${sig.ai_reasoning}"</div>` : ''}
    </div>
    <div class="sig-card-footer">
      <label class="sig-confirm-label">
        <input type="checkbox" class="sig-confirm-cb" data-sig-id="${sig.id}" data-pair="${sig.pair}" data-sl-pips="${slPips || 0}"/>
        Confirm
      </label>
      <button class="btn btn-ghost btn-sm" onclick="focusOnSignal(${sig.id})">⚡ Take This</button>
      <button class="btn btn-ghost btn-sm" onclick="updateSignalStatus(${sig.id},'skipped')">❌ Skip</button>
      <button class="btn btn-ghost btn-sm" onclick="showSignalDetail(${sig.id})">👁 Details</button>
    </div>
  </div>`;
}

/* ─── Pair Filter (slide-out chips) ────────────────────────────── */
function renderPairFilter(pendingAll) {
  const inner = document.getElementById('pair-filter-inner');
  if (!inner) return;

  const counts = {};
  const biasByPair = {};
  pendingAll.forEach(s => {
    counts[s.pair] = (counts[s.pair] || 0) + 1;
    if (!biasByPair[s.pair] || (s.confluence_score || 0) > (biasByPair[s.pair].score || 0))
      biasByPair[s.pair] = { bias: s.htf_bias || 'NEUTRAL', score: s.confluence_score || 0 };
  });

  const order = ['EUR/USD','GBP/USD','XAU/USD','GBP/JPY','USD/JPY','AUD/USD','AUD/CAD','NAS100','BTC/USD'];
  const pairs = order.filter(p => counts[p])
    .concat(Object.keys(counts).filter(p => !order.includes(p)));

  // If the filtered pair no longer has signals, fall back to All
  if (_pairFilter !== 'ALL' && !counts[_pairFilter]) {
    _pairFilter = 'ALL';
    localStorage.setItem('skull-pair-filter', 'ALL');
  }

  const chips = [`<div class="pair-chip chip-neutral ${_pairFilter === 'ALL' ? 'active' : ''}"
      style="animation-delay:0s" onclick="setPairFilter('ALL')">
      <span class="chip-name">All</span><span class="chip-count">${pendingAll.length}</span>
    </div>`];

  pairs.forEach((pair, i) => {
    const bias  = (biasByPair[pair] || {}).bias || 'NEUTRAL';
    const cls   = bias === 'Bullish' ? 'chip-bull' : bias === 'Bearish' ? 'chip-bear' : 'chip-neutral';
    const arrow = bias === 'Bullish' ? '↑' : bias === 'Bearish' ? '↓' : '–';
    const lp    = livePricesData[pair];
    const price = lp ? lp.toFixed(pair === 'BTC/USD' || pair === 'NAS100' ? 0 : 4) : '';
    chips.push(`<div class="pair-chip ${cls} ${_pairFilter === pair ? 'active' : ''}"
      style="animation-delay:${(i + 1) * 0.04}s" onclick="setPairFilter('${pair}')">
      <span class="chip-name">${pair}</span>
      <span class="chip-arrow">${arrow}</span>
      ${price ? `<span class="chip-price">${price}</span>` : ''}
      <span class="chip-count">${counts[pair]}</span>
    </div>`);
  });

  inner.innerHTML = chips.join('');

  const btn = document.getElementById('btn-pair-filter');
  if (btn) btn.textContent = _pairFilter === 'ALL' ? '🎯 Pairs ▾' : `🎯 ${_pairFilter} ▾`;
}

window.setPairFilter = function(pair) {
  _pairFilter = pair;
  localStorage.setItem('skull-pair-filter', pair);
  renderSignalCards(signalsData);
};

function renderSignalCards(signals) {
  const section    = document.getElementById('pair-cards-section');
  const highGrid   = document.getElementById('high-confidence-grid');
  const lowGrid    = document.getElementById('lower-confidence-grid');
  const lowerRow   = document.getElementById('lower-conf-toggle-row');
  const countEl    = document.getElementById('pair-cards-count');
  const quietPill  = document.getElementById('quiet-mode-pill');
  const quietCount = document.getElementById('quiet-count');
  if (!section || !highGrid) return;

  // Force grid layout — overrides any inline style or CSS specificity issues
  highGrid.style.cssText = 'display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px;width:100%';
  if (lowGrid) lowGrid.style.cssText = 'display:none;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px;width:100%;margin-top:10px;opacity:0.7';

  const pendingAll = (signals || []).filter(s => s.status === 'pending' && s.confluence_score >= 2);
  renderPairFilter(pendingAll);
  const pending = _pairFilter === 'ALL' ? pendingAll : pendingAll.filter(s => s.pair === _pairFilter);

  if (_quietMode) {
    section.style.display = 'none';
    if (quietPill) { quietPill.style.display = 'flex'; }
    if (quietCount) quietCount.textContent = pending.length;
    renderBiasStrip(signals);
    return;
  }

  if (quietPill) quietPill.style.display = 'none';

  if (!pendingAll.length) { section.style.display = 'none'; return; }

  if (!pending.length) {
    // Filter active but no setups for that pair — keep section visible so the filter can be changed
    section.style.display = 'block';
    highGrid.innerHTML = `<div class="empty-state" style="padding:16px">No pending setups for ${_pairFilter} — pick another pair or All.</div>`;
    if (lowGrid)  { lowGrid.innerHTML = ''; lowGrid.style.display = 'none'; }
    if (lowerRow) lowerRow.style.display = 'none';
    if (countEl)  countEl.textContent = `0 setups · ${_pairFilter}`;
    _signalCardKey = _pairFilter + '::empty';
    renderBiasStrip(signals);
    return;
  }

  const sorted = [...pending].sort((a, b) => {
    if (b.confluence_score !== a.confluence_score)
      return (b.confluence_score || 0) - (a.confluence_score || 0);
    const rrA = (a.tp1_price && a.entry_price && a.sl_price)
      ? Math.abs(a.tp1_price - a.entry_price) / Math.abs(a.sl_price - a.entry_price) : 0;
    const rrB = (b.tp1_price && b.entry_price && b.sl_price)
      ? Math.abs(b.tp1_price - b.entry_price) / Math.abs(b.sl_price - b.entry_price) : 0;
    return rrB - rrA;
  });

  const newKey = _pairFilter + '::' + sorted.map(s => `${s.id}|${s.confluence_score}|${s.sessions_elapsed}`).join(',');
  if (newKey === _signalCardKey && highGrid.children.length > 0) {
    updateApproachingBadges();
    renderBiasStrip(signals);
    return;
  }
  _signalCardKey = newKey;
  const savedScroll = window.scrollY;

  const highConf = sorted.filter(s => s.confluence_score >= 3);
  const lowConf  = sorted.filter(s => s.confluence_score < 3);

  section.style.display = 'block';

  if (_focusMode && _focusSigId) {
    const focusSig = sorted.find(s => s.id === _focusSigId) || sorted[0];
    highGrid.innerHTML = buildSignalCard(focusSig, 1);
    if (lowGrid)  lowGrid.innerHTML = '';
    if (lowerRow) lowerRow.style.display = 'none';
    if (lowGrid)  lowGrid.style.display = 'none';
    if (countEl)  countEl.textContent = 'Focus mode';
  } else {
    if (highConf.length) {
      highGrid.innerHTML = highConf.map((s, i) => buildSignalCard(s, i + 1)).join('');
    } else {
      highGrid.innerHTML = `<div class="empty-state" style="padding:16px">No core ≥3 setups yet — best available is ${sorted[0]?.confluence_score || 0}/5 (confirm AVP/OTE on chart to upgrade)</div>`;
    }
    if (lowConf.length) {
      if (lowGrid)  lowGrid.innerHTML = lowConf.map((s, i) => buildSignalCard(s, highConf.length + i + 1)).join('');
      if (lowerRow) lowerRow.style.display = 'block';
    } else {
      if (lowerRow) lowerRow.style.display = 'none';
      if (lowGrid)  lowGrid.style.display  = 'none';
    }
    if (countEl) countEl.textContent = `${highConf.length} high · ${lowConf.length} low confidence${_pairFilter !== 'ALL' ? ` · ${_pairFilter} only` : ''}`;
  }

  section.querySelectorAll('.sig-confirm-cb').forEach(cb => {
    cb.addEventListener('change', recalcAllLots);
  });

  updateApproachingBadges();
  renderBiasStrip(signals);
  recalcAllLots();
  requestAnimationFrame(() => window.scrollTo({ top: savedScroll, behavior: 'instant' }));
}

function recalcAllLots() {
  const balance    = parseFloat(document.getElementById('upcoming-balance')?.value) || 10000;
  const riskPct    = parseFloat(document.getElementById('upcoming-risk-pct')?.value) || 1;
  const riskDollar = balance * (riskPct / 100);
  const checked    = [...document.querySelectorAll('.sig-confirm-cb:checked')];
  const count      = checked.length;
  const perTrade   = count > 0 ? riskDollar / count : riskDollar;
  const summaryEl  = document.getElementById('signal-section-summary');

  document.querySelectorAll('.sig-confirm-cb').forEach(cb => {
    const sigId  = cb.dataset.sigId;
    const pair   = cb.dataset.pair;
    const slPips = parseFloat(cb.dataset.slPips);
    const pv     = PIP_VALUES[pair] || { val: 10 };
    const lotEl  = document.getElementById(`slotsize-${sigId}`);
    if (!lotEl) return;
    if (!cb.checked) { lotEl.textContent = '—'; return; }
    let lot = '—';
    if (pair === 'XAU/USD') lot = '0.01';
    else if (slPips > 0) lot = Math.max(0.01, Math.floor(perTrade / (slPips * pv.val) * 100) / 100).toFixed(2);
    lotEl.textContent = lot;
  });

  const budgetEl = document.getElementById('upcoming-budget-label');
  if (budgetEl) budgetEl.textContent = `Budget: $${riskDollar.toFixed(0)} | ${riskPct}% of $${balance.toLocaleString()}`;
  if (summaryEl) summaryEl.textContent = count > 0 ? `${count} trade${count > 1 ? 's' : ''} confirmed — $${perTrade.toFixed(2)} each` : '';
}

window.focusOnSignal = function(sigId) {
  _focusMode  = true;
  _focusSigId = sigId;
  const sig   = signalsData.find(s => s.id === sigId);

  ['card-confluence','card-pre-session','card-signals','card-zones','card-macro','card-trial',
   'lower-conf-toggle-row','lower-confidence-grid'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.style.display = 'none';
  });

  const banner = document.getElementById('focus-mode-banner');
  const label  = document.getElementById('focus-mode-label');
  if (banner) banner.style.display = 'flex';
  if (label && sig) label.textContent = `${sig.pair} ${sig.direction} · Core ${sig.confluence_score}/5`;

  renderSignalCards(signalsData);
};

function exitFocusMode() {
  _focusMode  = false;
  _focusSigId = null;

  ['card-confluence','card-pre-session','card-signals','card-zones','card-macro','card-trial'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.style.display = '';
  });

  const banner = document.getElementById('focus-mode-banner');
  if (banner) banner.style.display = 'none';

  renderSignalCards(signalsData);
}

/* ─── Auto-populate Confluence Checklist ──────────────────────── */
function autoPopulateConfluence(signals) {
  try {
    const session = typeof getActiveSession === 'function' ? getActiveSession() : null;

    // Best pending signal: score ≥2, prefer current session, else any active
    const candidates = (signals || [])
      .filter(s => s.status === 'pending' && (s.confluence_score || 0) >= 2)
      .sort((a, b) => {
        // Prefer current-session signals first
        const aInSession = !session || session === 'Outside' || a.session === session;
        const bInSession = !session || session === 'Outside' || b.session === session;
        if (aInSession !== bInSession) return bInSession - aInSession;
        return (b.confluence_score || 0) - (a.confluence_score || 0);
      });

    const best = candidates[0];
    if (!best) return;

    // Map confluences_detail keys → checkbox IDs
    const cd = (typeof best.confluences_detail === 'object' && best.confluences_detail)
      ? best.confluences_detail : {};

    const map = [
      { id: 'c1', value: cd.c1_dol      },
      { id: 'c2', value: cd.c2_smt      },
      { id: 'c3', value: cd.c3_choch    },
      { id: 'c4', value: cd.c4_fvg      },
      { id: 'c5', value: cd.c5_avp      },
      { id: 'c6', value: cd.c6_killzone },
      { id: 'c7', value: cd.c7_news     },
    ];

    map.forEach(({ id, value }) => {
      const cb = document.getElementById(id);
      if (cb) cb.checked = !!value;
    });

    // Auto-tick pre-session items that can be inferred
    const newsEl = document.getElementById('pre-news-clear');
    if (newsEl && cd.c7_news != null) newsEl.checked = !!cd.c7_news;

    const biasEl = document.getElementById('pre-bias-confirmed');
    if (biasEl && best.htf_bias) biasEl.checked = best.htf_bias !== 'NEUTRAL' && best.htf_bias !== '';

    // Show the auto-label
    const label = document.getElementById('confluence-auto-label');
    if (label) {
      label.textContent =
        `Auto-filled from: ${best.pair} ${best.direction} (core ${best.confluence_score}/5)` +
        (best.sessions_elapsed ? ` · ${best.sessions_elapsed} session(s) ago` : '');
      label.style.display = 'block';
    }

    // Trigger score recalculation
    document.querySelectorAll('#confluence-list input[type="checkbox"]')
      .forEach(cb => cb.dispatchEvent(new Event('change')));
  } catch (e) {
    console.warn('[autoPopulateConfluence]', e);
  }
}

/* ─── Live Signals ─────────────────────────────────────────────── */
let signalsData = [];

async function loadSignals() {
  try {
    const res  = await API.get('/api/signals');
    signalsData = res.signals || [];
    renderSignals(signalsData);
    renderSignalCards(signalsData);
    autoPopulateConfluence(signalsData);

    if (signalsData.some(s => s.confluence_score >= 2 && s.status === 'pending')) {
      window.dispatchEvent(new CustomEvent('newSignal', { detail: { signals: signalsData } }));
    }
  } catch (e) {
    document.getElementById('signals-list').innerHTML =
      '<div class="empty-state">Could not load signals.</div>';
  }
}

window.addEventListener('newSignal', () => {
  // Re-evaluate border state in case a new signal arrived
  _confNotificationCleared = false;
  updateConfluenceBorderState();
});

function renderSignals(signals) {
  const container = document.getElementById('signals-list');
  if (!signals.length) {
    container.innerHTML = '<div class="empty-state">No signals yet — run analysis to generate setups.</div>';
    return;
  }

  const now = Date.now();
  container.innerHTML = signals.map(sig => {
    const isNew    = sig.generated_at && (now - new Date(sig.generated_at).getTime()) < 15 * 60 * 1000;
    const isAI     = !!(sig.ai_reasoning);
    const dirClass = sig.direction === 'Long' ? 'long' : 'short';
    const dirEmoji = sig.direction === 'Long' ? '🟢' : '🔴';

    return `<div class="signal-card ${isAI ? 'ai-generated' : ''}" data-id="${sig.id}">
      ${isNew ? '<div class="pulse-dot"></div>' : ''}
      <div class="signal-header">
        <span class="signal-pair">${sig.pair || '—'}</span>
        <span class="signal-dir ${dirClass}">${dirEmoji} ${sig.direction || '—'}</span>
        <span class="muted text-sm">${sig.session || ''} ${sig.amd_phase || ''}</span>
        <span class="signal-score muted">${sig.confluence_score || 0}/5</span>
      </div>
      <div class="signal-prices">
        <div class="signal-price-item"><span class="label">Entry</span><span class="val">${fmt(sig.entry_price)}</span></div>
        <div class="signal-price-item"><span class="label">SL</span><span class="val red">${fmt(sig.sl_price)}</span></div>
        <div class="signal-price-item"><span class="label">TP1</span><span class="val green">${fmt(sig.tp1_price)}</span></div>
        <div class="signal-price-item"><span class="label">TP2</span><span class="val green">${fmt(sig.tp2_price)}</span></div>
        <div class="signal-price-item"><span class="label">Lot</span><span class="val">${sig.lot_size || '—'}</span></div>
      </div>
      ${sig.ai_reasoning ? `<div class="signal-reasoning">"${sig.ai_reasoning}"</div>` : ''}
      <div class="signal-actions">
        <button class="btn btn-ghost btn-sm" onclick="updateSignalStatus(${sig.id},'taken')">✅ Taken</button>
        <button class="btn btn-ghost btn-sm" onclick="updateSignalStatus(${sig.id},'skipped')">❌ Skipped</button>
        <button class="btn btn-ghost btn-sm" onclick="showSignalDetail(${sig.id})">👁 Details</button>
        <span class="muted text-sm" style="margin-left:auto">
          ${sig.status === 'taken'   ? '<span class="green">Taken</span>'   :
            sig.status === 'skipped' ? '<span class="red">Skipped</span>'  : ''}
        </span>
      </div>
    </div>`;
  }).join('');
}

window.updateSignalStatus = async function(id, status) {
  try {
    await API.post(`/api/signals/${id}/status`, { status });
    toast(`Signal marked as ${status}`, 'success');
    loadSignals();
  } catch (e) {
    toast('Failed to update signal', 'error');
  }
};

window.showSignalDetail = function(id) {
  const sig = signalsData.find(s => s.id === id);
  if (!sig) return;

  document.getElementById('signal-detail-title').textContent = `${sig.pair} — ${sig.direction} Signal`;

  const confluences = sig.confluences_detail || {};
  const confList = Object.entries(confluences)
    .filter(([, v]) => v)
    .map(([k]) => k.toUpperCase())
    .join(', ') || 'None';

  document.getElementById('signal-detail-body').innerHTML = `
    <div class="signal-detail-grid">
      <div class="signal-detail-item"><div class="dlabel">Pair</div><div class="dval">${sig.pair}</div></div>
      <div class="signal-detail-item"><div class="dlabel">Direction</div>
        <div class="dval ${sig.direction === 'Long' ? 'green' : 'red'}">${sig.direction}</div></div>
      <div class="signal-detail-item"><div class="dlabel">Session</div><div class="dval">${sig.session || '—'}</div></div>
      <div class="signal-detail-item"><div class="dlabel">AMD</div><div class="dval">${sig.amd_phase || '—'}</div></div>
      <div class="signal-detail-item"><div class="dlabel">HTF Bias</div><div class="dval">${sig.htf_bias || '—'}</div></div>
      <div class="signal-detail-item"><div class="dlabel">Score</div><div class="dval">Core ${sig.confluence_score}/5</div></div>
      <div class="signal-detail-item"><div class="dlabel">Entry</div><div class="dval">${fmt(sig.entry_price)}</div></div>
      <div class="signal-detail-item"><div class="dlabel">SL</div><div class="dval red">${fmt(sig.sl_price)}</div></div>
      <div class="signal-detail-item"><div class="dlabel">TP1</div><div class="dval green">${fmt(sig.tp1_price)}</div></div>
      <div class="signal-detail-item"><div class="dlabel">TP2</div><div class="dval green">${fmt(sig.tp2_price)}</div></div>
    </div>
    <div style="margin-bottom:14px"><div class="dlabel" style="margin-bottom:6px">CONFLUENCES HIT</div>
      <div style="font-size:12px">${confList}</div></div>
    ${sig.ai_reasoning ? `<div>
      <div class="dlabel" style="margin-bottom:6px">AI REASONING</div>
      <div style="font-size:13px;color:var(--purple);line-height:1.7">"${sig.ai_reasoning}"</div>
    </div>` : ''}
    ${(sig.fvg_zones || []).length ? `<div style="margin-top:14px">
      <div class="dlabel" style="margin-bottom:6px">FVG ZONES (${sig.fvg_zones.length})</div>
      ${sig.fvg_zones.slice(0,5).map(z => `
        <div class="zone-item ${z.type && z.type.toLowerCase().includes('bull') ? 'bullish' : 'bearish'}">
          <span class="zone-type">${z.type}</span>
          <span class="zone-range">${fmt(z.bottom)} – ${fmt(z.top)}</span>
          <span class="zone-tf">${z.timeframe || '—'}</span>
          <span class="zone-dist">${z.distance_pct != null ? z.distance_pct + '% away' : ''}</span>
          <span class="zone-age">${z.age_candles != null ? z.age_candles + 'c ago' : ''}</span>
        </div>`).join('')}
    </div>` : ''}
  `;

  document.getElementById('signal-detail-modal').style.display = 'block';
};

document.getElementById('signal-detail-close').addEventListener('click', () => {
  document.getElementById('signal-detail-modal').style.display = 'none';
});
document.getElementById('signal-detail-backdrop').addEventListener('click', () => {
  document.getElementById('signal-detail-modal').style.display = 'none';
});

/* ─── Untapped Zones ───────────────────────────────────────────── */
async function loadUntappedZones() {
  try {
    const res = await API.get('/api/signals');
    const signals = res.signals || [];
    const zonesEl = document.getElementById('zones-list');
    document.getElementById('zones-updated').textContent =
      signals.length ? `Updated: ${new Date(signals[0].generated_at).toLocaleTimeString()}` : '—';

    const byPair = {};
    signals.forEach(sig => {
      if (!byPair[sig.pair]) byPair[sig.pair] = { fvgs: [], obs: [] };
      if (Array.isArray(sig.fvg_zones)) byPair[sig.pair].fvgs.push(...sig.fvg_zones);
      if (Array.isArray(sig.ob_zones))  byPair[sig.pair].obs.push(...sig.ob_zones);
    });

    if (!Object.keys(byPair).length) {
      zonesEl.innerHTML = '<div class="empty-state">Run analysis to detect FVG & OB zones.</div>';
      return;
    }

    zonesEl.innerHTML = Object.entries(byPair).map(([pair, data]) => {
      const allZones = [
        ...data.fvgs.map(z => ({ ...z, category: 'FVG' })),
        ...data.obs.map(z => ({ ...z, category: 'OB' })),
      ].slice(0, 15);
      if (!allZones.length) return '';
      return `<div class="zones-pair-group">
        <div class="zones-pair-label">${pair}</div>
        ${allZones.map(z => `
          <div class="zone-item ${z.type && z.type.toLowerCase().includes('bull') ? 'bullish' : 'bearish'}">
            <span class="zone-type">${z.type || z.category}</span>
            <span class="zone-range">${fmt(z.bottom)} \u2013 ${fmt(z.top)}</span>
            <span class="zone-tf">${z.timeframe || '\u2014'}</span>
            <span class="zone-dist">${z.distance_pct != null ? z.distance_pct + '% away' : ''}</span>
            <span class="zone-age">${z.age_candles != null ? z.age_candles + 'c' : ''}</span>
          </div>`).join('')}
      </div>`;
    }).join('');
  } catch (e) {
    document.getElementById('zones-list').innerHTML = '<div class="empty-state">Could not load zones.</div>';
  }
}

/* ─── Macro Context ────────────────────────────────────────────── */
async function loadMacroContext() {
  const el = document.getElementById('macro-list');
  try {
    const pairs = ['EUR/USD','GBP/USD','XAU/USD','GBP/JPY','AUD/USD'];
    const results = await Promise.all(pairs.map(p => API.get(`/api/macro/${encodeURIComponent(p)}`)));
    el.innerHTML = results.map((res, i) => {
      const m      = res.macro || {};
      const pair   = pairs[i];
      const base   = m.base  || {};
      const quote  = m.quote || {};
      const diff   = m.rate_differential;
      const stance = base.stance || '\u2014';
      const sc     = stance === 'Hawkish' ? 'stance-hawkish' : stance === 'Dovish' ? 'stance-dovish' : 'stance-neutral';
      const bankShort = (base.central_bank || '')
        .replace('Federal Reserve','Fed').replace('Bank of England','BoE')
        .replace('European Central Bank','ECB').replace('Reserve Bank of Australia','RBA')
        .replace('Bank of Japan','BoJ').replace('Bank of Canada','BoC');
      return `<div class="macro-row">
        <span class="macro-pair-label">${pair}</span>
        <span class="macro-rates muted">${bankShort}: ${base.rate != null ? base.rate + '%' : '\u2014'} | Quote: ${quote.rate != null ? quote.rate + '%' : '\u2014'}</span>
        <span class="macro-diff ${diff != null && diff > 0 ? 'green' : diff != null && diff < 0 ? 'red' : ''}">
          ${diff != null ? (diff > 0 ? '+' : '') + diff + '%' : '\u2014'}
        </span>
        <span class="macro-stance ${sc}">${stance}</span>
      </div>`;
    }).join('');
  } catch (e) {
    el.innerHTML = '<div class="empty-state">Macro data unavailable.</div>';
  }
}

/* ─── Trial Items ──────────────────────────────────────────────── */
const TRIAL_ITEMS = [
  { key: 'CRT',          label: 'CRT' },
  { key: 'OR',           label: 'OR' },
  { key: 'Continuation', label: 'Cont.' },
  { key: 'FRVP',         label: 'FRVP' },
];

async function loadTrialStats() {
  try {
    const res = await API.get('/api/trial-stats');
    renderTrialGrid(res.stats || {});
  } catch (e) {
    document.getElementById('trial-grid').innerHTML = '<div class="empty-state">Unavailable.</div>';
  }
}

function renderTrialGrid(stats) {
  document.getElementById('trial-grid').innerHTML = TRIAL_ITEMS.map(item => {
    const s = stats[item.key] || { wins: 0, losses: 0, skips: 0, win_rate: 0 };
    return `<div class="trial-item-card">
      <div class="trial-item-name">${item.label}</div>
      <div class="trial-counters">
        <span class="green">${s.wins}W</span>
        <span class="red">${s.losses}L</span>
        <span class="muted">${s.skips}S</span>
      </div>
      <div class="trial-win-rate">${s.win_rate}%</div>
      <div class="trial-btns">
        <button class="trial-btn" title="Win"  onclick="logTrial('${item.key}','win')">\u2705</button>
        <button class="trial-btn" title="Loss" onclick="logTrial('${item.key}','loss')">\u274c</button>
        <button class="trial-btn" title="Skip" onclick="logTrial('${item.key}','skip')">\u2014</button>
      </div>
    </div>`;
  }).join('');
}

window.logTrial = async function(itemName, result) {
  try {
    await API.post('/api/trial-stats', { item_name: itemName, result });
    toast(`${itemName}: ${result}`, 'success');
    loadTrialStats();
  } catch (e) {
    toast('Failed to log', 'error');
  }
};

/* ─── Run Analysis button ──────────────────────────────────────── */
document.getElementById('btn-run-analysis').addEventListener('click', async () => {
  const btn = document.getElementById('btn-run-analysis');
  btn.textContent = 'Analyzing...';
  btn.disabled = true;
  try {
    await API.post('/api/run-analysis', {});
    toast('Analysis started \u2014 signals will appear in ~60 seconds', 'success');
    setTimeout(() => { loadSignals(); loadUntappedZones(); }, 60000);
  } catch (e) {
    toast('Analysis failed to start', 'error');
  } finally {
    btn.textContent = 'Run Analysis \u2192';
    btn.disabled = false;
  }
});

document.getElementById('btn-refresh-signals').addEventListener('click', () => {
  loadSignals();
  loadUntappedZones();
});

/* ─── Drag-and-drop widget reordering ──────────────────────────── */
function initDragDrop() {
  const grid = document.getElementById('home-grid');
  if (typeof Sortable !== 'undefined' && grid) {
    Sortable.create(grid, {
      animation: 180,
      ghostClass: 'sortable-ghost',
      onEnd() {
        const order = Array.from(grid.children).map(el => el.id);
        localStorage.setItem('skull-widget-order', JSON.stringify(order));
      },
    });
    const saved = localStorage.getItem('skull-widget-order');
    if (saved) {
      try {
        JSON.parse(saved).forEach(id => {
          const el = document.getElementById(id);
          if (el) grid.appendChild(el);
        });
      } catch(e) {}
    }
  }
}

/* ─── Init ─────────────────────────────────────────────────────── */
document.addEventListener('DOMContentLoaded', () => {
  updateAMDDisplay();
  setInterval(upda