"""
EPL Player & Squad Intelligence: Premier League (GB1) Transfermarkt Analytics.
"""
import duckdb
import pandas as pd


def get_epl_clubs(db_path: str) -> pd.DataFrame:
    """Return all Premier League (GB1) clubs with squad size and total market value."""
    con = duckdb.connect(db_path, read_only=True)
    df = con.execute("""
        SELECT
            c.club_id,
            c.name AS club_name,
            COUNT(p.player_id) AS squad_players,
            ROUND(SUM(COALESCE(p.market_value_in_eur, 0)) / 1e6, 2) AS total_value_m_eur,
            ROUND(AVG(p.market_value_in_eur) / 1e6, 2) AS avg_player_value_m_eur
        FROM tm_clubs c
        LEFT JOIN tm_players p ON c.club_id = p.current_club_id
        GROUP BY c.club_id, c.name
        HAVING COUNT(p.player_id) > 0
        ORDER BY total_value_m_eur DESC
    """).df()
    con.close()
    return df


def get_club_players(db_path: str, club_name: str) -> pd.DataFrame:
    """Return all players for a specific Premier League club."""
    con = duckdb.connect(db_path, read_only=True)
    df = con.execute("""
        SELECT
            p.player_id,
            p.name AS player_name,
            p.position,
            p.sub_position,
            p.country_of_citizenship AS nationality,
            DATE_DIFF('year', TRY_CAST(p.date_of_birth AS DATE), CURRENT_DATE) AS age,
            ROUND(p.market_value_in_eur / 1e6, 2) AS market_value_m_eur,
            ROUND(p.highest_market_value_in_eur / 1e6, 2) AS peak_value_m_eur
        FROM tm_players p
        JOIN tm_clubs c ON p.current_club_id = c.club_id
        WHERE c.name = ?
        ORDER BY p.market_value_in_eur DESC NULLS LAST
    """, [club_name]).df()
    con.close()
    return df


def get_club_transfers(db_path: str, club_name: str, limit: int = 25) -> pd.DataFrame:
    """Return recent transfers involving a specific Premier League club."""
    con = duckdb.connect(db_path, read_only=True)
    df = con.execute("""
        SELECT
            t.transfer_date,
            t.player_name,
            t.from_club_name,
            t.to_club_name,
            ROUND(t.transfer_fee / 1e6, 2) AS fee_m_eur,
            ROUND(t.market_value_in_eur / 1e6, 2) AS market_value_m_eur
        FROM tm_transfers t
        JOIN tm_clubs c ON (CAST(t.from_club_id AS VARCHAR) = CAST(c.club_id AS VARCHAR)
                         OR CAST(t.to_club_id AS VARCHAR) = CAST(c.club_id AS VARCHAR))
        WHERE c.name = ?
        ORDER BY t.transfer_date DESC NULLS LAST
        LIMIT ?
    """, [club_name, limit]).df()
    con.close()
    return df
