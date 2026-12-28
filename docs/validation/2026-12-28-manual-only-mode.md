# Manual-only mode qualification — 2026-12-28

Source baseline: `dd413f1554766a5d8aaabccb5ee17824602670a5` (PR #27). Draft only; do not merge or deploy on the strength of this record alone.

## Change

- Manual input is the selected mode on initial load, with visible and validated annual equivalent full-sun hours (integer 1–8,784), optional site label, explicit region context and disabled GPS. Calculation bypasses geocoding, PVGIS and Open-Meteo. Existing manual production and ROI formulas, prices, uplift assumptions and service-life inputs are unchanged.
- Source badge identifies manual equivalent full-sun hours. The output states that external environmental data was not retrieved. Provider-policy context distinguishes the legacy selectable live-data preview from commercial acceptance. No automatic external data request occurs when switching data mode.
- Legacy live mode remains selectable; stale revisions prevent a delayed geocode/PVGIS failure from starting a new provider request after a switch to manual. In-flight requests that were already initiated in live mode cannot be retroactively unsent.
- Content-version URLs use the tested SHA-256 prefixes, preserving the cache safety of PR #27.

## Evidence

Chromium 158.0.8127.0, isolated synthetic HTML, all external requests intercepted. Reproducible harness: `tests/manual-mode.cjs`.

12/12 groups passed:
- 320/390/768/1440 CSS pixels: blank site location, manual input 1,000 hours, no network, GPS disabled, explicit source/warning, no horizontal overflow; each width exactly 90,000 kWh baseline, 9,000 kWh uplift, €2,601 annual value, 342 days simple payback, €10,565 net value for reference inputs.
- All four widths: invalid zero and >8,784 values rejected; stale output cleared; zero external requests.
- Middle East Quartz and Titan reference presets in manual mode: no external requests; context and recommendation retained.
- Explicit synthetic live PVGIS preview: fake location and PV output requests intercepted and returned expected values; switching to manual clears results and makes no further data requests.
- Delayed synthetic PVGIS failure after switching to manual: no subsequent provider fallback, no stale overwrite.
- Delayed synthetic geocode after switching to manual: no subsequent PVGIS call, no stale overwrite.

No page errors. Exact source SHA-256:
- `index.html`: c72da62e25e217916742cfa26e34ac72604e33c7fce73874f7a6cb817a7cea6e
- `assets/app.js`: 9ef25b2b93f0e84e8f7a30e29be42d557187a38b6c913825adfaef4895b0331e
- `assets/styles.css`: 8b41670e6aedcffa9aceabe2b76c14309f642aedb790c7d7f09a2b175dc2706b

## Limitations

Independent Firefox and WebKit qualification, actual provider rights/runtime, owner release acceptance, domain/DNS and product-claim gates remain outstanding. No real provider request, payment, key, hosted deployment, domain changes or commercial-readiness claim was made in this slice. Manual estimates are screening calculations, not empirical coating efficacy or independently validated yields.

## Route fixture hardening (CodeQL review follow-up)

Addressed review comments 5077818162 and 5077818177. Synthetic request classification now requires exact parsed HTTPS hostname and endpoint pathname, no userinfo, non-default port or fragment; only GET requests can select a fixture. Service workers are blocked and all unexpected routes are explicitly aborted. No production assets changed from the previously qualified manual-mode source.

Re-ran the complete harness using Chromium 158.0.8127.0: **14/14 groups passed**, including the original 12 groups, 3 positive/16 adversarial parsed URL cases (hostname prefix/suffix, path/query lookalikes, credentials, wrong scheme/port/fragment), and six browser-executed lookalike requests, all intercepted, rejected, and never fulfilled. Source hashes for index/app/CSS are unchanged. Final test harness SHA-256: `184d7d4c7fdaf2513b1eea2ce0ea06820d2250bc3220ed9bd02606b2c9f2d16f`.
