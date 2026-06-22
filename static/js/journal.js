/* journal.js — SkullTrade Tab 2: Trade Journal + sub-tab switching */

let allTrades = [];
let filteredTrades = [];

/* ─── Sub-tab switching ────────────────────────────────────────── */
document.querySelectorAll('.journal-subtab').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.journal-subtab').forEach(b => b.classList.remove('active'));
    document.querySelectorAll('.journal-subtab-content').forEach(c => c.classList.remove('active'));
    btn.classList.add('active');
    const target = document.getElementById(`subtab-${btn.dataset.subtab}`);
    if (target) target.classList.add('active');

    // Lazy-init backtesting if first visit
    if (btn.dataset.subtab === 'backtesting' && typeof loadBacktestStats === 'function') {
      loadBacktestStats();
    }
  });
});

/* ─── Load + Render ────────────────────────────────────────────── */
async function loadTrades() {
  try {
    const res = await API.get('/api/trades');
    allTrades = res.trades || [];
    applyFilters();
    updateJournalStats(allTrades);
    populatePairFilter();
  } catch (e) {
    document.getElementById('trades-grid').innerHTML =
      '<div class="empty-state">Could not load trades.</div>';
  }
}

function populatePairFilter() {
  const sel     = document.getElementById('filter-pair');
  const pairs   = [...new Set(allTrades.map(t => t.pair).filter(Boolean))].sort();
  const current = sel.value;
  sel.innerHTML = '<option value="">All Pairs</option>' +
    pairs.map(p => `<option value="${p}" ${p === current ? 'selected' : ''}>${p}</option>`).join('');
}

function applyFilters() {
  const search    = document.getElementById('journal-search').value.toLowerCase();
  const pair      = document.getElementById('filter-pair').value;
  const session   = document.getElementById('filter-session').value;
  const direction = document.getElementById('filter-direction').value;
  const result    = document.getElementById('filter-result').value;
  const dateFrom  = document.getElementById('filter-date-from').value;
  const dateTo    = document.getElementById('filter-date-to').value;

  filteredTrades = allTrades.filter(t => {
    if (pair      && t.pair      !== pair)      return false;
    if (session   && t.session   !== session)   return false;
    if (direction && t.direction !== direction) return false;
    if (result    && !((t.result || '').toLowerCase().includes(result.toLowerCase()))) return false;
    if (dateFrom  && t.trade_date < dateFrom)   return false;
    if (dateTo    && t.trade_date > dateTo)      return false;
    if (search) {
      const haystack = [t.pair, t.session, t.direction, t.result,
                        t.ai_comment, t.trader_comment, t.amd_phase].join(' ').toLowerCase();
      if (!haystack.includes(search)) return false;
    }
    return true;
  });

  renderTradeCards(filteredTrades);
}

function updateJournalStats(trades) {
  const taken  = trades.filter(t => t.status === 'taken');
  const wins   = taken.filter(t => t.r_achieved > 0);
  const losses = taken.filter(t => t.r_achieved != null && t.r_achieved <= 0);
  const wr     = taken.length ? Math.round(wins.length / taken.length * 100) : 0;
  const rVals  = taken.map(t => t.r_achieved).filter(r => r != null);
  const avgR   = rVals.length ? (rVals.reduce((a, b) => a + b, 0) / rVals.length).toFixed(2) : 0;

  const pairMap = {};
  taken.forEach(t => {
    if (!t.pair) return;
    if (!pairMap[t.pair]) pairMap[t.pair] = { w: 0, t: 0 };
    pairMap[t.pair].t++;
    if (t.r_achieved > 0) pairMap[t.pair].w++;
  });
  const bestPair = Object.entries(pairMap)
    .map(([p, v]) => ({ p, wr: v.t ? v.w / v.t : 0 }))
    .sort((a, b) => b.wr - a.wr)[0];

  document.getElementById('jstat-total').textContent    = taken.length;
  document.getElementById('jstat-wins').textContent     = wins.length;
  document.getElementById('jstat-losses').textContent   = losses.length;
  document.getElementById('jstat-wr').textContent       = `${wr}%`;
  document.getElementById('jstat-avgr').textContent     = `${avgR > 0 ? '+' : ''}${avgR}R`;
  document.getElementById('jstat-best-pair').textContent = bestPair ? bestPair.p : '—';
}

/* ─── Polaroid Card Rendering ──────────────────────────────────── */
function renderTradeCards(trades) {
  const grid = document.getElementById('trades-grid');
  if (!trades.length) {
    grid.innerHTML = '<div class="empty-state" style="grid-column:1/-1">No trades match your filters.</div>';
    return;
  }
  grid.innerHTML = trades.map(t => buildPolaroidCard(t)).join('');

  // Screenshot click handlers
  grid.querySelectorAll('.polaroid-no-screenshot').forEach(el => {
    el.addEventListener('click', e => {
      e.stopPropagation();
      triggerScreenshotUpload(el.dataset.id);
    });
  });

  // HIT checkbox handlers
  grid.querySelectorAll('.polaroid-hit-cb').forEach(cb => {
    cb.addEventListener('change', async e => {
      e.stopPropagation();
      const id = cb.dataset.id;
      if (cb.checked) {
        try {
          await API.put(`/api/trades/${id}`, { result: 'Win TP1', r_achieved: 1, status: 'taken' });
          toast('Marked as Win TP1', 'success');
          loadTrades();
        } catch (_) { toast('Update failed', 'error'); }
      }
    });
  });

  // Delete button handlers
  grid.querySelectorAll('.polaroid-delete').forEach(btn => {
    btn.addEventListener('click', e => {
      e.stopPropagation();
      deleteTrade(btn.dataset.id);
    });
  });

  // Click card to open detail modal
  grid.querySelectorAll('.polaroid-card').forEach(card => {
    card.addEventListener('click', () => openTradeDetail(parseInt(card.dataset.id)));
  });
}

function buildPolaroidCard(t) {
  const r = t.r_achieved;
  let resultClass = '';
  if (t.status === 'taken') {
    if (r > 0)       resultClass = 'result-win';
    else if (r < 0)  resultClass = 'result-loss';
    else if (r === 0) resultClass = 'result-be';
  }

  const dirEmoji = t.direction === 'Long' ? '🟢' : '🔴';
  const hitChecked = t.result && t.result.toLowerCase().includes('win') ? 'checked' : '';

  const screenshotArea = t.screenshot_path
    ? `<img src="${t.screenshot_path}" alt="Screenshot" loading="lazy" />`
    : `<div class="polaroid-no-screenshot" data-id="${t.id}">
         <span style="font-size:28px">📷</span>
         <span>Tap to add screenshot</span>
       </div>`;

  return `<div class="polaroid-card ${resultClass}" data-id="${t.id}">
    ${t.status === 'taken' ? '<div class="polaroid-taken-badge">✓</div>' : ''}
    <div class="polaroid-screenshot-area">
      ${screenshotArea}
      <div class="polaroid-pair-overlay">${t.pair || '—'} ${dirEmoji} ${t.direction || '—'}</div>
    </div>
    <div class="polaroid-info">
      <div class="polaroid-prices">
        Entry: <strong>${fmt(t.entry_price, 4)}</strong> &nbsp;
        TP: <strong class="green">${fmt(t.tp1_price, 4)}</strong> &nbsp;
        SL: <strong class="red">${fmt(t.sl_price, 4)}</strong>
      </div>
      <div class="polaroid-meta">
        <span class="polaroid-score-badge">${t.confluence_score != null ? 'Conf ' + t.confluence_score : '—'}</span>
        <span class="muted text-sm">${t.session || '—'}</span>
        <span class="muted text-sm">${t.amd_phase || '—'}</span>
        ${t.trade_date ? `<span class="muted text-sm">${t.trade_date}</span>` : ''}
      </div>
    </div>
    <div class="polaroid-footer">
      <label class="polaroid-hit-label" onclick="event.stopPropagation()">
        <input type="checkbox" class="polaroid-hit-cb" data-id="${t.id}" ${hitChecked} />
        HIT ✓
      </label>
      <button class="btn btn-danger btn-sm polaroid-delete" data-id="${t.id}" onclick="event.stopPropagation()">🗑</button>
    </div>
  </div>`;
}

/* ─── Trade Detail Modal ───────────────────────────────────────── */
function openTradeDetail(id) {
  const t = allTrades.find(x => x.id === id);
  if (!t) return;

  const dirEmoji = t.direction === 'Long' ? '🟢' : '🔴';
  const rStr     = t.r_achieved != null ? `${t.r_achieved > 0 ? '+' : ''}${t.r_achieved}R` : '—';
  const rClass   = t.r_achieved > 0 ? 'green' : t.r_achieved < 0 ? 'red' : '';

  const confKeys = [
    ['c1_dol','C1 DOL'],['c2_smt','C2 SMT'],['c3_choch','C3 CHOCH'],['c4_fvg','C4 FVG'],
    ['c5_avp','C5 AVP'],['c6_killzone','C6 KZ'],['c7_news','C7 News'],
  ];
  const confGrid = confKeys.map(([k, label]) =>
    `<div class="td-conf-item ${t[k] ? 'hit' : 'miss'}">${label} ${t[k] ? '✓' : '✗'}</div>`
  ).join('');

  const tags = Array.isArray(t.mistake_tags) ? t.mistake_tags : [];

  document.getElementById('trade-detail-title').textContent =
    `${t.pair || '—'} ${dirEmoji} — ${t.trade_date || '—'}`;

  document.getElementById('trade-detail-body').innerHTML = `
    <div style="padding:24px;display:flex;flex-direction:column;gap:18px">

      <div class="signal-detail-grid">
        <div class="signal-detail-item"><div class="dlabel">Pair</div><div class="dval">${t.pair || '—'}</div></div>
        <div class="signal-detail-item"><div class="dlabel">Direction</div>
          <div class="dval ${t.direction === 'Long' ? 'green' : 'red'}">${t.direction || '—'} ${dirEmoji}</div></div>
        <div class="signal-detail-item"><div class="dlabel">Session</div><div class="dval">${t.session || '—'}</div></div>
        <div class="signal-detail-item"><div class="dlabel">AMD</div><div class="dval">${t.amd_phase || '—'}</div></div>
        <div class="signal-detail-item"><div class="dlabel">Entry</div><div class="dval">${fmt(t.entry_price)}</div></div>
        <div class="signal-detail-item"><div class="dlabel">SL</div><div class="dval red">${fmt(t.sl_price)}</div></div>
        <div class="signal-detail-item"><div class="dlabel">TP1</div><div class="dval green">${fmt(t.tp1_price)}</div></div>
        <div class="signal-detail-item"><div class="dlabel">TP2</div><div class="dval green">${fmt(t.tp2_price)}</div></div>
        <div class="signal-detail-item"><div class="dlabel">TP3</div><div class="dval green">${fmt(t.tp3_price)}</div></div>
        <div class="signal-detail-item"><div class="dlabel">Lot</div><div class="dval">${t.lot_size || '—'}</div></div>
        <div class="signal-detail-item"><div class="dlabel">Result</div><div class="dval">${t.result || '—'}</div></div>
        <div class="signal-detail-item"><div class="dlabel">R Achieved</div>
          <div class="dval ${rClass}">${rStr}</div></div>
        <div class="signal-detail-item"><div class="dlabel">Duration</div>
          <div class="dval">${t.minutes_to_result != null ? t.minutes_to_result + ' min' : '—'}</div></div>
        <div class="signal-detail-item"><div class="dlabel">Efficiency</div>
          <div class="dval">${t.entry_efficiency != null ? t.entry_efficiency + '%' : '—'}</div></div>
      </div>

      <div class="trade-detail-section">
        <div class="dlabel">CONFLUENCES</div>
        <div class="td-conf-grid">${confGrid}</div>
      </div>

      ${t.ai_comment ? `<div class="trade-detail-section">
        <div class="dlabel">AI COMMENT</div>
        <div style="font-size:12px;color:var(--purple);line-height:1.7;font-style:italic">"${t.ai_comment}"</div>
      </div>` : ''}

      ${tags.length ? `<div class="trade-detail-section">
        <div class="dlabel">MISTAKE TAGS</div>
        <div class="trade-mistake-tags">${tags.map(tg => `<span class="mistake-tag">${tg}</span>`).join('')}</div>
      </div>` : ''}

      <div class="trade-detail-section">
        <div class="dlabel">MY NOTES</div>
        <textarea id="td-notes-${t.id}" class="trade-notes-area" rows="4"
          placeholder="Your trade review...">${t.trader_comment || ''}</textarea>
      </div>

      ${t.screenshot_path ? `<div class="trade-detail-section">
        <div class="dlabel">SCREENSHOT</div>
        <img src="${t.screenshot_path}" style="width:100%;border-radius:6px;margin-top:6px" />
      </div>` : ''}

      <div style="display:flex;gap:10px;padding-top:8px;border-top:1px solid var(--border)">
        <button class="btn btn-outline btn-sm" onclick="triggerScreenshotUpload(${t.id})">📷 Change Screenshot</button>
        <button class="btn btn-ghost btn-sm" onclick="saveDetailNotes(${t.id})">💾 Save Notes</button>
      </div>
    </div>
  `;

  document.getElementById('trade-detail-modal').style.display = 'block';
}

window.saveDetailNotes = async function(id) {
  const area = document.getElementById(`td-notes-${id}`);
  if (!area) return;
  try {
    await API.put(`/api/trades/${id}`, { trader_comment: area.value });
    toast('Notes saved', 'success');
  } catch (_) { toast('Save failed', 'error'); }
};

// Modal close
document.getElementById('trade-detail-close').addEventListener('click', () => {
  document.getElementById('trade-detail-modal').style.display = 'none';
});
document.getElementById('trade-detail-backdrop').addEventListener('click', () => {
  document.getElementById('trade-detail-modal').style.display = 'none';
});

/* ─── Delete ───────────────────────────────────────────────────── */
window.deleteTrade = async function(id) {
  if (!confirmAction('Delete this trade? This cannot be undone.')) return;
  try {
    await API.del(`/api/trades/${id}`);
    toast('Trade deleted', 'success');
    loadTrades();
  } catch (e) { toast('Delete failed', 'error'); }
};

/* ─── Screenshot Upload ────────────────────────────────────────── */
function triggerScreenshotUpload(tradeId) {
  const input = document.createElement('input');
  input.type   = 'file';
  input.accept = '.png,.jpg,.jpeg,.webp';
  input.onchange = async () => {
    const file = input.files[0];
    if (!file) return;
    const fd = new FormData();
    fd.append('file', file);
    try {
      const res  = await fetch(`/api/trades/${tradeId}/screenshot`, { method: 'POST', body: fd });
      const data = await res.json();
      if (data.ok) { toast('Screenshot saved', 'success'); loadTrades(); }
      else toast(data.error || 'Upload failed', 'error');
    } catch (e) { toast('Upload error', 'error'); }
  };
  input.click();
}
window.triggerScreenshotUpload = triggerScreenshotUpload;

/* ─── Add Trade Modal ──────────────────────────────────────────── */
document.getElementById('btn-add-trade').addEventListener('click', () => {
  document.getElementById('add-trade-modal').style.display = 'block';
  const dateInput = document.querySelector('#add-trade-form [name="trade_date"]');
  if (dateInput && !dateInput.value) dateInput.value = new Date().toISOString().split('T')[0];
});

function closeAddTradeModal() {
  document.getElementById('add-trade-modal').style.display = 'none';
  document.getElementById('add-trade-form').reset();
}

document.getElementById('add-trade-close').addEventListener('click', closeAddTradeModal);
document.getElementById('add-trade-cancel').addEventListener('click', closeAddTradeModal);
document.getElementById('add-trade-backdrop').addEventListener('click', closeAddTradeModal);

document.getElementById('add-trade-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const form = e.target;
  const fd   = new FormData(form);
  const data = {};

  const cbFields = ['c1_dol','c2_smt','c3_choch','c4_fvg','c5_avp',
                    'c6_killzone','c7_news','crt_used','or_used','cont_used','frvp_used'];
  cbFields.forEach(f => { data[f] = 0; });

  for (const [k, v] of fd.entries()) {
    data[k] = cbFields.includes(k) ? 1 : v;
  }

  const tags = [...form.querySelectorAll('#form-mistake-tags input:checked')].map(cb => cb.value);
  data.mistake_tags = tags;

  const cKeys = ['c1_dol','c2_smt','c3_choch','c4_fvg','c5_avp','c6_killzone','c7_news'];
  data.confluence_score = cKeys.reduce((s, k) => s + (data[k] ? 1 : 0), 0);

  ['entry_price','sl_price','sl_pips','tp1_price','tp2_price','tp3_price',
   'lot_size','r_achieved','minutes_to_result','entry_efficiency'].forEach(f => {
    if (data[f] !== undefined && data[f] !== '') data[f] = parseFloat(data[f]);
    else delete data[f];
  });

  try {
    await API.post('/api/trades', data);
    toast('Trade saved', 'success');
    closeAddTradeModal();
    loadTrades();
  } catch (_) { toast('Failed to save trade', 'error'); }
});

/* ─── Session Diary ────────────────────────────────────────────── */
document.getElementById('diary-toggle').addEventListener('click', () => {
  const panel  = document.getElementById('diary-panel');
  const isOpen = panel.style.display !== 'none';
  panel.style.display = isOpen ? 'none' : 'block';
  document.getElementById('diary-toggle').textContent =
    `📔 Session Diary ${isOpen ? '▼' : '▲'}`;
  if (!isOpen) loadDiaries();
});

async function loadDiaries() {
  try {
    const res = await API.get('/api/diary');
    renderDiaries(res.diaries || []);
  } catch (_) {}
}

function renderDiaries(diaries) {
  const list = document.getElementById('diary-list');
  if (!diaries.length) {
    list.innerHTML = '<div class="empty-state" style="padding:12px">No diary entries yet.</div>';
    return;
  }
  const byDate = {};
  diaries.forEach(d => {
    const date = d.diary_date || 'Unknown';
    if (!byDate[date]) byDate[date] = [];
    byDate[date].push(d);
  });
  list.innerHTML = Object.entries(byDate)
    .sort(([a], [b]) => b.localeCompare(a))
    .map(([date, entries]) => `
      <div class="diary-day-accordion">
        <div class="diary-day-header" onclick="toggleDiaryDay(this)">
          <span>${date}</span>
          <span class="muted text-sm">${entries.length} session(s) ▼</span>
        </div>
        <div class="diary-day-body">
          ${entries.map(e => `
            <div>
              <div class="diary-note-label">${e.session || '—'} — Pre-Session</div>
              <div class="diary-note-text">${e.pre_notes || '<span class="muted">—</span>'}</div>
            </div>
            <div>
              <div class="diary-note-label">Post-Session</div>
              <div class="diary-note-text">${e.post_notes || '<span class="muted">—</span>'}</div>
              <div style="margin-top:6px;font-size:11px">
                Mood: <strong>${e.emotional_state || '—'}</strong> |
                Rating: <span class="stars">${'★'.repeat(e.daily_rating||0)}${'☆'.repeat(5-(e.daily_rating||0))}</span>
              </div>
            </div>`).join('')}
        </div>
      </div>`).join('');
}

window.toggleDiaryDay = function(header) {
  header.parentElement.classList.toggle('open');
};

document.getElementById('btn-add-diary').addEventListener('click', () => {
  const input = document.querySelector('#diary-form [name="diary_date"]');
  if (input && !input.value) input.value = new Date().toISOString().split('T')[0];
  document.getElementById('diary-modal').style.display = 'block';
});

function closeDiaryModal() {
  document.getElementById('diary-modal').style.display = 'none';
  document.getElementById('diary-form').reset();
}

document.getElementById('diary-close').addEventListener('click', closeDiaryModal);
document.getElementById('diary-cancel').addEventListener('click', closeDiaryModal);
document.getElementById('diary-backdrop').addEventListener('click', closeDiaryModal);

document.getElementById('diary-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const fd = new FormData(e.target);
  const data = {};
  for (const [k, v] of fd.entries()) data[k] = v;
  if (data.daily_rating) data.daily_rating = parseInt(data.daily_rating);
  try {
    await API.post('/api/diary', data);
    toast('Diary saved', 'success');
    closeDiaryModal();
    loadDiaries();
  } catch (_) { toast('Failed to save diary', 'error'); }
});

/* ─── Filter listeners ─────────────────────────────────────────── */
['journal-search','filter-pair','filter-session','filter-direction',
 'filter-result','filter-date-from','filter-date-to'].forEach(id => {
  const el = document.getElementById(id);
  if (el) {
    el.addEventListener('input', applyFilters);
    el.addEventListener('change', applyFilters);
  }
});

document.getElementById('btn-clear-filters').addEventListener('click', () => {
  ['journal-search','filter-pair','filter-session','filter-direction',
   'filter-result','filter-date-from','filter-date-to'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.value = '';
  });
  applyFilters();
});

/* ─── Init ─────────────────────────────────────────────────────── */
window.addEventListener('tabSwitch', e => {
  if (e.detail.tab === 'journal') loadTrades();
}