"""
Load Layer (Curated): Writes transformed tables to DuckDB and compact Parquet snapshots
plus an etl_manifest.json for lineage & freshness tracking.
"""
from datetime import datetime, timezone
import json
import duckdb
import pandas as pd
from pipelines.etl.config import CURATED_DIR, DATA_DIR, DB_PATH, MANIFEST_PATH


def load_tables(tables: dict[str, pd.DataFrame], dq_report: dict, meta: dict) -> dict:
    """Persist tables to DuckDB, export Parquet snapshots, and write etl_manifest.json."""
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    CURATED_DIR.mkdir(parents=True, exist_ok=True)

    con = duckdb.connect(str(DB_PATH))
    for name, df in tables.items():
        if df.empty:
            continue
        con.execute(f"CREATE OR REPLACE TABLE {name} AS SELECT * FROM df")
        parquet_path = CURATED_DIR / f"{name}.parquet"
        df.to_parquet(parquet_path, index=False)
    con.close()

    manifest = {
        "last_run_utc": datetime.now(timezone.utc).isoformat(),
        "schedule": "Weekly — Sundays 18:00 UTC (23:30 IST)",
        "sources": meta,
        "quality_checks": dq_report,
    }
    MANIFEST_PATH.write_text(json.dumps(manifest, indent=2), encoding="utf-8")
    return manifest
