"""
Extract Layer (Bronze): Fetches raw data from public, zero-auth Premier League sources.
"""
import pandas as pd
import requests
from pipelines.etl.config import EFL_SEASONS, EPL_SEASONS, SOURCES


def extract_football_data(seasons: list[str], division: str) -> tuple[pd.DataFrame, list[str]]:
    """Fetch match results & closing odds CSVs from football-data.co.uk."""
    frames: list[pd.DataFrame] = []
    fetched: list[str] = []
    for season in seasons:
        url = f"{SOURCES['football_data_base']}/{season}/{division}.csv"
        try:
            df = pd.read_csv(url)
            df["Season"] = f"20{season[:2]}/20{season[2:]}"
            frames.append(df)
            fetched.append(season)
        except Exception as exc:
            print(f"  [WARN] Skipped {division} {season}: {exc}")
    if not frames:
        return pd.DataFrame(), fetched
    return pd.concat(frames, ignore_index=True), fetched


def extract_fpl_bootstrap() -> dict:
    """Fetch live FPL bootstrap-static JSON (teams, players, events, xG/xA, ICT, ownership)."""
    r = requests.get(SOURCES["fpl_bootstrap"], timeout=30)
    r.raise_for_status()
    return r.json()


def extract_fpl_fixtures() -> list[dict]:
    """Fetch upcoming FPL fixtures with Fixture Difficulty Ratings (FDR 1-5)."""
    r = requests.get(SOURCES["fpl_fixtures"], timeout=30)
    r.raise_for_status()
    return r.json()


def extract_openfootball_epl() -> list[dict]:
    """Fetch open-source EPL fixture reference from openfootball/football.json."""
    try:
        r = requests.get(SOURCES["openfootball_epl_2526"], timeout=20)
        r.raise_for_status()
        payload = r.json()
        return payload.get("matches", [])
    except Exception as exc:
        print(f"  [WARN] OpenFootball cross-check skipped: {exc}")
        return []
