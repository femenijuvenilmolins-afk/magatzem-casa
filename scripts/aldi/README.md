ALDI daily product-price capture

Collects product names, formats and displayed prices from public official aldi.es pages. ALDI Spain has no online shop; this is not guaranteed to be the complete in-store assortment. Prices can vary by region and availability by store.

Run: GitHub Actions > ALDI - captura automatica de productes i preus > Run workflow. Scheduled daily at 06:20 UTC.

Outputs: data/aldi/latest.json, latest.csv, summary.json and immutable snapshots/YYYY-MM-DD.json. Workflow uploads an artifact and commits daily data. Zero parsed products fails the run. Review first run extraction quality before treating it as production-ready.
