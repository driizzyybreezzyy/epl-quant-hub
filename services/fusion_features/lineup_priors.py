"""
Fusion Feature Store: Cross-service features linking Transfermarkt lineups/valuations
with the Dixon-Coles Bayesian Market Engine.
"""


def compute_xi_value_disparity(home_xi_value_eur: float, away_xi_value_eur: float) -> float:
    """Log-ratio of Home vs Away Starting XI market value."""
    import math
    if home_xi_value_eur <= 0 or away_xi_value_eur <= 0:
        return 0.0
    return round(math.log(home_xi_value_eur / away_xi_value_eur), 4)


def adjust_lambda_for_missing_stars(base_lambda: float, missing_star_value_pct: float, sensitivity: float = 0.35) -> float:
    """
    Adjust expected goals (lambda) when key players are absent from the Starting XI.
    missing_star_value_pct: fraction of club's top-11 value missing (0.0 to 1.0).
    """
    clamped = max(0.0, min(1.0, missing_star_value_pct))
    return round(base_lambda * (1.0 - sensitivity * clamped), 4)
