// QUALIFICATION ONLY. No HTTP handler, default transport, configuration, or deployment.
const ENDPOINT = 'https://re.jrc.ec.europa.eu/api/v5_3/PVcalc';
const PROVIDER = 'JRC_PVGIS_5_3';
const MAX_RESPONSE_BYTES = 128 * 1024;
const ATTRIBUTION_URL = 'https://joint-research-centre.ec.europa.eu/photovoltaic-geographical-information-system-pvgis_en';
const FIELDS = Object.freeze({
  latitude: [-90, 90],
  longitude: [-180, 180],
  peakKw: [0.001, 100000],
  tilt: [0, 90],
  azimuth: [-180, 180],
  lossPct: [0, 60],
});
const MESSAGES = Object.freeze({
  INVALID_INPUT: 'Invalid fixed-system solar-resource inputs.',
  ADMISSION_REQUIRED: 'Solar-resource request not admitted.',
  PROVIDER_BUSY: 'Solar-resource provider is temporarily unavailable.',
  PROVIDER_HTTP: 'Solar-resource provider rejected the request.',
  PROVIDER_INVALID: 'Solar-resource provider response failed validation.',
  TRANSPORT: 'Solar-resource provider could not be reached.',
  TIMEOUT: 'Solar-resource request timed out.',
});

export class PvgisError extends Error {
  constructor(code) {
    super(MESSAGES[code]);
    this.name = 'PvgisError';
    this.code = code;
  }
}

function fail(code) { throw new PvgisError(code); }

function validateInput(input) {
  try {
    if (!input || typeof input !== 'object' || Array.isArray(input)) fail('INVALID_INPUT');
    const proto = Object.getPrototypeOf(input);
    if (proto !== Object.prototype && proto !== null) fail('INVALID_INPUT');
    const keys = Reflect.ownKeys(input);
    const names = Object.keys(FIELDS);
    if (keys.length !== names.length || keys.some(key => !names.includes(key))) fail('INVALID_INPUT');
    const values = {};
    for (const name of names) {
      const d = Object.getOwnPropertyDescriptor(input, name);
      if (!d || !Object.hasOwn(d, 'value') || !d.enumerable) fail('INVALID_INPUT');
      const value = d.value;
      const [min, max] = FIELDS[name];
      if (typeof value !== 'number' || !Number.isFinite(value) || value < min || value > max) fail('INVALID_INPUT');
      // Deliberately require a coarse public/project grid point, not precise GPS or a silently rounded address.
      if ((name === 'latitude' || name === 'longitude') && Number(value.toFixed(2)) !== value) fail('INVALID_INPUT');
      values[name] = value;
    }
    return Object.freeze(values);
  } catch {
    fail('INVALID_INPUT');
  }
}

function buildUrl(v) {
  const url = new URL(ENDPOINT);
  const params = {
    lat: v.latitude, lon: v.longitude, peakpower: v.peakKw,
    loss: v.lossPct, angle: v.tilt, aspect: v.azimuth,
    fixed: 1, outputformat: 'json', browser: 0,
  };
  for (const [name, value] of Object.entries(params)) url.searchParams.set(name, String(value));
  return url.href;
}

function ensureActive(signal) {
  if (signal.aborted) fail('TIMEOUT');
}

function discardBody(response) {
  // Never read, relay or log an upstream error or redirect body.
  if (response instanceof Response && response.body && !response.body.locked) {
    void response.body.cancel().catch(() => {});
  }
}

async function readBoundedJson(response, signal) {
  const mediaType = response.headers.get('content-type')?.split(';', 1)[0].trim().toLowerCase();
  const length = response.headers.get('content-length');
  if (mediaType !== 'application/json' || !response.body ||
      (length !== null && (!/^\d+$/.test(length) || !Number.isSafeInteger(Number(length)) || Number(length) > MAX_RESPONSE_BYTES))) {
    discardBody(response);
    fail('PROVIDER_INVALID');
  }
  const reader = response.body.getReader();
  const abort = () => { void reader.cancel().catch(() => {}); };
  signal.addEventListener('abort', abort, { once: true });
  let finished = false;
  try {
    const bytes = new Uint8Array(MAX_RESPONSE_BYTES);
    let total = 0;
    for (;;) {
      ensureActive(signal);
      const { done, value } = await reader.read();
      ensureActive(signal);
      if (done) { finished = true; break; }
      if (!(value instanceof Uint8Array) || value.byteLength > MAX_RESPONSE_BYTES - total) fail('PROVIDER_INVALID');
      bytes.set(value, total);
      total += value.byteLength;
    }
    // Content length is an early resource hint only: transport may decode compression.
    return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes.subarray(0, total)));
  } catch (error) {
    if (signal.aborted) fail('TIMEOUT');
    if (error instanceof PvgisError) throw error;
    fail('PROVIDER_INVALID');
  } finally {
    signal.removeEventListener('abort', abort);
    if (!finished) abort();
    reader.releaseLock();
  }
}

function normalize(data, input) {
  const output = data?.outputs?.totals?.fixed;
  const annual = output?.E_y;
  const irradiation = output?.['H(i)_y'];
  // Strict numeric types and conservative sanity ceilings, not a project performance guarantee.
  if (typeof annual !== 'number' || !Number.isFinite(annual) || annual <= 0 || annual > input.peakKw * 8784 ||
      typeof irradiation !== 'number' || !Number.isFinite(irradiation) || irradiation <= 0 || irradiation > 10000) {
    fail('PROVIDER_INVALID');
  }
  return Object.freeze({
    source: 'PVGIS annual PV output',
    baselineKwh: annual,
    solarKwhM2: irradiation,
    sunshineHours: null,
    year: 'PVGIS climate series',
    attribution: Object.freeze({
      text: 'Data and calculations based on PVGIS – © European Union, Joint Research Centre',
      url: ATTRIBUTION_URL,
    }),
  });
}

/**
 * Internal fixed-system calculation service. Trusted host must supply a transport and
 * a global admission gate. Missing/refused/failing admission cannot call the provider.
 * Never expose this as an unauthenticated relay. No caller-supplied URL, headers or options.
 */
export function createPvgisAdapter({ fetchUpstream, admit, timeoutMs = 6500 } = {}) {
  if (typeof fetchUpstream !== 'function' || typeof admit !== 'function') fail('ADMISSION_REQUIRED');
  if (!Number.isInteger(timeoutMs) || timeoutMs < 1 || timeoutMs > 10000) fail('INVALID_INPUT');

  return async function fetchAnnualProduction(payload) {
    const input = validateInput(payload);
    const controller = new AbortController();
    const signal = controller.signal;
    let timer;
    const deadline = new Promise((_, reject) => {
      timer = setTimeout(() => {
        reject(new PvgisError('TIMEOUT'));
        controller.abort();
      }, timeoutMs);
    });
    const work = (async () => {
      let admitted;
      try {
        // This admission request carries no location, panel inputs, identity or request metadata.
        admitted = await admit({ provider: PROVIDER, signal });
      } catch {
        ensureActive(signal);
        fail('ADMISSION_REQUIRED');
      }
      ensureActive(signal);
      if (admitted !== true) fail('ADMISSION_REQUIRED');

      let response;
      try {
        response = await fetchUpstream(buildUrl(input), {
          method: 'GET',
          headers: { Accept: 'application/json' },
          redirect: 'manual',
          credentials: 'omit',
          signal,
        });
      } catch {
        ensureActive(signal);
        fail('TRANSPORT');
      }
      if (signal.aborted) { discardBody(response); fail('TIMEOUT'); }
      if (!(response instanceof Response)) fail('PROVIDER_INVALID');
      if (response.redirected || response.status !== 200) {
        discardBody(response);
        if ([429, 503, 529].includes(response.status)) fail('PROVIDER_BUSY');
        fail('PROVIDER_HTTP');
      }
      const result = await readBoundedJson(response, signal);
      ensureActive(signal);
      return normalize(result, input);
    })();
    try {
      return await Promise.race([work, deadline]);
    } finally {
      clearTimeout(timer);
    }
  };
}
