"""
Central configuration and source registry for the EPL Quant Hub Weekly ETL pipeline.
All sources are free, public, zero-auth feeds.
"""
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parent.parent.parent
DATA_DIR = ROOT_DIR / "data"
CURATED_DIR = DATA_DIR / "curated"
DB_PATH = DATA_DIR / "epl_warehouse.duckdb"
MANIFEST_PATH = CURATED_DIR / "etl_manifest.json"

EPL_SEASONS = ["2122", "2223", "2324", "2425", "2526", "2627"]
EFL_SEASONS = ["2526", "2627"]

SOURCES = {
    "fpl_bootstrap": "https://fantasy.premierleague.com/api/bootstrap-static/",
    "fpl_fixtures": "https://fantasy.premierleague.com/api/fixtures/?future=1",
    "football_data_base": "https://www.football-data.co.uk/mmz4281",
    "openfootball_epl_2526": "https://raw.githubusercontent.com/openfootball/football.json/master/2025-26/en.1.json",
}
