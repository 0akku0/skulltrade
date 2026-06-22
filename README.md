# SkullTrade — Forex Signal Dashboard

A Flask web dashboard that scans major forex pairs for **ICT / Smart-Money-Concepts** setups, scores each by confluence, shows live prices, and logs trades to a journal. Built to make a disciplined, rules-based trading process repeatable instead of emotional.

> ⚠️ **Work in progress / personal project.** Built for my own trading practice — not financial advice, and not production-hardened.

---

## What it does

- **Signal cards** — one card per pair, laid out in a clean grid, each showing the setup, bias, and a **confluence score** (how many edge factors line up).
- **Live prices** — real-time quotes pulled from the TwelveData API, shown beside each pair.
- **AI read** — uses Google Gemini to generate a short analysis per setup (with automatic API-key rotation to stay within free-tier limits).
- **Trade journal** — confirmed signals flow into a journal; entries are marked "taken" after execution and ranked by confluence + risk/reward.
- **Backtest entry** — a quick panel to log and review historical setups against the same rules.
- **Telegram bridge** — chart screenshots can be sent in and saved for review.

## Tech stack

- **Backend:** Python, Flask
- **Database:** SQLite
- **Data:** TwelveData API (live FX prices), Google Gemini API (analysis)
- **Frontend:** vanilla JS, HTML, CSS
- **Other:** scheduled background refresh, Telegram integration

## Project structure

```
app.py              # Flask app + routes
analysis.py         # signal logic / confluence scoring (ICT/SMC)
database.py         # SQLite layer
macro.py            # macro/session context
scheduler.py        # background price/signal refresh
telegram_bridge.py  # chart-screenshot intake
templates/  static/ # UI
```

## Running locally

1. **Install dependencies**
   ```bash
   pip install -r requirements.txt
   ```
2. **Create a `.env`** in this folder (never commit it):
   ```
   TWELVE_DATA_API_KEY=your_key
   GEMINI_API_KEY=your_key
   TELEGRAM_BOT_TOKEN=your_token
   TELEGRAM_CHAT_ID=your_chat_id
   ACCOUNT_BALANCE=10000
   RISK_PCT=1.5
   ```
3. **Run**
   ```bash
   python app.py        # or: start.bat  (Windows)
   ```
   Open **http://localhost:5000**.

## Screenshots

*(Add a couple of dashboard screenshots here — recruiters look at these first.)*

---

*Strategy reference and change-history live in `_docs/`.*
