Mercadona daily catalog and price capture

Uses the undocumented internal API of the Mercadona online store. It is not an official developer API and may change or block automated access.

Postal code: default 08620. The script calls the postal-code change endpoint and requires the returned warehouse identifier (x-customer-wh). It refuses to continue with a generic warehouse if resolution fails.

GitHub Actions runs daily at 03:00 UTC and can also be started manually. Outputs: data/mercadona/latest.json, latest.csv, raw/categories.json, raw/products/*.json, snapshots/YYYY-MM-DD.json and summary.json. The job uses 1.5-second delays, sequential requests, and stops immediately on HTTP 403/429. Review the first run before treating data as complete.

Upstream technical reference: datania/mercadona-catalog (MIT License), whose API notes informed this independently adapted MERCHIS implementation.
