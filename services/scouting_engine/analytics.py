"""
Scouting Engine Microservice (Inspired by ScoutingStats.ai, scoped to EPL GB1).
Provides:
- Per-90 player performance aggregation from tm_appearances
- Positional 0-100 percentile rankings (Radar / Pizza chart data)
- Cosine-similarity Similar Player ("Twin") Finder
- Moneyball Valuation Gap (Ridge Regression predicted value vs actual market value)
- ScatterScout EPL-wide outlier dataset
"""
import duckdb
import numpy as np
import pandas as pd


def load_epl_player_metrics(db_path: str, min_minutes: int = 270) -> pd.DataFrame:
    """
    Aggregate per-90 EPL stats for all Premier League players with >= min_minutes played,
    and compute Moneyball predicted market value & positional percentiles.
    """
    con = duckdb.connect(db_path, read_only=True)
    df = con.execute("""
        WITH app_agg AS (
            SELECT
                player_id,
                COUNT(*) AS appearances,
                SUM(COALESCE(minutes_played, 0)) AS total_minutes,
                SUM(COALESCE(goals, 0)) AS total_goals,
                SUM(COALESCE(assists, 0)) AS total_assists,
                SUM(COALESCE(yellow_cards, 0)) AS yellow_cards,
                SUM(COALESCE(red_cards, 0)) AS red_cards
            FROM tm_appearances
            GROUP BY player_id
        )
        SELECT
            p.player_id,
            p.name AS player_name,
            c.name AS club_name,
            p.position,
            p.sub_position,
            p.country_of_citizenship AS nationality,
            p.foot,
            p.height_in_cm,
            CAST(p.contract_expiration_date AS VARCHAR) AS contract_expiration_date,
            p.image_url,
            COALESCE(p.international_caps, 0) AS international_caps,
            COALESCE(p.international_goals, 0) AS international_goals,
            DATE_DIFF('year', TRY_CAST(p.date_of_birth AS DATE), CURRENT_DATE) AS age,
            ROUND(COALESCE(p.market_value_in_eur, 0) / 1e6, 2) AS market_value_m_eur,
            ROUND(COALESCE(p.highest_market_value_in_eur, 0) / 1e6, 2) AS peak_value_m_eur,
            a.appearances,
            a.total_minutes,
            a.total_goals,
            a.total_assists,
            a.yellow_cards,
            a.red_cards
        FROM tm_players p
        JOIN tm_clubs c ON p.current_club_id = c.club_id
        JOIN app_agg a ON p.player_id = a.player_id
        WHERE a.total_minutes >= ?
          AND p.position IS NOT NULL
    """, [min_minutes]).df()
    con.close()

    if df.empty:
        return df

    mins90 = df["total_minutes"] / 90.0
    df["goals_per_90"] = (df["total_goals"] / mins90).round(3)
    df["assists_per_90"] = (df["total_assists"] / mins90).round(3)
    df["ga_per_90"] = ((df["total_goals"] + df["assists_per_90"] * 0 + df["total_assists"]) / mins90).round(3)
    df["cards_per_90"] = ((df["yellow_cards"] + 2 * df["red_cards"]) / mins90).round(3)
    df["mins_per_app"] = (df["total_minutes"] / df["appearances"]).round(1)

    # Positional 0-100 percentiles
    pct_cols = {
        "goals_per_90": "pct_goals",
        "assists_per_90": "pct_assists",
        "ga_per_90": "pct_ga",
        "mins_per_app": "pct_minutes",
        "market_value_m_eur": "pct_value",
    }
    for col, out_col in pct_cols.items():
        df[out_col] = (df.groupby("position")[col].rank(pct=True) * 100).round(1)
    # Lower cards_per_90 is better discipline -> invert percentile
    df["pct_discipline"] = ((1.0 - df.groupby("position")["cards_per_90"].rank(pct=True)) * 100).round(1)

    # Moneyball Valuation Gap via closed-form Ridge Regression (no extra sklearn dependency needed)
    valid = df.dropna(subset=["age", "market_value_m_eur"]).copy()
    if len(valid) >= 15:
        pos_dummies = pd.get_dummies(valid["position"], drop_first=False, dtype=float)
        X_df = pd.concat(
            [
                pd.Series(1.0, index=valid.index, name="bias"),
                valid[["age", "goals_per_90", "assists_per_90", "mins_per_app"]].astype(float),
                pos_dummies,
            ],
            axis=1,
        )
        X = X_df.to_numpy(dtype=float)
        y = valid["market_value_m_eur"].to_numpy(dtype=float)
        reg = np.eye(X.shape[1]) * 1.0
        reg[0, 0] = 0.0
        w = np.linalg.solve(X.T @ X + reg, X.T @ y)
        preds = np.clip(X @ w, 0.5, None)
        df.loc[valid.index, "predicted_value_m_eur"] = np.round(preds, 2)
        df.loc[valid.index, "valuation_gap_m_eur"] = np.round(preds - y, 2)
    else:
        df["predicted_value_m_eur"] = df["market_value_m_eur"]
        df["valuation_gap_m_eur"] = 0.0

    return df.sort_values("market_value_m_eur", ascending=False).reset_index(drop=True)


def find_similar_players(df: pd.DataFrame, player_id: int, top_k: int = 5) -> list[dict]:
    """Find top_k statistically similar EPL players in the same position using Cosine Similarity."""
    target_rows = df[df["player_id"] == player_id]
    if target_rows.empty:
        return []
    target = target_rows.iloc[0]
    peers = df[(df["position"] == target["position"]) & (df["player_id"] != player_id)].copy()
    if peers.empty:
        return []

    feat_cols = ["goals_per_90", "assists_per_90", "mins_per_app", "cards_per_90", "age"]
    all_sub = pd.concat([target_rows[feat_cols], peers[feat_cols]], ignore_index=True).fillna(0.0)
    means = all_sub.mean()
    stds = all_sub.std().replace(0, 1.0)
    normed = (all_sub - means) / stds

    v_target = normed.iloc[0].to_numpy(dtype=float)
    V_peers = normed.iloc[1:].to_numpy(dtype=float)

    denom = (np.linalg.norm(V_peers, axis=1) * (np.linalg.norm(v_target) + 1e-9)) + 1e-9
    sims = (V_peers @ v_target) / denom
    peers["similarity_pct"] = np.round(np.clip((sims + 1.0) / 2.0 * 100, 0, 99.9), 1)

    top = peers.sort_values("similarity_pct", ascending=False).head(top_k)
    return top[
        [
            "player_id",
            "player_name",
            "club_name",
            "age",
            "goals_per_90",
            "assists_per_90",
            "market_value_m_eur",
            "similarity_pct",
        ]
    ].to_dict(orient="records")


def get_player_valuation_history(db_path: str, player_id: int) -> list[dict]:
    """Return historical Transfermarkt market valuations for a player."""
    con = duckdb.connect(db_path, read_only=True)
    df = con.execute("""
        SELECT
            CAST(date AS VARCHAR) AS date,
            ROUND(market_value_in_eur / 1e6, 2) AS market_value_m_eur
        FROM tm_player_valuations
        WHERE player_id = ?
        ORDER BY date ASC
    """, [player_id]).df()
    con.close()
    return df.to_dict(orient="records")


def get_player_recent_matches(db_path: str, player_id: int, limit: int = 15) -> list[dict]:
    """Return recent EPL appearances with a computed match performance rating (0-10)."""
    con = duckdb.connect(db_path, read_only=True)
    df = con.execute("""
        SELECT
            CAST(a.date AS VARCHAR) AS date,
            COALESCE(c.name, CAST(a.player_club_id AS VARCHAR)) AS club_name,
            a.minutes_played,
            a.goals,
            a.assists,
            a.yellow_cards,
            a.red_cards
        FROM tm_appearances a
        LEFT JOIN tm_clubs c ON CAST(a.player_club_id AS VARCHAR) = CAST(c.club_id AS VARCHAR)
        WHERE a.player_id = ?
        ORDER BY a.date DESC
        LIMIT ?
    """, [player_id, limit]).df()
    con.close()

    if df.empty:
        return []

    # Heuristic 0-10 Match Rating based on minutes, goals, assists, and discipline
    rating = (
        6.0
        + np.minimum(df["minutes_played"], 90) / 90.0 * 0.5
        + df["goals"] * 1.1
        + df["assists"] * 0.75
        - df["yellow_cards"] * 0.35
        - df["red_cards"] * 1.5
    )
    df["match_rating"] = np.round(np.clip(rating, 3.0, 10.0), 1)
    return df.to_dict(orient="records")


def load_live_fpl_scouting(db_path: str, min_minutes: int = 180) -> pd.DataFrame:
    """
    Load live 2026/27 EPL players from fpl_players with xG/90, xA/90, ICT/90,
    and positional 0-100 percentiles.
    """
    con = duckdb.connect(db_path, read_only=True)
    df = con.execute("""
        SELECT
            id AS player_id,
            player_name,
            web_name,
            club_name,
            position,
            price_m_gbp,
            minutes AS total_minutes,
            goals_scored AS total_goals,
            assists AS total_assists,
            expected_goals,
            expected_assists,
            expected_goal_involvements,
            ict_index,
            influence,
            creativity,
            threat,
            form,
            total_points,
            yellow_cards,
            red_cards,
            image_url,
            status,
            news
        FROM fpl_players
        WHERE minutes >= ?
    """, [min_minutes]).df()
    con.close()

    if df.empty:
        return df

    m90 = df["total_minutes"] / 90.0
    df["goals_per_90"] = (df["total_goals"] / m90).round(2)
    df["assists_per_90"] = (df["total_assists"] / m90).round(2)
    df["xg_per_90"] = (df["expected_goals"] / m90).round(2)
    df["xa_per_90"] = (df["expected_assists"] / m90).round(2)
    df["xgi_per_90"] = (df["expected_goal_involvements"] / m90).round(2)
    df["threat_per_90"] = (df["threat"] / m90).round(1)
    df["creativity_per_90"] = (df["creativity"] / m90).round(1)
    df["ict_per_90"] = (df["ict_index"] / m90).round(1)

    for col, out in [
        ("xg_per_90", "pct_xg"),
        ("xa_per_90", "pct_xa"),
        ("xgi_per_90", "pct_xgi"),
        ("goals_per_90", "pct_goals"),
        ("creativity_per_90", "pct_creativity"),
        ("threat_per_90", "pct_threat"),
    ]:
        df[out] = (df.groupby("position")[col].rank(pct=True) * 100).round(1)

    return df.sort_values("total_points", ascending=False).reset_index(drop=True)


def find_live_similar_players(df: pd.DataFrame, player_id: int, top_k: int = 5) -> list[dict]:
    """Find top_k live 2026/27 EPL statistical twins using xG/xA/Threat/Creativity Cosine Similarity."""
    target_rows = df[df["player_id"] == player_id]
    if target_rows.empty:
        return []
    target = target_rows.iloc[0]
    peers = df[(df["position"] == target["position"]) & (df["player_id"] != player_id)].copy()
    if peers.empty:
        return []

    feat_cols = ["xg_per_90", "xa_per_90", "goals_per_90", "assists_per_90", "threat_per_90", "creativity_per_90"]
    all_sub = pd.concat([target_rows[feat_cols], peers[feat_cols]], ignore_index=True).fillna(0.0)
    means = all_sub.mean()
    stds = all_sub.std().replace(0, 1.0)
    normed = (all_sub - means) / stds

    v_t = normed.iloc[0].to_numpy(dtype=float)
    V_p = normed.iloc[1:].to_numpy(dtype=float)
    denom = (np.linalg.norm(V_p, axis=1) * (np.linalg.norm(v_t) + 1e-9)) + 1e-9
    sims = (V_p @ v_t) / denom
    peers["similarity_pct"] = np.round(np.clip((sims + 1.0) / 2.0 * 100, 0, 99.9), 1)

    top = peers.sort_values("similarity_pct", ascending=False).head(top_k)
    return top[
        [
            "player_id",
            "player_name",
            "club_name",
            "price_m_gbp",
            "xg_per_90",
            "xa_per_90",
            "goals_per_90",
            "assists_per_90",
            "similarity_pct",
        ]
    ].to_dict(orient="records")
