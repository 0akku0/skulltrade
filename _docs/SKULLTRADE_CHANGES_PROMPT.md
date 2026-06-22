# SkullTrade Dashboard — Change Prompt v2

## Context

This is an existing Flask + SQLite + Vanilla JS trading dashboard called **SkullTrade**.

**Project folder:** `skulltrades`

**Key files to modify:**
- `templates/index.html` — main HTML, all tab sections, modals, nav
- `static/css/style.css` — all styling
- `static/js/app.js` — clock, session detection, sidebar nav, tab switching, global helpers
- `static/js/main.js` — Tab 1 (Home): AMD display, confluence checklist, signals, zones, macro, trial stats
- `static/js/journal.js` — Tab 2 (Journal): trade CRUD, card rendering, diary, filters
- `static/js/lab.js` — Tab 7 (Lab): CSV import, backtest stats, ML readiness, strategy report
- `static/js/concepts.js`, `progression.js`, `charts.js`, `calendar.js` — other tabs (may need minor nav updates)
- `app.py` — Flask routes (add new endpoints if needed)

**Design system:** Pure black `#000000` background, white `#ffffff` text, `#00c896` green accent, 3D card hover (`translateY(-4px) scale(1.015)` + white shadow). Inter font.

**Do not break any existing functionality.** Make only the changes described below. Ask only if you hit a genuine blocker.

---

## Change 1 — Always-Visible Icon-Only Left Sidebar

**Remove** the hamburger button (`#hamburger`), the overlay sidebar (`#sidebar`, `#sidebar-overlay`), and the hamburger click listener entirely.

**Replace** with a permanently visible slim left icon rail:

- Fixed to the left edge of the screen, full height, width `52px`, `z-index: 100`
- Background `#080808`, right border `1px solid #222`
- Contains icon-only buttons for each page: Home 🏠, Journal 📒, Concepts 📚, Progression 📈, Charts 📊, Calendar 📅, The Lab 🔬
- Each icon button is `44px × 44px`, centered, `border-radius: 8px`, `font-size: 20px`
- Active tab icon gets background `rgba(0,200,150,0.1)` and a `2px solid var(--green)` left border indicator
- Hovering shows a tooltip to the right of the icon with the page name (use CSS `::after` tooltip, appears on hover only)
- Clicking navigates to that tab via the existing `switchTab()` function

**Update layout:** Add `margin-left: 52px` to `.main-content` and `.header-bar` to account for the fixed rail.

**Remove** the `sidebar`, `sidebar-overlay`, `sidebar-header`, `sidebar-close`, `sidebar-footer`, `sidebar-logo`, `.nav-list`, `.nav-item` references from HTML, CSS, and JS. Replace with the new `.icon-rail` and `.icon-rail-btn` classes.

---

## Change 2 — Confluence Card Border Flash System

The confluence checklist card (`#card-confluence`) should have a dynamic border that communicates trade state.

**State logic (evaluated every 60 seconds and on confluence checkbox change):**

- **Neutral** (default, most of the day): border `1px solid #222` — no animation
- **Green state** (approaching killzone): Within 30 minutes before London (14:00 SGT), New York (19:00 SGT), or Asia (22:00 SGT) session start — border pulses green
- **White state** (active killzone + ≥2 confluences checked): Currently inside a killzone AND the checklist score is ≥2 — border pulses white
- **Red state** (active killzone + <2 confluences): Currently inside a killzone AND score is <2 — border pulses red

**Flash / notification behaviour:**
- When the state transitions from neutral → green, green → white, or when a new signal is detected (listen for a `newSignal` custom event dispatched by main.js after `loadSignals()`), the border **flashes** (rapid pulse animation) as a new notification
- The flash continues until the user clicks a **"Clear Notification" button** that appears in the top-right corner of the card when flashing is active
- After clicking Clear, the border stops flashing but stays as the solid state colour (still green/white/red depending on current state)
- If a new opposing signal is detected while already in a state (e.g. analysis finds a sell setup while score shows buy), re-trigger the flash notification

**CSS animations needed:**
```css
@keyframes border-pulse-green { 0%,100%{border-color:#00c896} 50%{border-color:transparent} }
@keyframes border-pulse-white  { 0%,100%{border-color:#ffffff} 50%{border-color:transparent} }
@keyframes border-pulse-red    { 0%,100%{border-color:#ff4444} 50%{border-color:transparent} }
```

**Remove** the existing `#no-trade-warning` block (the old "⛔ DO NOT TRADE" text at the bottom) — the card border now communicates this instead. Keep the score value and verdict text inside the card.

---

## Change 3 — Replace Risk Calculator with "Trades Upcoming Today" Card

**Remove** the existing risk calculator card (`#card-risk`) — the manual pair dropdown, SL pips input, and lot size display.

**Replace** with a new card `#card-upcoming-trades` that:

**Header:** "TRADES UPCOMING TODAY" label + a small muted text showing the daily risk budget (e.g., "Budget: $100 | 1% of $10,000")

**Balance & Risk % inputs (compact, 2 fields only):**
- Account Balance ($) — number input, default 10000
- Risk % — number input, default 1.0, range 0.1–5
- These are still editable, they just drive the lot size calculation automatically

**Trades list:** Fetched from `/api/signals` (signals with score ≥ 2, status = 'pending'), rendered as ranked rows sorted by `confluence_score` descending:

Each row shows:
- Rank number (#1, #2…)
- Pair name + direction emoji (🟢 Long / 🔴 Short)
- Session badge (London / NY / Asia)
- Score badge (e.g., "5/7")
- Entry price | SL price | SL pips (calculated from signal data)
- **Confirmation checkbox** — when Akash ticks this, the row is "confirmed"
- **Lot size** — auto-calculated and displayed once confirmed: `riskDollar / confirmedCount / (slPips × pipVal)` where `riskDollar = balance × (riskPct/100)`

**Logic:** As more checkboxes are ticked, the lot size per trade is recalculated and shown. If 1 confirmed: full risk budget on that trade. If 2 confirmed: split 50/50. If 3: split 33/33/33. Lot size updates live as checkboxes change.

**Bottom of card:** A summary line: "Taking X trades today — $Y per trade — Lot: Z per pair"

**Empty state:** "No setups with score ≥2 yet — run analysis to populate." with a "Run Analysis →" button.

---

## Change 4 — Journal + Lab Merged (One Page, Two Sub-tabs)

**In the nav rail (icon rail from Change 1):**
- Remove the separate Lab (🔬) icon
- Rename the Journal icon tab to also handle "The Lab" — use icon 📒 and navigate to tab `journal`

**In the HTML:**
- Inside `#tab-journal`, add a sub-tab bar at the top with two buttons: "My Trades" and "Backtesting"
- The "My Trades" sub-tab shows all the existing journal content (filter bar, stats bar, diary section, trades grid)
- The "Backtesting" sub-tab shows all the existing lab content (CSV import, backtest stats, ML readiness, strategy report)
- Only one sub-tab is visible at a time. Default to "My Trades"
- Remove `#tab-lab` as a separate top-level section

**In JS:**
- `lab.js`: Update any `tabSwitch` event listener to listen for `journal` tab switch, not `lab`
- `journal.js`: Add sub-tab switching logic — clicking "My Trades" shows journal content, clicking "Backtesting" shows lab content
- When switching to "Backtesting" sub-tab for the first time, call `loadBacktestStats()` (same as the old lab init)

**Update `app.js`:** Remove `lab` from any tab references. The `switchTab('journal')` call now covers both.

**CSS:** Style the sub-tab bar — two buttons side by side, active one gets `border-bottom: 2px solid var(--green)`, inactive is muted.

---

## Change 5 — Polaroid-Style Trade Cards in Journal ("My Trades")

**Replace** the existing `buildTradeCard()` function in `journal.js` with a new polaroid card design.

**Card structure (compact, `~280px` wide, displayed in a 3-column grid):**

```
┌──────────────────────────────┐  ← outer card, left border = result color
│  [✓ taken badge top-right]   │
│  ┌────────────────────────┐  │
│  │                        │  │  ← screenshot area (white bg)
│  │  [pair + dir overlay   │  │  ← top-left overlay on image
│  │   e.g. "GBP/USD 🟢"]  │  │
│  │                        │  │
│  │  [chart screenshot OR  │  │
│  │   dashed placeholder]  │  │
│  └────────────────────────┘  │
│                               │
│  Entry: 1.2845                │
│  TP: 1.2900  SL: 1.2820      │
│  Score: 5/7  Session: London  │
│  AMD: Manipulation            │
│                               │
│  [HIT □]        [🗑 delete]  │
└──────────────────────────────┘
```

**Left border color (3px solid strip):**
- `var(--green)` if result = Win (r_achieved > 0)
- `var(--red)` if result = Loss (r_achieved < 0 or result = 'Loss')
- `var(--grey)` if result = Breakeven
- `transparent` (no color) if status ≠ 'taken' (trade was not taken)

**Top-right badge:** If `status === 'taken'`, show a small `✓` checkmark badge in the top-right corner of the card (green background, white tick, `18px × 18px` circle). If not taken, no badge.

**Screenshot area:**
- White background, `aspect-ratio: 4/3`, `border-radius: 6px`, `overflow: hidden`
- If `screenshot_path` exists: show `<img>` filling the area, `object-fit: cover`
- If no screenshot: dashed border `2px dashed #333`, centered text "📷 Tap to add screenshot" — clicking it triggers file upload
- The pair + direction overlay sits absolutely positioned at top-left of this area: `"GBP/USD 🟢 Long"` — dark semi-transparent pill

**Info below the image:**
- Entry, TP1, SL on one line
- Confluence score badge + Session + AMD phase on next line

**HIT checkbox:** When checked, marks `result = 'Win TP1'` and `r_achieved = 1` via `PUT /api/trades/{id}`. Label: "HIT ✓"

**Clicking anywhere on the card** (except the HIT checkbox and delete button) opens the existing trade detail modal — expand it to also show: all 7 confluence checkboxes (read-only display), AI comment (purple italic), trader notes textarea (editable, auto-saves), R achieved, duration, mistake tags, and a "Change Screenshot" button.

**Keep the existing "Add Trade" modal and form unchanged** — only the card display changes.

---

## Change 6 — Active Setup Charts (Homepage Bottom Section)

Add a new section at the very bottom of `#tab-home` (below all existing cards), outside the `.grid-12`:

**Section header:** "ACTIVE SETUPS — CHARTS" with a muted subtitle "Only pairs with valid signals (score ≥ 2)"

**Content:** A horizontally scrollable row (or 2-column grid) of setup cards — one per pair that has a pending signal with score ≥2.

Each setup card contains:
1. A TradingView mini widget (height `280px`, light theme, 15m default timeframe, symbol from `TV_CHARTS` symbol map) for that pair
2. Below the chart: a zone info panel with the detected FVG and OB data from the signal:
   - `🟩 FVG Bullish: 1.0820 – 1.0835 (0.3% away, 4H)`
   - `🟥 OB Bearish: 1.0880 – 1.0895 (mitigated)`
   - `Entry: 1.0828 | SL: 1.0810 | TP1: 1.0846`
   - `Confluence: 5/7 — Manipulation — London`

**Populate:** After `loadSignals()` runs in `main.js`, call a new `renderSetupCharts(signals)` function that filters signals where `score ≥ 2 && status === 'pending'` and builds this section. If no signals, show: "Run analysis to see active setups here."

**Symbol map** (reuse from `charts.js` TV_CHARTS — same TradingView symbols):
```js
const SETUP_TV_SYMBOLS = {
  'EUR/USD': 'FX:EURUSD', 'GBP/USD': 'FX:GBPUSD',
  'XAU/USD': 'TVC:GOLD',  'GBP/JPY': 'FX:GBPJPY',
  'USD/JPY': 'FX:USDJPY', 'NAS100':  'NASDAQ:NDX',
  'AUD/USD': 'FX:AUDUSD', 'AUD/CAD': 'FX:AUDCAD',
  'BTC/USD': 'BITSTAMP:BTCUSD',
};
```

---

## Summary of all files to touch

| File | What changes |
|------|-------------|
| `templates/index.html` | Replace sidebar with icon rail HTML; add sub-tabs to journal; add setup charts section; update script references |
| `static/css/style.css` | Icon rail styles; confluence card border animations; sub-tab bar; polaroid card styles; setup charts section |
| `static/js/app.js` | Remove sidebar/hamburger logic; add icon rail tab switching; update layout margin |
| `static/js/main.js` | Confluence border state machine; fire `newSignal` event; add `renderSetupCharts()`; replace risk calculator init with upcoming trades card |
| `static/js/journal.js` | Replace `buildTradeCard()`; add sub-tab switching; handle HIT checkbox; keep Add Trade modal unchanged |
| `static/js/lab.js` | Update `tabSwitch` listener from `lab` → `journal`; sub-tab aware init |
| `app.py` | Verify all needed routes exist; no new routes required if signals API already returns `fvg_zones` and `ob_zones` |

---

## Do not change
- The Add Trade modal form and submission logic
- The Session Diary section
- The Concepts, Progression, Charts, Calendar tabs (only nav icon updates)
- The `analysis.py`, `scheduler.py`, `telegram_bridge.py`, `database.py`, `macro.py` backend files
- The `.env` file
