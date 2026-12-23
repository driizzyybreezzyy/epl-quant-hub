"""
Player & Squad Intel Router: Premier League (GB1) Transfermarkt endpoints.
"""
from pathlib import Path
from fastapi import APIRouter, Query
from services.player_intel.equity import (
    get_club_players,
    get_club_transfers,
    get_epl_clubs,
)

DB_PATH = str(Path(__file__).resolve().parent.parent.parent / "data" / "epl_warehouse.duckdb")

router = APIRouter(prefix="/api/v1/players", tags=["Player & Squad Intel"])


@router.get("/clubs")
def list_epl_clubs():
    """Return all Premier League (GB1) clubs with squad size and market value."""
    df = get_epl_clubs(DB_PATH)
    return {"clubs": df.fillna(0).to_dict(orient="records")}


@router.get("/squad")
def get_squad(club_name: str = Query(..., description="Premier League club name")):
    """Return squad players, ages, positions, and market values for a club."""
    df = get_club_players(DB_PATH, club_name)
    total_val = float(df["market_value_m_eur"].fillna(0).sum()) if not df.empty else 0.0
    avg_val = float(df["market_value_m_eur"].dropna().mean()) if not df["market_value_m_eur"].dropna().empty else 0.0
    avg_age = float(df["age"].dropna().mean()) if not df["age"].dropna().empty else 0.0
    return {
        "club_name": club_name,
        "summary": {
            "squad_players": len(df),
            "total_value_m_eur": round(total_val, 2),
            "avg_player_value_m_eur": round(avg_val, 2),
            "avg_age": round(avg_age, 1),
        },
        "players": df.fillna("").to_dict(orient="records"),
    }


@router.get("/transfers")
def get_transfers(
    club_name: str = Query(..., description="Premier League club name"),
    limit: int = Query(25, ge=1, le=100),
):
    """Return recent transfers involving a specific Premier League club."""
    df = get_club_transfers(DB_PATH, club_name, limit=limit)
    if not df.empty and "transfer_date" in df.columns:
        df["transfer_date"] = df["transfer_date"].astype(str)
    return {"club_name": club_name, "transfers": df.fillna("").to_dict(orient="records")}
