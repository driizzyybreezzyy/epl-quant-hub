"""
Ingest real Premier League (EPL) data into a local DuckDB warehouse:
1. Match results & betting odds from football-data.co.uk (E0 division only).
2. Player, club, valuation, and transfer data from Transfermarkt (GB1 competition only).
"""
import os
from pathlib import Path
import duckdb
import pandas as pd
import requests

DATA_DIR = Path(__file__).resolve().parent.parent / "data"
DB_PATH = DATA_DIR / "epl_warehouse.duckdb"
TM_REMOTE_URL = "https://pub-e682421888d945d684bcae8890b0ec20.r2.dev/data/transfermarkt-datasets.duckdb"

EPL_SEASONS = ["2122", "2223", "2324", "2425", "2526"]


def ingest_epl_matches(con: duckdb.DuckDBPyConnection) -> int:
    """Download Premier League (E0) CSVs from football-data.co.uk and store in DuckDB."""
    frames = []
    for season in EPL_SEASONS:
        url = f"https://www.football-data.co.uk/mmz4281/{season}/E0.csv"
        try:
            df = pd.read_csv(url)
            df["Season"] = f"20{season[:2]}/20{season[2:]}"
            frames.append(df)
            print(f"  [OK] Fetched EPL {season}: {len(df)} matches")
        except Exception as exc:
            print(f"  [SKIP] EPL {season}: {exc}")

    if not frames:
        raise RuntimeError("Could not fetch any EPL match CSVs from football-data.co.uk.")

    raw = pd.concat(frames, ignore_index=True)
    # Keep core match + odds columns
    keep_cols = [
        c for c in [
            "Season", "Date", "HomeTeam", "AwayTeam", "FTHG", "FTAG", "FTR",
            "HS", "AS", "HST", "AST", "B365H", "B365D", "B365A", "PSH", "PSD", "PSA"
        ] if c in raw.columns
    ]
    df_clean = raw[keep_cols].dropna(subset=["HomeTeam", "AwayTeam", "FTHG", "FTAG"]).copy()
    df_clean["Date"] = pd.to_datetime(df_clean["Date"], dayfirst=True, errors="coerce")
    df_clean = df_clean.dropna(subset=["Date"]).sort_values("Date").reset_index(drop=True)

    con.execute("CREATE OR REPLACE TABLE epl_matches AS SELECT * FROM df_clean")
    return len(df_clean)


def ingest_transfermarkt_epl(con: duckdb.DuckDBPyConnection) -> dict:
    """Download Transfermarkt DuckDB snapshot and extract Premier League (GB1) tables only."""
    tm_tmp = DATA_DIR / "tm_full_tmp.duckdb"
    if not tm_tmp.exists():
        print("  Downloading Transfermarkt DuckDB snapshot (one-time)...")
        with requests.get(TM_REMOTE_URL, stream=True, timeout=120) as r:
            r.raise_for_status()
            with open(tm_tmp, "wb") as f:
                for chunk in r.iter_content(chunk_size=1024 * 1024):
                    f.write(chunk)
        print("  [OK] Downloaded Transfermarkt snapshot.")

    con.execute(f"ATTACH '{tm_tmp}' AS tm (READ_ONLY)")

    con.execute("""
        CREATE OR REPLACE TABLE tm_clubs AS
        SELECT * FROM tm.clubs
        WHERE domestic_competition_id = 'GB1'
    """)
    con.execute("""
        CREATE OR REPLACE TABLE tm_players AS
        SELECT p.*
        FROM tm.players p
        JOIN tm_clubs c ON p.current_club_id = c.club_id
    """)
    con.execute("""
        CREATE OR REPLACE TABLE tm_player_valuations AS
        SELECT v.*
        FROM tm.player_valuations v
        JOIN tm_players p ON v.player_id = p.player_id
    """)
    con.execute("""
        CREATE OR REPLACE TABLE tm_transfers AS
        SELECT t.*
        FROM tm.transfers t
        WHERE CAST(t.from_club_id AS VARCHAR) IN (SELECT CAST(club_id AS VARCHAR) FROM tm_clubs)
           OR CAST(t.to_club_id AS VARCHAR) IN (SELECT CAST(club_id AS VARCHAR) FROM tm_clubs)
    """)
    con.execute("""
        CREATE OR REPLACE TABLE tm_appearances AS
        SELECT a.*
        FROM tm.appearances a
        WHERE a.competition_id = 'GB1'
    """)

    con.execute("DETACH tm")
    # Remove large full snapshot after extracting GB1-only tables
    if tm_tmp.exists():
        os.remove(tm_tmp)

    counts = {}
    for tbl in ["tm_clubs", "tm_players", "tm_player_valuations", "tm_transfers", "tm_appearances"]:
        counts[tbl] = con.execute(f"SELECT COUNT(*) FROM {tbl}").fetchone()[0]
    return counts


def main():
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    con = duckdb.connect(str(DB_PATH))
    print("1. Ingesting Premier League matches & odds (football-data.co.uk)...")
    n_matches = ingest_epl_matches(con)
    print(f"   Saved {n_matches} EPL matches to {DB_PATH}")

    print("2. Ingesting Premier League Transfermarkt data (GB1 only)...")
    counts = ingest_transfermarkt_epl(con)
    for k, v in counts.items():
        print(f"   {k}: {v:,} rows")
    con.close()
    print("Done! EPL Warehouse is ready.")


if __name__ == "__main__":
    main()
