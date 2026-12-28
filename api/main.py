"""
EPL Quant Hub — FastAPI Backend Gateway
"""
import json
from pathlib import Path
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from api.routers.matches import router as matches_router
from api.routers.players import router as players_router
from api.routers.scouting import router as scouting_router

MANIFEST_PATH = Path(__file__).resolve().parent.parent / "data" / "curated" / "etl_manifest.json"

app = FastAPI(
    title="EPL Quant Hub API",
    description="Modular Premier League Analytics API: Dixon-Coles Match Engine & Transfermarkt Squad Intel",
    version="0.2.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://127.0.0.1:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(matches_router)
app.include_router(players_router)
app.include_router(scouting_router)


@app.get("/health")
def health():
    return {"status": "ok", "service": "epl-quant-hub"}


@app.get("/api/v1/etl/status")
def etl_status():
    """Return latest weekly ETL pipeline run metadata, sources, and data quality checks."""
    if not MANIFEST_PATH.exists():
        return {"status": "not_run_yet", "message": "Run `python -m pipelines.etl.run_weekly_etl`."}
    return json.loads(MANIFEST_PATH.read_text(encoding="utf-8"))
