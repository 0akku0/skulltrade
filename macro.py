"""
macro.py — SkullTrade
Macro fundamental context: central bank rates, CPI, stance per currency.
Uses hardcoded current data (updated manually) with FXMacroData as optional source.
"""

import os
from dotenv import load_dotenv

load_dotenv()

# ─── Static macro data (update periodically) ──────────────────────────────────
# Source: central bank official sites + FXMacroData
# Last updated: 2026-05-31

MACRO_DATA = {
    "USD": {
        "currency": "USD",
        "central_bank": "Federal Reserve",
        "rate": 4.50,
        "cpi": 3.2,
        "stance": "Hawkish",
        "notes": "Fed holding rates; watching inflation data closely.",
    },
    "GBP": {
        "currency": "GBP",
        "central_bank": "Bank of England",
        "rate": 4.25,
        "cpi": 2.8,
        "stance": "Neutral",
        "notes": "BoE cutting cautiously amid sticky services inflation.",
    },
    "EUR": {
        "currency": "EUR",
        "central_bank": "European Central Bank",
        "rate": 2.50,
        "cpi": 2.3,
        "stance": "Dovish",
        "notes": "ECB cutting cycle underway. Growth concerns persist.",
    },
    "JPY": {
        "currency": "JPY",
        "central_bank": "Bank of Japan",
        "rate": 0.50,
        "cpi": 2.9,
        "stance": "Hawkish",
        "notes": "BoJ gradually tightening. Yen sensitivity to US yields.",
    },
    "AUD": {
        "currency": "AUD",
        "central_bank": "Reserve Bank of Australia",
        "rate": 3.85,
        "cpi": 3.4,
        "stance": "Neutral",
        "notes": "RBA cut in May 2025. Monitoring China demand and CPI.",
    },
    "CAD": {
        "currency": "CAD",
        "central_bank": "Bank of Canada",
        "rate": 2.75,
        "cpi": 2.2,
        "stance": "Dovish",
        "notes": "BoC in cutting cycle. Oil price dependency.",
    },
    "NZD": {
        "currency": "NZD",
        "central_bank": "Reserve Bank of New Zealand",
        "rate": 3.25,
        "cpi": 2.5,
        "stance": "Neutral",
        "notes": "RBNZ cutting. Weak domestic demand.",
    },
    "CHF": {
        "currency": "CHF",
        "central_bank": "Swiss National Bank",
        "rate": 0.25,
        "cpi": 0.8,
        "stance": "Dovish",
        "notes": "SNB near zero rates. Safe haven flows active.",
    },
}

# Map pairs to their component currencies
PAIR_CURRENCIES = {
    "EUR/USD": ("EUR", "USD"),
    "GBP/USD": ("GBP", "USD"),
    "XAU/USD": ("XAU", "USD"),
    "GBP/JPY": ("GBP", "JPY"),
    "USD/JPY": ("USD", "JPY"),
    "AUD/USD": ("AUD", "USD"),
    "AUD/CAD": ("AUD", "CAD"),
    "BTC/USD": ("BTC", "USD"),
    "NAS100":  ("USD", "USD"),
}


def get_macro_context(pair_or_currency: str) -> dict:
    """
    Return macro context for a pair (e.g. 'GBP/USD') or single currency (e.g. 'USD').
    For a pair: returns both currencies + rate differential + bias summary.
    For a single currency: returns that currency's macro data.
    """
    # Single currency
    if "/" not in pair_or_currency and pair_or_currency in MACRO_DATA:
        return MACRO_DATA[pair_or_currency]

    # Pair
    currencies = PAIR_CURRENCIES.get(pair_or_currency)
    if not currencies:
        # Try to parse manually e.g. "EURUSD"
        if len(pair_or_currency) == 6:
            currencies = (pair_or_currency[:3].upper(), pair_or_currency[3:].upper())
        else:
            return _try_fxmacrodata(pair_or_currency)

    base_ccy, quote_ccy = currencies

    # Special cases
    if base_ccy in ("XAU", "BTC"):
        return {
            "pair": pair_or_currency,
            "base": {"currency": base_ccy, "note": "Non-fiat asset"},
            "quote": MACRO_DATA.get(quote_ccy, {}),
            "differential": None,
            "bias": "Driven by risk sentiment and USD strength",
        }

    base = MACRO_DATA.get(base_ccy, {})
    quote = MACRO_DATA.get(quote_ccy, {})

    differential = None
    bias = "Neutral"
    if base.get("rate") is not None and quote.get("rate") is not None:
        differential = round(base["rate"] - quote["rate"], 2)
        if differential > 0.5:
            bias = f"{base_ccy} Favoured (higher rates)"
        elif differential < -0.5:
            bias = f"{quote_ccy} Favoured (higher rates)"

    # Stance comparison
    stance_score = {"Hawkish": 1, "Neutral": 0, "Dovish": -1}
    base_score = stance_score.get(base.get("stance", "Neutral"), 0)
    quote_score = stance_score.get(quote.get("stance", "Neutral"), 0)
    if base_score > quote_score:
        stance_bias = f"Bullish {base_ccy}/{quote_ccy}"
    elif quote_score > base_score:
        stance_bias = f"Bearish {base_ccy}/{quote_ccy}"
    else:
        stance_bias = "Neutral"

    return {
        "pair": pair_or_currency,
        "base": base,
        "quote": quote,
        "rate_differential": differential,
        "rate_bias": bias,
        "stance_bias": stance_bias,
    }


def _try_fxmacrodata(identifier: str) -> dict:
    """Try to fetch from fxmacrodata library if installed."""
    try:
        import fxmacrodata as fx
        data = fx.get(identifier)
        return {"source": "fxmacrodata", "data": data}
    except ImportError:
        pass
    except Exception as e:
        print(f"[MACRO] fxmacrodata error: {e}")
    return {"error": f"No macro data for {identifier}"}


def get_all_macro() -> dict:
    """Return all currency macro data."""
    return MACRO_DATA.copy()
