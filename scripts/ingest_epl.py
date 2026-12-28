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

EPL_SEASONS = ["2122", "2223", "2324", "2425", "2526", "2627"]
EFL_SEASONS = ["2526", "2627"]
FPL_BOOTSTRAP_URL = "https://fantasy.premierleague.com/api/bootstrap-static/"
FPL_FIXTURES_URL = "https://fantasy.premierleague.com/api/fixtures/?future=1"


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


def ingest_fpl_live(con: duckdb.DuckDBPyConnection) -> tuple[int, int, int]:
    """Fetch live 2026/27 EPL squads, xG/xA, ICT, ownership, ep_next, and upcoming FDR fixtures."""
    r = requests.get(FPL_BOOTSTRAP_URL, timeout=30)
    r.raise_for_status()
    data = r.json()

    teams_df = pd.DataFrame(data["teams"])[["id", "name", "short_name", "strength"]].rename(
        columns={"id": "team_id", "name": "club_name"}
    )
    pos_map = {et["id"]: et["singular_name"] for et in data["element_types"]}
    team_map = dict(zip(teams_df["team_id"], teams_df["club_name"]))
    short_map = dict(zip(teams_df["team_id"], teams_df["short_name"]))

    # Save upcoming gameweek metadata
    events_df = pd.DataFrame(data["events"])
    ev_cols = [c for c in ["id", "name", "deadline_time", "is_current", "is_next", "finished"] if c in events_df.columns]
    ev_clean = events_df[ev_cols].copy()
    con.execute("CREATE OR REPLACE TABLE fpl_events AS SELECT * FROM ev_clean")

    # Save upcoming fixtures with FDR (1-5)
    fx_res = requests.get(FPL_FIXTURES_URL, timeout=30)
    fx_res.raise_for_status()
    fx_raw = fx_res.json()
    fx_rows = []
    for f in fx_raw:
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
    fx_df = pd.DataFrame(fx_rows)
    if not fx_df.empty:
        con.execute("CREATE OR REPLACE TABLE fpl_upcoming_fixtures AS SELECT * FROM fx_df")

    players_raw = pd.DataFrame(data["elements"])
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
    for num_col in num_cols:
        if num_col in players_df.columns:
            players_df[num_col] = pd.to_numeric(players_df[num_col], errors="coerce").fillna(0.0)
    if "chance_of_playing_next_round" in players_df.columns:
        players_df["chance_of_playing_next_round"] = players_df["chance_of_playing_next_round"].fillna(100).astype(int)
    for int_col in ["transfers_in_event", "transfers_out_event", "bonus", "bps"]:
        if int_col in players_df.columns:
            players_df[int_col] = pd.to_numeric(players_df[int_col], errors="coerce").fillna(0).astype(int)
    players_df["image_url"] = players_df["code"].apply(
        lambda c: f"https://resources.premierleague.com/premierleague/photos/players/110x140/p{c}.png" if pd.notna(c) else ""
    )

    con.execute("CREATE OR REPLACE TABLE fpl_teams AS SELECT * FROM teams_df")
    con.execute("CREATE OR REPLACE TABLE fpl_players AS SELECT * FROM players_df")
    return len(teams_df), len(players_df), len(fx_df)


def ingest_championship_matches(con: duckdb.DuckDBPyConnection) -> int:
    """Download EFL Championship (E1) CSVs from football-data.co.uk."""
    frames = []
    for season in EFL_SEASONS:
        url = f"https://www.football-data.co.uk/mmz4281/{season}/E1.csv"
        try:
            df = pd.read_csv(url)
            df["Season"] = f"20{season[:2]}/20{season[2:]}"
            frames.append(df)
            print(f"  [OK] Fetched Championship {season}: {len(df)} matches")
        except Exception as exc:
            print(f"  [SKIP] Championship {season}: {exc}")
    if not frames:
        return 0
    raw = pd.concat(frames, ignore_index=True)
    cols = [c for c in ["Season", "Date", "HomeTeam", "AwayTeam", "FTHG", "FTAG", "FTR"] if c in raw.columns]
    df_clean = raw[cols].dropna(subset=["HomeTeam", "AwayTeam", "FTHG", "FTAG"]).copy()
    df_clean["Date"] = pd.to_datetime(df_clean["Date"], dayfirst=True, errors="coerce")
    con.execute("CREATE OR REPLACE TABLE efl_championship_matches AS SELECT * FROM df_clean")
    return len(df_clean)


def main():
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    con = duckdb.connect(str(DB_PATH))
    print("1. Ingesting Premier League matches & odds (football-data.co.uk E0 21/22-26/27)...")
    n_matches = ingest_epl_matches(con)
    print(f"   Saved {n_matches} EPL matches to {DB_PATH}")

    print("2. Ingesting Live 2026/27 EPL squads, xG/xA & upcoming FDR fixtures (FPL API)...")
    n_teams, n_players, n_fixtures = ingest_fpl_live(con)
    print(f"   Saved {n_teams} clubs, {n_players} live players, and {n_fixtures} upcoming fixtures")

    print("3. Ingesting EFL Championship matches (E1 25/26-26/27)...")
    n_champ = ingest_championship_matches(con)
    print(f"   Saved {n_champ} Championship matches")

    con.close()
    print("Done! EPL Warehouse is up to date.")


if __name__ == "__main__":
    main()
