# SkullTrade Dashboard — Change 8: Confirm to Journal Flow

## Context

Project folder: `skulltrades`

This change connects the "Trades Upcoming Today" card (homepage) to the Journal tab. When Akash checks confirmation boxes in the Upcoming Trades card, he can push those trades to the journal as pre-loaded pending entries. He then marks them as "Taken" in the journal after actually executing them. Ranking throughout is by confluence score (desc) then RR (desc) — not alphabetically by pair.

**Do not modify any other tabs or files beyond what is described here.**

---

## Part 1 — Ranking fix (Upcoming Trades card)

**File: `static/js/main.js`**

In `renderUpcomingTrades(signals)`, the signals are currently sorted by `confluence_score` descending. Add RR as a tiebreaker:

```js
// Sort: confluence_score DESC, then estimated RR DESC
const ranked = filtered.sort((a, b) => {
  if (b.confluence_score !== a.confluence_score) return b.confluence_score - a.confluence_score;
  const rrA = a.tp1_price && a.entry_price && a.sl_price
    ? Math.abs(a.tp1_price - a.entry_price) / Math.abs(a.sl_price - a.entry_price) : 0;
  const rrB = b.tp1_price && b.entry_price && b.sl_price
    ? Math.abs(b.tp1_price - b.entry_price) / Math.abs(b.sl_price - b.entry_price) : 0;
  return rrB - rrA;
});
```

Replace any existing `.sort()` in `renderUpcomingTrades` with this.

---

## Part 2 — "Send to Journal" button in Upcoming Trades card

**File: `templates/index.html`**

At the bottom of `#card-upcoming-trades` (below the summary line), add:

```html
<button id="btn-send-to-journal" class="btn-send-journal" style="display:none">
  Send Confirmed Trades to Journal →
</button>
<div id="send-journal-status" class="muted text-sm" style="margin-top:6px"></div>
```

**File: `static/js/main.js`**

In `renderUpcomingTrades`, after the confirmation checkbox event listeners are set up:

1. Show/hide the "Send to Journal" button based on whether any checkbox is checked:
```js
function syncSendButton() {
  const anyChecked = row.querySelectorAll('.upcoming-confirm-cb:checked').length > 0;
  document.getElementById('btn-send-to-journal').style.display = anyChecked ? 'block' : 'none';
}
// Call syncSendButton() inside each checkbox's change listener
```

2. Add the button click handler (attach once, outside the render loop):
```js
document.getElementById('btn-send-to-journal').onclick = async () => {
  const checked = [...document.querySelectorAll('.upcoming-confirm-cb:checked')];
  if (!checked.length) return;

  const statusEl = document.getElementById('send-journal-status');
  statusEl.textContent = 'Saving...';

  let saved = 0;
  for (const cb of checked) {
    const sigId = cb.dataset.sigId;
    const sig = signalsData.find(s => String(s.id) === String(sigId));
    if (!sig) continue;
    try {
      await API.post('/api/trades', {
        pair:             sig.pair,
        direction:        sig.direction,
        session:          sig.session,
        amd_phase:        sig.amd_phase,
        entry_price:      sig.entry_price,
        sl_price:         sig.sl_price,
        tp1_price:        sig.tp1_price,
        tp2_price:        sig.tp2_price,
        lot_size:         sig.lot_size,
        confluence_score: sig.confluence_score,
        status:           'pending',   // not taken yet
        result:           null,
        r_achieved:       null,
        notes:            `Signal #${sig.id} — Score ${sig.confluence_score}/7`,
        signal_id:        sig.id,
      });
      saved++;
    } catch (e) { /* skip failed */ }
  }

  statusEl.textContent = `✅ ${saved} trade${saved !== 1 ? 's' : ''} sent to Journal`;
  setTimeout(() => { statusEl.textContent = ''; }, 4000);
};
```

---

## Part 3 — Journal: "Taken" checkbox + ranking by score/RR

**File: `static/js/journal.js`**

### 3a — Sort trades by score DESC, RR DESC

In the function that fetches and renders trades (wherever `loadTrades()` or `renderTrades()` builds the grid), sort before rendering:

```js
trades.sort((a, b) => {
  // Taken trades sink to the bottom
  const takenA = a.status === 'taken' ? 1 : 0;
  const takenB = b.status === 'taken' ? 1 : 0;
  if (takenA !== takenB) return takenA - takenB;
  // Then by confluence score DESC
  if ((b.confluence_score || 0) !== (a.confluence_score || 0))
    return (b.confluence_score || 0) - (a.confluence_score || 0);
  // Then by r_achieved DESC (proxy for RR target hit)
  return (b.r_achieved || 0) - (a.r_achieved || 0);
});
```

### 3b — "Taken" checkbox on each trade card

In `buildTradeCard(trade)` (the polaroid card builder), add a "Taken" checkbox in the card footer area next to the existing HIT checkbox:

```html
<label class="trade-taken-label">
  <input type="checkbox" class="trade-taken-cb" data-id="${trade.id}"
    ${trade.status === 'taken' ? 'checked' : ''}>
  Taken
</label>
```

- When checked: call `PUT /api/trades/${trade.id}` with `{ status: 'taken' }` — mark that Akash actually executed this trade
- When unchecked: call `PUT /api/trades/${trade.id}` with `{ status: 'pending' }` — unmark
- The left border color on the card should update live: `transparent` if not taken, green/red/grey based on result if taken (this is the existing polaroid card border logic)
- After toggling, re-sort and re-render the grid so taken trades move to the bottom

### 3c — "Pending" badge on not-yet-taken cards

On cards where `status !== 'taken'`, show a small muted badge top-left: `"⏳ Pending"` — so Akash can quickly see which setups he hasn't acted on yet.

---

## Part 4 — Flask route: accept `signal_id` field

**File: `app.py`**

In the `POST /api/trades` route, ensure `signal_id` is accepted as an optional field and stored in the `trades` table. Check `database.py` for the `trades` schema — if `signal_id` column doesn't exist, add it:

```python
# In database.py, inside create_tables() or the trades CREATE TABLE statement:
signal_id INTEGER DEFAULT NULL,
```

If you need to add it to an existing DB, add a migration:
```python
try:
    self.conn.execute("ALTER TABLE trades ADD COLUMN signal_id INTEGER DEFAULT NULL")
    self.conn.commit()
except Exception:
    pass  # Column already exists
```

---

## Summary — files to touch

| File | Change |
|------|--------|
| `static/js/main.js` | Sort upcoming trades by score+RR; show/hide Send button; Send to Journal click handler |
| `static/js/journal.js` | Sort trades by taken→score→RR; add Taken checkbox; re-sort on toggle |
| `templates/index.html` | Add Send to Journal button + status text to upcoming trades card |
| `static/css/style.css` | Style `.btn-send-journal` (green outlined button) and `.trade-taken-label` |
| `app.py` | Accept `signal_id` in POST /api/trades |
| `database.py` | Add `signal_id` column to trades table if missing |

## Do not change
- The existing Add Trade modal
- The signal generation logic
- The backtest tab
- Any other tab
