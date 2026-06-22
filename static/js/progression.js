/* progression.js — SkullTrade Tab 4: P&L Progression charts */

const CHART_DEFAULTS = {
  color: '#00c896',
  red: '#ff4444',
  grey: '#888888',
  orange: '#ff9900',
  purple: '#9966ff',
  bg: 'rgba(0,200,150,0.08)',
  font: { color: '#888', size: 11 },
};

const chartInstances = {};

function destroyChart(id) {
  if (chartInstances[id]) {
    chartInstances[id].destroy();
    delete chartInstances[id];
  }
}

function gridLines() {
  return { color: '#1a1a1a' };
}
function tickStyle() {
  return { color: '#666', font: { size: 10 } };
}

/* ─── KPI Update ───────────────────────────────────────────────── */
function updateKPIs(stats) {
  document.getElementById('kpi-total').textContent  = stats.total || 0;
  document.getElementById('kpi-wr').textContent     = `${stats.win_rate || 0}%`;
  document.getElementById('kpi-r').textContent      = stats.total_r != null
    ? `${stats.total_r > 0 ? '+' : ''}${stats.total_r}R` : '0R';
  document.getElementById('kpi-avgr').textContent   = stats.avg_r != null
    ? `${stats.avg_r > 0 ? '+' : ''}${stats.avg_r}R` : '0R';
  document.getElementById('kpi-maxloss').textContent = stats.max_consecutive_losses || 0;
  document.getElementById('kpi-dd').textContent     = stats.max_drawdown_r != null
    ? `${stats.max_drawdown_r}R` : '0R';
}

/* ─── Chart 1: Equity Curve ────────────────────────────────────── */
let equityMode = 'r'; // 'r' or 'dollar'

function buildEquityChart(stats) {
  destroyChart('chart-equity');
  const data = stats.equity_curve || [];
  if (!data.length) return;

  const labels = data.map((_, i) => `#${i + 1}`);
  const values = data.map(d => d.cumulative_r);

  const ctx = document.getElementById('chart-equity').getContext('2d');
  chartInstances['chart-equity'] = new Chart(ctx, {
    type: 'line',
    data: {
      labels,
      datasets: [{
        data: values,
        borderColor: ctx => {
          // Gradient: green above 0, red below
          return values[values.length - 1] >= 0 ? CHART_DEFAULTS.color : CHART_DEFAULTS.red;
        },
        backgroundColor: 'rgba(0,200,150,0.05)',
        borderWidth: 2,
        pointRadius: 2,
        fill: true,
        tension: 0.3,
        segment: {
          borderColor: ctx => {
            const v = ctx.p1.parsed.y;
            return v >= 0 ? CHART_DEFAULTS.color : CHART_DEFAULTS.red;
          },
        },
      }],
    },
    options: {
      responsive: true,
      plugins: {
        legend: { display: false },
        tooltip: {
          callbacks: {
            title: (items) => {
              const idx = items[0].dataIndex;
              const d = data[idx];
              return `Trade ${idx + 1} — ${d.pair || ''} ${d.date || ''}`;
            },
            label: (item) => `Cumulative: ${item.raw > 0 ? '+' : ''}${item.raw}R`,
          },
        },
      },
      scales: {
        x: { grid: gridLines(), ticks: tickStyle() },
        y: {
          grid: gridLines(),
          ticks: { ...tickStyle(), callback: v => `${v}R` },
        },
      },
    },
  });
}

document.getElementById('equity-toggle-r').addEventListener('click', () => {
  document.getElementById('equity-toggle-r').classList.add('active');
  document.getElementById('equity-toggle-dollar').classList.remove('active');
  equityMode = 'r';
  loadProgressionData();
});
document.getElementById('equity-toggle-dollar').addEventListener('click', () => {
  document.getElementById('equity-toggle-dollar').classList.add('active');
  document.getElementById('equity-toggle-r').classList.remove('active');
  equityMode = 'dollar';
  loadProgressionData();
});

/* ─── Chart 2: Rolling Win Rate ────────────────────────────────── */
function buildRollingWRChart(stats) {
  destroyChart('chart-rolling-wr');
  const data = stats.rolling_win_rate || [];
  if (!data.length) return;

  const ctx = document.getElementById('chart-rolling-wr').getContext('2d');
  chartInstances['chart-rolling-wr'] = new Chart(ctx, {
    type: 'line',
    data: {
      labels: data.map((_, i) => `#${i + 1}`),
      datasets: [{
        data,
        borderColor: CHART_DEFAULTS.color,
        backgroundColor: 'transparent',
        borderWidth: 2,
        pointRadius: 1,
        tension: 0.4,
      }],
    },
    options: {
      responsive: true,
      plugins: { legend: { display: false } },
      scales: {
        x: { grid: gridLines(), ticks: tickStyle() },
        y: {
          grid: gridLines(),
          ticks: { ...tickStyle(), callback: v => `${v}%` },
          min: 0, max: 100,
        },
      },
    },
  });
}

/* ─── Chart 3: R Distribution ──────────────────────────────────── */
function buildRDistChart(stats) {
  destroyChart('chart-r-dist');
  const dist = stats.r_distribution || {};
  const labels = ['-2 or worse', '-1', 'BE', '+1R', '+2R', '+3R+'];
  const keys   = ['-2_or_worse', '-1', 'be', '1', '2', '3_plus'];
  const values = keys.map(k => dist[k] || 0);
  const colors = [CHART_DEFAULTS.red, '#cc3333', CHART_DEFAULTS.grey,
                  '#33aa77', CHART_DEFAULTS.color, '#00ffaa'];

  const ctx = document.getElementById('chart-r-dist').getContext('2d');
  chartInstances['chart-r-dist'] = new Chart(ctx, {
    type: 'bar',
    data: {
      labels,
      datasets: [{
        data: values,
        backgroundColor: colors,
        borderRadius: 4,
      }],
    },
    options: {
      responsive: true,
      plugins: { legend: { display: false } },
      scales: {
        x: { grid: gridLines(), ticks: tickStyle() },
        y: { grid: gridLines(), ticks: tickStyle() },
      },
    },
  });
}

/* ─── Chart 4: Win Rate by Hour (Heatmap as bar) ───────────────── */
function buildHourChart(stats) {
  destroyChart('chart-hour-heatmap');
  const hourWR = stats.hour_wr || {};
  const hours = Array.from({ length: 24 }, (_, i) => i);
  const wrs   = hours.map(h => parseFloat(hourWR[String(h)] || 0));

  const colors = wrs.map(w => {
    if (w >= 60) return 'rgba(0,200,150,0.8)';
    if (w >= 40) return 'rgba(0,200,150,0.4)';
    if (w > 0)   return 'rgba(255,68,68,0.4)';
    return 'rgba(255,255,255,0.05)';
  });

  const ctx = document.getElementById('chart-hour-heatmap').getContext('2d');
  chartInstances['chart-hour-heatmap'] = new Chart(ctx, {
    type: 'bar',
    data: {
      labels: hours.map(h => `${String(h).padStart(2, '0')}:00`),
      datasets: [{
        data: wrs,
        backgroundColor: colors,
        borderRadius: 3,
      }],
    },
    options: {
      responsive: true,
      plugins: {
        legend: { display: false },
        tooltip: {
          callbacks: {
            label: item => `Win Rate: ${item.raw}%`,
          },
        },
      },
      scales: {
        x: { grid: gridLines(), ticks: { ...tickStyle(), maxRotation: 0 } },
        y: {
          grid: gridLines(),
          ticks: { ...tickStyle(), callback: v => `${v}%` },
          min: 0, max: 100,
        },
      },
    },
  });
}

/* ─── Chart 5: Win Rate by Pair ────────────────────────────────── */
function buildPairChart(stats) {
  destroyChart('chart-pair-wr');
  const pairStats = stats.pair_stats || {};
  const sorted = Object.entries(pairStats)
    .sort(([, a], [, b]) => b.win_rate - a.win_rate);
  if (!sorted.length) return;

  const labels = sorted.map(([p]) => p);
  const values = sorted.map(([, v]) => v.win_rate);

  const ctx = document.getElementById('chart-pair-wr').getContext('2d');
  chartInstances['chart-pair-wr'] = new Chart(ctx, {
    type: 'bar',
    data: {
      labels,
      datasets: [{
        data: values,
        backgroundColor: CHART_DEFAULTS.color,
        borderRadius: 4,
        indexAxis: 'y',
      }],
    },
    options: {
      indexAxis: 'y',
      responsive: true,
      plugins: {
        legend: { display: false },
        tooltip: {
          callbacks: {
            label: item => {
              const total = pairStats[labels[item.dataIndex]].total;
              return `${item.raw}% (${total} trades)`;
            },
          },
        },
      },
      scales: {
        x: {
          grid: gridLines(),
          ticks: { ...tickStyle(), callback: v => `${v}%` },
          min: 0, max: 100,
        },
        y: { grid: gridLines(), ticks: tickStyle() },
      },
    },
  });
}

/* ─── Chart 6: Win Rate by Session (Donut) ─────────────────────── */
function buildSessionChart(stats) {
  destroyChart('chart-session-wr');
  const sess = stats.session_stats || {};
  if (!Object.keys(sess).length) return;

  const labels = Object.keys(sess);
  const values = labels.map(s => sess[s].total);
  const colors = labels.map(s =>
    s === 'London'    ? '#ff9900' :
    s === 'New York'  ? '#888888' :
    s === 'Asia'      ? '#4488ff' : '#9966ff'
  );

  const ctx = document.getElementById('chart-session-wr').getContext('2d');
  chartInstances['chart-session-wr'] = new Chart(ctx, {
    type: 'doughnut',
    data: {
      labels,
      datasets: [{
        data: values,
        backgroundColor: colors,
        borderColor: '#0f0f0f',
        borderWidth: 3,
      }],
    },
    options: {
      responsive: true,
      plugins: {
        legend: { labels: { color: '#888', font: { size: 11 } } },
        tooltip: {
          callbacks: {
            label: item => {
              const s = sess[labels[item.dataIndex]];
              return `${labels[item.dataIndex]}: ${s.win_rate}% WR (${s.total} trades)`;
            },
          },
        },
      },
    },
  });
}

/* ─── Chart 7: Win Rate by Confluence Score ────────────────────── */
function buildConfluenceChart(stats) {
  destroyChart('chart-conf-wr');
  const confWR = stats.confluence_wr || {};
  const labels = Array.from({ length: 7 }, (_, i) => i + 1);
  const values = labels.map(i => parseFloat(confWR[String(i)] || 0));

  const ctx = document.getElementById('chart-conf-wr').getContext('2d');
  chartInstances['chart-conf-wr'] = new Chart(ctx, {
    type: 'bar',
    data: {
      labels: labels.map(l => `${l}/7`),
      datasets: [{
        data: values,
        backgroundColor: values.map((_, i) =>
          i >= 1 ? CHART_DEFAULTS.color : 'rgba(255,68,68,0.4)'
        ),
        borderRadius: 4,
      }],
    },
    options: {
      responsive: true,
      plugins: {
        legend: { display: false },
        annotation: {
          annotations: {
            minLine: {
              type: 'line',
              x: 1.5,
              borderColor: CHART_DEFAULTS.orange,
              borderDash: [5, 5],
              borderWidth: 1,
              label: {
                content: 'Min 2',
                enabled: true,
                color: CHART_DEFAULTS.orange,
                font: { size: 10 },
              },
            },
          },
        },
      },
      scales: {
        x: { grid: gridLines(), ticks: tickStyle() },
        y: {
          grid: gridLines(),
          ticks: { ...tickStyle(), callback: v => `${v}%` },
          min: 0, max: 100,
        },
      },
    },
  });
}

/* ─── Chart 8: Mistake Frequency ───────────────────────────────── */
function buildMistakeChart(stats) {
  destroyChart('chart-mistakes');
  const mistakes = stats.mistake_counts || {};
  const sorted = Object.entries(mistakes).sort(([, a], [, b]) => b - a);
  if (!sorted.length) return;

  const ctx = document.getElementById('chart-mistakes').getContext('2d');
  chartInstances['chart-mistakes'] = new Chart(ctx, {
    type: 'bar',
    data: {
      labels: sorted.map(([k]) => k),
      datasets: [{
        data: sorted.map(([, v]) => v),
        backgroundColor: CHART_DEFAULTS.red,
        borderRadius: 4,
      }],
    },
    options: {
      responsive: true,
      plugins: { legend: { display: false } },
      scales: {
        x: { grid: gridLines(), ticks: tickStyle() },
        y: { grid: gridLines(), ticks: tickStyle() },
      },
    },
  });
}

/* ─── Entry Efficiency ─────────────────────────────────────────── */
function buildEfficiencyDisplay(stats) {
  const trades = []; // We'd need raw trades for full bucketing; use avg for now
  const avg = stats.avg_entry_efficiency;
  const el = document.getElementById('entry-efficiency-display');
  el.innerHTML = `
    <div class="eff-bucket">
      <div class="eff-pct ${avg >= 70 ? 'green' : 'orange'}">${avg != null ? avg + '%' : '—'}</div>
      <div class="eff-lbl">Average Entry Efficiency</div>
    </div>
    <div class="eff-bucket">
      <div class="eff-pct" style="color:var(--red)">0–50%</div>
      <div class="eff-lbl">Poor</div>
    </div>
    <div class="eff-bucket">
      <div class="eff-pct orange">50–70%</div>
      <div class="eff-lbl">Average</div>
    </div>
    <div class="eff-bucket">
      <div class="eff-pct" style="color:#33aa77">70–90%</div>
      <div class="eff-lbl">Good</div>
    </div>
    <div class="eff-bucket">
      <div class="eff-pct green">>90%</div>
      <div class="eff-lbl">Excellent</div>
    </div>
  `;
}

/* ─── Load + Render all ────────────────────────────────────────── */
async function loadProgressionData() {
  try {
    const res = await API.get('/api/trades/stats');
    const stats = res.stats || {};

    updateKPIs(stats);
    buildEquityChart(stats);
    buildRollingWRChart(stats);
    buildRDistChart(stats);
    buildHourChart(stats);
    buildPairChart(stats);
    buildSessionChart(stats);
    buildConfluenceChart(stats);
    buildMistakeChart(stats);
    buildEfficiencyDisplay(stats);
  } catch (e) {
    console.error('[Progression] Failed to load stats:', e);
  }
}

window.addEventListener('tabSwitch', e => {
  if (e.detail.tab === 'progression') loadProgressionData();
});
