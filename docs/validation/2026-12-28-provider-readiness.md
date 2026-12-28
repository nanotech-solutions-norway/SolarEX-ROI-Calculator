# SolarEX ROI provider readiness — 2026-12-28

Baseline: `dd413f1554766a5d8aaabccb5ee17824602670a5` (PR 27). Website preview baseline `007cf08f5b8c1ab829af192a929ebec816056443` (PR 40).

## Evidence and release boundary

- PRs 25, 26 and 27 have passed their previous isolated-browser and hosted post-merge checks, including stale calculation invalidation and cache asset versioning. Those checks confirm functionality, not commercial permission or coating efficacy.
- The European Commission JRC states all PVGIS services are scheduled to be interrupted **23 December 2026 through 3 January 2027 inclusive**. https://joint-research-centre.ec.europa.eu/photovoltaic-geographical-information-system-pvgis_en
- PVGIS 5 API documentation expressly disallows browser AJAX calls under its CORS policy. The two direct browser fetch calls to v5.3/v5.2 in `assets/app.js` cannot be treated as a qualified primary production integration, even after the scheduled outage. https://joint-research-centre.ec.europa.eu/photovoltaic-geographical-information-system-pvgis/using-pvgis-5/api-non-interactive-service_en
- Open-Meteo distinguishes commercially reusable CC BY 4.0 data (with attribution) from the hosted Free API service, which is restricted to non-commercial use. A commercial API subscription or compliant alternative hosting/source is required before commercial use; API keys must not be in static assets. https://open-meteo.com/en/terms and https://open-meteo.com/en/pricing
- The previously observed fallback results establish only a working technical path; they do not establish a commercial service license. No additional live Open-Meteo calls were made during this provider-policy review.
- The existing preview and source are preserved; this record does not change public assets, claims, DNS, launch authority, product performance assumptions, privacy consents or fees. Commercial provider acceptance remains HOLD. Existing README descriptions of preferred browser PVGIS/production readiness should not be treated as acceptance evidence.

## Recommended implementation order

1. Prepare a separately reviewed static manual baseline mode: validated explicit equivalent full-sun hour input, no automatic geolocation or unlicensed hosted API calls, clear manual-estimate labels, and stale-result invalidation; use synthetic fixtures only. Keep all formulas and published domain controls unchanged. This is a reversible interim option, not a silent switch for customers.
2. After the announced PVGIS maintenance window, verify a bounded server-side PVGIS 5.3 public-location request. No browser CORS workaround or proxying of arbitrary URLs. Evaluate an allowlisted application endpoint with numeric bounds, cache and rate limit; minimal logging, no customer identity, no outbound request on GPS without informed choice, no API keys in frontend, explicit budget and rollback. Obtain provider/hosting/production authorization before deploying. Verify availability, response schema, numerical parity and provider terms.
3. Use Open-Meteo only with verified commercial entitlement and attribution, approved service configuration, or a compliant data/hosting alternative. Do not buy a subscription automatically. Manual input remains available when a compliant live service is unavailable.
4. Qualify Chromium, Firefox and WebKit at 320/390/768/1440 CSS px, keyboard controls, calculation source labels, manual invalid inputs, provider timeouts/fault isolation, units, and stale asynchronous responses. Prior Chromium checks completed; this turn's executor exposes Chromium but not an installed Firefox/WebKit executable, so independent engine acceptance remains open.
5. Preserve the production domain/DNS HOLD and all product claim and rights gates. Do not promote preview acceptance to live release acceptance.

Evidence inspection date: 2026-12-28. This is a documentation-only gate assessment, not deployment authority.
