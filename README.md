# ⚽ EPL Quant Hub

A modular, full-stack **Premier League Analytics, Fantasy & Scouting Platform** built by **Aryan Bhavsar**.

Strictly scoped to **English Premier League (`E0` / `GB1`)** with EFL Championship (`E1`) reference data — combining **Bayesian match modeling**, **live FPL fantasy intelligence**, **Transfermarkt career scouting**, and a **weekly automated ETL pipeline** on GitHub Actions.

---

## 🎯 Who Is This For?
- **FPL Managers & Fantasy Leaders** — Upcoming Gameweek **Captaincy Shortlist**, composite **Pick Score (0–100)**, **FDR fixture pills (1–5)**, **Differentials (`<10%` owned)**, **Budget Gems (`≤ £6.5M`)**, **Buy-Low xG underperformers**, and **Budget Swaps** showing exact `£M saved`.
- **Football Scouts & Data Scientists** — 360° **Positional Percentile Radar**, **Match-by-Match Ratings (`/10`)**, **Cosine-Similarity Twin Finder**, **Transfermarkt valuation history**, and **Ridge Regression Moneyball Undervalued Gems**.
- **Hardcore EPL Fans & Market Quants** — Time-decayed **Dixon-Coles Bivariate Poisson** head-to-head match forecasts, vig-free **Fair Decimal Odds** vs. closing bookmaker lines, 6×6 scoreline probability matrices, and plain-English player takeaways.

---

## 🏗️ Architecture

```text
epl-quant-hub/
├── pipelines/etl/              # Weekly ETL (Extract → Vig-Strip & DQ Transform → DuckDB + Parquet)
│   ├── config.py               # Centralized source registry & schedules
│   ├── extract.py              # Zero-auth public API & CSV extractors
│   ├── transform.py            # Vig-stripping, schema normalization & data quality checks
│   ├── load.py                 # DuckDB warehouse + curated Parquet snapshots + manifest
│   └── run_weekly_etl.py       # CLI orchestrator
├── .github/workflows/
│   └── weekly-etl.yml          # Automated Sunday 18:00 UTC (23:30 IST) ETL workflow
├── services/
│   ├── market_engine/          # Dixon-Coles Bivariate Poisson match ratings & H2H engine
│   ├── player_intel/           # Transfermarkt GB1 club squads, valuations & transfers
│   ├── scouting_engine/        # Per-90 percentiles, FPL Pick Score, twins & Moneyball gaps
│   └── fusion_features/        # Cross-service features (XI value disparity, missing star priors)
├── api/                        # FastAPI Gateway (CORS-enabled REST API)
│   ├── main.py                 # /health & /api/v1/etl/status
│   └── routers/                # matches.py, players.py, scouting.py
├── frontend/                   # React + Vite + TypeScript Dashboard
│   └── src/components/         # MatchFaceOff.tsx, PlayerIntel.tsx, ScoutingLab.tsx
├── data/
│   ├── curated/                # Weekly Parquet snapshots & etl_manifest.json (auto-updated)
│   └── epl_warehouse.duckdb    # Local analytical DuckDB warehouse (gitignored)
└── start.sh                    # One-command local launcher (Backend + Frontend)
```

---

## 📊 Data Sources & Legitimacy

Every source is **free, public, and requires zero paid API keys or scraping bypasses**:

| Source | Coverage | Why It's Used |
| :--- | :--- | :--- |
| **Official FPL API** (`fantasy.premierleague.com`) | Live 2026/27 EPL (20 clubs, 691 players, 210 upcoming fixtures) | Authoritative official feed for live `xG`, `xA`, `xGI`, `ICT`, `ep_next`, ownership %, transfers, FDR (1–5), and player headshots. |
| **Football-Data.co.uk** (`E0` & `E1`) | EPL 2021/22–2026/27 & Championship 2025/26–2026/27 | Industry-standard open benchmark for historical match scores & Bet365 / Pinnacle closing odds (used for vig-free probabilities & Dixon-Coles ratings). |
| **Transfermarkt Open Snapshot** (`GB1`) | Historical EPL clubs, valuations, transfers & 149K+ appearances | Career context: player bio (`foot`, `height`, `caps`, `contract`), valuation curves, match-by-match logs, and Moneyball regression targets. |
| **OpenFootball** (`football.json`) | Open-source EPL fixture calendar | Cross-check reference table (`openfootball_epl_ref`). |

---

## 🔄 Weekly Automated ETL Pipeline

GitHub Actions ([weekly-etl.yml](.github/workflows/weekly-etl.yml)) runs automatically every **Sunday at 18:00 UTC (23:30 IST)** — right after the weekend Premier League matches conclude — and supports manual `workflow_dispatch` runs anytime.

Run it manually anytime:
```bash
python -m pipelines.etl.run_weekly_etl
```

Check pipeline freshness & data quality via API:
```bash
curl http://localhost:8000/api/v1/etl/status
```

---

## ⚡ Quickstart

### One-Command Launch (Recommended)
```bash
./start.sh
```
Starts both:
- **FastAPI Backend**: `http://localhost:8000` (Swagger docs at `/docs`)
- **React Frontend**: `http://localhost:5173`

Press `Ctrl+C` to stop both servers cleanly.

### Manual Setup
```bash
# 1. Backend
python3 -m venv .venv && source .venv/bin/activate
pip install duckdb pandas numpy scipy fastapi uvicorn requests pyarrow
python -m pipelines.etl.run_weekly_etl
uvicorn api.main:app --reload

# 2. Frontend
cd frontend && npm install && npm run dev
```

---

## 🌿 Branching Strategy
- **`main`** — Production-ready full-stack platform & weekly curated snapshots.
- **`feature/match-faceoff`** — Dixon-Coles Bayesian match prediction & odds engine.
- **`feature/player-intel`** — Fantasy Pick Hub, Scouting Lab, Transfermarkt intelligence & ETL upgrades.
