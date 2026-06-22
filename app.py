"""
app.py — SkullTrade
Flask application entry point. All API routes defined here.
Serves index.html and exposes JSON endpoints for the frontend.
"""

import os
import json
import csv
import io
from datetime import datetime, date
from flask import Flask, request, jsonify, send_from_directory, render_template
from flask_cors import CORS
from dotenv import load_dotenv

load_dotenv()

import database as db
from macro import get_macro_context, get_all_macro
from analysis import run_all_pairs

app = Flask(
    __name__,
    static_folder=os.path.join(os.path.dirname(__file__), "static"),
    template_folder=os.path.join(os.path.dirname(__file__), "templates"),
)
CORS(app)

SCREENSHOT_DIR = os.path.join(os.path.dirname(__file__), "static", "screenshots")
os.makedirs(SCREENSHOT_DIR, exist_ok=True)

# ─── Calendar cache ───────────────────────────────────────────────────────────
_calendar_cache = {"data": None, "fetched_at": None}
CALENDAR_TTL = 1800  # 30 minutes

# ─── Pages ────────────────────────────────────────────────────────────────────

@app.route("/")
def index():
    return render_template("index.html")


@app.route("/static/<path:path>")
def serve_static(path):
    return send_from_directory(app.static_folder, path)


# ─── Status ──────────────────────────────────────────────────────────────────

@app.route("/api/status")
def status():
    return jsonify({
        "ok": True,
        "time_utc": datetime.utcnow().isoformat(),
        "version": "1.0.0"
    })


# ─── Signals ─────────────────────────────────────────────────────────────────

@app.route("/api/signals")
def get_signals():
    try:
        # Expire stale signals before returning
        db.expire_old_signals()

        today_str = date.today().isoformat()
        today_signals = db.get_signals(date=today_str)
        today_ids = {s["id"] for s in today_signals}

        # Merge in active pending signals from previous sessions (sessions_elapsed < 3)
        active_pending = db.get_active_signals()
        for sig in active_pending:
            if sig["id"] not in today_ids:
                today_signals.append(sig)

        # Attach sessions_elapsed to every signal
        for sig in today_signals:
            sig["sessions_elapsed"] = db.get_sessions_elapsed(sig.get("generated_at", ""))

        return jsonify({"ok": True, "signals": today_signals})
    except Exception as e:
        return jsonify({"ok": False, "error": str(e)}), 500


@app.route("/api/live-prices")
def live_prices():
    """Return latest price for each pair that has active pending signals."""
    api_key = os.getenv("TWELVE_DATA_API_KEY", "")
    if not api_key:
        return jsonify({"prices": {}, "warn": "No TWELVE_DATA_API_KEY set"}), 200

    signals = db.get_active_signals()
    pairs_needed = list({s["pair"] for s in signals if (s.get("confluence_score") or 0) >= 2})
    if not pairs_needed:
        return jsonify({"prices": {}}), 200

    TD_SYMBOL = {
        "EUR/USD": "EUR/USD", "GBP/USD": "GBP/USD", "XAU/USD": "XAU/USD",
        "GBP/JPY": "GBP/JPY", "USD/JPY": "USD/JPY", "AUD/USD": "AUD/USD",
        "AUD/CAD": "AUD/CAD", "NAS100": "NDX", "BTC/USD": "BTC/USD",
    }

    prices = {}
    try:
        import twelvedata as td_lib
        client = td_lib.TDClient(apikey=api_key)
        for pair in pairs_needed:
            try:
                symbol = TD_SYMBOL.get(pair, pair)
                result = client.price(symbol=symbol).as_json()
                price  = float(result.get("price", 0))
                if price > 0:
                    prices[pair] = price
            except Exception as e:
                print(f"[LIVE PRICE] {pair}: {e}")
    except ImportError:
        return jsonify({"prices": {}, "warn": "twelvedata package not installed"}), 200
    except Exception as e:
        print(f"[LIVE PRICES] Error: {e}")

    return jsonify({"prices": prices}), 200


@app.route("/api/signals/<int:signal_id>/status", methods=["POST"])
def update_signal_status(signal_id):
    try:
        data = request.get_json()
        new_status = data.get("status")
        if new_status not in ("taken", "skipped", "pending"):
            return jsonify({"ok": False, "error": "Invalid status"}), 400
        db.update_signal_status(signal_id, new_status)

        # If taken, auto-create a journal entry from the signal
        if new_status == "taken":
            signals = db.get_signals()
            sig = next((s for s in signals if s["id"] == signal_id), None)
            if sig:
                _signal_to_journal(sig)

        return jsonify({"ok": True})
    except Exception as e:
        return jsonify({"ok": False, "error": str(e)}), 500


def _signal_to_journal(sig: dict):
    """Auto-create a journal trade from a signal."""
    try:
        confluences = sig.get("confluences_detail") or {}
        if isinstance(confluences, str):
            confluences = json.loads(confluences)
        trade_data = {
            "trade_date": date.today().isoformat(),
            "time_sgt": datetime.now().strftime("%H:%M"),
            "pair": sig.get("pair"),
            "session": sig.get("session"),
            "amd_phase": sig.get("amd_phase"),
            "direction": sig.get("direction"),
            "htf_bias": sig.get("htf_bias"),
            "confluence_score": sig.get("confluence_score"),
            "entry_price": sig.get("entry_price"),
            "sl_price": sig.get("sl_price"),
            "tp1_price": sig.get("tp1_price"),
            "tp2_price": sig.get("tp2_price"),
            "tp3_price": sig.get("tp3_price"),
            "lot_size": sig.get("lot_size"),
            "ai_comment": sig.get("ai_reasoning"),
            "status": "taken",
            "source": "auto",
            "c1_dol": int(confluences.get("c1_dol", 0)),
            "c2_smt": int(confluences.get("c2_smt", 0)),
            "c3_choch": int(confluences.get("c3_choch", 0)),
            "c4_fvg": int(confluences.get("c4_fvg", 0)),
            "c5_avp": int(confluences.get("c5_avp", 0)),
            "c6_killzone": int(confluences.get("c6_killzone", 0)),
            "c7_news": int(confluences.get("c7_news", 0)),
        }
        db.insert_trade(trade_data)
    except Exception as e:
        print(f"[WARN] Could not auto-create journal from signal: {e}")


# ─── Trades ──────────────────────────────────────────────────────────────────

@app.route("/api/trades", methods=["GET"])
def get_trades():
    try:
        filters = {
            "pair": request.args.get("pair"),
            "session": request.args.get("session"),
            "direction": request.args.get("direction"),
            "result": request.args.get("result"),
            "status": request.args.get("status"),
            "date_from": request.args.get("date_from"),
            "date_to": request.args.get("date_to"),
        }
        filters = {k: v for k, v in filters.items() if v}
        trades = db.get_trades(filters=filters)
        return jsonify({"ok": True, "trades": trades})
    except Exception as e:
        return jsonify({"ok": False, "error": str(e)}), 500


@app.route("/api/trades", methods=["POST"])
def add_trade():
    try:
        data = request.get_json()
        if not data:
            return jsonify({"ok": False, "error": "No data"}), 400
        trade_id = db.insert_trade(data)
        return jsonify({"ok": True, "id": trade_id}), 201
    except Exception as e:
        return jsonify({"ok": False, "error": str(e)}), 500


@app.route("/api/trades/<int:trade_id>", methods=["PUT"])
def update_trade(trade_id):
    try:
        data = request.get_json()
        db.update_trade(trade_id, data)
        return jsonify({"ok": True})
    except Exception as e:
        return jsonify({"ok": False, "error": str(e)}), 500


@app.route("/api/trades/<int:trade_id>", methods=["DELETE"])
def delete_trade(trade_id):
    try:
        db.delete_trade(trade_id)
        return jsonify({"ok": True})
    except Exception as e:
        return jsonify({"ok": False, "error": str(e)}), 500


@app.route("/api/trades/stats")
def trade_stats():
    try:
        stats = db.get_trade_stats()
        return jsonify({"ok": True, "stats": stats})
    except Exception as e:
        return jsonify({"ok": False, "error": str(e)}), 500


# ─── Screenshot upload ────────────────────────────────────────────────────────

@app.route("/api/trades/<int:trade_id>/screenshot", methods=["POST"])
def upload_screenshot(trade_id):
    try:
        if "file" not in request.files:
            return jsonify({"ok": False, "error": "No file"}), 400
        f = request.files["file"]
        ext = os.path.splitext(f.filename)[1].lower()
        if ext not in (".png", ".jpg", ".jpeg", ".webp"):
            return jsonify({"ok": False, "error": "Invalid file type"}), 400
        filename = f"trade_{trade_id}_{int(datetime.utcnow().timestamp())}{ext}"
        path = os.path.join(SCREENSHOT_DIR, filename)
        f.save(path)
        rel_path = f"/static/screenshots/{filename}"
        db.update_trade(trade_id, {"screenshot_path": rel_path})
        return jsonify({"ok": True, "path": rel_path})
    except Exception as e:
        return jsonify({"ok": False, "error": str(e)}), 500


# ─── Session Diary ────────────────────────────────────────────────────────────

@app.route("/api/diary", methods=["GET"])
def get_diary():
    try:
        diaries = db.get_diaries()
        return jsonify({"ok": True, "diaries": diaries})
    except Exception as e:
        return jsonify({"ok": False, "error": str(e)}), 500


@app.route("/api/diary", methods=["POST"])
def add_diary():
    try:
        data = request.get_json()
        diary_id = db.insert_diary(data)
        return jsonify({"ok": True, "id": diary_id}), 201
    except Exception as e:
        return jsonify({"ok": False, "error": str(e)}), 500


@app.route("/api/diary/<int:diary_id>", methods=["PUT"])
def update_diary(diary_id):
    try:
        data = request.get_json()
        db.update_diary(diary_id, data)
        return jsonify({"ok": True})
    except Exception as e:
        return jsonify({"ok": False, "error": str(e)}), 500


# ─── Backtest ─────────────────────────────────────────────────────────────────

@app.route("/api/backtest", methods=["GET"])
def get_backtest():
    try:
        trades = db.get_backtest_trades()
        return jsonify({"ok": True, "trades": trades})
    except Exception as e:
        return jsonify({"ok": False, "error": str(e)}), 500


@app.route("/api/backtest/import", methods=["POST"])
def import_backtest():
    try:
        if "file" not in request.files:
            return jsonify({"ok": False, "error": "No file provided"}), 400
        f = request.files["file"]
        content = f.read().decode("utf-8-sig")
        reader = csv.DictReader(io.StringIO(content))

        inserted = 0
        errors = []
        for i, row in enumerate(reader, 1):
            try:
                trade = _map_csv_row(row)
                db.insert_backtest_trade(trade)
                inserted += 1
            except Exception as e:
                errors.append({"row": i, "error": str(e)})

        return jsonify({"ok": True, "inserted": inserted, "errors": errors})
    except Exception as e:
        return jsonify({"ok": False, "error": str(e)}), 500


def _map_csv_row(row: dict) -> dict:
    """Map CSV columns to backtest_trades schema. Case-insensitive headers."""
    r = {k.strip().lower().replace(" ", "_"): v.strip() for k, v in row.items() if v}

    def _float(key, default=None):
        try:
            return float(r.get(key, default))
        except (TypeError, ValueError):
            return default

    def _int(key, default=0):
        try:
            return int(float(r.get(key, default)))
        except (TypeError, ValueError):
            return default

    return {
        "trade_date": r.get("trade_date") or r.get("date"),
        "pair": r.get("pair"),
        "session": r.get("session"),
        "amd_phase": r.get("amd_phase") or r.get("amd"),
        "direction": r.get("direction"),
        "confluence_score": _int("confluence_score") or _int("confluence"),
        "c1_dol": _int("c1_dol") or _int("c1"),
        "c2_smt": _int("c2_smt") or _int("c2"),
        "c3_choch": _int("c3_choch") or _int("c3"),
        "c4_fvg": _int("c4_fvg") or _int("c4"),
        "c5_avp": _int("c5_avp") or _int("c5"),
        "c6_killzone": _int("c6_killzone") or _int("c6"),
        "c7_news": _int("c7_news") or _int("c7"),
        "entry_price": _float("entry_price") or _float("entry"),
        "sl_pips": _float("sl_pips") or _float("sl"),
        "result": r.get("result"),
        "r_achieved": _float("r_achieved") or _float("r"),
        "minutes_to_result": _int("minutes_to_result") or _int("minutes"),
        "crt_used": _int("crt_used") or _int("crt"),
        "or_used": _int("or_used") or _int("or"),
        "cont_used": _int("cont_used") or _int("continuation"),
        "frvp_used": _int("frvp_used") or _int("frvp"),
        "notes": r.get("notes"),
    }


@app.route("/api/backtest/import-single", methods=["POST"])
def backtest_import_single():
    """Accept a single backtest trade via multipart/form-data (with optional screenshot)."""
    try:
        f = request.form

        def _flt(key, default=None):
            try:
                v = f.get(key)
                return float(v) if v not in (None, "") else default
            except (ValueError, TypeError):
                return default

        def _int(key, default=0):
            try:
                v = f.get(key)
                return int(float(v)) if v not in (None, "") else default
            except (ValueError, TypeError):
                return default

        # Screenshot: save file if provided, append path to notes
        screenshot_note = ""
        if "file" in request.files:
            img = request.files["file"]
            ext = os.path.splitext(img.filename)[1].lower()
            if ext in (".png", ".jpg", ".jpeg", ".webp"):
                pair_clean = (f.get("pair") or "").replace("/", "")
                filename   = f"bt_{int(datetime.utcnow().timestamp())}_{pair_clean}{ext}"
                img.save(os.path.join(SCREENSHOT_DIR, filename))
                screenshot_note = f"[screenshot:/static/screenshots/{filename}]"

        notes_raw = f.get("notes", "")
        notes     = f"{screenshot_note} {notes_raw}".strip() if screenshot_note else notes_raw

        trade = {
            "trade_date":         f.get("trade_date"),
            "pair":               f.get("pair"),
            "session":            f.get("session"),
            "amd_phase":          f.get("amd_phase"),
            "direction":          f.get("direction"),
            "confluence_score":   _int("confluence_score"),
            "c1_dol":             _int("c1_dol"),
            "c2_smt":             _int("c2_smt"),
            "c3_choch":           _int("c3_choch"),
            "c4_fvg":             _int("c4_fvg"),
            "c5_avp":             _int("c5_avp"),
            "c6_killzone":        _int("c6_killzone"),
            "c7_news":            _int("c7_news"),
            "entry_price":        _flt("entry_price"),
            "sl_pips":            _flt("sl_pips"),
            "result":             f.get("result"),
            "r_achieved":         _flt("r_achieved"),
            "minutes_to_result":  _int("minutes_to_result") or None,
            "notes":              notes,
        }

        new_id = db.insert_backtest_trade(trade)
        return jsonify({"ok": True, "id": new_id}), 201
    except Exception as e:
        return jsonify({"ok": False, "error": str(e)}), 500


@app.route("/api/backtest/clear", methods=["POST"])
def clear_backtest():
    try:
        db.clear_backtest_trades()
        return jsonify({"ok": True})
    except Exception as e:
        return jsonify({"ok": False, "error": str(e)}), 500


@app.route("/api/backtest/stats")
def backtest_stats():
    try:
        stats = db.get_backtest_stats()
        return jsonify({"ok": True, "stats": stats})
    except Exception as e:
        return jsonify({"ok": False, "error": str(e)}), 500


# ─── Economic Calendar ────────────────────────────────────────────────────────

@app.route("/api/calendar")
def get_calendar():
    import time
    global _calendar_cache
    try:
        now = time.time()
        if _calendar_cache["data"] and (now - _calendar_cache["fetched_at"]) < CALENDAR_TTL:
            return jsonify({"ok": True, "events": _calendar_cache["data"], "cached": True})

        events = _fetch_forexfactory_calendar()
        _calendar_cache = {"data": events, "fetched_at": now}
        return jsonify({"ok": True, "events": events, "cached": False})
    except Exception as e:
        if _calendar_cache["data"]:
            return jsonify({"ok": True, "events": _calendar_cache["data"], "cached": True, "warn": str(e)})
        return jsonify({"ok": False, "error": str(e), "events": []}), 500


def _fetch_forexfactory_calendar() -> list:
    import requests
    import xml.etree.ElementTree as ET
    from datetime import timezone, timedelta

    headers = {"User-Agent": "Mozilla/5.0 (SkullTrade Dashboard)"}
    url = "https://www.forexfactory.com/ff_cal_thisweek.xml"

    try:
        resp = requests.get(url, headers=headers, timeout=10)
        resp.raise_for_status()
        root = ET.fromstring(resp.content)
    except Exception as e:
        raise RuntimeError(f"ForexFactory fetch failed: {e}")

    SGT = timezone(timedelta(hours=8))
    events = []
    for item in root.findall(".//event"):
        def txt(tag):
            el = item.find(tag)
            return el.text.strip() if el is not None and el.text else ""

        impact = txt("impact")
        currency = txt("currency")
        title = txt("title")
        ev_date = txt("date")
        ev_time = txt("time")
        forecast = txt("forecast")
        previous = txt("previous")
        actual = txt("actual")

        # Convert to SGT
        time_sgt = ev_time
        try:
            if ev_date and ev_time:
                dt_str = f"{ev_date} {ev_time}"
                dt = datetime.strptime(dt_str, "%m-%d-%Y %I:%M%p")
                dt_utc = dt.replace(tzinfo=timezone.utc)
                dt_sgt = dt_utc.astimezone(SGT)
                time_sgt = dt_sgt.strftime("%H:%M")
                ev_date = dt_sgt.strftime("%Y-%m-%d")
        except Exception:
            pass

        events.append({
            "currency": currency,
            "title": title,
            "impact": impact,
            "date": ev_date,
            "time_sgt": time_sgt,
            "forecast": forecast,
            "previous": previous,
            "actual": actual,
        })

    return events


# ─── Macro ────────────────────────────────────────────────────────────────────

@app.route("/api/macro/<pair>")
def macro(pair):
    try:
        data = get_macro_context(pair)
        return jsonify({"ok": True, "macro": data})
    except Exception as e:
        return jsonify({"ok": False, "error": str(e), "macro": {}}), 500


@app.route("/api/macro/all")
def macro_all():
    try:
        return jsonify({"ok": True, "macro": get_all_macro()})
    except Exception as e:
        return jsonify({"ok": False, "error": str(e)}), 500


# ─── Analysis ─────────────────────────────────────────────────────────────────

def auto_push_top3_to_journal():
    """After analysis runs, push top 3 active pending signals to journal as pending entries."""
    try:
        today = date.today().isoformat()

        # Pull all active pending signals across up to 3 sessions
        db.expire_old_signals()
        candidates = [
            s for s in db.get_active_signals()
            if (s.get("confluence_score") or 0) >= 3
            and db.get_sessions_elapsed(s.get("generated_at", "")) < 3
        ]

        def _rr(s):
            try:
                return abs(s["tp1_price"] - s["entry_price"]) / abs(s["sl_price"] - s["entry_price"])
            except Exception:
                return 0

        ranked = sorted(candidates, key=lambda s: (-(s.get("confluence_score") or 0), -_rr(s)))
        top3 = ranked[:3]

        for rank, sig in enumerate(top3, start=1):
            if db.get_trades_by_signal_id(sig["id"], today):
                continue  # already pushed today

            confluences = sig.get("confluences_detail") or {}
            if isinstance(confluences, str):
                confluences = json.loads(confluences)

            db.insert_trade({
                "trade_date":       today,
                "time_sgt":         datetime.now().strftime("%H:%M"),
                "pair":             sig.get("pair"),
                "session":          sig.get("session"),
                "amd_phase":        sig.get("amd_phase"),
                "direction":        sig.get("direction"),
                "htf_bias":         sig.get("htf_bias"),
                "confluence_score": sig.get("confluence_score"),
                "entry_price":      sig.get("entry_price"),
                "sl_price":         sig.get("sl_price"),
                "tp1_price":        sig.get("tp1_price"),
                "tp2_price":        sig.get("tp2_price"),
                "tp3_price":        sig.get("tp3_price"),
                "lot_size":         sig.get("lot_size"),
                "status":           "pending",
                "source":           "auto",
                "ai_comment":       (
                    f"Auto-push: Signal #{sig['id']} — "
                    f"Core {sig.get('confluence_score')}/5 — Rank #{rank}"
                ),
                "signal_id":        sig["id"],
                "c1_dol":   int(confluences.get("c1_dol",   0)),
                "c2_smt":   int(confluences.get("c2_smt",   0)),
                "c3_choch": int(confluences.get("c3_choch", 0)),
                "c4_fvg":   int(confluences.get("c4_fvg",   0)),
                "c5_avp":   int(confluences.get("c5_avp",   0)),
                "c6_killzone": int(confluences.get("c6_killzone", 0)),
                "c7_news":  int(confluences.get("c7_news",  0)),
            })
            print(f"[AUTO-PUSH] Rank #{rank}: {sig.get('pair')} {sig.get('direction')} "
                  f"score={sig.get('confluence_score')}")
    except Exception as e:
        print(f"[WARN] auto_push_top3_to_journal: {e}")


def _run_analysis_and_push():
    """Run analysis then auto-push top signals to journal."""
    run_all_pairs()
    auto_push_top3_to_journal()


@app.route("/api/run-analysis", methods=["POST"])
def run_analysis():
    try:
        import threading
        t = threading.Thread(target=_run_analysis_and_push, daemon=True)
        t.start()
        return jsonify({"ok": True, "message": "Analysis started in background"})
    except Exception as e:
        return jsonify({"ok": False, "error": str(e)}), 500


# ─── Trial Stats ──────────────────────────────────────────────────────────────

@app.route("/api/trial-stats", methods=["GET"])
def get_trial_stats():
    try:
        stats = db.get_trial_stats()
        return jsonify({"ok": True, "stats": stats})
    except Exception as e:
        return jsonify({"ok": False, "error": str(e)}), 500


@app.route("/api/trial-stats", methods=["POST"])
def log_trial_stat():
    try:
        data = request.get_json()
        item = data.get("item_name")
        result = data.get("result")
        if not item or result not in ("win", "loss", "skip"):
            return jsonify({"ok": False, "error": "Invalid data"}), 400
        stat_id = db.log_trial(item, result, data.get("trade_id"))
        return jsonify({"ok": True, "id": stat_id}), 201
    except Exception as e:
        return jsonify({"ok": False, "error": str(e)}), 500


# ---- ML Readiness -------------------------------------------------------

@app.route("/api/ml-readiness")
def ml_readiness():
    try:
        total = db.get_total_trades_count()
        target = 200
        pct = min(round(total / target * 100, 1), 100)
        return jsonify({
            "ok": True,
            "total": total,
            "target": target,
            "percent": pct,
            "ready": total >= target
        })
    except Exception as e:
        return jsonify({"ok": False, "error": str(e)}), 500


# ---- Entry ---------------------------------------------------------------

if __name__ == "__main__":
    print("=" * 50)
    print("  SkullTrade Dashboard -- Starting...")
    print("  http://localhost:5000")
    print("=" * 50)

    try:
        from scheduler import start_scheduler
        from telegram_bridge import start_reply_listener
        start_scheduler()
        start_reply_listener()
    except Exception as e:
        print(f"[WARN] Could not start scheduler/telegram: {e}")

    app.run(host="0.0.0.0", port=5000, debug=False, use_reloader=False)
 