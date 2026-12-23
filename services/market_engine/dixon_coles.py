"""
EPL Market Engine: Time-decayed Dixon-Coles Bivariate Poisson model
fitted on real Premier League (E0) match results from DuckDB.
"""
from dataclasses import dataclass
import duckdb
import numpy as np
import pandas as pd
from scipy.optimize import minimize
from scipy.stats import poisson


@dataclass
class EPLRatings:
    teams: list[str]
    attack: dict[str, float]
    defense: dict[str, float]
    home_adv: float
    rho: float
    n_matches: int


def dixon_coles_tau(home_goals: int, away_goals: int, lambda_h: float, lambda_a: float, rho: float = -0.11) -> float:
    """Dixon-Coles low-scoreline correlation adjustment."""
    if home_goals == 0 and away_goals == 0:
        return 1.0 - (lambda_h * lambda_a * rho)
    elif home_goals == 0 and away_goals == 1:
        return 1.0 + (lambda_h * rho)
    elif home_goals == 1 and away_goals == 0:
        return 1.0 + (lambda_a * rho)
    elif home_goals == 1 and away_goals == 1:
        return 1.0 - rho
    return 1.0


def load_epl_matches(db_path: str) -> pd.DataFrame:
    """Load Premier League matches from DuckDB."""
    con = duckdb.connect(db_path, read_only=True)
    df = con.execute("SELECT * FROM epl_matches ORDER BY Date").df()
    con.close()
    return df


def fit_dixon_coles_ratings(df: pd.DataFrame, half_life_days: float = 365.0, rho: float = -0.11) -> EPLRatings:
    """
    Fit time-decayed Poisson Attack/Defense ratings and Home Advantage
    from historical Premier League matches.
    """
    teams = sorted(set(df["HomeTeam"]).union(set(df["AwayTeam"])))
    team_idx = {t: i for i, t in enumerate(teams)}
    n = len(teams)

    h_idx = df["HomeTeam"].map(team_idx).to_numpy()
    a_idx = df["AwayTeam"].map(team_idx).to_numpy()
    hg = df["FTHG"].to_numpy(dtype=float)
    ag = df["FTAG"].to_numpy(dtype=float)

    max_date = pd.to_datetime(df["Date"]).max()
    days_ago = (max_date - pd.to_datetime(df["Date"])).dt.days.to_numpy(dtype=float)
    weights = np.exp(-np.log(2) * days_ago / half_life_days)

    def neg_log_lik(params: np.ndarray) -> float:
        att = params[:n]
        dfn = params[n : 2 * n]
        home_adv = params[-1]
        reg = 0.001 * (np.sum(att) ** 2 + np.sum(dfn) ** 2)
        lam_h = np.exp(att[h_idx] + dfn[a_idx] + home_adv)
        lam_a = np.exp(att[a_idx] + dfn[h_idx])
        ll = weights * (hg * np.log(lam_h + 1e-9) - lam_h + ag * np.log(lam_a + 1e-9) - lam_a)
        return -float(np.sum(ll)) + reg

    x0 = np.zeros(2 * n + 1)
    x0[-1] = 0.25
    res = minimize(neg_log_lik, x0, method="L-BFGS-B")

    att = res.x[:n] - np.mean(res.x[:n])
    dfn = res.x[n : 2 * n] - np.mean(res.x[n : 2 * n])
    home_adv = float(res.x[-1])

    return EPLRatings(
        teams=teams,
        attack={t: float(att[i]) for i, t in enumerate(teams)},
        defense={t: float(dfn[i]) for i, t in enumerate(teams)},
        home_adv=home_adv,
        rho=rho,
        n_matches=len(df),
    )


def predict_fixture(ratings: EPLRatings, home_team: str, away_team: str, max_goals: int = 5) -> dict:
    """Predict expected goals, 1X2 probabilities, fair decimal odds, and scoreline matrix."""
    lam_h = float(np.exp(ratings.attack[home_team] + ratings.defense[away_team] + ratings.home_adv))
    lam_a = float(np.exp(ratings.attack[away_team] + ratings.defense[home_team]))

    matrix = np.zeros((max_goals + 1, max_goals + 1))
    for i in range(max_goals + 1):
        for j in range(max_goals + 1):
            p = poisson.pmf(i, lam_h) * poisson.pmf(j, lam_a)
            tau = dixon_coles_tau(i, j, lam_h, lam_a, ratings.rho)
            matrix[i, j] = max(0.0, p * tau)
    matrix /= matrix.sum()

    home_win = float(np.tril(matrix, -1).sum())
    draw = float(np.trace(matrix))
    away_win = float(np.triu(matrix, 1).sum())

    best_i, best_j = np.unravel_index(np.argmax(matrix), matrix.shape)
    return {
        "home_xg": round(lam_h, 2),
        "away_xg": round(lam_a, 2),
        "home_win": home_win,
        "draw": draw,
        "away_win": away_win,
        "fair_odds": {
            "home": round(1.0 / max(home_win, 1e-4), 2),
            "draw": round(1.0 / max(draw, 1e-4), 2),
            "away": round(1.0 / max(away_win, 1e-4), 2),
        },
        "most_likely_score": f"{best_i}-{best_j}",
        "most_likely_prob": float(matrix[best_i, best_j]),
        "matrix": matrix,
    }


def get_h2h_history(df: pd.DataFrame, team_a: str, team_b: str, limit: int = 8) -> pd.DataFrame:
    """Return recent head-to-head EPL matches between two teams."""
    mask = ((df["HomeTeam"] == team_a) & (df["AwayTeam"] == team_b)) | (
        (df["HomeTeam"] == team_b) & (df["AwayTeam"] == team_a)
    )
    cols = [c for c in ["Season", "Date", "HomeTeam", "AwayTeam", "FTHG", "FTAG", "FTR"] if c in df.columns]
    return df.loc[mask, cols].sort_values("Date", ascending=False).head(limit)
