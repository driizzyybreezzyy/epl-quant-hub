#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$ROOT_DIR"

echo "⚽ Starting EPL Quant Hub..."

# 1. Ensure Python venv exists
if [ ! -d ".venv" ]; then
  echo "Creating Python virtual environment..."
  python3 -m venv .venv
  .venv/bin/pip install -q duckdb pandas numpy scipy fastapi uvicorn requests
fi

# 2. Ensure DuckDB warehouse exists
if [ ! -f "data/epl_warehouse.duckdb" ]; then
  echo "EPL DuckDB warehouse not found. Running ingestion..."
  .venv/bin/python scripts/ingest_epl.py
fi

# 3. Ensure frontend dependencies are installed
if [ ! -d "frontend/node_modules" ]; then
  echo "Installing frontend dependencies..."
  (cd frontend && npm install)
fi

# 4. Start FastAPI backend in background and clean up on exit
echo "🚀 Starting FastAPI backend on http://localhost:8000 ..."
.venv/bin/uvicorn api.main:app --host 127.0.0.1 --port 8000 &
BACKEND_PID=$!

cleanup() {
  echo ""
  echo "🛑 Stopping EPL Quant Hub..."
  kill "$BACKEND_PID" 2>/dev/null || true
}
trap cleanup EXIT INT TERM

# 5. Start React Vite frontend
echo "🌐 Starting React frontend on http://localhost:5173 ..."
cd frontend
npm run dev -- --port 5173
