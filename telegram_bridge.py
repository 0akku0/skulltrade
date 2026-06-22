"""
telegram_bridge.py — SkullTrade
Sends ICT signal alerts to Telegram. Listens for "taken"/"skipped" replies
to auto-update journal status.
"""

import os
import asyncio
from dotenv import load_dotenv

load_dotenv()

BOT_TOKEN = os.getenv("TELEGRAM_BOT_TOKEN", "")
CHAT_ID = os.getenv("TELEGRAM_CHAT_ID", "")

# Map: telegram message_id → signal_id (in-memory, resets on restart)
_msg_to_signal: dict[int, int] = {}


def send_signal_alert(signal: dict) -> None:
    """Send a formatted ICT signal alert to the configured Telegram chat."""
    if not BOT_TOKEN or BOT_TOKEN == "your_bot_token_here":
        print("[TELEGRAM] Bot token not configured — skipping alert.")
        return
    if not CHAT_ID:
        print("[TELEGRAM] Chat ID not configured — skipping alert.")
        return

    direction = signal.get("direction", "?")
    dir_emoji = "🟢" if direction == "Long" else "🔴"
    pair = signal.get("pair", "?")
    session = signal.get("session", "?")
    amd = signal.get("amd_phase", "?")
    entry = signal.get("entry_price")
    sl = signal.get("sl_price")
    tp1 = signal.get("tp1_price")
    tp2 = signal.get("tp2_price")
    tp3 = signal.get("tp3_price")
    lot = signal.get("lot_size")
    score = signal.get("confluence_score", 0)
    reasoning = signal.get("ai_reasoning", "")

    def fmt(v, decimals=5):
        if v is None:
            return "—"
        return f"{v:,.{decimals}f}".rstrip("0").rstrip(".")

    sl_pips = ""
    if entry and sl:
        try:
            from analysis import PAIRS
            pip_size = PAIRS.get(pair, {}).get("pip_size", 0.0001)
            sl_pips_val = round(abs(entry - sl) / pip_size)
            sl_pips = f" ({sl_pips_val} pips)"
        except Exception:
            pass

    msg = (
        f"🎯 *SKULLTRADE SIGNAL*\n\n"
        f"Pair: *{pair}*\n"
        f"Direction: *{direction}* {dir_emoji}\n"
        f"Session: {session}\n"
        f"AMD: {amd}\n\n"
        f"Entry: `{fmt(entry)}`\n"
        f"SL: `{fmt(sl)}`{sl_pips}\n"
        f"TP1: `{fmt(tp1)}` (1:1)\n"
        f"TP2: `{fmt(tp2)}` (1:2)\n"
        f"TP3: `{fmt(tp3)}` (1:3)\n"
        f"Lot: `{lot}`\n"
        f"Core Confluence: *{score}/5* ✅\n\n"
        f"Why: _{reasoning}_\n\n"
        f"⚠️ Verify on chart before taking — confirm AVP/OTE to reach the 3/5 minimum.\n"
        f"Reply *taken* or *skipped* to log."
    )

    try:
        asyncio.run(_send_message(msg, signal.get("id")))
    except RuntimeError:
        # Already inside an event loop (e.g. when running in some contexts)
        loop = asyncio.new_event_loop()
        try:
            loop.run_until_complete(_send_message(msg, signal.get("id")))
        finally:
            loop.close()


async def _send_message(text: str, signal_id: int = None):
    from telegram import Bot
    bot = Bot(token=BOT_TOKEN)
    sent = await bot.send_message(
        chat_id=CHAT_ID,
        text=text,
        parse_mode="Markdown"
    )
    if signal_id and sent.message_id:
        _msg_to_signal[sent.message_id] = signal_id
    print(f"[TELEGRAM] Alert sent — message_id={sent.message_id}")


def send_simple_message(text: str) -> None:
    """Send a plain text message (for errors, status updates)."""
    if not BOT_TOKEN or BOT_TOKEN == "your_bot_token_here":
        return
    try:
        asyncio.run(_send_simple(text))
    except RuntimeError:
        loop = asyncio.new_event_loop()
        try:
            loop.run_until_complete(_send_simple(text))
        finally:
            loop.close()


async def _send_simple(text: str):
    from telegram import Bot
    bot = Bot(token=BOT_TOKEN)
    await bot.send_message(chat_id=CHAT_ID, text=text)


def start_reply_listener():
    """
    Start a background Telegram polling loop to listen for 'taken'/'skipped' replies.
    Runs as a daemon — call once on app startup.
    """
    if not BOT_TOKEN or BOT_TOKEN == "your_bot_token_here":
        print("[TELEGRAM] Listener skipped — no bot token.")
        return

    import threading
    t = threading.Thread(target=_run_listener_loop, daemon=True)
    t.start()
    print("[TELEGRAM] Reply listener started.")


def _run_listener_loop():
    try:
        loop = asyncio.new_event_loop()
        asyncio.set_event_loop(loop)
        loop.run_until_complete(_listener())
    except Exception as e:
        print(f"[TELEGRAM LISTENER ERROR] {e}")


async def _listener():
    from telegram import Update
    from telegram.ext import ApplicationBuilder, MessageHandler, filters, ContextTypes

    async def handle_reply(update: Update, context: ContextTypes.DEFAULT_TYPE):
        msg = update.message
        if not msg or not msg.text:
            return
        reply_to = msg.reply_to_message
        if not reply_to:
            return

        text = msg.text.strip().lower()
        if text not in ("taken", "skipped"):
            return

        signal_id = _msg_to_signal.get(reply_to.message_id)
        if not signal_id:
            await msg.reply_text("Signal not found in current session.")
            return

        from database import update_signal_status
        update_signal_status(signal_id, text)
        await msg.reply_text(f"✅ Signal #{signal_id} marked as *{text}*.", parse_mode="Markdown")
        print(f"[TELEGRAM] Signal #{signal_id} → {text} via reply")

    app = ApplicationBuilder().token(BOT_TOKEN).build()
    app.add_handler(MessageHandler(filters.TEXT & ~filters.COMMAND, handle_reply))
   