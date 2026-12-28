"""
Orchestrator CLI for the EPL Quant Hub Weekly ETL Pipeline.
Run locally or via GitHub Actions:
    python -m pipelines.etl.run_weekly_etl
"""
from pipelines.etl.config import EFL_SEASONS, EPL_SEASONS
from pipelines.etl.extract import (
    extract_football_data,
    extract_fpl_bootstrap,
    extract_fpl_fixtures,
    extract_openfootball_epl,
)
from pipelines.etl.load import load_tables
from pipelines.etl.transform import (
    run_quality_checks,
    transform_fpl_data,
    transform_matches,
    transform_openfootball,
)


def main() -> None:
    print("🔄 [ETL] Starting EPL Quant Hub Weekly Pipeline...")

    print("  1/4 Extracting football-data.co.uk (E0 + E1)...")
    epl_raw, epl_ok = extract_football_data(EPL_SEASONS, "E0")
    efl_raw, efl_ok = extract_football_data(EFL_SEASONS, "E1")

    print("  2/4 Extracting official FPL API (bootstrap + upcoming FDR fixtures)...")
    fpl_bs = extract_fpl_bootstrap()
    fpl_fx = extract_fpl_fixtures()

    print("  3/4 Extracting OpenFootball cross-check (en.1.json)...")
    of_raw = extract_openfootball_epl()

    print("  4/4 Transforming, vig-stripping, running quality checks & loading...")
    tables = {
        "epl_matches": transform_matches(epl_raw),
        "efl_championship_matches": transform_matches(efl_raw),
        "openfootball_epl_ref": transform_openfootball(of_raw),
    }
    tables.update(transform_fpl_data(fpl_bs, fpl_fx))

    dq_report = run_quality_checks(tables)
    meta = {
        "football_data_e0_seasons": epl_ok,
        "football_data_e1_seasons": efl_ok,
        "fpl_api": "OK",
        "openfootball_ref": "OK" if of_raw else "SKIPPED",
    }
    manifest = load_tables(tables, dq_report, meta)

    print("✅ [ETL] Weekly pipeline complete! Summary:")
    for tbl, info in manifest["quality_checks"].items():
        print(f"   - {tbl}: {info['rows']:,} rows | nulls: {info['avg_null_pct']}% | {info['status']}")


if __name__ == "__main__":
    main()
