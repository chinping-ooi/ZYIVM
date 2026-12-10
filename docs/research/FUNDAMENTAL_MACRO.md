# Fundamental and Macro Research v1.0

## Purpose and widget boundary

Retain official TradingView company/fundamental widgets for market information. Zyrels research requires independent structured inputs, publication dates, explicit as-of selection, immutable revisions and reproducible ratios which hosted widgets do not supply as a research data API. This module supplies those functions without reading iframe data.

## Financial inputs and availability

Financial reports identify company, US/MY market, period start/end, annual/quarterly/YTD basis, publication date, currency, source URL and revision ID. Raw fields use reported units (full currency amounts and shares, not millions). Imports require those fields and represent user-verified public filings. SEC Company Facts is supported for a user-selected CIK. Use annual 10-K and quarterly 10-Q US-GAAP facts, retaining accession/tag references. No taxonomy substitution beyond documented tag candidates. Keep duration fields only when their start/end matches the report duration exactly and balance items only at the report end. Never mix accession or currency across a report. Missing fields stay null. Quarterly cumulative facts remain YTD. Conflicting alternate tags prefer explicit ordered mapping and keep chosen tags.

Availability is conservatively the UTC day after the publication date, since date-only filing data lacks an exact timestamp. As-of financial selection excludes reports filed on the as-of date. Revisions are stored as separate source snapshots. Choose the latest filed revision for the selected period and basis. Retrieve earlier periods using the same as-of boundary. Latest published content is not retroactively eligible.

## Financial metrics

Net margin = net income / revenue × 100. Debt/equity = interest-bearing debt / positive equity. FCF = operating cash flow minus capital expenditure (positive outflow convention). ROE/ROA use net income divided by mean opening/closing equity/assets only when the prior annual balance is available in the same currency. Do not annualize quarter/YTD income. Revenue growth compares annual periods with annual periods (start and end dates 330–400 days apart) or equivalent quarter/YTD periods a year apart with duration difference at most 15 days; use a positive prior revenue.

Valuation uses explicitly supplied price, shares, annual EPS/EBITDA and annual statements. The price timestamp must be at or before as-of (day granularity, effective next UTC day). Market capitalization = price × shares, P/E = price / positive annual EPS, P/B = market cap / positive equity, P/S = market cap / positive annual revenue, EV = market cap + debt − cash, EV/EBITDA = EV / positive annual EBITDA. Dividend yield = annual dividend per share / positive price × 100; payout = annual dividend per share / positive annual EPS × 100; PEG = P/E / positive annual EPS growth expressed in percentage points. Rates and ratios use null for missing/invalid denominators. Corporate actions and earnings events are explicit imported records with announced and effective dates. Earnings expected/actual values remain distinct. No DCF or peer model in this phase.

## Macro inputs, vintages and calendar

FRED requests observations with realtime_start = realtime_end = selected as-of date and original units. Keep observation date separate from the requested vintage date, source title, units, frequency and retrieval time. This is an as-of-day vintage snapshot; do not label the vintage query date as the original release timestamp. Date-only data is eligible beginning the following UTC day for intraday research. ALFRED historic availability may vary by series. Never use today's revisions for a past vintage request. Missing "." values become null. Persist exact snapshots by content hash. User imports support official BNM and other published macro series with source URLs, observation and publication dates, units and explicit revision IDs. Calendar imports separately retain announced/effective dates and actual, expected and previous values; unavailable fields stay null.

## Storage and validation

Use immutable PostgreSQL JSONB source snapshots with kind, subject, content hash, retrieval time and provenance. Atomic insert-on-conflict makes retries idempotent. Store no provider secrets or connection URLs. APIs work with configuration-required/disabled/provider-error states when credentials or DB are missing. Explicit network sync only, sequential requests, limited payloads and supported SEC/FRED endpoints. UI supports source retrieval, manual official-data import, archive reload and export.

## Tests

Check publication cutoff, duration/currency/accession separation, amended snapshots, annual ratio eligibility, missing denominators, revenue growth comparability, FRED vintage parameters/missing values, failed provider configuration, idempotent snapshot storage and startup without credentials. Label mocked acceptance separately from live provider verification.
