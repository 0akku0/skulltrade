"""
database.py — SkullTrade
SQLite setup and all CRUD helpers. Tables are created on first import.
"""

import sqlite3
import json
import os
from datetime import datetime

DB_PATH = os.path.join(os.path.dirname(__file__), "skulltrade.db")


def get_conn():
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA journal_mode=WAL")
    return conn


def init_db():
    """Create all tables if they don't exist."""
    with get_conn() as conn:
        conn.executescript("""
            CREATE TABLE IF NOT EXISTS trades (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                trade_date TEXT,
                time_sgt TEXT,
                pair TEXT,
                session TEXT,
                amd_phase TEXT,
                direction TEXT,
                htf_bias TEXT,
                dol_side TEXT,
                c1_dol INTEGER DEFAULT 0,
                c2_smt INTEGER DEFAULT 0,
                c3_choch INTEGER DEFAULT 0,
                c4_fvg INTEGER DEFAULT 0,
                c5_avp INTEGER DEFAULT 0,
                c6_killzone INTEGER DEFAULT 0,
                c7_news INTEGER DEFAULT 0,
                confluence_score INTEGER,
                entry_price REAL,
                sl_price REAL,
                sl_pips REAL,
                tp1_price REAL,
                tp2_price REAL,
                tp3_price REAL,
                lot_size REAL,
                result TEXT,
                r_achieved REAL,
                minutes_to_result INTEGER,
                crt_used INTEGER DEFAULT 0,
                or_used INTEGER DEFAULT 0,
                cont_used INTEGER DEFAULT 0,
                frvp_used INTEGER DEFAULT 0,
                status TEXT DEFAULT 'pending',
                ai_comment TEXT,
                trader_comment TEXT,
                screenshot_path TEXT,
                mistake_tags TEXT,
                entry_efficiency REAL,
                source TEXT DEFAULT 'manual'
            );

            CREATE TABLE IF NOT EXISTS session_diary (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                diary_date TEXT,
                session TEXT,
                pre_notes TEXT,
                post_notes TEXT,
                emotional_state TEXT,
                daily_rating INTEGER
            );

            CREATE TABLE IF NOT EXISTS trial_stats (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                item_name TEXT,
                result TEXT,
                trade_id INTEGER,
                logged_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            );

            CREATE TABLE IF NOT EXISTS backtest_trades (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                trade_date TEXT,
                pair TEXT,
                session TEXT,
                amd_phase TEXT,
                direction TEXT,
                confluence_score INTEGER,
                c1_dol INTEGER, c2_smt INTEGER, c3_choch INTEGER,
                c4_fvg INTEGER, c5_avp INTEGER, c6_killzone INTEGER, c7_news INTEGER,
                entry_price REAL,
                sl_pips REAL,
                result TEXT,
                r_achieved REAL,
                minutes_to_result INTEGER,
                crt_used INTEGER, or_used INTEGER, cont_used INTEGER, frvp_used INTEGER,
                notes TEXT
            );

            CREATE TABLE IF NOT EXISTS signals (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                generated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                pair TEXT,
                session TEXT,
                direction TEXT,
                entry_price REAL,
                sl_price REAL,
                tp1_price REAL,
                tp2_price REAL,
                tp3_price REAL,
                lot_size REAL,
                confluence_score INTEGER,
                confluences_detail TEXT,
                ai_reasoning TEXT,
                status TEXT DEFAULT 'pending',
                amd_phase TEXT,
                htf_bias TEXT,
                fvg_zones TEXT,
                ob_zones TEXT
            );
        """)
    # Safe schema migrations
    with get_conn() as conn:
        for col, typedef in [("signal_id", "INTEGER DEFAULT NULL")]:
            try:
                conn.execute(f"ALTER TABLE trades ADD COLUMN {col} {typedef}")
                conn.commit()
            except Exception:
                pass  # already exists
    print(f"[DB] Initialized: {DB_PATH}")


# ─── Trades ───────────────────────────────────────────────────────────────────

def insert_trade(data: dict) -> int:
    cols = [
        "trade_date", "time_sgt", "pair", "session", "amd_phase", "direction",
        "htf_bias", "dol_side", "c1_dol", "c2_smt", "c3_choch", "c4_fvg",
        "c5_avp", "c6_killzone", "c7_news", "confluence_score", "entry_price",
        "sl_price", "sl_pips", "tp1_price", "tp2_price", "tp3_price", "lot_size",
        "result", "r_achieved", "minutes_to_result", "crt_used", "or_used",
        "cont_used", "frvp_used", "status", "ai_comment", "trader_comment",
        "screenshot_path", "mistake_tags", "entry_efficiency", "source", "signal_id"
    ]
    filtered = {k: data.get(k) for k in cols if k in data}
    if "mistake_tags" in filtered and isinstance(filtered["mistake_tags"], list):
        filtered["mistake_tags"] = json.dumps(filtered["mistake_tags"])
    placeholders = ", ".join("?" * len(filtered))
    col_names = ", ".join(filtered.keys())
    with get_conn() as conn:
        cur = conn.execute(
            f"INSERT INTO trades ({col_names}) VALUES ({placeholders})",
            list(filtered.values())
        )
        return cur.lastrowid


def get_trades(filters: dict = None) -> list:
    query = "SELECT * FROM trades WHERE 1=1"
    params = []
    if filters:
        if filters.get("pair"):
            query += " AND pair = ?"
            params.append(filters["pair"])
        if filters.get("session"):
            query += " AND session = ?"
            params.append(filters["session"])
        if filters.get("direction"):
            query += " AND direction = ?"
            params.append(filters["direction"])
        if filters.get("result"):
            query += " AND result = ?"
            params.append(filters["result"])
        if filters.get("status"):
            query += " AND status = ?"
            params.append(filters["status"])
        if filters.get("date_from"):
            query += " AND trade_date >= ?"
            params.append(filters["date_from"])
        if filters.get("date_to"):
            query += " AND trade_date <= ?"
            params.append(filters["date_to"])
    query += " ORDER BY created_at DESC"
    with get_conn() as conn:
        rows = conn.execute(query, params).fetchall()
    return [_row_to_dict(r) for r in rows]


def get_trade(trade_id: int) -> dict:
    with get_conn() as conn:
        row = conn.execute("SELECT * FROM trades WHERE id = ?", (trade_id,)).fetchone()
    return _row_to_dict(row) if row else None


def update_trade(trade_id: int, data: dict) -> bool:
    allowed = [
        "trade_date", "time_sgt", "pair", "session", "amd_phase", "direction",
        "htf_bias", "dol_side", "c1_dol", "c2_smt", "c3_choch", "c4_fvg",
        "c5_avp", "c6_killzone", "c7_news", "confluence_score", "entry_price",
        "sl_price", "sl_pips", "tp1_price", "tp2_price", "tp3_price", "lot_size",
        "result", "r_achieved", "minutes_to_result", "crt_used", "or_used",
        "cont_used", "frvp_used", "status", "ai_comment", "trader_comment",
        "screenshot_path", "mistake_tags", "entry_efficiency"
    ]
    filtered = {k: data[k] for k in allowed if k in data}
    if "mistake_tags" in filtered and isinstance(filtered["mistake_tags"], list):
        filtered["mistake_tags"] = json.dumps(filtered["mistake_tags"])
    if not filtered:
        return False
    set_clause = ", ".join(f"{k} = ?" for k in filtered)
    with get_conn() as conn:
        conn.execute(
            f"UPDATE trades SET {set_clause} WHERE id = ?",
            list(filtered.values()) + [trade_id]
        )
    return True


def delete_trade(trade_id: int) -> bool:
    with get_conn() as conn:
        conn.execute("DELETE FROM trades WHERE id = ?", (trade_id,))
    return True


def get_trade_stats() -> dict:
    with get_conn() as conn:
        all_trades = conn.execute(
            "SELECT * FROM trades WHERE status = 'taken' ORDER BY created_at ASC"
        ).fetchall()

    trades = [_row_to_dict(r) for r in all_trades]
    if not trades:
        return _empty_stats()

    wins = [t for t in trades if t.get("r_achieved") and t["r_achieved"] > 0]
    losses = [t for t in trades if t.get("r_achieved") and t["r_achieved"] <= 0]
    total = len(trades)
    win_count = len(wins)
    loss_count = len(losses)
    win_rate = round((win_count / total) * 100, 1) if total else 0

    r_values = [t["r_achieved"] for t in trades if t.get("r_achieved") is not None]
    total_r = round(sum(r_values), 2)
    avg_r = round(total_r / len(r_values), 2) if r_values else 0

    # Max consecutive losses
    max_consec = 0
    cur_consec = 0
    for t in trades:
        if t.get("r_achieved") is not None and t["r_achieved"] <= 0:
            cur_consec += 1
            max_consec = max(max_consec, cur_consec)
        else:
            cur_consec = 0

    # Equity curve (cumulative R)
    equity = []
    cum = 0
    for t in trades:
        if t.get("r_achieved") is not None:
            cum += t["r_achieved"]
            equity.append({"trade_id": t["id"], "cumulative_r": round(cum, 2),
                           "pair": t.get("pair"), "date": t.get("trade_date")})

    # Max drawdown
    peak = 0
    max_dd = 0
    for e in equity:
        if e["cumulative_r"] > peak:
            peak = e["cumulative_r"]
        dd = peak - e["cumulative_r"]
        if dd > max_dd:
            max_dd = dd

    # By pair
    pairs = {}
    for t in trades:
        p = t.get("pair", "Unknown")
        if p not in pairs:
            pairs[p] = {"wins": 0, "total": 0}
        pairs[p]["total"] += 1
        if t.get("r_achieved") and t["r_achieved"] > 0:
            pairs[p]["wins"] += 1
    pair_stats = {p: {"win_rate": round(v["wins"] / v["total"] * 100, 1),
                      "total": v["total"]} for p, v in pairs.items()}
    best_pair = max(pair_stats, key=lambda p: pair_stats[p]["win_rate"]) if pair_stats else None

    # By session
    sessions = {}
    for t in trades:
        s = t.get("session", "Unknown")
        if s not in sessions:
            sessions[s] = {"wins": 0, "total": 0}
        sessions[s]["total"] += 1
        if t.get("r_achieved") and t["r_achieved"] > 0:
            sessions[s]["wins"] += 1
    session_stats = {s: {"win_rate": round(v["wins"] / v["total"] * 100, 1),
                         "total": v["total"]} for s, v in sessions.items()}

    # By confluence score
    conf_stats = {}
    for t in trades:
        c = t.get("confluence_score")
        if c is not None:
            if c not in conf_stats:
                conf_stats[c] = {"wins": 0, "total": 0}
            conf_stats[c]["total"] += 1
            if t.get("r_achieved") and t["r_achieved"] > 0:
                conf_stats[c]["wins"] += 1
    confluence_wr = {str(k): round(v["wins"] / v["total"] * 100, 1)
                     for k, v in conf_stats.items()}

    # R distribution
    r_dist = {"-2_or_worse": 0, "-1": 0, "be": 0, "1": 0, "2": 0, "3_plus": 0}
    for t in trades:
        r = t.get("r_achieved")
        if r is None:
            continue
        if r <= -2:
            r_dist["-2_or_worse"] += 1
        elif r < 0:
            r_dist["-1"] += 1
        elif r == 0:
            r_dist["be"] += 1
        elif r < 1.5:
            r_dist["1"] += 1
        elif r < 2.5:
            r_dist["2"] += 1
        else:
            r_dist["3_plus"] += 1

    # Mistake tags
    mistake_counts = {}
    for t in trades:
        tags = t.get("mistake_tags")
        if tags:
            try:
                tag_list = json.loads(tags) if isinstance(tags, str) else tags
                for tag in tag_list:
                    mistake_counts[tag] = mistake_counts.get(tag, 0) + 1
            except Exception:
                pass

    # Win rate by hour
    hour_stats = {}
    for t in trades:
        time_sgt = t.get("time_sgt", "")
        if time_sgt:
            try:
                hour = int(time_sgt.split(":")[0])
                if hour not in hour_stats:
                    hour_stats[hour] = {"wins": 0, "total": 0}
                hour_stats[hour]["total"] += 1
                if t.get("r_achieved") and t["r_achieved"] > 0:
                    hour_stats[hour]["wins"] += 1
            except Exception:
                pass
    hour_wr = {str(h): round(v["wins"] / v["total"] * 100, 1)
               for h, v in hour_stats.items()}

    # Rolling 20-trade win rate
    rolling_wr = []
    for i, t in enumerate(trades):
        window = trades[max(0, i - 19): i + 1]
        w = sum(1 for x in window if x.get("r_achieved") and x["r_achieved"] > 0)
        rolling_wr.append(round(w / len(window) * 100, 1))

    avg_efficiency = None
    eff_values = [t["entry_efficiency"] for t in trades if t.get("entry_efficiency") is not None]
    if eff_values:
        avg_efficiency = round(sum(eff_values) / len(eff_values), 1)

    return {
        "total": total,
        "wins": win_count,
        "losses": loss_count,
        "win_rate": win_rate,
        "total_r": total_r,
        "avg_r": avg_r,
        "max_consecutive_losses": max_consec,
        "max_drawdown_r": round(max_dd, 2),
        "equity_curve": equity,
        "pair_stats": pair_stats,
        "best_pair": best_pair,
        "session_stats": session_stats,
        "confluence_wr": confluence_wr,
        "r_distribution": r_dist,
        "mistake_counts": mistake_counts,
        "hour_wr": hour_wr,
        "rolling_win_rate": rolling_wr,
        "avg_entry_efficiency": avg_efficiency,
    }


def _empty_stats() -> dict:
    return {
        "total": 0, "wins": 0, "losses": 0, "win_rate": 0,
        "total_r": 0, "avg_r": 0, "max_consecutive_losses": 0,
        "max_drawdown_r": 0, "equity_curve": [], "pair_stats": {},
        "best_pair": None, "session_stats": {}, "confluence_wr": {},
        "r_distribution": {}, "mistake_counts": {}, "hour_wr": {},
        "rolling_win_rate": [], "avg_entry_efficiency": None,
    }


# ─── Session Diary ────────────────────────────────────────────────────────────

def insert_diary(data: dict) -> int:
    with get_conn() as conn:
        cur = conn.execute(
            """INSERT INTO session_diary
               (diary_date, session, pre_notes, post_notes, emotional_state, daily_rating)
               VALUES (?, ?, ?, ?, ?, ?)""",
            (data.get("diary_date"), data.get("session"), data.get("pre_notes"),
             data.get("post_notes"), data.get("emotional_state"), data.get("daily_rating"))
        )
        return cur.lastrowid


def get_diaries() -> list:
    with get_conn() as conn:
        rows = conn.execute(
            "SELECT * FROM session_diary ORDER BY diary_date DESC, id DESC"
        ).fetchall()
    return [_row_to_dict(r) for r in rows]


def update_diary(diary_id: int, data: dict) -> bool:
    allowed = ["pre_notes", "post_notes", "emotional_state", "daily_rating"]
    filtered = {k: data[k] for k in allowed if k in data}
    if not filtered:
        return False
    set_clause = ", ".join(f"{k} = ?" for k in filtered)
    with get_conn() as conn:
        conn.execute(
            f"UPDATE session_diary SET {set_clause} WHERE id = ?",
            list(filtered.values()) + [diary_id]
        )
    return True


# ─── Trial Stats ──────────────────────────────────────────────────────────────

def log_trial(item_name: str, result: str, trade_id: int = None) -> int:
    with get_conn() as conn:
        cur = conn.execute(
            "INSERT INTO trial_stats (item_name, result, trade_id) VALUES (?, ?, ?)",
            (item_name, result, trade_id)
        )
        return cur.lastrowid


def get_trial_stats() -> dict:
    with get_conn() as conn:
        rows = conn.execute("SELECT * FROM trial_stats ORDER BY logged_at DESC").fetchall()
    data = [_row_to_dict(r) for r in rows]
    items = ["CRT", "OR", "Continuation", "FRVP"]
    stats = {}
    for item in items:
        item_rows = [r for r in data if r["item_name"] == item]
        wins = sum(1 for r in item_rows if r["result"] == "win")
        losses = sum(1 for r in item_rows if r["result"] == "loss")
        skips = sum(1 for r in item_rows if r["result"] == "skip")
        total = wins + losses
        stats[item] = {
            "wins": wins, "losses": losses, "skips": skips,
            "win_rate": round(wins / total * 100, 1) if total else 0,
            "recent": [r["result"] for r in item_rows[:10]]
        }
    return stats


# ─── Signals ──────────────────────────────────────────────────────────────────

def insert_signal(data: dict) -> int:
    for field in ["confluences_detail", "fvg_zones", "ob_zones"]:
        if field in data and not isinstance(data[field], str):
            data[field] = json.dumps(data[field])
    cols = [
        "pair", "session", "direction", "entry_price", "sl_price",
        "tp1_price", "tp2_price", "tp3_price", "lot_size", "confluence_score",
        "confluences_detail", "ai_reasoning", "status", "amd_phase",
        "htf_bias", "fvg_zones", "ob_zones"
    ]
    filtered = {k: data.get(k) for k in cols if k in data}
    placeholders = ", ".join("?" * len(filtered))
    col_names = ", ".join(filtered.keys())
    with get_conn() as conn:
        cur = conn.execute(
            f"INSERT INTO signals ({col_names}) VALUES ({placeholders})",
            list(filtered.values())
        )
        return cur.lastrowid


def get_signals(date: str = None) -> list:
    query = "SELECT * FROM signals"
    params = []
    if date:
        query += " WHERE DATE(generated_at) = ?"
        params.append(date)
    query += " ORDER BY generated_at DESC"
    with get_conn() as conn:
        rows = conn.execute(query, params).fetchall()
    return [_row_to_dict(r) for r in rows]


def get_active_signals() -> list:
    """Return all pending signals (no date filter) for expiry/multi-session logic."""
    with get_conn() as conn:
        rows = conn.execute(
            "SELECT * FROM signals WHERE status = 'pending' ORDER BY generated_at DESC"
        ).fetchall()
    return [_row_to_dict(r) for r in rows]


def update_signal_status(signal_id: int, status: str) -> bool:
    with get_conn() as conn:
        conn.execute(
            "UPDATE signals SET status = ? WHERE id = ?", (status, signal_id)
        )
    return True


# Session-open times in SGT (hour, minute) — London, NY, Asia
_SESSION_OPENS_SGT = [(14, 0), (19, 0), (22, 0)]


def get_sessions_elapsed(created_at_str: str) -> int:
    """Count how many session opens (London/NY/Asia) have occurred since created_at (SGT)."""
    from datetime import datetime, timezone, timedelta
    SGT = timezone(timedelta(hours=8))
    try:
        ts = str(created_at_str or "").replace("Z", "+00:00")
        created = datetime.fromisoformat(ts)
        if created.tzinfo is None:
            created = created.replace(tzinfo=timezone.utc)
        created_sgt = created.astimezone(SGT)
        now_sgt = datetime.now(SGT)
        count = 0
        check_date = created_sgt.date()
        end_date = now_sgt.date()
        from datetime import timedelta as td, date as date_type
        while check_date <= end_date:
            for (h, m) in _SESSION_OPENS_SGT:
                session_dt = datetime(check_date.year, check_date.month, check_date.day,
                                      h, m, tzinfo=SGT)
                if created_sgt < session_dt <= now_sgt:
                    count += 1
            check_date += td(days=1)
        return count
    except Exception as e:
        print(f"[WARN] get_sessions_elapsed: {e}")
        return 0


def expire_old_signals() -> int:
    """Mark pending signals with ≥3 session opens elapsed as 'expired'. Returns count expired."""
    expired = 0
    pending = get_active_signals()
    for sig in pending:
        if get_sessions_elapsed(sig.get("generated_at", "")) >= 3:
            update_signal_status(sig["id"], "expired")
            expired += 1
    return expired


def get_trades_by_signal_id(signal_id: int, trade_date: str = None):
    """Return first trade row matching signal_id (and optionally trade_date), or None."""
    query = "SELECT id FROM trades WHERE signal_id = ?"
    params = [signal_id]
    if trade_date:
        query += " AND trade_date = ?"
        params.append(trade_date)
    with get_conn() as conn:
        return conn.execute(query, params).fetchone()


# ─── Backtest ─────────────────────────────────────────────────────────────────

def insert_backtest_trade(data: dict) -> int:
    cols = [
        "trade_date", "pair", "session", "amd_phase", "direction",
        "confluence_score", "c1_dol", "c2_smt", "c3_choch", "c4_fvg",
        "c5_avp", "c6_killzone", "c7_news", "entry_price", "sl_pips",
        "result", "r_achieved", "minutes_to_result",
        "crt_used", "or_used", "cont_used", "frvp_used", "notes"
    ]
    filtered = {k: data.get(k) for k in cols if k in data}
    placeholders = ", ".join("?" * len(filtered))
    col_names = ", ".join(filtered.keys())
    with get_conn() as conn:
        cur = conn.execute(
            f"INSERT INTO backtest_trades ({col_names}) VALUES ({placeholders})",
            list(filtered.values())
        )
        return cur.lastrowid


def get_backtest_trades() -> list:
    with get_conn() as conn:
        rows = conn.execute(
            "SELECT * FROM backtest_trades ORDER BY trade_date DESC"
        ).fetchall()
    return [_row_to_dict(r) for r in rows]


def clear_backtest_trades() -> bool:
    with get_conn() as conn:
        conn.execute("DELETE FROM backtest_trades")
    return True


def get_backtest_stats() -> dict:
    with get_conn() as conn:
        rows = conn.execute(
            "SELECT * FROM backtest_trades ORDER BY trade_date ASC"
        ).fetchall()
    trades = [_row_to_dict(r) for r in rows]
    if not trades:
        return _empty_stats()

    wins = [t for t in trades if t.get("r_achieved") and t["r_achieved"] > 0]
    losses = [t for t in trades if t.get("r_achieved") and t["r_achieved"] <= 0]
    total = len(trades)
    win_rate = round(len(wins) / total * 100, 1) if total else 0

    r_values = [t["r_achieved"] for t in trades if t.get("r_achieved") is not None]
    total_r = round(sum(r_values), 2)
    avg_r = round(total_r / len(r_values), 2) if r_values else 0

    equity = []
    cum = 0
    for t in trades:
        if t.get("r_achieved") is not None:
            cum += t["r_achieved"]
            equity.append({"cumulative_r": round(cum, 2), "date": t.get("trade_date")})

    # By pair
    pairs = {}
    for t in trades:
        p = t.get("pair", "Unknown")
        if p not in pairs:
            pairs[p] = {"wins": 0, "total": 0}
        pairs[p]["total"] += 1
        if t.get("r_achieved") and t["r_achieved"] > 0:
            pairs[p]["wins"] += 1
    pair_stats = {p: {"win_rate": round(v["wins"] / v["total"] * 100, 1),
                      "total": v["total"]} for p, v in pairs.items()}

    # By session
    sessions = {}
    for t in trades:
        s = t.get("session", "Unknown")
        if s not in sessions:
            sessions[s] = {"wins": 0, "total": 0}
        sessions[s]["total"] += 1
        if t.get("r_achieved") and t["r_achieved"] > 0:
            sessions[s]["wins"] += 1
    session_stats = {s: {"win_rate": round(v["wins"] / v["total"] * 100, 1),
                         "total": v["total"]} for s, v in sessions.items()}

    # By AMD
    amd = {}
    for t in trades:
        a = t.get("amd_phase", "Unknown")
        if a not in amd:
            amd[a] = {"wins": 0, "total": 0}
        amd[a]["total"] += 1
        if t.get("r_achieved") and t["r_achieved"] > 0:
            amd[a]["wins"] += 1
    amd_stats = {a: {"win_rate": round(v["wins"] / v["total"] * 100, 1),
                     "total": v["total"]} for a, v in amd.items()}

    # By confluence
    conf_stats = {}
    for t in trades:
        c = t.get("confluence_score")
        if c is not None:
            if c not in conf_stats:
                conf_stats[c] = {"wins": 0, "total": 0}
            conf_stats[c]["total"] += 1
            if t.get("r_achieved") and t["r_achieved"] > 0:
                conf_stats[c]["wins"] += 1
    confluence_wr = {str(k): round(v["wins"] / v["total"] * 100, 1)
                     for k, v in conf_stats.items()}

    return {
        "total": total, "wins": len(wins), "losses": len(losses),
        "win_rate": win_rate, "total_r": total_r, "avg_r": avg_r,
        "equity_curve": equity, "pair_stats": pair_stats,
        "session_stats": session_stats, "amd_stats": amd_stats,
        "confluence_wr": confluence_wr,
    }


def get_total_trades_count() -> int:
    with get_conn() as conn:
        live = conn.execute("SELECT COUNT(*) FROM trades WHERE status = 'taken'").fetchone()[0]
        bt = conn.execute("SELECT COUNT(*) FROM backtest_trades").fetchone()[0]
    return live + bt


# ─── Utility ──────────────────────────────────────────────────────────────────

def _row_to_dict(row) -> dict:
    if row is None:
        return {}
    d = dict(row)
    for field in ["mistake_tags", "confluences_detail", "fvg_zones", "ob_zones"]:
        if field in d and d[field] and isinstance(d[field], str):
            try:
                d[field] = json.loads(d[field])
            except Exception:
                pass
    return d


# Auto-initialize on import
init_db()
