# SolarEX ROI Calculator

Static GitHub Pages calculator for estimating SolarEX Quartz SiO₂ and SolarEX Titan TiO₂ coating ROI.

## Purpose

This repository contains a static web calculator preview for SolarEX commercial screening. It is designed to be embedded or linked from the SolarEX website and to support technical-commercial discussions with EPC teams, O&M operators, asset owners and procurement stakeholders.

## Data hierarchy

The calculator defaults to **manual equivalent full-sun hours**: an explicit annual input, no geocoding or weather requests, and a source labelled as a manual estimate. Site naming is optional and the GPS control is disabled in manual mode. The reference presets are assumptions, not validated project performance.

The explicitly selectable legacy live-data preview retains the previous PVGIS → Open-Meteo → manual fallback. This preview is **not commercially qualified**. PVGIS 5 browser AJAX access is restricted under the [JRC API policy](https://joint-research-centre.ec.europa.eu/photovoltaic-geographical-information-system-pvgis/using-pvgis-5/api-non-interactive-service_en); check the [service status](https://joint-research-centre.ec.europa.eu/photovoltaic-geographical-information-system-pvgis_en). The [Open-Meteo hosted free API terms](https://open-meteo.com/en/terms) limit free service use to non-commercial purposes. Commercial provider rights and a compliant integration must be verified before launch. Manual mode does not rely on either hosted service.

## Core formula

```text
Peak PV capacity (kWp) = coated area (m²) × panel specific power (W/m²) / 1000

Baseline kWh/year =
  PVGIS annual PV output
  OR peak PV capacity × annual tilted irradiance × performance factor
  OR peak PV capacity × manual equivalent full-sun hours × performance factor

Added kWh/year = baseline kWh/year × scenario uplift %

Annual value = added kWh/year × electricity value + optional O&M saving

CAPEX = coated area × coating cost per m²

Simple payback days = CAPEX / annual value × 365

Net value over service life = annual value × coating service life − CAPEX
```

## Solar panel type selector

The calculator includes a **Solar panel type** selector with editable specific-power presets:

- Polycrystalline — default, 90 W/m²
- Monocrystalline — 105 W/m²
- PERC — 115 W/m²
- TOPCon — 125 W/m²
- Perovskites — 130 W/m²

The panel type selector sets a starting W/m² value. Users can still edit the panel specific power field for a validated project-specific value.

## GPS / location handling

In the optional live-data preview, the **Use GPS** button resolves the browser GPS coordinates into an actual location name where browser permission and public reverse-geocoding calls are available. The project-location field is populated with the resolved location name instead of only showing `GPS location`.

If browser location permission is denied or unavailable, the user can still enter the project location manually.

## Reference defaults

- Panel type: **Polycrystalline**
- Panel specific power: **90 W/m²**
- Coating cost: **€2.44/m²**
- SolarEX Quartz SiO₂ Europe illustrative reference: **10% uplift**, **5-year service life**
- SolarEX Quartz SiO₂ Middle East illustrative reference: **2% uplift**, **3-year service life**
- SolarEX Titan TiO₂: **no default uplift or service life**. Enter non-negative uplift (explicit zero is valid) and positive service life. Neither input is a verified current-product result. Location resolution preserves entered assumptions.
- PV system loss / derate default: **0%** to preserve SolarEX reference-model logic when the user keeps the default 90 W/m² assumption. Set a project-specific derate where actual nominal STC capacity and system losses should be included.

## Public/static posture

- No backend
- No database
- No API keys
- No cookies
- No customer-data storage
- No external data requests in default manual mode
- Optional legacy browser-only environmental-data preview, not commercially qualified

## Files

```text
index.html
assets/styles.css
assets/app.js
404.html
robots.txt
sitemap.xml
.nojekyll
.github/workflows/deploy-pages.yml
```

## Deployment

GitHub Pages can deploy this site from GitHub Actions. In repository settings, select **Pages → Source → GitHub Actions** and run the `Deploy SolarEX ROI Calculator` workflow.

## Contact

SolarEX technical and commercial inquiries: [info@solarex.no](mailto:info@solarex.no)

## Isolated manual-mode acceptance

`tests/manual-mode.cjs` uses Node and Playwright (provided by the test environment). Run `node tests/manual-mode.cjs` after making Playwright and its Chromium browser available. If using the serverless Chromium runner, set `SOLAREX_CHROMIUM_MODULE` to its installed module entry path and expose Playwright through `NODE_PATH`. The harness serves synthetic HTML and intercepts all external requests; no live data providers are contacted. See `docs/validation/2026-12-28-manual-only-mode.md` for the tested baseline and remaining gates.
