"""
scheduler.py — SkullTrade
APScheduler setup. Triggers ICT analysis during killzone windows (SGT times).
"""

import os
from datetime import datetime, timezone, timedelta
from apscheduler.schedulers.background import BackgroundScheduler
from apscheduler.triggers.cron import CronTrigger
from dotenv import load_dotenv

load_dotenv()

SGT = timezone(timedelta(hours=8))

_scheduler = None


def _get_analysis():
    """Lazy import to avoid circular dependency at startup."""
    from analysis import run_all_pairs
    return run_all_pairs


def _run_job(label: str):
    print(f"\n[SCHEDULER] {label} triggered at {datetime.now(SGT).strftime('%H:%M SGT')}")
    try:
        run_all = _get_analysis()
        run_all()
    except Exception as e:
        print(f"[SCHEDULER ERROR] {label}: {e}")
    # After analysis: expire old signals, then push top 3 to journal
    try:
        import database as db
        expired = db.expire_old_signals()
        if expired:
            print(f"[SCHEDULER] Expired {expired} old signal(s).")
        from app import auto_push_top3_to_journal
        auto_push_top3_to_journal()
    except Exception as e:
        print(f"[SCHEDULER WARN] post-analysis hooks: {e}")


def start_scheduler():
    global _scheduler
    if _scheduler and _scheduler.running:
        print("[SCHEDULER] Already running.")
        return

    _scheduler = BackgroundScheduler(timezone=str(SGT))

    # ── Fixed killzone triggers (Mon–Fri, SGT) ─────────────────────────────
    # London open 14:00 SGT
    _scheduler.add_job(
        lambda: _run_job("London Open"),
        CronTrigger(hour=14, minute=0, day_of_week="mon-fri", timezone="Asia/Singapore"),
        id="london_open", replace_existing=True
    )

    # NY open 19:00 SGT
    _scheduler.add_job(
        lambda: _run_job("New York Open"),
        CronTrigger(hour=19, minute=0, day_of_week="mon-fri", timezone="Asia/Singapore"),
        id="ny_open", replace_existing=True
    )

    # Mid-London Silver Bullet 15:30 SGT
    _scheduler.add_job(
        lambda: _run_job("London Silver Bullet"),
        CronTrigger(hour=15, minute=30, day_of_week="mon-fri", timezone="Asia/Singapore"),
        id="london_sb", replace_existing=True
    )

    # Mid-NY Silver Bullet 20:00 SGT
    _scheduler.add_job(
        lambda: _run_job("New York Silver Bullet"),
        CronTrigger(hour=20, minute=0, day_of_week="mon-fri", timezone="Asia/Singapore"),
        id="ny_sb", replace_existing=True
    )

    # Asia open 22:00 SGT
    _scheduler.add_job(
        lambda: _run_job("Asia Open"),
        CronTrigger(hour=22, minute=0, day_of_week="mon-fri", timezone="Asia/Singapore"),
        id="asia_open", replace_existing=True
    )

    # ── 15-minute polling during active killzones ──────────────────────────
    # London: 14:00–17:00 SGT → every 15 min
    for minute in [15, 30, 45]:
        for hour in [14, 15, 16]:
            _scheduler.add_job(
                lambda h=hour, m=minute: _run_job(f"London {h:02d}:{m:02d}"),
                CronTrigger(hour=hour, minute=minute, day_of_week="mon-fri",
                            timezone="Asia/Singapore"),
                id=f"london_{hour}_{minute}", replace_existing=True
            )

    # NY: 19:00–22:00 SGT → every 15 min
    for minute in [15, 30, 45]:
        for hour in [19, 20, 21]:
            _scheduler.add_job(
                lambda h=hour, m=minute: _run_job(f"NY {h:02d}:{m:02d}"),
                CronTrigger(hour=hour, minute=minute, day_of_week="mon-fri",
                            timezone="Asia/Singapore"),
                id=f"ny_{hour}_{minute}", replace_existing=True
            )

    _scheduler.start()
    print("[SCHEDULER] Started. Killzone jobs armed for London + NY + Asia (SGT).")


def stop_scheduler():
    global _scheduler
    if _scheduler and _scheduler.running:
        _scheduler.shutdown(wait=False)
        print("[SCHEDULER] Stopped.")


def get_scheduler_status() -> dict:
    if not _scheduler:
        return {"running": False, "jobs": []}
    jobs = []
    for job in _scheduler.get_jobs():
        next_run = job.next_run_time
        jobs.append({
            "id": job.id,
            "next_run": next_run.isoformat() if next_run else None,
        })
    return {"running": _scheduler.running, "jobs": jobs}
