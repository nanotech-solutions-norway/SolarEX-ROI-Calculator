
const assert=require('node:assert/strict'), crypto=require('node:crypto'), {chromium}=require('playwright');
const fs=require('node:fs'), path=require('node:path');
const repo=process.env.SOLAREX_REPO_ROOT || path.resolve(__dirname,'..');
const input={html:fs.readFileSync(path.join(repo,'index.html'),'utf8'),app:fs.readFileSync(path.join(repo,'assets/app.js'),'utf8'),css:fs.readFileSync(path.join(repo,'assets/styles.css'),'utf8')};
const hash=x=>crypto.createHash('sha256').update(x).digest('hex');
const staticHtml=input.html.replace(/<link rel="stylesheet" href="assets\/styles.css[^"]*">/,'<style>'+input.css+'</style>').replace(/<script src="assets\/app.js[^"]*"><\/script>/,'<script>'+input.app.replace(/<\/script/gi,'<\\/script')+'</script>');
const base='https://synthetic.invalid/solarex';
const metricIds=['baselineOut','addedOut','annualValueOut','paybackOut','netValueOut'];
const expected=['90,000','9,000','€2,601','342','€10,565'];
// Intercept only the exact intended HTTPS provider endpoints; never trust URL substrings.
function providerFixture(rawUrl) {
 let url;
 try { url=new URL(rawUrl); } catch { return null; }
 if(url.protocol!=='https:' || url.port!=='' || url.username!=='' || url.password!=='' || url.hash!=='')return null;
 if(url.hostname==='geocoding-api.open-meteo.com' && url.pathname==='/v1/search')return 'geocode';
 if(url.hostname==='geocoding-api.open-meteo.com' && url.pathname==='/v1/reverse')return 'reverse';
 if(url.hostname==='re.jrc.ec.europa.eu'){
   if(url.pathname==='/api/v5_3/PVcalc')return 'pvgis53';
   if(url.pathname==='/api/v5_2/PVcalc')return 'pvgis52';
 }
 return null;
}
const acceptedProviderUrls=[
 ['https://geocoding-api.open-meteo.com/v1/search?name=Synthetic+Oslo','geocode'],
 ['https://re.jrc.ec.europa.eu/api/v5_3/PVcalc?lat=59.91','pvgis53'],
 ['https://re.jrc.ec.europa.eu/api/v5_2/PVcalc?lat=59.91','pvgis52'],
];
const blockedProviderUrls=[
 'https://geocoding-api.open-meteo.com.evil.invalid/v1/search',
 'https://evil.invalid/?host=geocoding-api.open-meteo.com',
 'https://re.jrc.ec.europa.eu/api/v5_3/PVcalc-extra',
 'https://evil.invalid/api/v5_3/PVcalc',
 'https://geocoding-api.open-meteo.com/not-search?path=/v1/search',
 'https://re.jrc.ec.europa.eu/not-PVcalc?path=/api/v5_3/PVcalc',
 'https://evil-geocoding-api.open-meteo.com/v1/search',
 'https://geocoding-api.open-meteo.com@evil.invalid/v1/search',
 'https://username:password@geocoding-api.open-meteo.com/v1/search',
 'https://username@re.jrc.ec.europa.eu/api/v5_3/PVcalc',
 'http://geocoding-api.open-meteo.com/v1/search',
 'https://geocoding-api.open-meteo.com:444/v1/search',
 'https://geocoding-api.open-meteo.com/v1/search/extra',
 'https://re.jrc.ec.europa.eu.evil.invalid/api/v5_2/PVcalc',
 'https://re.jrc.ec.europa.eu/api/v5_3/PVcalc#unexpected',
 'not a URL',
];
(async()=>{
const chromiumModule=process.env.SOLAREX_CHROMIUM_MODULE;
const c=chromiumModule ? (await import(chromiumModule)).default : null;
const browser=await chromium.launch({...(c ? {executablePath:await c.executablePath(),args:[...c.args,'--disable-background-networking']} : {args:['--disable-background-networking']}),headless:true});
let checks=[];
for(const [url,fixture] of acceptedProviderUrls)assert.equal(providerFixture(url),fixture,url);
for(const url of blockedProviderUrls)assert.equal(providerFixture(url),null,url);
checks.push('provider route classification: '+acceptedProviderUrls.length+' exact endpoints, '+blockedProviderUrls.length+' blocked lookalikes');
async function withPage(width, fn) {
 const ctx=await browser.newContext({viewport:{width,height:900},serviceWorkers:'block',geolocation:{latitude:59.91,longitude:10.75},permissions:['geolocation']});
 const requests=[], rejected=[], errors=[];let mode='manual', releasePvgis, pvgisHeld=false, releaseGeo, geoHeld=false;
 await ctx.route('**/*',async route=>{
 const u=route.request().url();
 const isGet=route.request().method()==='GET';
 if(isGet && u===base){await route.fulfill({status:200,contentType:'text/html',body:staticHtml});return;}
 requests.push(u);
 const fixture=isGet ? providerFixture(u) : null;
 if(mode==='holdGeo' && fixture==='geocode') {geoHeld=true; await new Promise(r=>releaseGeo=r);}
 if((fixture==='geocode' || fixture==='reverse') && ['live','holdPvgis','holdGeo'].includes(mode)) {await route.fulfill({json:{results:[{name:'Synthetic Oslo',country:'Norway',country_code:'NO',latitude:59.91,longitude:10.75,timezone:'Europe/Oslo'}]}});return;}
 if(mode==='holdPvgis' && fixture==='pvgis53'){pvgisHeld=true;await new Promise(r=>releasePvgis=r);await route.fulfill({status:503,body:'Synthetic unavailable'});return;}
 if(mode==='live' && (fixture==='pvgis53' || fixture==='pvgis52')){await route.fulfill({json:{outputs:{totals:{fixed:{E_y:90000,"H(i)_y":1000}}}}});return;}
 rejected.push(u); await route.abort();
 });
 const page=await ctx.newPage();page.on('pageerror',e=>errors.push(e.message));await page.goto(base);
 const support={page,requests,rejected,errors,setMode:x=>mode=x,heldPvgis:()=>pvgisHeld,releasePvgis:()=>releasePvgis?.(),heldGeo:()=>geoHeld,releaseGeo:()=>releaseGeo?.()};
 try {await fn(support); assert.equal(errors.length,0,JSON.stringify(errors));}
 finally{releasePvgis?.();releaseGeo?.(); await ctx.close();}
}
const values=async p=>Promise.all(metricIds.map(id=>p.locator('#'+id).textContent()));
const calculate=async p=>{await p.getByRole('button',{name:'Calculate ROI'}).click(); await p.waitForFunction(()=>document.querySelector('#dataStatus').textContent==='Complete');}
for(const width of [320,390,768,1440])await withPage(width,async({page:p,requests})=>{
 assert.equal(await p.locator('#dataMode').inputValue(),'manual');
 assert.equal(await p.locator('#locationQuery').inputValue(),'');
 assert.equal(await p.locator('#locateBtn').isDisabled(),true);
 await p.locator('#manualSunHours').fill('1000');await calculate(p);
 assert.deepEqual(await values(p),expected);
 assert.equal(await p.locator('#sourceBadge').textContent(),'Manual equivalent full-sun hours');
 assert.match(await p.locator('#recommendation').textContent(),/No external environmental data was retrieved/);
 assert.equal(requests.length,0);
 const size=await p.evaluate(()=>({width:document.documentElement.clientWidth,scroll:document.documentElement.scrollWidth}));
 assert.equal(size.scroll,size.width,JSON.stringify(size));
 checks.push('manual-'+width+' 0-network '+JSON.stringify(size)+' '+JSON.stringify(await values(p)));
 await p.locator('#manualSunHours').fill('0');
 assert.deepEqual(await values(p),Array(5).fill('—')); assert.equal(await p.locator('#manualSunHours').evaluate(e=>e.validity.valid),false);
 await p.locator('#manualSunHours').fill('8785');assert.equal(await p.locator('#manualSunHours').evaluate(e=>e.validity.valid),false);
 assert.equal(requests.length,0);checks.push('manual validation '+width);
});
await withPage(390,async({page:p,requests})=>{
 await p.getByRole('button',{name:'Middle East Quartz reference'}).click();assert.equal(await p.locator('#manualRegion').inputValue(),'Middle East');await p.locator('#manualSunHours').fill('1000');await calculate(p);assert.match(await p.locator('#recommendation').textContent(),/high-dust/);assert.equal(requests.length,0);
 await p.getByRole('button',{name:'Titan custom scenario'}).click();assert.equal(await p.locator('#gainPct').inputValue(),'');assert.equal(await p.locator('#serviceLife').inputValue(),'');await p.locator('#gainPct').fill('2.5');await p.locator('#serviceLife').fill('3');await calculate(p);assert.match(await p.locator('#recommendation').textContent(),/your entered 2.50% illustrative/);assert.equal(requests.length,0);checks.push('manual reference presets no network');
});
for(const width of [390,1440])await withPage(width,async({page:p,requests})=>{
 await p.locator('#coating').selectOption('titan');
 assert.equal(await p.locator('#gainPct').inputValue(),'');assert.equal(await p.locator('#serviceLife').inputValue(),'');
 assert.equal(await p.locator('#gainPct').evaluate(e=>e.validity.valueMissing),true);
 assert.equal(await p.locator('#serviceLife').evaluate(e=>e.validity.valueMissing),true);
 await p.getByRole('button',{name:'Calculate ROI'}).click();assert.deepEqual(await values(p),Array(5).fill('—'));
 await p.locator('#manualSunHours').fill('1000');await p.locator('#gainPct').fill('0');await p.locator('#serviceLife').fill('3');await calculate(p);
 assert.deepEqual(await values(p),['90,000','0','€0','—','-€2,440']);
 await p.locator('#gainPct').fill('2.5');await calculate(p);assert.deepEqual(await values(p),['90,000','2,250','€650','1,370','-€489']);
 assert.match(await p.locator('#recommendation').textContent(),/your entered 2.50% illustrative/);
 await p.locator('#serviceLife').fill('0');assert.equal(await p.locator('#serviceLife').evaluate(e=>e.validity.valid),false);
 await p.locator('#coating').selectOption('quartz');assert.equal(await p.locator('#gainPct').inputValue(),'10');
 await p.locator('#coating').selectOption('titan');assert.equal(await p.locator('#gainPct').inputValue(),'');assert.equal(await p.locator('#serviceLife').inputValue(),'');
 assert.equal(requests.length,0);checks.push('Titan manual '+width+' blank/zero/custom arithmetic and pathway toggle, zero network');
});
await withPage(390,async({page:p,requests,setMode})=>{
 setMode('live');await p.locator('#dataMode').selectOption('live');await p.locator('#coating').selectOption('titan');await p.locator('#locationQuery').fill('Synthetic Oslo');
 await p.locator('#gainPct').fill('2.5');await p.locator('#serviceLife').fill('3');await calculate(p);
 assert.deepEqual(await values(p),['90,000','2,250','€650','1,370','-€489']);assert.equal(await p.locator('#gainPct').inputValue(),'2.5');assert.equal(await p.locator('#serviceLife').inputValue(),'3');assert.equal(requests.length,2);
 await p.locator('#gainPct').fill('4');await p.locator('#serviceLife').fill('2');await p.locator('#locateBtn').click();await p.waitForFunction(()=>document.querySelector('#dataStatus').textContent==='Location ready');
 assert.equal(await p.locator('#gainPct').inputValue(),'4');assert.equal(await p.locator('#serviceLife').inputValue(),'2');assert.equal(requests.length,3);
 await calculate(p);assert.equal(await p.locator('#addedOut').textContent(),'3,600');assert.match(await p.locator('#recommendation').textContent(),/your entered 4.00% illustrative/);assert.equal(requests.length,4);checks.push('Titan synthetic geocode and GPS preserve typed assumptions');
});
await withPage(1440,async({page:p,requests,setMode})=>{
 setMode('live');await p.locator('#dataMode').selectOption('live');assert.equal(await p.locator('#locateBtn').isDisabled(),false);await p.locator('#locationQuery').fill('Synthetic Oslo');await p.locator('#manualSunHours').fill('1000');await calculate(p);assert.deepEqual(await values(p),expected);assert.equal(await p.locator('#sourceBadge').textContent(),'PVGIS annual PV output');assert.equal(requests.length,2);
 await p.locator('#dataMode').selectOption('manual');assert.deepEqual(await values(p),Array(5).fill('—'));let before=requests.length;await calculate(p);assert.equal(requests.length,before);checks.push('explicit synthetic live preview and manual switch '+JSON.stringify(await values(p)));
});
await withPage(390,async({page:p,requests,setMode,heldPvgis,releasePvgis})=>{
 setMode('holdPvgis');await p.locator('#dataMode').selectOption('live');await p.locator('#locationQuery').fill('Synthetic Oslo');await p.getByRole('button',{name:'Calculate ROI'}).click();
 for(let i=0;i<100&&!heldPvgis();i++)await new Promise(r=>setTimeout(r,20));assert.equal(heldPvgis(),true);
 await p.locator('#dataMode').selectOption('manual');await p.locator('#manualSunHours').fill('1000');await calculate(p);let before=requests.length;releasePvgis();await new Promise(r=>setTimeout(r,300));
 assert.equal(requests.length,before);assert.deepEqual(await values(p),expected);checks.push('delayed PVGIS failure cannot call fallback after manual switch');
});
await withPage(390,async({page:p,requests,setMode,heldGeo,releaseGeo})=>{
 setMode('holdGeo');await p.locator('#dataMode').selectOption('live');await p.locator('#locationQuery').fill('Synthetic Oslo');await p.getByRole('button',{name:'Calculate ROI'}).click();
 for(let i=0;i<100&&!heldGeo();i++)await new Promise(r=>setTimeout(r,20));assert.equal(heldGeo(),true);
 await p.locator('#dataMode').selectOption('manual');await p.locator('#manualSunHours').fill('1000');await calculate(p);let before=requests.length;releaseGeo();await new Promise(r=>setTimeout(r,300));
 assert.equal(requests.length,before);assert.deepEqual(await values(p),expected);checks.push('delayed geocoding cannot call PVGIS after manual switch');
});
await withPage(390,async({page:p,requests,rejected,setMode})=>{
 setMode('live');
 // Browser-executed lookalikes (no userinfo/fragment cases, which are covered by parser tests).
 const probes=blockedProviderUrls.slice(0,6);
 const outcomes=await p.evaluate(async urls=>Promise.all(urls.map(url=>fetch(url).then(()=> 'fulfilled',()=> 'blocked'))),probes);
 assert.deepEqual(outcomes,Array(probes.length).fill('blocked'));
 assert.deepEqual([...requests].sort(),[...probes].sort());
 assert.deepEqual([...rejected].sort(),[...probes].sort());
 checks.push('browser route rejection: '+probes.length+' intercepted lookalike requests, none fulfilled');
});
console.log(JSON.stringify({version:browser.version(),checks,hashes:{app:hash(input.app),css:hash(input.css),html:hash(input.html),test:hash(fs.readFileSync(__filename))}},null,2));await browser.close();
})().catch(e=>{console.error(e);process.exitCode=1;setTimeout(()=>process.exit(1),500)});
