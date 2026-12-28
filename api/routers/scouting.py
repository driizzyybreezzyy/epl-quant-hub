"""
Scouting Lab Router: ScoutingStats.ai-inspired EPL analytics endpoints.
"""
from functools import lru_cache
from pathlib import Path
from fastapi import APIRouter, HTTPException, Query

from services.scouting_engine.analytics import (
    find_live_similar_players,
    find_similar_players,
    get_player_recent_matches,
    get_player_valuation_history,
    load_epl_player_metrics,
    load_live_fpl_scouting,
)

DB_PATH = str(Path(__file__).resolve().parent.parent.parent / "data" / "epl_warehouse.duckdb")

router = APIRouter(prefix="/api/v1/scouting", tags=["Scouting Lab"])


@lru_cache(maxsize=1)
def _get_scouting_df():
    return load_epl_player_metrics(DB_PATH, min_minutes=270)


@router.get("/players")
def list_scouting_players(position: str = Query("All", description="Filter by position")):
    """Return EPL players with per-90 metrics, percentiles, and Moneyball valuation gaps."""
    df = _get_scouting_df()
    if position != "All":
        df = df[df["position"] == position]
    return {
        "count": len(df),
        "players": df.fillna(0).to_dict(orient="records"),
    }


@router.get("/player/{player_id}")
def get_player_scouting_profile(player_id: int):
    """Return 360° Scouting Profile: per-90 stats, positional percentiles, valuation history, and top 5 twins."""
    df = _get_scouting_df()
    match = df[df["player_id"] == player_id]
    if match.empty:
        raise HTTPException(status_code=404, detail="Player not found in EPL scouting dataset.")

    profile = match.iloc[0].fillna(0).to_dict()
    twins = find_similar_players(df, player_id, top_k=5)
    val_history = get_player_valuation_history(DB_PATH, player_id)
    recent_matches = get_player_recent_matches(DB_PATH, player_id, limit=15)

    return {
        "profile": profile,
        "percentiles": [
            {"metric": "Goals / 90", "value": profile["pct_goals"], "raw": profile["goals_per_90"]},
            {"metric": "Assists / 90", "value": profile["pct_assists"], "raw": profile["assists_per_90"]},
            {"metric": "G+A / 90", "value": profile["pct_ga"], "raw": profile["ga_per_90"]},
            {"metric": "Mins / App", "value": profile["pct_minutes"], "raw": profile["mins_per_app"]},
            {"metric": "Discipline", "value": profile["pct_discipline"], "raw": profile["cards_per_90"]},
            {"metric": "Market Value", "value": profile["pct_value"], "raw": profile["market_value_m_eur"]},
        ],
        "similar_players": twins,
        "valuation_history": val_history,
        "recent_matches": recent_matches,
    }


@router.get("/gems")
def get_moneyball_gems(limit: int = Query(15, ge=5, le=50)):
    """Return top undervalued EPL players ranked by positive Moneyball valuation gap."""
    df = _get_scouting_df().sort_values("valuation_gap_m_eur", ascending=False).head(limit)
    return {"gems": df.fillna(0).to_dict(orient="records")}


@lru_cache(maxsize=1)
def _get_live_fpl_df():
    return load_live_fpl_scouting(DB_PATH, min_minutes=180)


@router.get("/live/players")
def list_live_players(position: str = Query("All")):
    """Return live 2026/27 EPL players with xG/90, xA/90, ICT, and percentiles."""
    df = _get_live_fpl_df()
    if position != "All":
        df = df[df["position"] == position]
    return {"count": len(df), "players": df.fillna(0).to_dict(orient="records")}


@router.get("/live/player/{player_id}")
def get_live_player_profile(player_id: int):
    """Return live 2026/27 EPL player profile, xG/xA radar percentiles, and top 5 twins."""
    df = _get_live_fpl_df()
    match = df[df["player_id"] == player_id]
    if match.empty:
        raise HTTPException(status_code=404, detail="Player not found in live 2026/27 EPL dataset.")
    p = match.iloc[0].fillna(0).to_dict()
    twins = find_live_similar_players(df, player_id, top_k=5)
    return {
        "profile": p,
        "percentiles": [
            {"metric": "xG / 90", "value": p["pct_xg"], "raw": p["xg_per_90"]},
            {"metric": "xA / 90", "value": p["pct_xa"], "raw": p["xa_per_90"]},
            {"metric": "xGI / 90", "value": p["pct_xgi"], "raw": p["xgi_per_90"]},
            {"metric": "Goals / 90", "value": p["pct_goals"], "raw": p["goals_per_90"]},
            {"metric": "Threat / 90", "value": p["pct_threat"], "raw": p["threat_per_90"]},
            {"metric": "Creativity / 90", "value": p["pct_creativity"], "raw": p["creativity_per_90"]},
        ],
        "similar_players": twins,
    }
