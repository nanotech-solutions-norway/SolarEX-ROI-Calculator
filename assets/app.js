const $ = (id) => document.getElementById(id);
const CONTACT_EMAIL = 'mailto:info@solarex.no';
const PANEL_TYPES = {
  polycrystalline: { label: 'Polycrystalline', specificPower: 90 },
  monocrystalline: { label: 'Monocrystalline', specificPower: 105 },
  perc: { label: 'PERC', specificPower: 115 },
  topcon: { label: 'TOPCon', specificPower: 125 },
  perovskite: { label: 'Perovskites', specificPower: 130 }
};
let calculationRevision = 0;

function nf(value, digits = 0) {
  if (!Number.isFinite(value)) return '—';
  return new Intl.NumberFormat('en-GB', { maximumFractionDigits: digits, minimumFractionDigits: digits }).format(value);
}
function eur(value, digits = 0) {
  if (!Number.isFinite(value)) return '—';
  return new Intl.NumberFormat('en-GB', { style: 'currency', currency: 'EUR', maximumFractionDigits: digits, minimumFractionDigits: digits }).format(value);
}
function setStatus(text, type = 'neutral') {
  const el = $('dataStatus');
  if (!el) return;
  el.textContent = text;
  el.style.color = type === 'ok' ? 'var(--green)' : type === 'warn' ? 'var(--gold)' : type === 'error' ? 'var(--danger)' : 'var(--muted)';
}
function selectedPanelType() {
  const value = $('panelType')?.value || 'polycrystalline';
  return PANEL_TYPES[value] || PANEL_TYPES.polycrystalline;
}
function applyPanelTypeSpecificPower() {
  const panel = selectedPanelType();
  const input = $('specificPower');
  if (input) input.value = String(panel.specificPower);
}
function applyCoatingDefaults() {
  const coating = $('coating').value;
  const region = $('manualRegion').value;
  if (coating === 'titan') { $('gainPct').value = ''; $('serviceLife').value = ''; return; }
  if (region === 'Middle East') { $('gainPct').value = '2'; $('serviceLife').value = '3'; return; }
  if (region === 'Europe') { $('gainPct').value = '10'; $('serviceLife').value = '5'; return; }
  $('gainPct').value = '6';
  $('serviceLife').value = '5';
}
function manualAnnual(peakKw, manualSunHours, lossPct) {
  const performanceRatio = 1 - (lossPct / 100);
  return { source: 'Manual equivalent full-sun hours', baselineKwh: peakKw * manualSunHours * performanceRatio, solarKwhM2: manualSunHours, sunshineHours: null, year: 'Manual input' };
}
function pathwayRecommendation(coating, region, gainPct, paybackDays) {
  const p = Number.isFinite(paybackDays) ? nf(paybackDays, 0) : '—';
  if (coating === 'quartz') {
    if (region === 'Middle East') return `Quartz SiO₂ selected: evaluate passive cleaning in high-dust conditions with limited water. The illustrative ${nf(gainPct, 2)}% uplift assumption gives a modeled simple payback of ${p} days.`;
    if (region === 'Europe') return `Quartz SiO₂ selected: evaluate passive cleaning under local European conditions. The illustrative ${nf(gainPct, 2)}% uplift assumption gives a modeled simple payback of ${p} days.`;
    return 'Quartz SiO₂ selected: passive surface-modification pathway for water-assisted easy-clean review. Use site soiling profile and cleaning data to refine uplift and O&M saving assumptions.';
  }
  return `Titan TiO₂ selected: active photocatalytic pathway. Confirm sufficient UV availability and organic/biological or industrial contamination profile during technical review. The current model uses your entered ${nf(gainPct, 2)}% illustrative yield-change assumption, not a validated result for Titan.`;
}
function updateResults(result) {
  $('baselineOut').textContent = nf(result.baselineKwh, 0);
  $('addedOut').textContent = nf(result.addedKwh, 0);
  $('annualValueOut').textContent = eur(result.annualValue, 0);
  $('paybackOut').textContent = Number.isFinite(result.paybackDays) ? nf(result.paybackDays, 0) : '—';
  $('netValueOut').textContent = eur(result.netValue, 0);
  $('sourceBadge').textContent = result.source;
  $('detailRows').innerHTML = `<tr><td>Solar resource</td><td>${result.solarKwhM2 ? nf(result.solarKwhM2, 0) + ' kWh/m²/year' : '—'}</td></tr><tr><td>Observed sunshine duration</td><td>${result.sunshineHours ? nf(result.sunshineHours, 0) + ' h/year' : '—'}</td></tr><tr><td>Solar panel type</td><td>${result.panelTypeLabel}</td></tr><tr><td>Panel specific power</td><td>${nf(result.specificPower, 0)} W/m²</td></tr><tr><td>Peak PV capacity</td><td>${nf(result.peakKw, 2)} kWp</td></tr><tr><td>Coating CAPEX</td><td>${eur(result.capex, 0)}</td></tr><tr><td>Selected pathway</td><td>${result.pathwayLabel}</td></tr><tr><td>Scenario yield uplift</td><td>${nf(result.gainPct, 2)}%</td></tr><tr><td>Data period</td><td>${result.year}</td></tr>`;
  $('recommendation').textContent = result.recommendation + (result.warning ? ` ${result.warning}` : '');
}
function clearResults(message, badge = 'Recalculate required') {
  for (const id of ['baselineOut', 'addedOut', 'annualValueOut', 'paybackOut', 'netValueOut']) $(id).textContent = '—';
  for (const row of $('detailRows').rows) {
    if (row.cells.length > 1) row.cells[1].textContent = '—';
  }
  $('sourceBadge').textContent = badge;
  $('recommendation').textContent = message;
}
function invalidateResults(status = 'Inputs changed') {
  calculationRevision += 1;
  clearResults('Inputs changed. Run Calculate ROI to obtain updated results.');
  setStatus(status);
}
function calculate(event) {
  event.preventDefault();
  const revision = ++calculationRevision;
  setStatus('Calculating…');
  clearResults('Calculating results for the current inputs…', 'Collecting data');
  try {
    // All computation is local; no external provider or location path exists.
    const gainInput = $('gainPct').value.trim();
    const lifeInput = $('serviceLife').value.trim();
    if (gainInput === '' || !Number.isFinite(Number(gainInput)) || Number(gainInput) < 0) throw new Error('Enter an explicit non-negative scenario yield uplift; zero is allowed.');
    if (lifeInput === '' || !Number.isFinite(Number(lifeInput)) || Number(lifeInput) <= 0) throw new Error('Enter an explicit positive scenario service life.');
    const costInput = $('coatingCost').value.trim();
    if (costInput === '' || !Number.isFinite(Number(costInput)) || Number(costInput) < 0) throw new Error('Enter an explicit non-negative scenario coating cost; zero is allowed.');
    const region = $('manualRegion').value;
    const area = Number($('areaM2').value);
    const specificPower = Number($('specificPower').value);
    const peakKw = (area * specificPower) / 1000;
    const energyPrice = Number($('energyPrice').value);
    const coating = $('coating').value;
    const gainPct = Number($('gainPct').value);
    const coatingCost = Number($('coatingCost').value);
    const serviceLife = Number($('serviceLife').value);
    const lossPct = Number($('systemLoss').value);
    const manualSunHours = Number($('manualSunHours').value);
    const omSaving = Number($('omSaving').value);
    const panel = selectedPanelType();
    if (![area, specificPower, peakKw, energyPrice, gainPct, coatingCost, serviceLife].every(Number.isFinite)) throw new Error('One or more required numeric inputs are invalid.');
    if (!Number.isInteger(manualSunHours) || manualSunHours < 1 || manualSunHours > 8784) throw new Error('Enter annual equivalent full-sun hours from 1 to 8784.');
    if (!Number.isFinite(lossPct) || lossPct < 0 || lossPct > 60) throw new Error('Enter PV system loss from 0 to 60%.');
    const annual = {
      ...manualAnnual(peakKw, manualSunHours, lossPct),
      warning: 'Manual estimate based on entered assumptions. No external environmental data was retrieved.'
    };
    if (revision !== calculationRevision) return;
    const addedKwh = annual.baselineKwh * (gainPct / 100);
    const annualValue = (addedKwh * energyPrice) + (area * omSaving);
    const capex = area * coatingCost;
    const paybackDays = annualValue > 0 ? (capex / annualValue) * 365 : Infinity;
    const netValue = (annualValue * serviceLife) - capex;
    if (![annual.baselineKwh, addedKwh, annualValue, capex, netValue].every(Number.isFinite) || (annualValue > 0 && !Number.isFinite(paybackDays))) throw new Error('Scenario outputs exceed the supported numeric range; review your inputs.');
    const pathwayLabel = coating === 'quartz' ? 'SolarEX Quartz — SiO₂' : 'SolarEX Titan — TiO₂';
    updateResults({ ...annual, peakKw, specificPower, panelTypeLabel: panel.label, addedKwh, annualValue, capex, paybackDays, netValue, pathwayLabel, gainPct, recommendation: pathwayRecommendation(coating, region, gainPct, paybackDays) });
    setStatus('Complete', 'ok');
  } catch (error) {
    if (revision !== calculationRevision) return;
    setStatus('Input required', 'error');
    clearResults('Calculation could not be completed: ' + error.message + ' ', 'Calculation stopped');
    const link = document.createElement('a');
    link.href = CONTACT_EMAIL;
    link.textContent = 'Request a SolarEX technical review';
    $('recommendation').append(link, '.');
  }
}
function applyPreset(name) {
  if (name === 'europe') { $('manualRegion').value = 'Europe'; $('panelType').value = 'polycrystalline'; applyPanelTypeSpecificPower(); $('energyPrice').value = '0.289'; $('coating').value = 'quartz'; $('gainPct').value = '10'; $('serviceLife').value = '5'; $('manualSunHours').value = '2335'; $('coatingCost').value = '2.44'; $('systemLoss').value = '0'; }
  if (name === 'middle-east') { $('manualRegion').value = 'Middle East'; $('panelType').value = 'polycrystalline'; applyPanelTypeSpecificPower(); $('energyPrice').value = '0.759'; $('coating').value = 'quartz'; $('gainPct').value = '2'; $('serviceLife').value = '3'; $('manualSunHours').value = '3000'; $('coatingCost').value = '2.44'; $('systemLoss').value = '0'; }
  if (name === 'titan') { $('coating').value = 'titan'; applyCoatingDefaults(); }
  $('scenarioNote').textContent = name === 'titan' ? 'Enter your own yield uplift and service-life assumptions for Titan before calculating.' : 'Illustrative preset loaded. Review the manual solar-resource assumption before calculating.';
  invalidateResults('Preset loaded');
}
window.addEventListener('DOMContentLoaded', () => {
  $('roiForm').addEventListener('submit', calculate);
  for (const type of ['input', 'change']) {
    $('roiForm').addEventListener(type, event => {
      if (event.target.matches('input, select')) invalidateResults();
    });
  }
  $('coating').addEventListener('change', applyCoatingDefaults);
  $('panelType')?.addEventListener('change', applyPanelTypeSpecificPower);
  document.querySelectorAll('.preset').forEach((button) => button.addEventListener('click', () => applyPreset(button.dataset.preset)));
});

// The standalone Pages calculator and website are sibling projects.
// The combined site uses the root-relative links already in the HTML.
if (location.pathname === '/SolarEX-ROI-Calculator/' ||
    location.pathname === '/SolarEX-ROI-Calculator/index.html') {
  for (const link of document.querySelectorAll('a[data-site-link]')) {
    link.href = '/solarex' + link.pathname + link.hash;
  }
}
