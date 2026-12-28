# Mobile result-source layout — 28.12.2026

Baseline: main `d32f8ae192fe5431a99d70e271e7a64ff89e57ea`. Canonical standalone preview response was HTTP 200; live HTML SHA-256 matched local exact source `20ec7a9ef9d74f4662838ea90f8136ab0d48cb1f81d09bd924771eaa712d7131`.

Reproduction: at 390px, a successful mocked Open-Meteo fallback changed the result-source badge to its longer label, causing document width 429px. PVGIS and manual modes fit at the same width. The calculator grid used an automatic minimum track and a non-wrapping source badge.

Change: CSS-only bounded single-column track, card minimum size and wrapping result status labels below the existing 980px breakpoint. No model values, algorithms, provider calls, location access, traffic, deployment or claims changed.

Validation: isolated Chromium 158, synthetic location; mocked PVGIS success, PVGIS two failures followed by Open-Meteo success, and both providers unavailable with manual fallback. Four viewport widths (320, 390, 768 and 1440): 12/12 calculations returned the same independently checked fixture output (90,000 kWh baseline; 9,000 kWh added; EUR 2,601/year; EUR 10,565 undiscounted lifetime net) and document width matched viewport. Provider mocks are not live environmental data or verified product performance. No actual GPS or external form submission. Separate live browser/provider and cross-browser acceptance remain pending.
