# ⚽ EPL Quant Hub

A modular, full-stack **Premier League Data Science & Analytics Platform** by **Aryan Bhavsar**.

It separates two independent analytical services into a clean **FastAPI + DuckDB** backend and a **React + TypeScript + Vite** frontend, strictly scoped to the **English Premier League (`E0` & `GB1`)**:

1. **⚔️ Match Face-Off (`services/market_engine/`, `api/routers/matches.py`, `frontend/src/components/MatchFaceOff.tsx`)**:
   - Time-decayed **Dixon-Coles Bivariate Poisson** model fitted on real Premier League results (`football-data.co.uk`).
   - Computes Attack & Defense ratings, Win/Draw/Loss probabilities, vig-free Fair Decimal Odds, 6×6 Scoreline Probability Matrix, and Head-to-Head history.
2. **💎 Transfermarkt Squad & Player Intel (`services/player_intel/`, `api/routers/players.py`, `frontend/src/components/PlayerIntel.tsx`)**:
   - Strictly filtered to Premier League (`GB1`) clubs, players, market values, age profiles, and transfers.

## Quickstart

### One-Command Launch
```bash
./start.sh
```
This starts both the **FastAPI backend** (`http://localhost:8000`) and the **React frontend** (`http://localhost:5173`). Press `Ctrl+C` to stop both cleanly.

### Manual Setup (Optional)

### 1. Backend (FastAPI + DuckDB)
```bash
python3 -m venv .venv && source .venv/bin/activate
pip install duckdb pandas numpy scipy fastapi uvicorn requests

# Download EPL matches & Transfermarkt GB1 data into data/epl_warehouse.duckdb
python scripts/ingest_epl.py

# Start the API server
uvicorn api.main:app --reload
```

### 2. Frontend (React + Vite + TypeScript)
```bash
cd frontend
npm install
npm run dev
```

Open `http://localhost:5173` in your browser.
