# SkullTrade Dashboard — Change 7: Quick Backtest Entry

## Context

Project folder: `skulltrades`

The dashboard already has a Backtesting sub-tab (inside the Journal page) with CSV import and stats charts. This change adds a **Quick Backtest Entry** panel to that sub-tab — a fast way to log a single backtest trade by uploading a chart screenshot and filling a minimal form, without using any AI/Gemini credits.

**Do not modify any other tabs or files beyond what is described here.**

---

## What to build

### Location
Inside `templates/index.html`, find the Backtesting sub-tab content (the section with the CSV drop zone, backtest stats, ML readiness). Add the Quick Backtest Entry panel **above** the CSV import section as the first card.

### The panel layout

Two-column layout inside the card:

**Left column (~45% width) — Screenshot upload:**
- White background area, `aspect-ratio: 4/3`, `border-radius: 8px`, `overflow: hidden`
- Default state: dashed border `2px dashed #333`, centered icon 📷 and text "Upload your TradingView screenshot"
- Once an image is selected: fills the area with the image (`object-fit: cover`)
- Clicking anywhere on the area triggers a hidden `<input type="file" accept=".png,.jpg,.jpeg,.webp">`
- A small "Change" button appears bottom-right of the image once uploaded

**Right column (~55% width) — Fast entry form:**

All fields use dropdowns or number inputs where possible — minimize typing.

```
Pair:        [dropdown — EUR/USD, GBP/USD, XAU/USD, GBP/JPY, USD/JPY, NAS100, AUD/USD, AUD/CAD, BTC/USD]
Direction:   [Long] [Short]  ← two toggle buttons, not a dropdown
Session:     [dropdown — London, New York, Asia]  ← auto-set to current SGT session on open
AMD Phase:   [dropdown — Accumulation, Manipulation, Distribution]  ← auto-set from current SGT time
HTF Bias:    [dropdown — Bullish, Bearish, Neutral]
DOL Side:    [dropdown — Buy Side, Sell Side]

Entry Price: [number input]
SL Price:    [number input]
TP1 Price:   [number input]
TP2 Price:   [number input, optional]
TP3 Price:   [number input, optional]

Result:      [Win TP1] [Win TP2] [Win TP3] [Loss] [BE]  ← toggle buttons
R Achieved:  [auto-calculated: Win TP1=+1, TP2=+2, TP3=+3, Loss=-1, BE=0, shown read-only]

Minutes to result: [number input, optional]

Confluences (7 checkboxes, compact 2-column grid):
  □ C1 DOL    □ C2 SMT
  □ C3 CHOCH  □ C4 FVG
  □ C5 AVP    □ C6 Killzone
  □ C7 News

Score: [auto-calculated live, shown as X/7]

Notes: [textarea, 2 rows, placeholder "Quick notes..."]
```

**Below both columns — action row:**
- "Save Backtest Entry" button (green, full width)
- Small muted text: "Entry saved directly to backtest_trades table — no AI processing used"

---

### Auto-fill on open

When the Quick Backtest Entry panel is first rendered (or when user clicks a "New Entry" reset button):
- Session: auto-detect from current SGT hour using the existing `getActiveSession()` from `app.js`
- AMD Phase: auto-detect from current SGT hour using the existing `updateAMDDisplay()` logic
- Date: today's date (hidden field, sent with submission)
- All other fields: blank

---

### Submission

On "Save Backtest Entry" click:

1. Validate: pair, direction, entry price, SL price, result are required. Show inline error if missing.
2. Build FormData:
   - If screenshot was selected: append the image file as `file`
   - All form fields as JSON-stringified body or individual fields
3. Calculate `sl_pips` from `Math.abs(entry - sl) / pip_size` using the same `PIP_VALUES` object already defined in `main.js` (expose it as `window.PIP_VALUES` so `lab.js` can use it, or duplicate the small object locally)
4. Calculate `confluence_score` = count of checked boxes
5. POST to `/api/backtest/import-single` (new endpoint — see below)
6. On success: show a toast "✅ Backtest entry saved", reset the form (keep pair/session/AMD as-is for fast consecutive entries), clear the screenshot preview
7. On error: show toast with error message

---

### New Flask route needed in `app.py`

```python
@app.route('/api/backtest/import-single', methods=['POST'])
def backtest_import_single():
```

This route accepts `multipart/form-data` (because it may include a screenshot file).

It should:
1. Parse all trade fields from `request.form`
2. If `request.files.get('file')` exists, save the screenshot to `static/screenshots/bt_{timestamp}_{pair}.jpg` and store the path
3. Insert into `backtest_trades` table using the existing `db.insert_backtest_trade()` method (or raw SQL matching the existing `backtest_trades` schema — check `database.py` for the exact column names)
4. Return `{"ok": true, "id": new_id}` on success or `{"ok": false, "error": "..."}` on failure

---

### Styling

Use the existing design system variables (`--bg`, `--card`, `--border`, `--green`, `--text`, etc.).

**Direction toggle buttons** (`Long` / `Short`):
- Default: outlined `border: 1px solid #333`, muted text
- Long active: `background: rgba(0,200,150,0.15)`, `border-color: var(--green)`, green text
- Short active: `background: rgba(255,68,68,0.15)`, `border-color: var(--red)`, red text

**Result toggle buttons** (5 options in a row):
- Same outlined default
- Win active: green tint
- Loss active: red tint
- BE active: grey tint

**Score badge:**
- Shown inline next to "Confluences" label
- `background: rgba(0,200,150,0.1)`, green text, updates live as checkboxes change
- Turns red if score < 2

**Screenshot area hover:** `border-color: var(--green)`, cursor pointer

---

## Summary — files to touch

| File | Change |
|------|--------|
| `templates/index.html` | Add Quick Backtest Entry panel HTML inside the Backtesting sub-tab |
| `static/css/style.css` | Add styles for the quick entry panel, toggle buttons, screenshot area |
| `static/js/lab.js` | Add all JS for the quick entry form: auto-fill, screenshot preview, validation, submission, reset |
| `app.py` | Add `/api/backtest/import-single` route |

## Do not change
- The existing CSV import drop zone
- The backtest stats charts
- The ML readiness bar
- The strategy report section
- Any other tab or file
