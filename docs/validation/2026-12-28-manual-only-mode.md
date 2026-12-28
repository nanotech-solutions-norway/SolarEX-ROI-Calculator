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


## Post-merge cross-engine acceptance (2026-12-28)

**Result: PASS — 28/28 new groups, 42/42 accumulated across three independent browser engines.** This closes the previous Firefox/WebKit test limitation only. The tested merged revision was `37b12da9f4ea9de46a29e94ab4f89a4ad324423c` (PR #29); no repository executable, workflow, deployed asset, provider integration or DNS change was made during the cross-engine runs.

| Engine | Version | Status | Evidence |
| --- | --- | --- | --- |
| Chromium | 158.0.8127.0 | 14/14 PASS | prior exact PR #29 source and test harness |
| Firefox | 153.0 (official Playwright build 1538) | 14/14 PASS | new isolated run against merged source |
| WebKit | 26.5 (official Playwright build 2336, Linux WPE headless) | 14/14 PASS | new isolated run against merged source |

Both new runs used Playwright 1.62.1. Its standard installer downloaded Firefox and WebKit using its official automatic Microsoft-hosted fallback after the first official CDN returned HTTP 403. No custom mirror or security/network restriction workaround was used. WebKit's generic installation/launch dependency check reported missing headed-GTK libraries (libgtk-4.so.1 and libgraphene-1.0.so.0). All four official WPE headless binaries/subprocesses were verified against their bundled library paths with no unresolved dynamic-library dependencies; the second WebKit run used the official headless launcher and disabled only the generic host-dependency preflight. WebKit results are **WPE headless engine qualification, not physical Safari/iOS device or headed GTK acceptance.**

### Exact source and test identity

The source files were read directly from the merged commit above and hashed independently before running. The unchanged executable hashes matched the earlier Chromium run:

| File | SHA-256 |
| --- | --- |
| `index.html` | `c72da62e25e217916742cfa26e34ac72604e33c7fce73874f7a6cb817a7cea6e` |
| `assets/app.js` | `9ef25b2b93f0e84e8f7a30e29be42d557187a38b6c913825adfaef4895b0331e` |
| `assets/styles.css` | `8b41670e6aedcffa9aceabe2b76c14309f642aedb790c7d7f09a2b175dc2706b` |
| `tests/manual-mode.cjs` | `184d7d4c7fdaf2513b1eea2ce0ea06820d2250bc3220ed9bd02606b2c9f2d16f` |
| Temporary engine-selection-only test copy | `f480049e392dcd69c7b72edbc5eb15b2fc77602c99488161a1145740a758e9d7` |

The temporary test copy differed only in importing Chromium/Firefox/WebKit, selecting the engine via `SOLAREX_BROWSER` from those three choices, applying Chromium-only options only to Chromium, launching the chosen engine headlessly, and emitting the engine name in its JSON output. Test fixtures, requests, assertions, synthetic HTML and application files were unchanged. The temporary variant was not committed; no test workflow was added or modified.

### Results per new engine (all 14 groups pass)

- Exact routing classification: 3 approved synthetic endpoints and 16 adversarial URL lookalikes rejected.
- 320/390/768/1440 CSS px: no external data requests in default manual mode, no overflow, GPS disabled, site name optional, explicit manual source status, exact 90,000 kWh baseline / 9,000 kWh uplift / €2,601 annual value / 342-day payback / €10,565 net value at 1,000 equivalent full-sun hours.
- On each of the four widths, zero and out-of-range hours rejected, stale results cleared, no external requests.
- Reference Middle East Quartz and Titan preset calculations in local manual mode: no external requests.
- Explicit synthetic live preview returns expected fake data and manual switch clears results without further provider requests.
- Delayed synthetic PVGIS failure cannot initiate fallback after switching to manual; delayed synthetic geocoding cannot initiate PVGIS after switching to manual.
- Six browser-executed adversarial URL requests intercepted and rejected; none fulfilled or sent to real providers.
- No page errors in either run.

All provider/geocoding responses in these browser runs were intercepted synthetic fixtures; every other browser request was aborted, and service workers were blocked. No real provider network calls, customer data, payment, credentials, installation on production infrastructure, or live data rights were involved. Official browser package downloads are distinct from calculator provider calls.

### Release boundaries still in force

Cross-engine acceptance qualifies the merged calculator's tested manual-mode functionality and isolated synthetic legacy live-preview behavior. It does not establish empirical coating results, validate the reference model for a particular installation, grant commercial weather/API entitlements, establish live-data provider availability or qualify a production server-side integration. PVGIS is scheduled to be interrupted through 3 January 2027; browser AJAX access remains restricted, independent of maintenance. Open-Meteo's hosted Free API is restricted to non-commercial use. Preserve the previously recorded provider/commercial authorization, product-claim, production-domain, DNS, and owner-release gates. No commercial live API activation, published-domain change or provider payment is authorized by this test record.
