# Cupinator Regime Engine: QuantPad brief

Context file for tools and models. Source of truth: `docs/regime-engine-plan.md` (Dec 14, 2026). If this brief and the plan disagree, the plan wins. Unresolved items: `docs/OPEN_QUESTIONS.md`.

## 1. Purpose and boundaries

- **What it is:** a standalone research engine that scores urgency, emotion and dealer positioning every minute and labels each minute with a market regime. It writes one row per minute to its own log and shows results on its own dashboard.
- **What it is not:** a trading strategy. It sends no orders, no alerts, no trade signals and no Discord messages. It has no code link to Cupinator's strategies (SkyySPX, DNF, bangers). It may share data collectors with Cupinator to save cost, but no code paths or outputs. A crash on either side cannot affect the other.
- **Underlyings:** SPX/SPXW first, then SPY and QQQ. VIX and VIXW are inputs only.
- **Hours:** regular session, 9:30 AM–4:00 PM ET. SPXW overnight hours are out of scope for v1.
- **Horizon:** 1-minute bars; reads aimed at 5–30 minute moves.
- **Outputs per minute:** regime label, U, D, C, E, GEX and gamma-flip distance, flagged events, and (filled in afterwards) SPX 5, 15 and 30 minutes later.

**Success criteria (all required before live money)**

1. Each regime has a different 15-minute forward return distribution out of sample.
2. Flagged events (hidden build-up, absorption, exhaustion) are followed by the expected move more often than chance, across at least 3 months of out-of-sample days.
3. At least 4 weeks of live readings match what the backtest says they should.
4. No single parameter change flips a result from useful to useless.

## 2. Glossary

| Term | Meaning |
| --- | --- |
| U | Urgency composite: how urgent options flow is. Size only, no direction. |
| D | Options direction: which way options flow leans (z-score of delta-weighted signed premium). |
| C | Cash/futures direction: which way shares and futures push (ES OFI, SPY OFI, TICK). |
| E | Emotion composite: how the market feels (spot-vol surprise, term structure, fear premium). |
| GEX | Dealer gamma exposure summed over the SPX chain, in dollars per 1% move. |
| Gamma flip | SPX level where GEX crosses zero. |
| OFI | Order flow imbalance (Cont, Kukanov and Stoikov), from best bid/ask price and size changes. |
| ISO | Intermarket sweep order: an order routed to several venues at once. |
| Hawkes branching ratio n | α/β of a self-exciting point process fitted to aggressive trades; near 1 = flow feeding on itself. |
| VRP | Fear premium: VIX minus 20-day realized SPX volatility. |
| R | Term structure ratio VIX ÷ VIX3M; above 1 = near-term panic. |
| z-score | Every feature is standardised against the same minute of day over the past 20 sessions. |

## 3. Normalisation

All features are z-scored against the same minute of day over the past 20 sessions:

$$
z_t = \frac{x_t - \mu_{\text{time of day}}}{\sigma_{\text{time of day}}}
$$

Inputs: raw feature x at minute t; mean and standard deviation of x at that minute of day over the prior 20 sessions. Units: standard deviations.

## 4. Features

Windows are trailing; a feature at minute t uses only data stamped before t.

### 4.1 Urgency

**Aggression score A** (window 5 min; inputs: option trades with fill price, NBBO at trade, premium; units: −1 to +1, where +1 = paid the ask, −1 = hit the bid). Skip trades where bid = ask. Exclude multi-leg trades.

$$
A = \frac{\sum_i \text{premium}_i \cdot \frac{\text{fill}_i - \text{mid}_i}{\text{ask}_i - \text{mid}_i}}{\sum_i \text{premium}_i}
$$

**Directional flow (D input)** (window 5 min; inputs: premium, option delta, aggressor side; units: delta-weighted premium dollars). Sum of premium × |delta| × side, where side = +1 for aggressive call buys and put sells, −1 for aggressive put buys and call sells.

**ISO / sweep share** (window 5 min; units: fraction 0–1). Premium in ISO orders ÷ total premium. SPX options trade mainly on Cboe venues, so for SPX also count fills larger than the displayed size. Classic sweeps apply on SPY.

**Premium velocity** (window 5 min). Absolute net premium in the last 5 minutes, as a z-score.

**Opening flow** (per strike; inputs: volume, open interest). log(volume ÷ open interest) per strike, weighted toward short-dated OTM strikes.

**Multi-leg share** (units: fraction). Share of premium in spreads and other complex orders, tracked separately. Large two-sided prints are positioning, not directional urgency.

**Hawkes branching ratio n** (fitted on a rolling 30-minute window of aggressive trades; unitless).

$$
\lambda(t) = \mu + \sum_{t_i < t} \alpha e^{-\beta (t - t_i)}, \qquad n = \frac{\alpha}{\beta}
$$

### 4.2 Emotion

**Spot-vol surprise S** (inputs: VIX and SPX % changes; β fitted on own history, roughly −5; units: percentage points).

$$
S = \%\Delta \text{VIX} - \beta \cdot \%\Delta \text{SPX}
$$

**Term structure R** = VIX ÷ VIX3M (unitless; above 1 = near-term panic). VIX9D ÷ VIX is an earlier, faster read.

**Fear premium (VRP)** = VIX − 20-day realized SPX volatility, both in annualized percent. Realized = standard deviation of daily log returns × √252 × 100.

**Tail fear** = VVIX ÷ VIX.

**Skew** = 25-delta put IV − 25-delta call IV on the front expiry, using IV computed in-house for consistency.

### 4.3 Dealer positioning

**GEX** (inputs: per-strike gamma Γ, open interest OI, spot S, dealer sign d; units: dollars of hedging per 1% move).

$$
\text{GEX} = \sum_k \Gamma_k \cdot \text{OI}_k \cdot 100 \cdot S^2 \cdot 0.01 \cdot d_k
$$

Dealer sign d: starting assumption is that customers mostly sell calls and buy puts, so dealers are long calls (d = +1) and short puts (d = −1). Refine later with trade-side data. The **gamma flip** is the level where GEX crosses zero.

**Intraday open interest:** OI is published once a day, so 0DTE positions opened today are invisible to plain GEX. Estimate today's change by adding opening trades (from trade side and volume vs. OI) to start-of-day OI. On 0DTE this matters more than any other GEX detail.

**Vanna and charm exposure:** how dealer hedging changes as IV moves and as time passes. Most important after 1 PM on 0DTE.

**Kyle's lambda** (window 15 min): price change per unit of signed volume. Rising = thinner liquidity.

### 4.4 Cash flow

**ES order flow imbalance** (per quote update n; best bid/ask prices P and sizes q; summed per minute, then z-scored):

$$
e_n = \mathbf{1}_{P^b_n \ge P^b_{n-1}} q^b_n - \mathbf{1}_{P^b_n \le P^b_{n-1}} q^b_{n-1} - \mathbf{1}_{P^a_n \le P^a_{n-1}} q^a_n + \mathbf{1}_{P^a_n \ge P^a_{n-1}} q^a_{n-1}
$$

**SPY order flow imbalance:** same formula on SPY quotes.

**Breadth:** NYSE TICK extremes (beyond ±1,000) and the slope of ADD.

**Megacap flow:** aggressor-signed dollar volume in the top 10 S&P weights, weighted by index weight.

**Off-exchange share:** share of SPY and megacap volume printed off-exchange; large blocks tagged separately.

### 4.5 Composite scores

$$
U = \tfrac{1}{4}\left(z_{|A|} + z_{\text{ISO}} + z_{\text{velocity}} + z_{n}\right), \quad D = z_{\text{delta flow}}, \quad C = \tfrac{1}{3}\left(z_{\text{ES OFI}} + z_{\text{SPY OFI}} + z_{\text{TICK}}\right), \quad E = \tfrac{1}{3}\left(z_S + z_R + z_{\text{VRP}}\right)
$$

Equal weights to start. Change weights only after Phase 3 shows which components predict anything.

## 5. Regime rules (v1)

- High urgency: U > 1.5. High fear: E > 1.0. Thresholds are tuned only in Phase 3, on training data.
- Each minute gets one of four regimes from urgency × emotion. Named regimes in the plan text: **Capitulation** and **Chase** (the high-urgency regimes, per the exhaustion rule). See OPEN_QUESTIONS for the other two names and the exact quadrant mapping.
- A label must hold 3 consecutive minutes before it counts.
- Each minute is tagged with GEX sign and distance to the gamma flip.
- v2 (only after Phase 3 passes): hidden Markov model with 3–4 states on U, E, GEX and realized vol; state probabilities replace hard thresholds; v1 keeps running in parallel for comparison.

## 6. Flagged events (v1)

Implied 15-minute move:

$$
M_{15} = \text{SPX} \times \frac{\text{VIX}}{100} \div \sqrt{252} \times \sqrt{\frac{15}{390}}
$$

| # | Event | Rule |
| --- | --- | --- |
| 1 | Hidden build-up | SPX moves less than 0.3 × M₁₅, E rises for 10 minutes, and U > 1.5 with D clearly one-sided. |
| 2 | Absorption | U > 2 or \|C\| > 2, but price moves less than half of what Kyle's lambda predicts. Record which side is absorbing. |
| 3 | Exhaustion | Regime was Capitulation or Chase; U drops below 0.5 while E stays high. |
| 4 | Options vs. cash divergence | D and C point opposite ways for 5+ minutes. |
| 5 | Regime change | Any new label that holds 3 minutes, with GEX sign. |

## 7. Data sources and granularity

| Input | Source to try first | Granularity | Used for |
| --- | --- | --- | --- |
| SPX/SPXW, SPY option trades + condition codes + NBBO at trade | Alpaca Algo Trader Plus (OPRA); Databento OPRA if classification is noisy | Tick | Aggression, ISO/sweeps, Hawkes, premium flow, multi-leg filtering |
| Option chain snapshot (OI, quotes for own IV/greeks) | Tradier, Unusual Whales | 1 min (OI daily) | GEX, vanna, charm, skew, Vol/OI |
| ES futures trades + order book depth | Databento CME | Tick | OFI, cash-flow urgency |
| SPY, megacaps, sector ETFs incl. off-exchange prints | Alpaca SIP | Tick | SPY OFI, megacap flow, dark/TRF prints |
| SPX, VIX, VIX9D, VIX3M, VVIX | Databento Core Indices (check Tradier/UW first) | 1 sec | Spot-vol surprise, term structure, tail fear |
| NYSE TICK, ADD | Computed from SIP, or IQFeed | 1 sec–1 min | Breadth |
| Economic and earnings calendar | Any free calendar, stored daily | Daily | Mark unreliable windows |
| Historical tick options + indices | ThetaData (temporary backfill) | Tick | Backtests |

Storage: one collector per source, raw Parquet files by day, exchange timestamps (not receive time). A 1-minute bar builder produces one row per minute per underlying. Quality checks: missing minutes, stale quotes, crossed markets, duplicate trades; bad rows are logged and skipped, never silently filled. Backfill at least 6 months, ideally 12+.

## 8. Backtest protocol

**Splits (decided before looking at results):** training = oldest 60% of days (thresholds and weights tuned here only); validation = next 20% (choose between versions); test = newest 20% (looked at once, at the end). Prefer walk-forward: tune on months 1–3, test on month 4, roll forward one month, repeat.

**Measurements**

| Question | Measurement | Useful if |
| --- | --- | --- |
| Do regimes differ? | 15-min forward SPX return distribution per regime | Means or volatility clearly differ |
| Do events lead moves? | Hit rate and average move 5/15/30 min after each event | Beats the same measurement on random minutes |
| Which features matter? | Forward return by feature quintile, one feature at a time | Top and bottom quintiles clearly differ |
| Is it stable? | Results by month and by VIX level | Works in most months |
| Is it fragile? | Shift each threshold ±20% and rerun | Results change gradually, not flip |

**Traps:** lookahead (closing OI and end-of-day greeks are the usual leaks); overlapping windows (count events, not minutes, for significance); too many tries (log every version tested); survivorship of days (keep holidays, half days and outage days, flagged).

**Safeguards in live use:** any input stale for 2 minutes greys out dependent scores; first 5 and last 10 minutes are lower confidence; z > 8, negative IV, or VIX outside 9–90 marks the minute suspect; live 4-week hit rate below the backtest's lower bound turns the scorecard red; every row carries the engine version; scheduled news (FOMC, CPI) windows are marked unreliable.

## 9. Phases and gates

| Phase | Work | Gate ("done when") |
| --- | --- | --- |
| 0 | Data and infrastructure | A full day replays from disk into identical 1-minute bars twice in a row. |
| 1 | Feature engine | Every feature has a hand-calculated unit test; a replayed day matches live values. |
| 2 | Regime model and events | Regime rules and thresholds frozen on training data (from the checklist). |
| 3 | Backtest and validation | Test set confirms validation; results table saved with the code version. |
| 4 | Live shadow run | 4+ weeks of shadow mode reviewed; live matches backtest. |

Total: about 4–5 months. No phase starts until the previous one passes its gate. Lean data cost about $430/month plus about $80/month during backfill (December 2026 estimates).

## 10. Current status

- **Phase 0: in progress.** Built: raw schemas, append-only Parquet storage, NYSE session calendar, row-level quality checks, 1-minute bar builder (OHLC, option premium, data ages, missing/stale/low-confidence flags), a collector base class, a synthetic test feed and the replay check (`python -m regime_engine replay --day YYYY-MM-DD`). Not built: real vendor collectors and backfill. No features, regimes or backtests exist yet.
- Dashboard: placeholder page on the Cupinator site reading `data/regime_engine/status.json` (example data only).
- Open decisions are listed in `docs/OPEN_QUESTIONS.md`.
