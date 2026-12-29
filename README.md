# SolarEX ROI Calculator

Static GitHub Pages calculator for estimating SolarEX Quartz SiO₂ and SolarEX Titan TiO₂ coating ROI.

## Purpose

This repository contains a static web calculator preview for SolarEX commercial screening. It is designed to be embedded or linked from the SolarEX website and to support technical-commercial discussions with EPC teams, O&M operators, asset owners and procurement stakeholders.

## Data hierarchy

The public candidate uses **manual equivalent full-sun hours only**. No GPS, geocoding, weather providers or external form fallback are available in the runtime. The isolated PVGIS qualification remains separate and is not invoked by the public calculator. The reference presets are illustrative assumptions, not validated current-product performance.

## Core formula

```text
Peak PV capacity (kWp) = coated area (m²) × panel specific power (W/m²) / 1000

Baseline kWh/year = peak PV capacity × manual equivalent full-sun hours × performance factor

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

## Region context

The optional region selector only chooses illustrative Quartz assumptions. No site address or coordinates are requested.

## Reference defaults

- Panel type: **Polycrystalline**
- Panel specific power: **90 W/m²**
- Coating cost: **€2.44/m²**
- SolarEX Quartz SiO₂ Europe illustrative reference: **10% uplift**, **5-year service life**
- SolarEX Quartz SiO₂ Middle East illustrative reference: **2% uplift**, **3-year service life**
- SolarEX Titan TiO₂: **no default uplift or service life**. Enter non-negative uplift (explicit zero is valid) and positive service life. Neither input is a verified current-product result.
- PV system loss / derate default: **0%** to preserve SolarEX reference-model logic when the user keeps the default 90 W/m² assumption. Set a project-specific derate where actual nominal STC capacity and system losses should be included.

## Public/static posture

- No application backend, database, API keys, browser storage, provider requests, or GPS.
- Content Security Policy disallows outbound script connections and form submission.
- Contact is an unpopulated mailto link; enquiries are handled only when a person sends an email.
- Hosting access logs, controller/contact identity, email/CRM processing, retention, product evidence and production host suitability are separate release gates.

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

`tests/manual-mode.cjs` uses Node and Playwright (provided by the test environment). Run `node tests/manual-mode.cjs` after making Playwright and its Chromium browser available. If using a separately installed Chromium binary, set `SOLAREX_CHROMIUM_EXECUTABLE` to the executable path and expose Playwright through `NODE_PATH`. The harness serves exact candidate HTML, CSS and JavaScript with a browser-enforced CSP, and intercepts any third-party request. Historic provider test records remain in version history and the isolated qualification directory.
