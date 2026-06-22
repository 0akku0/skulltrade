/* lab.js — SkullTrade Backtesting sub-tab: quick entry, CSV import, stats, AI report */

const btChartInstances = {};

function destroyBtChart(id) {
  if (btChartInstances[id]) {
    btChartInstances[id].destroy();
    delete btChartInstances[id];
  }
}

/* ─── Quick Backtest Entry ─────────────────────────────────────── */

const QBE_PIP_SIZES = {
  'EUR/USD': 0.0001, 'GBP/USD': 0.0001, 'XAU/USD': 0.01,
  'GBP/JPY': 0.01,   'USD/JPY': 0.01,   'NAS100':  1.0,
  'AUD/USD': 0.0001, 'AUD/CAD': 0.0001, 'BTC/USD': 1.0,
};

let _qbeDirection = null;
let _qbeResult    = null;
let _qbeRValue    = null;
let _qbeFile      = null;

function qbeAutoFill() {
  // Auto-fill session from current SGT time
  const h = nowSGT().getUTCHours();
  let session = 'London';
  let amd     = 'Manipulation';
  if (h >= 22 || h < 7)       { session = 'Asia';     amd = 'Accumulation'; }
  else if (h >= 14 && h < 17) { session = 'London';   amd = 'Manipulation'; }
  else if (h >= 19 && h < 22) { session = 'New York'; amd = 'Distribution'; }

  const sessionSel = document.getElementById('qbe-session');
  const amdSel     = document.getElementById('qbe-amd');
  if (sessionSel) {
    for (const opt of sessionSel.options) {
      if (opt.value === session) { opt.selected = true; break; }
    }
  }
  if (amdSel) {
    for (const opt of amdSel.options) {
      if (opt.value === amd) { opt.selected = true; break; }
    }
  }
}

function qbeUpdateScore() {
  const checked = document.querySelectorAll('.qbe-conf-cb:checked').length;
  const badge   = document.getElementById('qbe-score-badge');
  if (!badge) return;
  badge.textContent = `${checked}/7`;
  badge.classList.toggle('low', checked < 2);
}

function qbeSetDirection(val) {
  _qbeDirection = val;
  document.querySelectorAll('#qbe-direction-group .qbe-toggle-btn').forEach(btn => {
    btn.classList.remove('active-long', 'active-short');
    if (btn.dataset.val === val) {
      btn.classList.add(val === 'Long' ? 'active-long' : 'active-short');
    }
  });
}

function qbeSetResult(val, r) {
  _qbeResult = val;
  _qbeRValue = r;
  document.querySelectorAll('#qbe-result-group .qbe-toggle-btn').forEach(btn => {
    btn.classList.remove('active-win', 'active-loss', 'active-be');
    if (btn.dataset.val === val) {
      const activeClass = parseFloat(r) > 0 ? 'active-win'
                        : parseFloat(r) < 0 ? 'active-loss' : 'active-be';
      btn.classList.add(activeClass);
    }
  });
  const rDisplay = document.getElementById('qbe-r-display');
  const rValue   = document.getElementById('qbe-r-value');
  if (rDisplay && rValue) {
    rDisplay.style.display = 'block';
    rValue.textContent = parseFloat(r) > 0 ? `+${r}R` : `${r}R`;
    rValue.style.color = parseFloat(r) > 0 ? 'var(--green)'
                       : parseFloat(r) < 0 ? 'var(--red)' : 'var(--grey)';
  }
}

function qbeSetScreenshot(file) {
  _qbeFile = file;
  const placeholder = document.getElementById('qbe-placeholder');
  const preview     = document.getElementById('qbe-preview-img');
  const changeBtn   = document.getElementById('qbe-change-btn');

  const reader = new FileReader();
  reader.onload = e => {
    preview.src = e.target.result;
    preview.style.display = 'block';
    if (placeholder) placeholder.style.display = 'none';
    if (changeBtn)   changeBtn.style.display = 'block';
  };
  reader.readAsDataURL(file);
}

function qbeReset(keepContext = true) {
  _qbeDirection = null;
  _qbeResult    = null;
  _qbeRValue    = null;
  _qbeFile      = null;

  // Clear screenshot
  const placeholder = document.getElementById('qbe-placeholder');
  const preview     = document.getElementById('qbe-preview-img');
  const changeBtn   = document.getElementById('qbe-change-btn');
  const fileInput   = document.getElementById('qbe-file-input');
  if (preview)    { preview.style.display = 'none'; preview.src = ''; }
  if (placeholder) placeholder.style.display = 'flex';
  if (changeBtn)   changeBtn.style.display = 'none';
  if (fileInput)   fileInput.value = '';

  // Clear toggle active states
  document.querySelectorAll('.qbe-toggle-btn').forEach(btn =>
    btn.classList.remove('active-long','active-short','active-win','active-loss','active-be')
  );

  // Clear price inputs
  ['qbe-entry','qbe-sl','qbe-tp1','qbe-tp2','qbe-tp3','qbe-minutes'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.value = '';
  });

  // Clear notes
  const notes = document.getElementById('qbe-notes');
  if (notes) notes.value = '';

  // Clear confluences
  document.querySelectorAll('.qbe-conf-cb').forEach(cb => { cb.checked = false; });
  qbeUpdateScore();

  // Clear R display
  const rDisplay = document.getElementById('qbe-r-display');
  if (rDisplay) rDisplay.style.display = 'none';

  // Clear error
  const err = document.getElementById('qbe-error');
  if (err) err.style.display = 'none';

  // Re-auto-fill session/AMD if keepContext
  if (keepContext) qbeAutoFill();
}

function initQuickBacktestEntry() {
  // Auto-fill session and AMD on first load
  qbeAutoFill();

  // Screenshot area click → file input
  const screenshotArea = document.getElementById('qbe-screenshot-area');
  const fileInput      = document.getElementById('qbe-file-input');
  const changeBtn      = document.getElementById('qbe-change-btn');

  if (screenshotArea) {
    screenshotArea.addEventListener('click', e => {
      if (e.target === changeBtn) return; // handled separately
      fileInput.click();
    });
  }
  if (changeBtn) {
    changeBtn.addEventListener('click', e => {
      e.stopPropagation();
      fileInput.click();
    });
  }
  if (fileInput) {
    fileInput.addEventListener('change', () => {
      if (fileInput.files[0]) qbeSetScreenshot(fileInput.files[0]);
    });
  }

  // Direction toggles
  document.querySelectorAll('#qbe-direction-group .qbe-toggle-btn').forEach(btn => {
    btn.addEventListener('click', () => qbeSetDirection(btn.dataset.val));
  });

  // Result toggles
  document.querySelectorAll('#qbe-result-group .qbe-toggle-btn').forEach(btn => {
    btn.addEventListener('click', () => qbeSetResult(btn.dataset.val, btn.dataset.r));
  });

  // Confluence score live update
  document.querySelectorAll('.qbe-conf-cb').forEach(cb => {
    cb.addEventListener('change', qbeUpdateScore);
  });

  // Reset button
  const resetBtn = document.getElementById('qbe-reset-btn');
  if (resetBtn) resetBtn.addEventListener('click', () => qbeReset(true));

  // Save button
  const saveBtn = document.getElementById('qbe-save-btn');
  if (saveBtn) saveBtn.addEventListener('click', qbeSave);
}

async function qbeSave() {
  const errEl = document.getElementById('qbe-error');
  errEl.style.display = 'none';

  // Validate required fields
  const pair  = document.getElementById('qbe-pair')?.value;
  const entry = parseFloat(document.getElementById('qbe-entry')?.value);
  const sl    = parseFloat(document.getElementById('qbe-sl')?.value);
  const tp1   = parseFloat(document.getElementById('qbe-tp1')?.value);

  const missing = [];
  if (!pair)           missing.push('Pair');
  if (!_qbeDirection)  missing.push('Direction');
  if (isNaN(entry))    missing.push('Entry Price');
  if (isNaN(sl))       missing.push('SL Price');
  if (isNaN(tp1))      missing.push('TP1 Price');
  if (!_qbeResult)     missing.push('Result');

  if (missing.length) {
    errEl.textContent = `Required: ${missing.join(', ')}`;
    errEl.style.display = 'block';
    return;
  }

  // Calculate sl_pips
  const pipSize = QBE_PIP_SIZES[pair] || 0.0001;
  const slPips  = Math.round(Math.abs(entry - sl) / pipSize * 10) / 10;

  // Gather confluences
  const confMap = {};
  document.querySelectorAll('.qbe-conf-cb').forEach(cb => {
    confMap[cb.dataset.key] = cb.checked ? 1 : 0;
  });
  const confScore = Object.values(confMap).reduce((s, v) => s + v, 0);

  // Optional fields
  const tp2     = parseFloat(document.getElementById('qbe-tp2')?.value) || null;
  const tp3     = parseFloat(document.getElementById('qbe-tp3')?.value) || null;
  const minutes = parseInt(document.getElementById('qbe-minutes')?.value) || null;
  const session = document.getElementById('qbe-session')?.value || '';
  const amd     = document.getElementById('qbe-amd')?.value || '';
  const htf     = document.getElementById('qbe-htf')?.value || '';
  const dol     = document.getElementById('qbe-dol')?.value || '';
  const notes   = document.getElementById('qbe-notes')?.value || '';
  const today   = new Date().toISOString().split('T')[0];

  // Build FormData (supports optional screenshot)
  const fd = new FormData();
  fd.append('trade_date',        today);
  fd.append('pair',              pair);
  fd.append('session',           session);
  fd.append('amd_phase',         amd);
  fd.append('direction',         _qbeDirection);
  fd.append('htf_bias',          htf);
  fd.append('dol_side',          dol);
  fd.append('entry_price',       entry);
  fd.append('sl_price',          sl);
  fd.append('sl_pips',           slPips);
  fd.append('tp1_price',         tp1);
  if (tp2 !== null) fd.append('tp2_price', tp2);
  if (tp3 !== null) fd.append('tp3_price', tp3);
  fd.append('result',            _qbeResult);
  fd.append('r_achieved',        _qbeRValue);
  if (minutes !== null) fd.append('minutes_to_result', minutes);
  fd.append('confluence_score',  confScore);
  Object.entries(confMap).forEach(([k, v]) => fd.append(k, v));
  if (notes) fd.append('notes', notes);
  if (_qbeFile) fd.append('file', _qbeFile);

  const saveBtn = document.getElementById('qbe-save-btn');
  saveBtn.textContent = 'Saving...';
  saveBtn.disabled = true;

  try {
    const res  = await fetch('/api/backtest/import-single', { method: 'POST', body: fd });
    const data = await res.json();

    if (data.ok) {
      toast('✅ Backtest entry saved', 'success');
      qbeReset(true); // keep session/AMD, clear prices
      loadBacktestStats(); // refresh stats charts
    } else {
      errEl.textContent = data.error || 'Save failed';
      errEl.style.display = 'block';
    }
  } catch (e) {
    errEl.textContent = `Error: ${e.message}`;
    errEl.style.display = 'block';
  }

  saveBtn.textContent = 'Save Backtest Entry';
  saveBtn.disabled = false;
}

/* ─── CSV Drop Zone ────────────────────────────────────────────── */
const dropZone = document.getElementById('csv-drop-zone');
const csvInput = document.getElementById('csv-input');

dropZone.addEventListener('click', () => csvInput.click());

dropZone.addEventListener('dragover', e => {
  e.preventDefault();
  dropZone.classList.add('drag-over');
});
dropZone.addEventListener('dragleave', () => dropZone.classList.remove('drag-over'));
dropZone.addEventListener('drop', e => {
  e.preventDefault();
  dropZone.classList.remove('drag-over');
  const file = e.dataTransfer.files[0];
  if (file && file.name.endsWith('.csv')) {
    uploadCSV(file);
  } else {
    showImportStatus('Only CSV files are accepted.', 'error');
  }
});

csvInput.addEventListener('change', () => {
  if (csvInput.files[0]) uploadCSV(csvInput.files[0]);
});

async function uploadCSV(file) {
  showImportStatus('Uploading...', 'info');
  const fd = new FormData();
  fd.append('file', file);

  try {
    const res = await fetch('/api/backtest/import', { method: 'POST', body: fd });
    const data = await res.json();
    if (data.ok) {
      const errText = data.errors.length ? ` (${data.errors.length} row errors)` : '';
      showImportStatus(`✅ Imported ${data.inserted} trades${errText}`, 'success');
      loadBacktestStats();
    } else {
      showImportStatus(`❌ Import failed: ${data.error}`, 'error');
    }
  } catch (e) {
    showImportStatus(`❌ Error: ${e.message}`, 'error');
  }
}

function showImportStatus(msg, type) {
  const el = document.getElementById('import-status');
  el.textContent = msg;
  el.className = `import-status ${type === 'error' ? 'error' : type === 'success' ? 'success' : ''}`;
}

/* ─── Clear backtest data ──────────────────────────────────────── */
document.getElementById('btn-clear-backtest').addEventListener('click', async () => {
  if (!confirmAction('Delete ALL backtest data? This cannot be undone.')) return;
  try {
    const res = await API.post('/api/backtest/clear', {});
    if (res.ok) {
      toast('Backtest data cleared', 'success');
      loadBacktestStats();
      clearBtCharts();
    }
  } catch (e) {
    toast('Failed to clear data', 'error');
  }
});

function clearBtCharts() {
  Object.keys(btChartInstances).forEach(id => destroyBtChart(id));
  ['bt-total','bt-wr','bt-r','bt-avgr'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.textContent = '0';
  });
}

/* ─── Load backtest stats ──────────────────────────────────────── */
async function loadBacktestStats() {
  try {
    const res = await API.get('/api/backtest/stats');
    const stats = res.stats || {};
    renderBtKPIs(stats);
    buildBtCharts(stats);
  } catch (e) {
    console.error('[Lab] Failed to load backtest stats:', e);
  }

  // ML readiness
  try {
    const res = await API.get('/api/ml-readiness');
    renderMLReadiness(res);
  } catch (e) {}
}

function renderBtKPIs(stats) {
  document.getElementById('bt-total').textContent = stats.total || 0;
  document.getElementById('bt-wr').textContent    = `${stats.win_rate || 0}%`;
  document.getElementById('bt-r').textContent     = stats.total_r != null
    ? `${stats.total_r > 0 ? '+' : ''}${stats.total_r}R` : '0R';
  document.getElementById('bt-avgr').textContent  = stats.avg_r != null
    ? `${stats.avg_r > 0 ? '+' : ''}${stats.avg_r}R` : '0R';
}

const btGridLines = () => ({ color: '#1a1a1a' });
const btTickStyle = () => ({ color: '#666', font: { size: 10 } });

function buildBtCharts(stats) {
  // Equity curve
  destroyBtChart('chart-bt-equity');
  const equity = stats.equity_curve || [];
  if (equity.length) {
    const ctx = document.getElementById('chart-bt-equity').getContext('2d');
    btChartInstances['chart-bt-equity'] = new Chart(ctx, {
      type: 'line',
      data: {
        labels: equity.map((_, i) => `#${i + 1}`),
        datasets: [{
          data: equity.map(e => e.cumulative_r),
          borderColor: '#00c896',
          backgroundColor: 'rgba(0,200,150,0.05)',
          borderWidth: 2,
          pointRadius: 1,
          fill: true,
          tension: 0.3,
        }],
      },
      options: {
        responsive: true,
        plugins: { legend: { display: false } },
        scales: {
          x: { grid: btGridLines(), ticks: btTickStyle() },
          y: { grid: btGridLines(), ticks: { ...btTickStyle(), callback: v => `${v}R` } },
        },
      },
    });
  }

  // By pair
  buildBtBarChart('chart-bt-pair', stats.pair_stats || {}, 'Win Rate by Pair');

  // By session
  buildBtBarChart('chart-bt-session', stats.session_stats || {}, 'Win Rate by Session');

  // By AMD
  buildBtBarChart('chart-bt-amd', stats.amd_stats || {}, 'Win Rate by AMD Phase');

  // By confluence
  destroyBtChart('chart-bt-conf');
  const confWR = stats.confluence_wr || {};
  if (Object.keys(confWR).length) {
    const labels = Array.from({ length: 7 }, (_, i) => i + 1);
    const values = labels.map(i => parseFloat(confWR[String(i)] || 0));
    const ctx = document.getElementById('chart-bt-conf').getContext('2d');
    btChartInstances['chart-bt-conf'] = new Chart(ctx, {
      type: 'bar',
      data: {
        labels: labels.map(l => `${l}/7`),
        datasets: [{ data: values, backgroundColor: '#00c896', borderRadius: 4 }],
      },
      options: {
        responsive: true,
        plugins: { legend: { display: false },
          title: { display: true, text: 'Win Rate by Confluence Score',
                   color: '#888', font: { size: 11 } } },
        scales: {
          x: { grid: btGridLines(), ticks: btTickStyle() },
          y: { grid: btGridLines(), ticks: { ...btTickStyle(), callback: v => `${v}%` }, min: 0, max: 100 },
        },
      },
    });
  }
}

function buildBtBarChart(chartId, statsObj, label) {
  destroyBtChart(chartId);
  const entries = Object.entries(statsObj);
  if (!entries.length) return;

  const sorted = entries.sort(([, a], [, b]) => b.win_rate - a.win_rate);
  const ctx = document.getElementById(chartId).getContext('2d');
  btChartInstances[chartId] = new Chart(ctx, {
    type: 'bar',
    data: {
      labels: sorted.map(([k]) => k),
      datasets: [{
        data: sorted.map(([, v]) => v.win_rate),
        backgroundColor: sorted.map(([, v]) =>
          v.win_rate >= 50 ? 'rgba(0,200,150,0.7)' : 'rgba(255,68,68,0.7)'
        ),
        borderRadius: 4,
      }],
    },
    options: {
      indexAxis: 'y',
      responsive: true,
      plugins: {
        legend: { display: false },
        title: { display: true, text: label, color: '#888', font: { size: 11 } },
        tooltip: {
          callbacks: {
            label: item => {
              const v = statsObj[sorted[item.dataIndex][0]];
              return `${item.raw}% WR (${v.total} trades)`;
            },
          },
        },
      },
      scales: {
        x: { grid: btGridLines(), ticks: { ...btTickStyle(), callback: v => `${v}%` }, min: 0, max: 100 },
        y: { grid: btGridLines(), ticks: btTickStyle() },
      },
    },
  });
}

/* ─── ML Readiness ─────────────────────────────────────────────── */
function renderMLReadiness(data) {
  document.getElementById('ml-count').textContent = `${data.total} / ${data.target} trades logged`;
  document.getElementById('ml-bar').style.width   = `${data.percent}%`;

  const statusEl = document.getElementById('ml-status');
  if (data.ready) {
    statusEl.innerHTML = '<span style="color:var(--green);font-weight:700">✅ Ready to train ML model!</span>';
  } else {
    const remaining = data.target - data.total;
    statusEl.textContent = `${remaining} more trades needed. Keep logging!`;
  }
}

/* ─── Strategy AI Report ───────────────────────────────────────── */
document.getElementById('btn-gen-report').addEventListener('click', async () => {
  const btn = document.getElementById('btn-gen-report');
  const reportEl = document.getElementById('strategy-report');
  btn.textContent = '⏳ Generating...';
  btn.disabled = true;

  try {
    const res = await API.get('/api/backtest/stats');
    const stats = res.stats || {};

    if (!stats.total) {
      reportEl.innerHTML = '<div class="empty-state">No backtest data to analyze.</div>';
      btn.textContent = '✨ Generate AI Report';
      btn.disabled = false;
      return;
    }

    // Generate report from stats (local analysis — no AI needed for basic report)
    const report = generateLocalReport(stats);
    reportEl.innerHTML = report;
  } catch (e) {
    reportEl.innerHTML = `<div class="empty-state">Report generation failed: ${e.message}</div>`;
  }

  btn.textContent = '✨ Generate AI Report';
  btn.disabled = false;
});

function generateLocalReport(stats) {
  const findings = [];

  // Best pair
  const pairs = Object.entries(stats.pair_stats || {});
  if (pairs.length) {
    const best = pairs.sort(([, a], [, b]) => b.win_rate - a.win_rate)[0];
    const worst = pairs.sort(([, a], [, b]) => a.win_rate - b.win_rate)[0];
    if (best[1].total >= 3) {
      findings.push({
        type: 'edge',
        text: `Your strongest pair is <strong>${best[0]}</strong> with a ${best[1].win_rate}% win rate over ${best[1].total} trades.`,
      });
    }
    if (worst[1].total >= 3 && worst[1].win_rate < 40) {
      findings.push({
        type: 'warning',
        text: `Consider removing <strong>${worst[0]}</strong> from your watchlist — only ${worst[1].win_rate}% win rate over ${worst[1].total} trades.`,
      });
    }
  }

  // Best session
  const sessions = Object.entries(stats.session_stats || {});
  if (sessions.length) {
    const bestSess = sessions.sort(([, a], [, b]) => b.win_rate - a.win_rate)[0];
    if (bestSess[1].total >= 3) {
      findings.push({
        type: 'edge',
        text: `Your best session is <strong>${bestSess[0]}</strong> with ${bestSess[1].win_rate}% win rate.`,
      });
    }
  }

  // Confluence threshold
  const confWR = stats.confluence_wr || {};
  const lowConf = [1, 2].filter(c => confWR[String(c)] && parseFloat(confWR[String(c)]) < 40);
  if (lowConf.length) {
    findings.push({
      type: 'warning',
      text: `Trades with confluence ${lowConf.join('/')} have sub-40% win rates. Stick to 3+ confluences for higher edge.`,
    });
  }
  const highConf = [4, 5, 6, 7].filter(c => confWR[String(c)] && parseFloat(confWR[String(c)]) >= 60);
  if (highConf.length) {
    findings.push({
      type: 'edge',
      text: `Confluence ${highConf.join('/')} shows ≥60% win rate. Be more selective — only take high-confluence setups.`,
    });
  }

  // Overall edge
  findings.push({
    type: 'edge',
    text: `Overall stats: ${stats.total} trades, ${stats.win_rate}% win rate, ${stats.total_r > 0 ? '+' : ''}${stats.total_r}R total. Average ${stats.avg_r}R per trade.`,
  });

  if (!findings.length) {
    return '<div class="empty-state">Not enough data for a meaningful report. Log more trades!</div>';
  }

  return findings.map(f =>
    `<div class="report-finding ${f.type === 'warning' ? 'warning' : ''}">${f.text}</div>`
  ).join('');
}

/* ─── Init ─────────────────────────────────────────────────────── */
// Lab is now the Backtesting sub-tab inside Journal.
// Expose globally so journal.js can call it on sub-tab switch.
window.loadBacktestStats = loadBacktestStats;

// Init quick entry form once DOM is ready
initQuickBacktestEntry();

window.addEventListener('tabSwitch', e => {
  // Auto-load stats if journal tab opens with backtesting sub-tab already active
  if (e.detail.tab === 'journal') {
    const btSubtab = document.getElementById('subtab-backtesting');
    if (btSubtab && btSubtab.classList.contains('active')) {
      loadBacktestStats();
    }
  }
});
