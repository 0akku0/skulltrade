/* charts.js — SkullTrade Tab 5: TradingView embedded charts */

const TV_CHARTS = [
  {
    group: 'USD Group',
    charts: [
      { symbol: 'FX:EURUSD',  label: 'EUR/USD',  id: 'tv_eurusd'  },
      { symbol: 'FX:GBPUSD',  label: 'GBP/USD',  id: 'tv_gbpusd'  },
      { symbol: 'FX:AUDUSD',  label: 'AUD/USD',  id: 'tv_audusd'  },
      { symbol: 'FX:AUDCAD',  label: 'AUD/CAD',  id: 'tv_audcad'  },
    ],
  },
  {
    group: 'Metals & Commodities',
    charts: [
      { symbol: 'TVC:GOLD',   label: 'XAU/USD', id: 'tv_xauusd'  },
      { symbol: 'TVC:SILVER', label: 'XAG/USD', id: 'tv_xagusd'  },
      { symbol: 'NYMEX:CL1!', label: 'WTI Oil', id: 'tv_wti'     },
    ],
  },
  {
    group: 'JPY Pairs',
    charts: [
      { symbol: 'FX:USDJPY',  label: 'USD/JPY', id: 'tv_usdjpy'  },
      { symbol: 'FX:GBPJPY',  label: 'GBP/JPY', id: 'tv_gbpjpy'  },
    ],
  },
  {
    group: 'Indices',
    charts: [
      { symbol: 'NASDAQ:NDX', label: 'NAS100',  id: 'tv_nas100'  },
      { symbol: 'DJ:DJI',     label: 'US30',    id: 'tv_us30'    },
      { symbol: 'SP:SPX',     label: 'SPX500',  id: 'tv_spx500'  },
    ],
  },
  {
    group: 'Crypto',
    charts: [
      { symbol: 'BITSTAMP:BTCUSD', label: 'BTC/USD', id: 'tv_btcusd' },
    ],
  },
];

let currentTF = '15';

/* ─── Build TradingView widget HTML ──────────────────────────────── */
function tvWidgetScript(symbol, containerId, interval) {
  return `new TradingView.widget({
    "autosize": true,
    "symbol": "${symbol}",
    "interval": "${interval}",
    "timezone": "Asia/Singapore",
    "theme": "light",
    "style": "1",
    "locale": "en",
    "toolbar_bg": "#f1f3f6",
    "enable_publishing": false,
    "hide_top_toolbar": false,
    "hide_legend": false,
    "save_image": false,
    "container_id": "${containerId}",
    "hide_side_toolbar": false
  });`;
}

/* ─── Render all chart sections ───────────────────────────────────── */
function renderAllCharts(interval) {
  const container = document.getElementById('charts-sections-container');
  container.innerHTML = '';

  TV_CHARTS.forEach(group => {
    const section = document.createElement('div');
    section.className = 'chart-section-group';
    section.innerHTML = `<div class="chart-section-title">${group.group}</div>
      <div class="tv-charts-grid" id="group-${group.group.replace(/\s+/g, '-').toLowerCase()}"></div>`;
    container.appendChild(section);

    const grid = section.querySelector('.tv-charts-grid');

    group.charts.forEach(chart => {
      const card = document.createElement('div');
      card.className = 'tv-chart-card';
      card.style.height = '320px';
      card.style.position = 'relative';

      const label = document.createElement('div');
      label.className = 'tv-chart-label';
      label.textContent = chart.label;

      const widgetContainer = document.createElement('div');
      widgetContainer.className = 'tradingview-widget-container';
      widgetContainer.style.height = '100%';

      const widgetDiv = document.createElement('div');
      widgetDiv.id = chart.id;
      widgetDiv.style.height = '100%';

      widgetContainer.appendChild(widgetDiv);
      card.appendChild(label);
      card.appendChild(widgetContainer);
      grid.appendChild(card);

      // Load TradingView widget
      const script = document.createElement('script');
      script.type = 'text/javascript';
      script.src = 'https://s3.tradingview.com/tv.js';
      script.onload = () => {
        if (window.TradingView) {
          eval(tvWidgetScript(chart.symbol, chart.id, interval));
        }
      };

      // If TradingView already loaded
      if (window.TradingView) {
        eval(tvWidgetScript(chart.symbol, chart.id, interval));
      } else {
        document.head.appendChild(script);
      }
    });
  });
}

/* ─── Timeframe buttons ───────────────────────────────────────────── */
document.getElementById('tf-buttons').addEventListener('click', e => {
  const btn = e.target.closest('[data-tf]');
  if (!btn) return;

  document.querySelectorAll('#tf-buttons [data-tf]').forEach(b => b.classList.remove('active'));
  btn.classList.add('active');
  currentTF = btn.dataset.tf;

  // Re-render all charts with new timeframe
  renderAllCharts(currentTF);
});

/* ─── Init ─────────────────────────────────────────────────────── */
window.addEventListener('tabSwitch', e => {
  if (e.detail.tab === 'charts') {
    const container = document.getElementById('charts-sections-container');
    if (!container.children.length) {
      renderAllCharts(currentTF);
    }
  }
});
