"""
Transform Layer (Silver/Gold): Cleans, strips sportsbook vig, engineers features,
and runs data quality checks.
"""
import numpy as np
import pandas as pd


def _strip_vig(df: pd.DataFrame, h_col: str, d_col: str, a_col: str, prefix: str) -> pd.DataFrame:
    """Convert decimal odds into vig-free fair implied probabilities and bookmaker overround."""
    if not all(c in df.columns for c in [h_col, d_col, a_col]):
        return df
    ih = 1.0 / pd.to_numeric(df[h_col], errors="coerce").replace(0, np.nan)
    id_ = 1.0 / pd.to_numeric(df[d_col], errors="coerce").replace(0, np.nan)
    ia = 1.0 / pd.to_numeric(df[a_col], errors="coerce").replace(0, np.nan)
    overround = ih + id_ + ia
    df[f"{prefix}_overround"] = (overround - 1.0).round(4)
    df[f"{prefix}_fair_p_home"] = (ih / overround).round(4)
    df[f"{prefix}_fair_p_draw"] = (id_ / overround).round(4)
    df[f"{prefix}_fair_p_away"] = (ia / overround).round(4)
    return df


def transform_matches(raw: pd.DataFrame) -> pd.DataFrame:
    """Clean match CSVs and add vig-free implied probabilities (Bet365 & Pinnacle)."""
    if raw.empty:
        return raw
    keep = [
        c for c in [
            "Season", "Date", "HomeTeam", "AwayTeam", "FTHG", "FTAG", "FTR",
            "HS", "AS", "HST", "AST", "B365H", "B365D", "B365A", "PSH", "PSD", "PSA",
        ] if c in raw.columns
    ]
    df = raw[keep].dropna(subset=["HomeTeam", "AwayTeam", "FTHG", "FTAG"]).copy()
    df["Date"] = pd.to_datetime(df["Date"], dayfirst=True, errors="coerce")
    df = df.dropna(subset=["Date"]).sort_values("Date").reset_index(drop=True)
    df = _strip_vig(df, "B365H", "B365D", "B365A", "b365")
    df = _strip_vig(df, "PSH", "PSD", "PSA", "ps")
    return df


def transform_fpl_data(bootstrap: dict, fixtures_raw: list[dict]) -> dict[str, pd.DataFrame]:
    """Transform FPL JSON into clean relational tables: teams, events, fixtures, players."""
    teams_df = pd.DataFrame(bootstrap["teams"])[["id", "name", "short_name", "strength"]].rename(
        columns={"id": "team_id", "name": "club_name"}
    )
    pos_map = {et["id"]: et["singular_name"] for et in bootstrap["element_types"]}
    team_map = dict(zip(teams_df["team_id"], teams_df["club_name"]))
    short_map = dict(zip(teams_df["team_id"], teams_df["short_name"]))

    events_raw = pd.DataFrame(bootstrap["events"])
    ev_cols = [c for c in ["id", "name", "deadline_time", "is_current", "is_next", "finished"] if c in events_raw.columns]
    events_df = events_raw[ev_cols].copy()

    fx_rows = []
    for f in fixtures_raw:
        if f.get("event") is None:
            continue
        fx_rows.append({
            "fixture_id": f["id"],
            "event": int(f["event"]),
            "kickoff_time": f.get("kickoff_time", ""),
            "team_h": int(f["team_h"]),
            "team_a": int(f["team_a"]),
            "team_h_name": team_map.get(f["team_h"], ""),
            "team_a_name": team_map.get(f["team_a"], ""),
            "team_h_short": short_map.get(f["team_h"], ""),
            "team_a_short": short_map.get(f["team_a"], ""),
            "team_h_difficulty": int(f.get("team_h_difficulty", 3)),
            "team_a_difficulty": int(f.get("team_a_difficulty", 3)),
        })
    fixtures_df = pd.DataFrame(fx_rows)

    players_raw = pd.DataFrame(bootstrap["elements"])
    keep = [
        "id", "first_name", "second_name", "web_name", "team", "element_type",
        "now_cost", "minutes", "goals_scored", "assists", "clean_sheets",
        "expected_goals", "expected_assists", "expected_goal_involvements",
        "ict_index", "influence", "creativity", "threat", "form",
        "total_points", "points_per_game", "ep_next", "selected_by_percent",
        "transfers_in_event", "transfers_out_event", "chance_of_playing_next_round",
        "bonus", "bps", "yellow_cards", "red_cards", "code", "status", "news",
    ]
    players_df = players_raw[[c for c in keep if c in players_raw.columns]].copy()
    players_df["club_name"] = players_df["team"].map(team_map)
    players_df["club_short"] = players_df["team"].map(short_map)
    players_df["position"] = players_df["element_type"].map(pos_map)
    players_df["player_name"] = players_df["first_name"] + " " + players_df["second_name"]
    players_df["price_m_gbp"] = (players_df["now_cost"] / 10.0).round(1)
    num_cols = [
        "expected_goals", "expected_assists", "expected_goal_involvements",
        "ict_index", "influence", "creativity", "threat", "form",
        "points_per_game", "ep_next", "selected_by_percent",
    ]
    for col in num_cols:
        if col in players_df.columns:
            players_df[col] = pd.to_numeric(players_df[col], errors="coerce").fillna(0.0)
    if "chance_of_playing_next_round" in players_df.columns:
        players_df["chance_of_playing_next_round"] = players_df["chance_of_playing_next_round"].fillna(100).astype(int)
    for col in ["transfers_in_event", "transfers_out_event", "bonus", "bps"]:
        if col in players_df.columns:
            players_df[col] = pd.to_numeric(players_df[col], errors="coerce").fillna(0).astype(int)
    players_df["image_url"] = players_df["code"].apply(
        lambda c: f"https://resources.premierleague.com/premierleague/photos/players/110x140/p{c}.png" if pd.notna(c) else ""
    )

    return {
        "fpl_teams": teams_df,
        "fpl_events": events_df,
        "fpl_upcoming_fixtures": fixtures_df,
        "fpl_players": players_df,
    }


def transform_openfootball(matches: list[dict]) -> pd.DataFrame:
    """Normalize openfootball/football.json EPL matches into a flat reference table."""
    if not matches:
        return pd.DataFrame()
    rows = []
    for m in matches:
        raw_score = m.get("score")
        if isinstance(raw_score, dict):
            score = raw_score.get("ft", [None, None])
        elif isinstance(raw_score, list):
            score = raw_score
        else:
            score = [None, None]
        rows.append({
            "round": m.get("round", ""),
            "date": m.get("date", ""),
            "home_team": m.get("team1", ""),
            "away_team": m.get("team2", ""),
            "home_goals": score[0] if len(score) > 0 else None,
            "away_goals": score[1] if len(score) > 1 else None,
        })
    return pd.DataFrame(rows)


def run_quality_checks(tables: dict[str, pd.DataFrame]) -> dict[str, dict]:
    """Basic data quality assertions for every curated table."""
    report = {}
    for name, df in tables.items():
        row_count = len(df)
        null_pct = round(float(df.isna().mean().mean() * 100), 2) if row_count > 0 else 100.0
        report[name] = {
            "rows": row_count,
            "avg_null_pct": null_pct,
            "status": "PASS" if row_count > 0 else "WARN_EMPTY",
        }
    return report
