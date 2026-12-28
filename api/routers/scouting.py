"""
Scouting Lab Router: ScoutingStats.ai-inspired EPL analytics endpoints.
"""
from functools import lru_cache
from pathlib import Path
from fastapi import APIRouter, HTTPException, Query

from services.scouting_engine.analytics import (
    find_live_similar_players,
    find_similar_players,
    get_next_gameweek_info,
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
    """Return live 2026/27 EPL players with Fantasy Pick Score, xG/90, xA/90, FDR, and tags."""
    df = _get_live_fpl_df()
    if position != "All":
        df = df[df["position"] == position]
    return {
        "count": len(df),
        "next_gw": get_next_gameweek_info(DB_PATH),
        "players": df.fillna(0).to_dict(orient="records"),
    }


@router.get("/fpl/picks")
def get_fpl_gameweek_picks(position: str = Query("All")):
    """
    Audience-first FPL Manager & Fantasy Leader dashboard:
    - Next Gameweek metadata
    - Captaincy Candidates (top ep_next + form)
    - Top Overall GW Picks (by composite Pick Score)
    - Differential Gems (<10% owned)
    - Budget Gems (<= £6.5M)
    - Buy-Low xG Underperformers (due goals)
    - Hot Transfer-In Momentum
    """
    df = _get_live_fpl_df()
    if position != "All":
        df = df[df["position"] == position]

    available = df[df["chance_of_playing_next_round"] >= 75]
    captaincy = available.sort_values(["ep_next", "form"], ascending=False).head(5)
    top_picks = available.sort_values("pick_score", ascending=False).head(12)
    differentials = available[available["selected_by_percent"] < 10.0].sort_values("pick_score", ascending=False).head(10)
    budget = available[available["price_m_gbp"] <= 6.5].sort_values("pick_score", ascending=False).head(10)
    buy_low = available[available["expected_goals"] >= 2.0].sort_values("xg_delta", ascending=True).head(10)
    hot_transfers = available.sort_values("net_transfers_gw", ascending=False).head(10)

    return {
        "next_gw": get_next_gameweek_info(DB_PATH),
        "captaincy_picks": captaincy.fillna(0).to_dict(orient="records"),
        "top_gw_picks": top_picks.fillna(0).to_dict(orient="records"),
        "differentials": differentials.fillna(0).to_dict(orient="records"),
        "budget_gems": budget.fillna(0).to_dict(orient="records"),
        "buy_low_xg": buy_low.fillna(0).to_dict(orient="records"),
        "hot_transfers": hot_transfers.fillna(0).to_dict(orient="records"),
    }


@router.get("/live/player/{player_id}")
def get_live_player_profile(player_id: int):
    """Return live 2026/27 EPL player profile, xG/xA radar percentiles, fixtures, and budget swaps."""
    df = _get_live_fpl_df()
    match = df[df["player_id"] == player_id]
    if match.empty:
        raise HTTPException(status_code=404, detail="Player not found in live 2026/27 EPL dataset.")
    p = match.iloc[0].fillna(0).to_dict()
    twins = find_live_similar_players(df, player_id, top_k=6)
    return {
        "next_gw": get_next_gameweek_info(DB_PATH),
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


@router.get("/live/compare")
def compare_live_players(
    player_a: int = Query(..., description="First FPL player_id"),
    player_b: int = Query(..., description="Second FPL player_id"),
):
    """Compare two live 2026/27 EPL players with overlaid radar percentiles and stat deltas."""
    df = _get_live_fpl_df()
    row_a = df[df["player_id"] == player_a]
    row_b = df[df["player_id"] == player_b]
    if row_a.empty or row_b.empty:
        raise HTTPException(status_code=404, detail="One or both players not found in live dataset.")

    a = row_a.iloc[0].fillna(0).to_dict()
    b = row_b.iloc[0].fillna(0).to_dict()

    radar = [
        {"metric": "xG / 90", "a_pct": a["pct_xg"], "b_pct": b["pct_xg"], "a_raw": a["xg_per_90"], "b_raw": b["xg_per_90"]},
        {"metric": "xA / 90", "a_pct": a["pct_xa"], "b_pct": b["pct_xa"], "a_raw": a["xa_per_90"], "b_raw": b["xa_per_90"]},
        {"metric": "xGI / 90", "a_pct": a["pct_xgi"], "b_pct": b["pct_xgi"], "a_raw": a["xgi_per_90"], "b_raw": b["xgi_per_90"]},
        {"metric": "Goals / 90", "a_pct": a["pct_goals"], "b_pct": b["pct_goals"], "a_raw": a["goals_per_90"], "b_raw": b["goals_per_90"]},
        {"metric": "Threat / 90", "a_pct": a["pct_threat"], "b_pct": b["pct_threat"], "a_raw": a["threat_per_90"], "b_raw": b["threat_per_90"]},
        {"metric": "Creativity / 90", "a_pct": a["pct_creativity"], "b_pct": b["pct_creativity"], "a_raw": a["creativity_per_90"], "b_raw": b["creativity_per_90"]},
    ]
    return {"player_a": a, "player_b": b, "radar": radar}
