"""
Match Face-Off Router: EPL Dixon-Coles Bayesian Poisson endpoints.
"""
from functools import lru_cache
from pathlib import Path
from fastapi import APIRouter, HTTPException, Query
import pandas as pd

from services.market_engine.dixon_coles import (
    fit_dixon_coles_ratings,
    get_h2h_history,
    load_epl_matches,
    predict_fixture,
)

DB_PATH = str(Path(__file__).resolve().parent.parent.parent / "data" / "epl_warehouse.duckdb")

router = APIRouter(prefix="/api/v1/matches", tags=["Match Face-Off"])


@lru_cache(maxsize=1)
def _get_matches_and_ratings():
    if not Path(DB_PATH).exists():
        raise FileNotFoundError(f"Database not found at {DB_PATH}. Run scripts/ingest_epl.py first.")
    df = load_epl_matches(DB_PATH)
    ratings = fit_dixon_coles_ratings(df)
    return df, ratings


@router.get("/teams")
def list_epl_teams():
    """Return all EPL clubs with their fitted Attack, Defense, and Net ratings."""
    _, ratings = _get_matches_and_ratings()
    teams_data = [
        {
            "club": t,
            "attack": round(ratings.attack[t], 3),
            "defense": round(ratings.defense[t], 3),
            "net_rating": round(ratings.attack[t] - ratings.defense[t], 3),
        }
        for t in ratings.teams
    ]
    teams_data.sort(key=lambda x: x["net_rating"], reverse=True)
    return {
        "n_matches_trained": ratings.n_matches,
        "home_advantage": round(ratings.home_adv, 3),
        "teams": teams_data,
    }


@router.get("/predict")
def predict_match(
    home_team: str = Query(..., description="Home EPL club name"),
    away_team: str = Query(..., description="Away EPL club name"),
):
    """Predict 1X2 probabilities, Fair Odds, xG, Scoreline Matrix, and H2H history."""
    df, ratings = _get_matches_and_ratings()
    if home_team not in ratings.teams or away_team not in ratings.teams:
        raise HTTPException(status_code=404, detail="One or both EPL teams not found.")
    if home_team == away_team:
        raise HTTPException(status_code=400, detail="Home and Away teams must be different.")

    pred = predict_fixture(ratings, home_team, away_team, max_goals=5)
    h2h_df = get_h2h_history(df, home_team, away_team, limit=8).copy()
    if not h2h_df.empty and "Date" in h2h_df.columns:
        h2h_df["Date"] = pd.to_datetime(h2h_df["Date"]).dt.strftime("%Y-%m-%d")

    return {
        "home_team": home_team,
        "away_team": away_team,
        "home_xg": pred["home_xg"],
        "away_xg": pred["away_xg"],
        "probabilities": {
            "home_win": round(pred["home_win"], 4),
            "draw": round(pred["draw"], 4),
            "away_win": round(pred["away_win"], 4),
        },
        "fair_odds": pred["fair_odds"],
        "most_likely_score": pred["most_likely_score"],
        "most_likely_prob": round(pred["most_likely_prob"], 4),
        "scoreline_matrix": (pred["matrix"] * 100).round(2).tolist(),
        "h2h_history": h2h_df.fillna("").to_dict(orient="records"),
    }
