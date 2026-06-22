/* concepts.js — SkullTrade Tab 3: ICT/SMC Concepts Reference */

const CONCEPTS = [
  {
    title: 'Fair Value Gap (FVG) & Inverse FVG',
    trial: false,
    sections: {
      definition: `A Fair Value Gap is a 3-candle pattern where a strong impulsive move leaves an imbalance in price. The middle candle's body is not overlapped by the wicks of candles 1 and 3, creating a "gap" of inefficiency. Price often returns to fill this gap before continuing in the original direction. An Inverse FVG (IFVG) is a previously bullish FVG that price has traded through, converting it into a resistance zone.`,
      identification: `<ul>
        <li>Candle 1 high (or low) does NOT overlap with Candle 3 low (or high)</li>
        <li>The gap = Candle 1's extreme to Candle 3's extreme</li>
        <li>Bullish FVG: C1.high < C3.low — expect price to return from above</li>
        <li>Bearish FVG: C1.low > C3.high — expect price to return from below</li>
        <li>Most powerful on 1M, 5M, 15M timeframes during killzones</li>
        <li>Mark with a rectangle from C1 extreme to C3 extreme</li>
      </ul>`,
      entry_rules: `<ul>
        <li>Wait for price to return to FVG zone (the 50% "equilibrium" level is strongest)</li>
        <li>Confirm with CHOCH on lower timeframe before entering</li>
        <li>SL below FVG bottom (bullish) or above FVG top (bearish)</li>
        <li>Combine with killzone timing for highest probability</li>
      </ul>`,
      mistakes: `<ul>
        <li>Entering before price reaches the FVG zone</li>
        <li>Trading a stale FVG (older than 50 candles on entry TF)</li>
        <li>Ignoring HTF bias — bullish FVGs in a bearish HTF are lower probability</li>
        <li>Not confirming with CHOCH before entry</li>
      </ul>`,
    },
  },
  {
    title: 'Change of Character (CHOCH)',
    trial: false,
    sections: {
      definition: `CHOCH is the first sign of a potential trend reversal. In a bearish market, CHOCH occurs when price breaks above the previous swing HIGH — signaling that bulls have taken control. In a bullish market, CHOCH occurs when price breaks below the previous swing LOW. CHOCH is the entry trigger in ICT's model. A BOS (Break of Structure) is a continuation signal.`,
      identification: `<ul>
        <li>CHOCH Bullish: Previous bearish market makes a new swing LOW, then a candle closes ABOVE the previous swing HIGH</li>
        <li>CHOCH Bearish: Previous bullish market makes a new swing HIGH, then a candle closes BELOW the previous swing LOW</li>
        <li>Confirmed on: 1M chart, validated on 5M chart</li>
        <li>Look for CHOCH after a liquidity sweep (stop hunt)</li>
      </ul>`,
      entry_rules: `<ul>
        <li>Wait for CHOCH candle to fully close above/below the structure level</li>
        <li>Enter on the pullback to the FVG or OB left by the CHOCH impulse</li>
        <li>SL below the CHOCH swing low (bullish) or above swing high (bearish)</li>
        <li>CHOCH must align with HTF bias for highest probability</li>
      </ul>`,
      mistakes: `<ul>
        <li>Entering on the CHOCH candle itself (too early — wait for the retest)</li>
        <li>Treating BOS as CHOCH (BOS = continuation, CHOCH = reversal)</li>
        <li>Ignoring HTF structure — CHOCH against HTF has lower R:R</li>
      </ul>`,
    },
  },
  {
    title: 'Break of Structure (BOS)',
    trial: false,
    sections: {
      definition: `Break of Structure is a continuation signal. It confirms the prevailing trend is intact. In a bullish market, BOS occurs when price takes out the previous swing HIGH. In a bearish market, BOS occurs when price takes out the previous swing LOW. BOS tells you the trend is continuing — look for continuation entries after BOS.`,
      identification: `<ul>
        <li>Bullish BOS: Close above previous swing HIGH in an uptrend</li>
        <li>Bearish BOS: Close below previous swing LOW in a downtrend</li>
        <li>Must be in the context of a clear trend (series of HH+HL or LL+LH)</li>
        <li>Higher probability when BOS takes out external liquidity (swing highs/lows)</li>
      </ul>`,
      entry_rules: `<ul>
        <li>After BOS, wait for price to retrace to the FVG or OB created during the BOS impulse</li>
        <li>This is the Continuation Entry setup (trial item)</li>
        <li>SL below the retracement low (bullish) or above high (bearish)</li>
      </ul>`,
      mistakes: `<ul>
        <li>Chasing price after BOS — wait for the pullback</li>
        <li>Confusing BOS with CHOCH in ranging markets</li>
        <li>Taking BOS entries against HTF bias</li>
      </ul>`,
    },
  },
  {
    title: 'Order Blocks (Bullish & Bearish)',
    trial: false,
    sections: {
      definition: `An Order Block is the last bearish candle before a bullish impulse (Bullish OB) or the last bullish candle before a bearish impulse (Bearish OB). It represents where institutional orders were placed. Price frequently returns to OBs for continuation entries. An OB is considered "mitigated" when price trades fully through it.`,
      identification: `<ul>
        <li>Bullish OB: Last bearish (red) candle before a strong bullish move that breaks structure</li>
        <li>Bearish OB: Last bullish (green) candle before a strong bearish move that breaks structure</li>
        <li>Must be followed by a BOS or CHOCH to qualify</li>
        <li>Mark: body of the OB candle (from open to close)</li>
        <li>Most powerful on 4H, 1H, 15M timeframes</li>
        <li>A "breaker block" is a former OB that has been mitigated and now acts in opposition</li>
      </ul>`,
      entry_rules: `<ul>
        <li>Wait for price to return to the OB zone</li>
        <li>Look for CHOCH on 1M/5M inside the OB zone for entry confirmation</li>
        <li>SL 2–3 pips beyond the extreme of the OB</li>
        <li>Combine OB with FVG inside the OB for ultra-precision entries</li>
      </ul>`,
      mistakes: `<ul>
        <li>Using OBs without a BOS/CHOCH confirmation (no institutional backing)</li>
        <li>Entering on the first touch of a fresh OB without waiting for reaction</li>
        <li>Trading already-mitigated OBs</li>
        <li>Ignoring the quality of the impulse that followed the OB</li>
      </ul>`,
    },
  },
  {
    title: 'Liquidity (Buy-side / Sell-side)',
    trial: false,
    sections: {
      definition: `Liquidity refers to stop-loss orders resting above swing highs (buy-side liquidity — BSL) and below swing lows (sell-side liquidity — SSL). Smart money engineers price to sweep these levels and grab the liquidity before reversing. "Equal highs" and "equal lows" are premium liquidity targets. The DOL (Draw on Liquidity) is the magnet price is likely heading toward.`,
      identification: `<ul>
        <li>BSL: Resting above swing highs, equal highs, previous day highs, weekly highs</li>
        <li>SSL: Resting below swing lows, equal lows, previous day lows, weekly lows</li>
        <li>Equal highs/lows are the highest probability liquidity pools</li>
        <li>Mark all obvious highs/lows that retail traders would place SLs above/below</li>
      </ul>`,
      entry_rules: `<ul>
        <li>Identify which liquidity is being targeted (DOL)</li>
        <li>Wait for a liquidity sweep (brief spike beyond the level)</li>
        <li>Look for CHOCH immediately after the sweep as entry signal</li>
        <li>Trade in the direction the DOL suggests price will go AFTER the sweep</li>
      </ul>`,
      mistakes: `<ul>
        <li>Trading before the liquidity is swept</li>
        <li>Not identifying which side of liquidity is the current DOL</li>
        <li>Confusing a legitimate breakout with a liquidity sweep</li>
      </ul>`,
    },
  },
  {
    title: 'AMD — Accumulation, Manipulation, Distribution',
    trial: false,
    sections: {
      definition: `The AMD model describes how institutional traders move price in a 3-phase cycle. Accumulation (Asia session): Smart money accumulates positions — price ranges tight, creating a fair value range. Manipulation (London session): Price is pushed against the trend to trigger retail stops and sweep liquidity. Distribution (New York session): The true directional move — price moves to the real target (DOL).`,
      identification: `<ul>
        <li>Accumulation: 10 PM – 7 AM SGT (Asia) — range formation, low volatility</li>
        <li>Manipulation: 2 PM – 5 PM SGT (London) — the "false move" direction, stop hunts</li>
        <li>Distribution: 7 PM – 10 PM SGT (New York) — the "real move," often opposite to Manipulation</li>
        <li>Classic pattern: Asia ranges → London sweeps Asian low → NY reverses and sweeps Asian high</li>
      </ul>`,
      entry_rules: `<ul>
        <li>During London: be skeptical of the initial direction — look for it to be a manipulation</li>
        <li>Entry: After London manipulation sweeps Asian range, wait for CHOCH in NY for the real move</li>
        <li>The best setups are at the end of London/start of NY (Silver Bullet 3–4 PM, 8–9 PM SGT)</li>
      </ul>`,
      mistakes: `<ul>
        <li>Trading the manipulation direction (chasing the false move)</li>
        <li>Missing the distribution phase by looking at wrong timeframe</li>
        <li>Trading during accumulation expecting volatility</li>
      </ul>`,
    },
  },
  {
    title: 'SMT Divergence',
    trial: false,
    sections: {
      definition: `Smart Money Technique (SMT) Divergence occurs when two correlated pairs (e.g. NAS100 and AUD/USD, or EUR/USD and GBP/USD) fail to confirm each other's swing highs or lows. If NAS100 makes a new high but AUD/USD does not, smart money is distributing — expect a reversal. This confluence is particularly powerful when combined with FVG and CHOCH.`,
      identification: `<ul>
        <li>Compare NAS100 vs AUD/USD (risk sentiment pairs)</li>
        <li>Compare EUR/USD vs GBP/USD (both USD pairs)</li>
        <li>Bullish SMT: Pair A makes lower low, Pair B does NOT (Pair B stays higher)</li>
        <li>Bearish SMT: Pair A makes higher high, Pair B does NOT (Pair B stays lower)</li>
        <li>Must occur at a significant price level (swing high/low, HTF level)</li>
      </ul>`,
      entry_rules: `<ul>
        <li>Spot the divergence at a key HTF level</li>
        <li>Wait for CHOCH on 1M/5M after the SMT divergence appears</li>
        <li>Enter at the FVG or OB created by the CHOCH move</li>
        <li>SMT alone is C2 of the 7 confluences — needs at least 1 more to trade</li>
      </ul>`,
      mistakes: `<ul>
        <li>Forcing SMT divergence where pairs are not highly correlated</li>
        <li>Using SMT as a standalone entry signal without CHOCH confirmation</li>
        <li>Comparing pairs with different session hours</li>
      </ul>`,
    },
  },
  {
    title: 'Sessions & Killzones',
    trial: false,
    sections: {
      definition: `Killzones are specific time windows during market opens where institutional order flow is highest and ICT setups have the highest probability. Trading outside killzones significantly reduces edge. All times in SGT (UTC+8).`,
      identification: `<ul>
        <li>🔵 Asia Killzone: 10:00 PM – 7:00 AM SGT — accumulation, low volatility, FX pairs quiet</li>
        <li>🟠 London Killzone: 2:00 PM – 5:00 PM SGT — highest volatility, manipulation of Asian range</li>
        <li>⚫ New York Killzone: 7:00 PM – 10:00 PM SGT — directional move, distribution</li>
        <li>⚡ London Silver Bullet: 3:00 PM – 4:00 PM SGT — highest probability reversal window</li>
        <li>⚡ NY Silver Bullet: 8:00 PM – 9:00 PM SGT — second highest probability window</li>
      </ul>`,
      entry_rules: `<ul>
        <li>Only enter during active killzones (C6 of 7 confluences)</li>
        <li>Silver Bullet windows: look for ICT setup specifically during these 60-min windows</li>
        <li>London is manipulation — beware the initial direction</li>
        <li>NY is distribution — trade the continuation or reversal of London move</li>
      </ul>`,
      mistakes: `<ul>
        <li>Trading during off-hours (dead markets, slippage, false signals)</li>
        <li>Trading the first 15 minutes of London without confirmation</li>
        <li>Ignoring session transitions as setup catalysts</li>
      </ul>`,
    },
  },
  {
    title: 'Silver Bullet Setup',
    trial: false,
    sections: {
      definition: `The Silver Bullet is a specific ICT setup that occurs during two windows: London (3–4 PM SGT) and New York (8–9 PM SGT). These 60-minute windows have high institutional participation and the setup requires: an FVG on 1M timeframe during the killzone, a specific market structure sequence, and alignment with HTF bias.`,
      identification: `<ul>
        <li>Must occur WITHIN the 3–4 PM SGT or 8–9 PM SGT window ONLY</li>
        <li>Price trades above a swing high (or below a swing low) during the window</li>
        <li>A FVG is created on the 1M chart</li>
        <li>Price retraces into the FVG for entry</li>
        <li>HTF bias must support the trade direction</li>
      </ul>`,
      entry_rules: `<ul>
        <li>Wait for the window to open (3 PM or 8 PM SGT)</li>
        <li>Observe the first 15 minutes for liquidity sweep</li>
        <li>Mark the 1M FVG created by the sweep impulse</li>
        <li>Enter when price retests the FVG's 50% level</li>
        <li>SL beyond the swing point that was swept</li>
      </ul>`,
      mistakes: `<ul>
        <li>Trading the Silver Bullet setup outside the specified time windows</li>
        <li>Not waiting for price to retrace to the FVG (chasing)</li>
        <li>Ignoring the direction of the initial sweep</li>
      </ul>`,
    },
  },
  {
    title: 'CRT — Candle Range Theory',
    trial: true,
    sections: {
      definition: `Candle Range Theory (CRT) is a framework that treats each candle as a miniature AMD model. A candle's Open, High, Low, and Close sequence reveals institutional intent. The CRT pattern involves: price sweeping one extreme of a previous candle (stop hunt), then reversing and trading through the opposite extreme (distribution). Used on 1M and 5M charts within killzones.`,
      identification: `<ul>
        <li>Identify a reference candle (usually the previous hour or session candle)</li>
        <li>CRT Pattern: price wicks below the reference candle low (sweeps SSL) → closes back above → trades to the reference candle high</li>
        <li>Or: price wicks above high (sweeps BSL) → closes back below → trades to reference candle low</li>
        <li>The sweep of the extreme is the "manipulation" phase within the candle</li>
      </ul>`,
      entry_rules: `<ul>
        <li>After the sweep of a candle extreme, wait for price to close back inside the range</li>
        <li>Enter on pullback to the FVG created during the close-back-in move</li>
        <li>Target: opposite extreme of the reference candle</li>
        <li>SL: beyond the sweep wick</li>
      </ul>`,
      mistakes: `<ul>
        <li>Using CRT on random candles — it needs proper market context</li>
        <li>Not confirming with CHOCH on the entry timeframe</li>
        <li>Applying CRT outside of killzones</li>
      </ul>`,
    },
  },
  {
    title: 'Session Opening Range',
    trial: true,
    sections: {
      definition: `The Opening Range is the high and low established in the first 15–60 minutes of a trading session. These levels act as key reference points — price frequently returns to sweep one side of the opening range before making its directional move. The OR is particularly powerful for NY session trades.`,
      identification: `<ul>
        <li>Mark the high and low of the first 15 minutes (or first candle) of each session</li>
        <li>London OR: 2:00–2:15 PM SGT high and low</li>
        <li>NY OR: 7:00–7:15 PM SGT high and low</li>
        <li>Silver Bullet OR: specific to the 3–4 PM and 8–9 PM windows</li>
        <li>Equal highs or lows within the OR are premium targets</li>
      </ul>`,
      entry_rules: `<ul>
        <li>Wait for price to sweep one extreme of the OR (above high or below low)</li>
        <li>Look for CHOCH after the sweep for entry signal</li>
        <li>Target: opposite extreme of the opening range (minimum)</li>
        <li>Extension targets: HTF liquidity levels beyond the OR</li>
      </ul>`,
      mistakes: `<ul>
        <li>Trading inside the OR without a sweep confirmation</li>
        <li>Not accounting for news events that distort the OR</li>
        <li>Using OR in isolation without HTF bias alignment</li>
      </ul>`,
    },
  },
  {
    title: 'Continuation Entry (BOS-based)',
    trial: true,
    sections: {
      definition: `A Continuation Entry is taken after a Break of Structure confirms the trend continuation. After BOS, price typically retraces to the FVG or OB left by the impulsive BOS move. This retracement provides a precision entry in the trend direction with a favorable R:R. It's the "safe" entry style — less aggressive than CHOCH reversals.`,
      identification: `<ul>
        <li>A clear BOS occurs — price closes above (bullish) or below (bearish) a swing point</li>
        <li>The BOS impulse leaves behind an FVG and/or OB</li>
        <li>Price retraces back to the FVG/OB zone</li>
        <li>A CHOCH on 1M confirms the continuation within the FVG/OB zone</li>
      </ul>`,
      entry_rules: `<ul>
        <li>Wait for full BOS close confirmation</li>
        <li>Mark the FVG created during the BOS impulse</li>
        <li>Enter when price returns to the FVG's 50% level</li>
        <li>SL below the FVG bottom (bullish) or above FVG top (bearish)</li>
        <li>Target: next swing high/low, liquidity pool</li>
      </ul>`,
      mistakes: `<ul>
        <li>Entering before price retraces to the FVG/OB</li>
        <li>Skipping the 1M CHOCH confirmation</li>
        <li>Trading continuation entries against HTF structure</li>
      </ul>`,
    },
  },
  {
    title: 'Fixed Range Volume Profile (FRVP)',
    trial: true,
    sections: {
      definition: `Fixed Range Volume Profile (FRVP) displays the trading volume at each price level over a user-defined range. High Volume Nodes (HVN) act as support/resistance magnets where price stalls. Low Volume Nodes (LVN) are areas where price moves quickly. The Point of Control (POC) is the most-traded price level in the range and acts as a magnet.`,
      identification: `<ul>
        <li>Apply FRVP over the current session or significant price swing</li>
        <li>POC: most-traded price level — expect price to gravitate here</li>
        <li>HVN: thick volume areas — strong support/resistance</li>
        <li>LVN: thin volume gaps — price moves fast through these levels</li>
        <li>Value Area (70% of volume): price typically stays within or returns to</li>
      </ul>`,
      entry_rules: `<ul>
        <li>Use FRVP to confirm FVG and OB locations — FVG that overlaps with LVN is strongest</li>
        <li>Enter at POC retest with CHOCH confirmation (C5 AVP confluence)</li>
        <li>Use HVN as TP targets — price often pauses there</li>
        <li>Use LVN as the "fast lane" between your entry and target</li>
      </ul>`,
      mistakes: `<ul>
        <li>Using a fixed range that's too wide or too narrow for context</li>
        <li>Treating FRVP as a standalone signal without price action confirmation</li>
        <li>Ignoring that FRVP is only a contextual tool — not an entry signal by itself</li>
      </ul>`,
    },
  },
];

/* ─── Render concepts ──────────────────────────────────────────── */
function renderConcepts() {
  const container = document.getElementById('concepts-container');
  container.innerHTML = CONCEPTS.map(c => buildConceptCard(c)).join('');
  container.querySelectorAll('.concept-header').forEach(header => {
    header.addEventListener('click', () => {
      const card = header.closest('.concept-card');
      card.classList.toggle('open');
    });
  });
}

function buildConceptCard(concept) {
  const sections = concept.sections;
  return `<div class="concept-card">
    <div class="concept-header">
      <div class="concept-title-wrap">
        <span class="concept-title">${concept.title}</span>
        ${concept.trial ? `<span class="concept-badge-trial">TRIAL</span>` : ''}
      </div>
      <span class="concept-chevron">▼</span>
    </div>
    <div class="concept-body">
      ${concept.trial ? `<div style="font-size:11px;color:var(--purple);margin-bottom:12px;padding:6px 10px;background:rgba(153,102,255,0.08);border-radius:4px;border-left:2px solid var(--purple)">
        ⚗️ Trial item — performance tracked in The Lab. Results inform whether to keep this in the strategy.
      </div>` : ''}
      ${Object.entries(sections).map(([key, content]) => `
        <div class="concept-section">
          <div class="concept-section-title">${formatSectionTitle(key)}</div>
          <div>${content}</div>
        </div>
      `).join('')}
    </div>
  </div>`;
}

function formatSectionTitle(key) {
  const map = {
    definition: 'Definition',
    identification: 'How to Identify',
    entry_rules: 'Entry Rules',
    mistakes: 'Common Mistakes',
  };
  return map[key] || key;
}

/* ─── Init ─────────────────────────────────────────────────────── */
window.addEventListener('tabSwitch', e => {
  if (e.detail.tab === 'concepts') {
    if (!document.getElementById('concepts-container').children.length) {
      renderConcepts();
    }
  }
});
