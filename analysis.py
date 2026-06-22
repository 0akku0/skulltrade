"""
analysis.py — SkullTrade
ICT/SMC analysis engine. Fetches OHLCV data, detects FVGs, Order Blocks,
BOS/CHOCH, liquidity, and generates AI-powered trade signals via Gemini.
"""

import os
import json
import time
import traceback
from datetime import datetime, timezone, timedelta

import pandas as pd
import numpy as np
from dotenv import load_dotenv

load_dotenv()

# ─── Constants ────────────────────────────────────────────────────────────────

SGT = timezone(timedelta(hours=8))

PAIRS = {
    "EUR/USD": {"td": "EUR/USD", "yf": "EURUSD=X", "pip": 0.0001, "pip_val": 10},
    "GBP/USD": {"td": "GBP/USD", "yf": "GBPUSD=X", "pip": 0.0001, "pip_val": 10},
    "XAU/USD": {"td": "XAU/USD", "yf": "GC=F",     "pip": 0.01,   "pip_val": 1},
    "GBP/JPY": {"td": "GBP/JPY", "yf": "GBPJPY=X", "pip": 0.01,   "pip_val": 7},
    "USD/JPY": {"td": "USD/JPY", "yf": "JPY=X",    "pip": 0.01,   "pip_val": 7},
    "NAS100":  {"td": "IXIC",   "yf": "^IXIC",     "pip": 1.0,    "pip_val": 1},
    "AUD/USD": {"td": "AUD/USD", "yf": "AUDUSD=X", "pip": 0.0001, "pip_val": 10},
    "AUD/CAD": {"td": "AUD/CAD", "yf": "AUDCAD=X", "pip": 0.0001, "pip_val": 10},
    "BTC/USD": {"td": "BTC/USD", "yf": "BTC-USD",  "pip": 1.0,    "pip_val": 1},
}

# Twelve Data interval names → yfinance periods
YF_PERIOD_MAP = {
    "1week": ("1wk", "2y"),
    "1day":  ("1d",  "2y"),
    "4h":    ("1h",  "60d"),   # yfinance max 1h = 730 days, use 4h via resampling
    "1h":    ("1h",  "60d"),
    "30min": ("30m", "60d"),
    "15min": ("15m", "60d"),
    "5min":  ("5m",  "60d"),
    "1min":  ("1m",  "7d"),
}

TD_INTERVAL_MAP = {
    "1week": "1week", "1day": "1day", "4h": "4h",
    "1h": "1h", "30min": "30min", "15min": "15min",
    "5min": "5min", "1min": "1min",
}


# ─── Data Fetching ────────────────────────────────────────────────────────────

def fetch_ohlcv(pair: str, interval: str, outputsize: int = 200) -> pd.DataFrame:
    """Fetch OHLCV from Twelve Data, fall back to yfinance."""
    try:
        return _fetch_twelvedata(pair, interval, outputsize)
    except Exception as e:
        print(f"[TD FAIL] {pair} {interval}: {e} — trying yfinance")
        try:
            return _fetch_yfinance(pair, interval, outputsize)
        except Exception as e2:
            print(f"[YF FAIL] {pair} {interval}: {e2}")
            return pd.DataFrame()


def _fetch_twelvedata(pair: str, interval: str, outputsize: int) -> pd.DataFrame:
    import twelvedata as td_lib
    api_key = os.getenv("TWELVE_DATA_API_KEY", "")
    if not api_key:
        raise ValueError("No Twelve Data API key")

    pair_info = PAIRS.get(pair, {})
    symbol = pair_info.get("td", pair)
    td_interval = TD_INTERVAL_MAP.get(interval, interval)

    ts = td_lib.TDClient(apikey=api_key).time_series(
        symbol=symbol,
        interval=td_interval,
        outputsize=outputsize,
        timezone="UTC"
    )
    df = ts.as_pandas()
    if df is None or df.empty:
        raise ValueError("Empty response from Twelve Data")

    df.index = pd.to_datetime(df.index, utc=True)
    df = df.sort_index()
    df.columns = [c.lower() for c in df.columns]
    for col in ["open", "high", "low", "close"]:
        df[col] = pd.to_numeric(df[col], errors="coerce")
    if "volume" not in df.columns:
        df["volume"] = 0
    return df[["open", "high", "low", "close", "volume"]].dropna()


def _fetch_yfinance(pair: str, interval: str, outputsize: int) -> pd.DataFrame:
    import yfinance as yf
    pair_info = PAIRS.get(pair, {})
    symbol = pair_info.get("yf", pair)

    yf_interval, yf_period = YF_PERIOD_MAP.get(interval, ("1h", "60d"))

    # 4h needs resampling from 1h
    if interval == "4h":
        raw = yf.download(symbol, period="60d", interval="1h",
                          auto_adjust=True, progress=False)
        if raw.empty:
            raise ValueError("Empty yfinance response")
        raw.columns = [c.lower() if isinstance(c, str) else c[0].lower()
                       for c in raw.columns]
        df = raw[["open", "high", "low", "close", "volume"]].resample("4h").agg({
            "open": "first", "high": "max", "low": "min",
            "close": "last", "volume": "sum"
        }).dropna()
    else:
        raw = yf.download(symbol, period=yf_period, interval=yf_interval,
                          auto_adjust=True, progress=False)
        if raw.empty:
            raise ValueError("Empty yfinance response")
        raw.columns = [c.lower() if isinstance(c, str) else c[0].lower()
                       for c in raw.columns]
        df = raw[["open", "high", "low", "close", "volume"]].dropna()

    df = df.sort_index().tail(outputsize)
    return df


# ─── SMC Helpers (manual implementations) ────────────────────────────────────

def detect_swing_highs_lows(df: pd.DataFrame, swing_length: int = 5) -> pd.DataFrame:
    """Detect swing highs and lows. Returns df with 'HighLow' column (1=high, -1=low, 0=none)."""
    if df.empty or len(df) < swing_length * 2 + 1:
        return pd.DataFrame()
    highs = df["high"]
    lows = df["low"]
    result = pd.DataFrame(index=df.index)
    result["HighLow"] = 0

    for i in range(swing_length, len(df) - swing_length):
        window_h = highs.iloc[i - swing_length: i + swing_length + 1]
        if highs.iloc[i] == window_h.max():
            result.iloc[i, result.columns.get_loc("HighLow")] = 1  # swing high
        window_l = lows.iloc[i - swing_length: i + swing_length + 1]
        if lows.iloc[i] == window_l.min():
            result.iloc[i, result.columns.get_loc("HighLow")] = -1  # swing low
    return result


def detect_fvg(df: pd.DataFrame) -> list:
    """
    Fair Value Gap: 3-candle pattern where candle[i+1] leaves a gap
    between candle[i].high and candle[i+2].low (bearish FVG) or
    candle[i].low and candle[i+2].high (bullish FVG).
    """
    fvgs = []
    if len(df) < 3:
        return fvgs

    for i in range(len(df) - 2):
        c1 = df.iloc[i]
        c3 = df.iloc[i + 2]

        # Bullish FVG: c1 low > c3 high (gap above c3, below c1)
        if c1["low"] > c3["high"]:
            fvgs.append({
                "type": "Bearish FVG",
                "top": float(c1["low"]),
                "bottom": float(c3["high"]),
                "midpoint": float((c1["low"] + c3["high"]) / 2),
                "index": i + 1,
                "timestamp": str(df.index[i + 1]),
                "tapped": False,
            })

        # Bearish FVG: c1 high < c3 low
        if c1["high"] < c3["low"]:
            fvgs.append({
                "type": "Bullish FVG",
                "top": float(c3["low"]),
                "bottom": float(c1["high"]),
                "midpoint": float((c3["low"] + c1["high"]) / 2),
                "index": i + 1,
                "timestamp": str(df.index[i + 1]),
                "tapped": False,
            })

    return fvgs


def detect_order_blocks(df: pd.DataFrame, swing_hl: pd.DataFrame) -> list:
    """
    Order Block: last bearish candle before a bullish BOS (bullish OB)
    or last bullish candle before a bearish BOS (bearish OB).
    """
    obs = []
    if df.empty or swing_hl.empty or len(df) < 10:
        return obs

    for i in range(5, len(df) - 3):
        c = df.iloc[i]
        # Bullish OB: bearish candle (close < open) followed by strong bullish move
        if c["close"] < c["open"]:
            future_high = df["high"].iloc[i + 1: i + 4].max()
            if future_high > c["high"] * 1.001:
                obs.append({
                    "type": "Bullish OB",
                    "top": float(c["open"]),
                    "bottom": float(c["low"]),
                    "index": i,
                    "timestamp": str(df.index[i]),
                    "strength": float(future_high - c["high"]),
                    "tapped": False,
                })
        # Bearish OB: bullish candle followed by strong bearish move
        elif c["close"] > c["open"]:
            future_low = df["low"].iloc[i + 1: i + 4].min()
            if future_low < c["low"] * 0.999:
                obs.append({
                    "type": "Bearish OB",
                    "top": float(c["high"]),
                    "bottom": float(c["close"]),
                    "index": i,
                    "timestamp": str(df.index[i]),
                    "strength": float(c["low"] - future_low),
                    "tapped": False,
                })

    return obs


def detect_bos_choch(df: pd.DataFrame, swing_hl: pd.DataFrame) -> dict:
    """Detect most recent BOS and CHOCH signals."""
    result = {"bos": None, "choch": None, "recent_structure": "Unknown"}
    if df.empty or swing_hl.empty:
        return result

    hl = swing_hl[swing_hl["HighLow"] != 0]
    if len(hl) < 4:
        return result

    highs = hl[hl["HighLow"] == 1]["high"] if "high" in hl.columns else None
    lows = hl[hl["HighLow"] == -1]["low"] if "low" in hl.columns else None

    # Merge swing HL with price
    hl_with_price = swing_hl.copy()
    hl_with_price["high"] = df["high"]
    hl_with_price["low"] = df["low"]
    hl_filtered = hl_with_price[hl_with_price["HighLow"] != 0].tail(8)

    prev_high = None
    prev_low = None
    structure_breaks = []

    for idx, row in hl_filtered.iterrows():
        if row["HighLow"] == 1:
            if prev_high is not None:
                if row["high"] > prev_high:
                    structure_breaks.append({"type": "BOS_Bullish", "price": row["high"], "idx": idx})
                else:
                    structure_breaks.append({"type": "CHOCH_Bearish", "price": row["high"], "idx": idx})
            prev_high = row["high"]
        elif row["HighLow"] == -1:
            if prev_low is not None:
                if row["low"] < prev_low:
                    structure_breaks.append({"type": "BOS_Bearish", "price": row["low"], "idx": idx})
                else:
                    structure_breaks.append({"type": "CHOCH_Bullish", "price": row["low"], "idx": idx})
            prev_low = row["low"]

    if structure_breaks:
        last = structure_breaks[-1]
        if "BOS" in last["type"]:
            result["bos"] = last
        else:
            result["choch"] = last
        result["recent_structure"] = last["type"]

    return result


def detect_liquidity(df: pd.DataFrame, swing_hl: pd.DataFrame) -> dict:
    """Identify buy-side and sell-side liquidity pools from recent swing highs/lows."""
    if df.empty or swing_hl.empty:
        return {"buy_side": [], "sell_side": []}

    hl_with_price = swing_hl.copy()
    hl_with_price["high"] = df["high"]
    hl_with_price["low"] = df["low"]

    buy_side = []   # above swing highs
    sell_side = []  # below swing lows

    swing_highs = hl_with_price[hl_with_price["HighLow"] == 1].tail(5)
    swing_lows = hl_with_price[hl_with_price["HighLow"] == -1].tail(5)

    for idx, row in swing_highs.iterrows():
        buy_side.append({"price": float(row["high"]), "timestamp": str(idx)})
    for idx, row in swing_lows.iterrows():
        sell_side.append({"price": float(row["low"]), "timestamp": str(idx)})

    return {"buy_side": buy_side, "sell_side": sell_side}


def filter_untapped_fvgs(df: pd.DataFrame, fvgs: list) -> list:
    """Return only FVGs where price hasn't yet traded through the midpoint."""
    if df.empty:
        return []
    current_price = float(df["close"].iloc[-1])
    untapped = []
    for fvg in fvgs:
        mid = fvg["midpoint"]
        fvg_idx = fvg["index"]
        # Check if price has visited the midpoint since the FVG formed
        future_prices = df.iloc[fvg_idx + 2:]
        if future_prices.empty:
            untapped.append(fvg)
            continue
        if fvg["type"] == "Bullish FVG":
            tapped = (future_prices["low"] <= mid).any()
        else:  # Bearish FVG
            tapped = (future_prices["high"] >= mid).any()
        if not tapped:
            fvg["tapped"] = False
            fvg["distance_pct"] = round(abs(current_price - mid) / current_price * 100, 3)
            fvg["age_candles"] = len(df) - fvg_idx
            untapped.append(fvg)
    return untapped


def filter_untapped_obs(df: pd.DataFrame, obs: list) -> list:
    """Return only OBs that haven't been mitigated (price traded through origin candle)."""
    if df.empty:
        return []
    current_price = float(df["close"].iloc[-1])
    untapped = []
    for ob in obs:
        ob_idx = ob["index"]
        future = df.iloc[ob_idx + 1:]
        if future.empty:
            untapped.append(ob)
            continue
        if ob["type"] == "Bullish OB":
            mitigated = (future["low"] < ob["bottom"]).any()
        else:
            mitigated = (future["high"] > ob["top"]).any()
        if not mitigated:
            ob["tapped"] = False
            ob["distance_pct"] = round(abs(current_price - (ob["top"] + ob["bottom"]) / 2)
                                       / current_price * 100, 3)
            ob["age_candles"] = len(df) - ob_idx
            untapped.append(ob)
    return untapped


def determine_htf_bias(df_weekly: pd.DataFrame, df_daily: pd.DataFrame,
                        df_4h: pd.DataFrame) -> str:
    """Bullish if consecutive HH+HL on weekly+daily, bearish if consecutive LH+LL."""
    biases = []
    for df, label in [(df_weekly, "W"), (df_daily, "D"), (df_4h, "4H")]:
        if df is None or df.empty or len(df) < 5:
            continue
        closes = df["close"].tail(10).values
        highs = df["high"].tail(10).values
        lows = df["low"].tail(10).values
        if len(highs) < 3:
            continue
        hh = highs[-1] > highs[-2] > highs[-3]
        hl = lows[-1] > lows[-2] > lows[-3]
        lh = highs[-1] < highs[-2] < highs[-3]
        ll = lows[-1] < lows[-2] < lows[-3]
        if hh and hl:
            biases.append("Bullish")
        elif lh and ll:
            biases.append("Bearish")
        else:
            biases.append("Neutral")

    if not biases:
        return "Unknown"
    bull = biases.count("Bullish")
    bear = biases.count("Bearish")
    if bull > bear:
        return "Bullish"
    elif bear > bull:
        return "Bearish"
    return "Neutral"


def get_amd_phase() -> str:
    """Determine AMD phase from current SGT time."""
    now_sgt = datetime.now(SGT)
    hour = now_sgt.hour
    # Asia: 22:00 – 07:00 SGT → Accumulation
    if hour >= 22 or hour < 7:
        return "Accumulation"
    # London: 14:00 – 17:00 SGT → Manipulation
    if 14 <= hour < 17:
        return "Manipulation"
    # NY: 19:00 – 22:00 SGT → Distribution
    if 19 <= hour < 22:
        return "Distribution"
    return "Transitional"


def get_current_session() -> str:
    now_sgt = datetime.now(SGT)
    hour = now_sgt.hour
    if hour >= 22 or hour < 7:
        return "Asia"
    if 14 <= hour < 17:
        return "London"
    if 19 <= hour < 22:
        return "New York"
    return "Off Hours"


def detect_smt_divergence(df_pair1: pd.DataFrame, df_pair2: pd.DataFrame) -> bool:
    """
    SMT: pair1 makes new high/low but pair2 (correlated) fails to confirm.
    e.g. NAS100 breaks high but AUD/USD does not.
    """
    if df_pair1.empty or df_pair2.empty:
        return False
    try:
        highs1 = df_pair1["high"].tail(10)
        highs2 = df_pair2["high"].tail(10)
        lows1 = df_pair1["low"].tail(10)
        lows2 = df_pair2["low"].tail(10)

        # Bullish SMT: pair1 makes lower low, pair2 does not
        if lows1.iloc[-1] < lows1.iloc[-2] and lows2.iloc[-1] > lows2.iloc[-2]:
            return True
        # Bearish SMT: pair1 makes higher high, pair2 does not
        if highs1.iloc[-1] > highs1.iloc[-2] and highs2.iloc[-1] < highs2.iloc[-2]:
            return True
    except Exception:
        pass
    return False


def calculate_lot_size(pair: str, account_balance: float,
                        risk_pct: float, sl_pips: float) -> float:
    """Calculate lot size based on risk. XAU/USD is always 0.01."""
    if pair == "XAU/USD":
        return 0.01
    if sl_pips <= 0:
        return 0.0
    pair_info = PAIRS.get(pair, {})
    pip_val = pair_info.get("pip_val", 10)
    risk_amount = account_balance * (risk_pct / 100)
    lot = risk_amount / (sl_pips * pip_val)
    lot = round(lot, 2)
    return max(lot, 0.01) if lot >= 0.01 else 0.0


def calculate_sl_pips(pair: str, entry: float, sl: float) -> float:
    pair_info = PAIRS.get(pair, {})
    pip = pair_info.get("pip", 0.0001)
    return round(abs(entry - sl) / pip, 1)


def calculate_tp(entry: float, sl: float, rr: float) -> float:
    risk = entry - sl
    return round(entry + risk * rr, 5)


# ─── Full Pair Analysis ────────────────────────────────────────────────────────

def run_ict_analysis(pair: str) -> dict:
    """Run full ICT/SMC analysis for one pair across all timeframes."""
    print(f"\n[ANALYSIS] Starting {pair}...")
    result = {
        "pair": pair,
        "timestamp": datetime.now(SGT).isoformat(),
        "session": get_current_session(),
        "amd_phase": get_amd_phase(),
        "htf_bias": "Unknown",
        "fvg_zones": [],
        "ob_zones": [],
        "bos_choch": {},
        "liquidity": {},
        "smt_divergence": False,
        "confluence_score": 0,
        "confluences_detail": {},
        "error": None,
    }

    try:
        # Fetch data for key timeframes
        dfs = {}
        for tf in ["1week", "1day", "4h", "1h", "15min", "5min", "1min"]:
            dfs[tf] = fetch_ohlcv(pair, tf, outputsize=150)
            time.sleep(0.3)  # Rate limit courtesy

        df_1h = dfs.get("1h", pd.DataFrame())
        df_5m = dfs.get("5min", pd.DataFrame())
        df_1m = dfs.get("1min", pd.DataFrame())
        df_15m = dfs.get("15min", pd.DataFrame())

        # HTF bias
        result["htf_bias"] = determine_htf_bias(
            dfs.get("1week"), dfs.get("1day"), dfs.get("4h")
        )

        # FVG detection across 1H, 15M, 5M, 1M
        all_fvgs = []
        for tf, df in [("1h", df_1h), ("15min", df_15m), ("5min", df_5m), ("1min", df_1m)]:
            if not df.empty:
                fvgs = detect_fvg(df)
                untapped = filter_untapped_fvgs(df, fvgs)
                for f in untapped:
                    f["timeframe"] = tf
                all_fvgs.extend(untapped[-10:])  # Keep most recent 10 per TF
        result["fvg_zones"] = all_fvgs

        # Order Block detection on 1H, 15M
        all_obs = []
        for tf, df in [("1h", df_1h), ("15min", df_15m)]:
            if not df.empty:
                swing_hl = detect_swing_highs_lows(df)
                if not swing_hl.empty:
                    obs = detect_order_blocks(df, swing_hl)
                    untapped = filter_untapped_obs(df, obs)
                    for o in untapped:
                        o["timeframe"] = tf
                    all_obs.extend(untapped[-5:])
        result["ob_zones"] = all_obs

        # BOS / CHOCH on 5M and 1M
        bos_choch_5m = {}
        bos_choch_1m = {}
        if not df_5m.empty:
            swing_5m = detect_swing_highs_lows(df_5m)
            bos_choch_5m = detect_bos_choch(df_5m, swing_5m)
        if not df_1m.empty:
            swing_1m = detect_swing_highs_lows(df_1m)
            bos_choch_1m = detect_bos_choch(df_1m, swing_1m)
        result["bos_choch"] = {"5m": bos_choch_5m, "1m": bos_choch_1m}

        # Liquidity on 1H
        if not df_1h.empty:
            swing_1h = detect_swing_highs_lows(df_1h)
            result["liquidity"] = detect_liquidity(df_1h, swing_1h)

        # SMT Divergence (NAS100 vs AUD/USD correlation)
        if pair in ("NAS100", "AUD/USD", "EUR/USD", "GBP/USD"):
            corr_pair = "AUD/USD" if pair == "NAS100" else "NAS100"
            df_corr = fetch_ohlcv(corr_pair, "5min", 50)
            result["smt_divergence"] = detect_smt_divergence(df_5m, df_corr)

        # ── Confluence scoring ──────────────────────────────────────────────
        session = result["session"]
        confluences = {
            "c1_dol": 1 if result["liquidity"].get("buy_side") or result["liquidity"].get("sell_side") else 0,
            "c2_smt": 1 if result["smt_divergence"] else 0,
            "c3_choch": 1 if (bos_choch_1m.get("choch") or bos_choch_5m.get("choch")) else 0,
            "c4_fvg": 1 if len(result["fvg_zones"]) > 0 else 0,
            "c5_avp": 0,  # Volume profile — needs manual input
            "c6_killzone": 1 if session in ("London", "New York") else 0,
            "c7_news": 0,  # Assume clear — user checks manually
        }
        result["confluences_detail"] = confluences

        # ── Skill-aligned scoring (Core 5 + gates) ─────────────────────────
        # CORE boosters (scored): DOL, SMT, FVG, AVP. OTE is chart-read manually.
        # Max auto-detectable core = 3 (AVP needs manual input, OTE not computed).
        # Score shown as X/5 to match the skill's Core scale.
        CORE_KEYS = ("c1_dol", "c2_smt", "c4_fvg", "c5_avp")
        result["confluence_score"] = sum(confluences[k] for k in CORE_KEYS)

        # HARD GATES (skill Rules #1, #2, #3) — never points, must ALL pass:
        result["gates"] = {
            "choch": bool(confluences["c3_choch"]),
            "killzone": bool(confluences["c6_killzone"]),
            "bias_directional": result["htf_bias"] in ("Bullish", "Bearish"),
        }
        result["gates_pass"] = all(result["gates"].values())

        # Entry calculation only if all gates pass and core score >= 2
        # (core 2/5 = candidate; manual AVP/OTE check can lift it to the skill's 3/5 minimum)
        if result["gates_pass"] and result["confluence_score"] >= 2 and not df_1m.empty:
            current_price = float(df_1m["close"].iloc[-1])
            bias = result["htf_bias"]
            direction = "Long" if bias == "Bullish" else "Short"

            # Find nearest FVG as entry zone
            entry = current_price
            sl_dist = current_price * 0.003  # 0.3% default SL
            if result["fvg_zones"]:
                nearest_fvg = sorted(result["fvg_zones"],
                                     key=lambda x: x.get("distance_pct", 999))[0]
                entry = nearest_fvg["midpoint"]
                if direction == "Long":
                    sl_price = nearest_fvg["bottom"] - current_price * 0.001
                else:
                    sl_price = nearest_fvg["top"] + current_price * 0.001
            else:
                sl_price = current_price - sl_dist if direction == "Long" else current_price + sl_dist

            sl_pips = calculate_sl_pips(pair, entry, sl_price)
            acct = float(os.getenv("ACCOUNT_BALANCE", 10000))
            risk = float(os.getenv("RISK_PCT", 1.0))
            lot = calculate_lot_size(pair, acct, risk, sl_pips)

            result["proposed_trade"] = {
                "direction": direction,
                "entry_price": round(entry, 5),
                "sl_price": round(sl_price, 5),
                "sl_pips": sl_pips,
                "tp1_price": calculate_tp(entry, sl_price, 1),
                "tp2_price": calculate_tp(entry, sl_price, 2),
                "tp3_price": calculate_tp(entry, sl_price, 3),
                "lot_size": lot,
            }

    except Exception as e:
        result["error"] = str(e)
        traceback.print_exc()

    return result


def _get_gemini_keys() -> list:
    """
    Auto-discover Gemini API keys from .env.
    Looks for GEMINI_API_KEY_1, _2, _3 ... up to _20.
    Falls back to GEMINI_API_KEY if no numbered keys found.
    Add/remove keys in .env freely — no code changes needed.
    """
    keys = []
    for i in range(1, 21):
        k = os.getenv(f"GEMINI_API_KEY_{i}", "").strip()
        if k and k != "your_gemini_key_here":
            keys.append(k)
    if not keys:
        k = os.getenv("GEMINI_API_KEY", "").strip()
        if k and k != "your_gemini_key_here":
            keys.append(k)
    return keys

# Rotating key index — persists across calls within the same process
_gemini_key_index = 0

def _next_gemini_key() -> str:
    """Return the next available Gemini API key, rotating on each 429."""
    global _gemini_key_index
    keys = _get_gemini_keys()
    if not keys:
        return ""
    key = keys[_gemini_key_index % len(keys)]
    return key

def _rotate_gemini_key():
    """Advance to the next key (call this when a 429 is hit)."""
    global _gemini_key_index
    keys = _get_gemini_keys()
    if keys:
        _gemini_key_index = (_gemini_key_index + 1) % len(keys)
        print(f"[GEMINI] Rotated to key #{_gemini_key_index + 1} of {len(keys)}")


def generate_ai_signal(pair: str, analysis: dict) -> dict:
    """Call Gemini to validate and explain the trade setup."""
    try:
        import google.generativeai as genai

        api_key = _next_gemini_key()
        if not api_key:
            return {"reasoning": "Gemini API key not configured.", "confidence": "Low"}

        genai.configure(api_key=api_key)
        model = genai.GenerativeModel("gemini-2.0-flash")

        system_prompt = """You are an ICT/SMC trading analyst for SkullTrade.

Strategy rules:
- Trade pairs: EUR/USD, GBP/USD, XAU/USD, GBP/JPY, USD/JPY, NAS100, AUD/USD, AUD/CAD, BTC/USD
- Sessions (SGT UTC+8): Asia 22:00-07:00 | London 14:00-17:00 | NY 19:00-22:00
- Silver Bullet: London 15:00-16:00 | NY 20:00-21:00
- AMD: Accumulation(Asia) → Manipulation(London) → Distribution(NY)
- HARD GATES (no trade if any fail, never count as score): CHOCH confirmed, inside killzone, directional HTF bias, news clear
- CORE confluences (scored X/5): DOL aligned, SMT divergence, FVG quality, AVP overlap, OTE zone
- Core minimum 3 of 5 to fully validate; auto-analysis can only detect 3 (AVP and OTE are chart-read by the trader)
- A core 2/5 signal is a CANDIDATE — flag that the trader must confirm AVP/OTE on the chart to reach 3/5
- Lot sizes: XAU/USD always 0.01 | others 0.1 or calculated from risk %
- 2-hour TP rule: close manually if TP not hit in 2 hours
- RR targets: 1:1, 1:2, 1:3

When given analysis data, evaluate if a valid ICT setup exists.
Respond ONLY with a JSON object with these fields:
{
  "direction": "Long" or "Short",
  "entry_price": float,
  "sl_price": float,
  "tp1": float,
  "tp2": float,
  "tp3": float,
  "lot_size": float,
  "confluence_score": int,
  "confluences_hit": ["list", "of", "confluences"],
  "reasoning": "2-3 sentence explanation",
  "confidence": "High" or "Medium" or "Low"
}
If no valid setup: {"confidence": "Low", "reasoning": "No valid ICT setup found."}"""

        user_prompt = f"""Pair: {pair}
Session: {analysis.get('session')}
AMD Phase: {analysis.get('amd_phase')}
HTF Bias: {analysis.get('htf_bias')}
Core Confluence Score: {analysis.get('confluence_score')}/5 (auto-detected; AVP/OTE manual)
Gates: {json.dumps(analysis.get('gates', {}))}
Confluences: {json.dumps(analysis.get('confluences_detail', {}))}
Untapped FVGs: {len(analysis.get('fvg_zones', []))} zones
Untapped OBs: {len(analysis.get('ob_zones', []))} zones
BOS/CHOCH (5M): {analysis.get('bos_choch', {}).get('5m', {}).get('recent_structure')}
BOS/CHOCH (1M): {analysis.get('bos_choch', {}).get('1m', {}).get('recent_structure')}
SMT Divergence: {analysis.get('smt_divergence')}
Proposed Trade: {json.dumps(analysis.get('proposed_trade', {}))}

Validate this setup and provide your analysis as JSON."""

        response = model.generate_content(f"{system_prompt}\n\n{user_prompt}")
        text = response.text.strip()

        # Strip markdown code fences if present
        if text.startswith("```"):
            text = text.split("```")[1]
            if text.startswith("json"):
                text = text[4:]
        text = text.strip()

        return json.loads(text)

    except json.JSONDecodeError:
        return {"reasoning": "AI response could not be parsed.", "confidence": "Low"}
    except Exception as e:
        err_str = str(e)
        if "429" in err_str or "quota" in err_str.lower():
            _rotate_gemini_key()
        return {"reasoning": f"AI analysis unavailable: {e}", "confidence": "Low"}


def run_all_pairs():
    """Called by the scheduler. Runs analysis on all pairs and saves signals."""
    from database import insert_signal
    from telegram_bridge import send_signal_alert

    print(f"\n[SCHEDULER] Running analysis for all pairs at {datetime.now(SGT).isoformat()}")

    for pair in PAIRS:
        try:
            analysis = run_ict_analysis(pair)

            if analysis.get("gates_pass") and analysis.get("confluence_score", 0) >= 2:
                # Get AI reasoning
                ai = generate_ai_signal(pair, analysis)
                proposed = analysis.get("proposed_trade", {})

                signal_data = {
                    "pair": pair,
                    "session": analysis.get("session"),
                    "direction": proposed.get("direction") or ai.get("direction", "Unknown"),
                    "entry_price": proposed.get("entry_price") or ai.get("entry_price"),
                    "sl_price": proposed.get("sl_price") or ai.get("sl_price"),
                    "tp1_price": proposed.get("tp1_price") or ai.get("tp1"),
                    "tp2_price": propo