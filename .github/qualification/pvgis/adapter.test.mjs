import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createPvgisAdapter, PvgisError } from './adapter.mjs';

// Fail loudly if a test or adapter attempts to use the real runtime transport.
let realFetchAttempts = 0;
globalThis.fetch = async () => { realFetchAttempts++; throw Error('real network disabled'); };
const base = Object.freeze({ latitude: 59.91, longitude: 10.75, peakKw: 90, tilt: 35, azimuth: 0, lossPct: 14 });
const data = Object.freeze({ outputs: { totals: { fixed: { E_y: 90000, 'H(i)_y': 1200 } } } });
const respond = (body = data, options = {}) => new Response(JSON.stringify(body), { headers: { 'content-type': 'application/json' }, ...options });
const expected = code => error => error instanceof PvgisError && error.code === code;
const allowed = async () => true;
function harness({ admit = allowed, fetchUpstream = async () => respond(), timeoutMs = 6500 } = {}) {
  const calls = [];
  const reservations = [];
  const run = createPvgisAdapter({
    admit: async context => { reservations.push(context); return admit(context); },
    fetchUpstream: async (url, options) => { calls.push({ url, options }); return fetchUpstream(url, options); },
    timeoutMs,
  });
  return { run, calls, reservations };
}

test('success: exact fixed endpoint, units, attribution, no identity or raw provider response', async () => {
  const h = harness();
  const out = await h.run(base);
  assert.equal(h.calls.length, 1);
  const { url, options } = h.calls[0];
  const u = new URL(url);
  assert.equal(u.protocol, 'https:');
  assert.equal(u.hostname, 're.jrc.ec.europa.eu');
  assert.equal(u.port, '');
  assert.equal(u.pathname, '/api/v5_3/PVcalc');
  assert.equal(u.username, '');
  assert.equal(u.password, '');
  assert.deepEqual(Object.fromEntries(u.searchParams), {
    lat: '59.91', lon: '10.75', peakpower: '90', loss: '14', angle: '35', aspect: '0',
    fixed: '1', outputformat: 'json', browser: '0',
  });
  assert.equal(options.method, 'GET');
  assert.equal(options.redirect, 'manual');
  assert.equal(options.credentials, 'omit');
  assert.deepEqual(options.headers, { Accept: 'application/json' });
  assert.ok(options.signal instanceof AbortSignal);
  assert.equal(h.reservations.length, 1);
  assert.deepEqual(Object.keys(h.reservations[0]).sort(), ['provider', 'signal']);
  assert.equal(h.reservations[0].provider, 'JRC_PVGIS_5_3');
  assert.equal(h.reservations[0].signal, options.signal);
  assert.equal(out.baselineKwh, 90000);
  assert.equal(out.solarKwhM2, 1200);
  assert.equal(out.sunshineHours, null);
  assert.match(out.attribution.text, /PVGIS.*Joint Research Centre/);
  assert.equal(new URL(out.attribution.url).hostname, 'joint-research-centre.ec.europa.eu');
  assert.ok(Object.isFrozen(out));
  assert.ok(Object.isFrozen(out.attribution));
  assert.ok(!Object.hasOwn(out, 'outputs'));
  assert.ok(!Object.hasOwn(out, 'latitude'));
});

test('safe input ranges accepted for fixed-mount calculation; provider coverage not inferred', async () => {
  const h = harness({ fetchUpstream: async () => respond({ outputs: { totals: { fixed: { E_y: 1, 'H(i)_y': 1 } } } }) });
  for (const payload of [
    { latitude: -90, longitude: -180, peakKw: 0.001, tilt: 0, azimuth: -180, lossPct: 0 },
    { latitude: 90, longitude: 180, peakKw: 100000, tilt: 90, azimuth: 180, lossPct: 60 },
  ]) await h.run(payload);
  assert.equal(h.calls.length, 2);
});
const malformed = [
  ['null', null], ['array', []], ['missing field', { ...base, lossPct: undefined }],
  ['extra user URL', { ...base, url: 'https://evil.invalid' }],
  ['extra host', { ...base, hostname: 'evil.invalid' }],
  ['headers injection', { ...base, headers: { Authorization: 'secret' } }],
  ['private label', { ...base, address: 'personal location' }],
  ['string latitude', { ...base, latitude: '59.91' }],
  ['query injection', { ...base, latitude: '59.91&url=https://evil.invalid' }],
  ['credential injection', { ...base, longitude: 'https://u:p@evil.invalid' }],
  ['NaN', { ...base, peakKw: NaN }],
  ['infinity', { ...base, peakKw: Infinity }],
  ['latitude range', { ...base, latitude: 90.01 }],
  ['longitude range', { ...base, longitude: -180.01 }],
  ['precise GPS latitude', { ...base, latitude: 59.9123 }],
  ['precise GPS longitude', { ...base, longitude: 10.751 }],
  ['zero capacity', { ...base, peakKw: 0 }],
  ['subminimum capacity', { ...base, peakKw: 0.0009 }],
  ['capacity range', { ...base, peakKw: 100001 }],
  ['tilt range', { ...base, tilt: 90.1 }],
  ['azimuth range', { ...base, azimuth: -180.1 }],
  ['negative loss', { ...base, lossPct: -1 }],
  ['loss range', { ...base, lossPct: 60.1 }],
  ['non-plain object', Object.assign(Object.create({ user: 'private' }), base)],
  ['symbol field', { ...base, [Symbol('secret')]: true }],
];
for (const [label, payload] of malformed) {
  test('reject ' + label + ' before any admission/transport', async () => {
    const h = harness();
    await assert.rejects(h.run(payload), expected('INVALID_INPUT'));
    assert.equal(h.calls.length, 0);
    assert.equal(h.reservations.length, 0);
  });
}
test('getter never evaluated', async () => {
  const h = harness();
  let read = false;
  const input = { ...base };
  Object.defineProperty(input, 'latitude', { enumerable:true, get() { read = true; return 59.91; } });
  await assert.rejects(h.run(input), expected('INVALID_INPUT'));
  assert.equal(read, false);
  assert.equal(h.calls.length, 0);
});
test('no default transport/admission or caller-chosen deadline', () => {
  assert.throws(() => createPvgisAdapter(), expected('ADMISSION_REQUIRED'));
  assert.throws(() => createPvgisAdapter({ fetchUpstream: async () => respond() }), expected('ADMISSION_REQUIRED'));
  assert.throws(() => createPvgisAdapter({ admit: allowed }), expected('ADMISSION_REQUIRED'));
  assert.throws(() => createPvgisAdapter({ admit: allowed, fetchUpstream: async () => respond(), timeoutMs: 10001 }), expected('INVALID_INPUT'));
});
for (const [label, admit] of [
  ['denied', async () => false],
  ['non-boolean grant rejected', async () => 'true'],
  ['limiter fault', async () => { throw Error('sensitive internal reason'); }],
]) {
  test('admission ' + label + ' fails closed', async () => {
    const h = harness({ admit });
    await assert.rejects(h.run(base), err => expected('ADMISSION_REQUIRED')(err) && !err.message.includes('sensitive'));
    assert.equal(h.calls.length, 0);
    assert.equal(h.reservations.length, 1);
  });
}
test('shared admission fixture accepts only one concurrent invocation', async () => {
  let available = true;
  let finish;
  const h = harness({
    admit: async () => { if (!available) return false; available=false; return true; },
    fetchUpstream: async () => new Promise(resolve => { finish=resolve; }),
  });
  const first = h.run(base);
  await assert.rejects(h.run(base), expected('ADMISSION_REQUIRED'));
  assert.equal(h.reservations.length, 2);
  assert.equal(h.calls.length, 1);
  finish(respond());
  assert.equal((await first).baselineKwh, 90000);
});
test('upstream metadata cannot leak through normalized result', async () => {
  const h = harness({ fetchUpstream: async () => respond({
    ...data, inputs:{ location:{ address:'PRIVATE LOCATION' } }, metadata:{ token:'PRIVATE TOKEN' },
  }) });
  const out=await h.run(base);
  assert.ok(!JSON.stringify(out).includes('PRIVATE'));
});
test('redirected 200 is rejected even if transport claims a successful final response', async () => {
  const response=respond();
  Object.defineProperty(response, 'redirected', { value:true });
  const h=harness({ fetchUpstream:async () => response });
  await assert.rejects(h.run(base), expected('PROVIDER_HTTP'));
  assert.equal(h.calls.length, 1);
  assert.equal(response.bodyUsed, true);
});
test('deadline covers admission; delayed grant cannot issue a request', async () => {
  let release;
  const h = harness({ timeoutMs: 20, admit: () => new Promise(resolve => { release = resolve; }) });
  await assert.rejects(h.run(base), expected('TIMEOUT'));
  assert.equal(h.reservations[0].signal.aborted, true);
  release(true);
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.equal(h.calls.length, 0);
});
for (const status of [301, 302, 307, 308, 400, 404, 502, 429, 503, 529]) {
  test('HTTP ' + status + ' fails closed; no retry or redirect', async () => {
    const h = harness({ fetchUpstream: async () => new Response('sensitive upstream payload', {
      status, headers: { Location: 'https://evil.invalid' },
    }) });
    await assert.rejects(h.run(base), err => expected([429,503,529].includes(status) ? 'PROVIDER_BUSY' : 'PROVIDER_HTTP')(err) && !err.message.includes('sensitive'));
    assert.equal(h.calls.length, 1);
    assert.equal(h.calls[0].options.redirect, 'manual');
  });
}
test('transport failure is sanitized; no retry', async () => {
  const h = harness({ fetchUpstream: async () => { throw Error('https://example.invalid/query?private=secret'); } });
  await assert.rejects(h.run(base), err => expected('TRANSPORT')(err) && !err.message.includes('secret'));
  assert.equal(h.calls.length, 1);
});
test('fetch deadline aborts even if transport ignores abort', async () => {
  let finish;
  const h = harness({ timeoutMs: 20, fetchUpstream: () => new Promise(resolve => { finish=resolve; }) });
  await assert.rejects(h.run(base), expected('TIMEOUT'));
  assert.equal(h.calls[0].options.signal.aborted, true);
  const late = respond();
  finish(late);
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.equal(late.bodyUsed, true);
  assert.equal(h.calls.length, 1);
});
const invalidResponses = [
  ['not a Response', () => ({ ok:true, json:async () => data })],
  ['empty', () => new Response(null, { headers:{'content-type':'application/json'} })],
  ['non-JSON type', () => new Response('<html>down</html>', { headers:{'content-type':'text/html'} })],
  ['invalid JSON', () => new Response('{', {headers:{'content-type':'application/json'}})],
  ['invalid UTF-8', () => new Response(new Uint8Array([0xff]), {headers:{'content-type':'application/json'}})],
  ['declared too large', () => respond(data,{headers:{'content-type':'application/json','content-length':'131073'}})],
  ['invalid content length', () => respond(data,{headers:{'content-type':'application/json','content-length':'abc'}})],
  ['stream too large', () => new Response(' '.repeat(131073), {headers:{'content-type':'application/json'}})],
  ['missing totals', () => respond({outputs:{}})],
  ['numeric string', () => respond({outputs:{totals:{fixed:{E_y:'90000','H(i)_y':1200}}}})],
  ['zero annual output', () => respond({outputs:{totals:{fixed:{E_y:0,'H(i)_y':1200}}}})],
  ['annual output above sanity bound', () => respond({outputs:{totals:{fixed:{E_y:790561,'H(i)_y':1200}}}})],
  ['missing irradiation', () => respond({outputs:{totals:{fixed:{E_y:90000}}}})],
  ['negative irradiation', () => respond({outputs:{totals:{fixed:{E_y:90000,'H(i)_y':-1}}}})],
  ['irradiation above sanity bound', () => respond({outputs:{totals:{fixed:{E_y:90000,'H(i)_y':10001}}}})],
];
for (const [label, fetchUpstream] of invalidResponses) {
  test('reject response: ' + label, async () => {
    const h = harness({ fetchUpstream });
    await assert.rejects(h.run(base), expected('PROVIDER_INVALID'));
    assert.equal(h.calls.length, 1);
  });
}
test('response stream deadline cancels a stalled body', async () => {
  let canceled = false;
  const h = harness({ timeoutMs:20, fetchUpstream: async () => new Response(new ReadableStream({
    start(controller) { controller.enqueue(new TextEncoder().encode('{')); },
    cancel() { canceled=true; },
  }),{headers:{'content-type':'application/json'}}) });
  await assert.rejects(h.run(base), expected('TIMEOUT'));
  assert.equal(h.calls[0].options.signal.aborted, true);
  assert.equal(canceled, true);
});
test('real-network guard remains unused; source evidence hashes', () => {
  assert.equal(realFetchAttempts, 0);
  for(const file of ['adapter.mjs','adapter.test.mjs']){
    const hash=createHash('sha256').update(readFileSync(new URL(file,import.meta.url))).digest('hex');
    console.log(file+' SHA256 '+hash);
  }
});
