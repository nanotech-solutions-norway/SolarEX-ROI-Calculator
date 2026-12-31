const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');
const {chromium} = require('playwright');
const root=process.env.SOLAREX_REPO_ROOT||path.resolve(__dirname,'..');
const html=fs.readFileSync(path.join(root,'index.html'),'utf8');
const app=fs.readFileSync(path.join(root,'assets/app.js'),'utf8');
const css=fs.readFileSync(path.join(root,'assets/styles.css'),'utf8');
assert.doesNotMatch(app,/\bfetch\s*\(|geolocation|XMLHttpRequest|sendBeacon|WebSocket|localStorage|sessionStorage|indexedDB|dataMode|locationQuery|locateBtn/i);
assert.doesNotMatch(html,/id="(?:dataMode|locationQuery|locateBtn)"|docs\.google\.com\/forms/i);
const base='https://manual-preview.invalid/SolarEX-ROI-Calculator/';
const combined='https://manual-preview.invalid/roi-calculator/';
const scriptPath=html.match(/<script src="([^"]+)"/)[1];
const cssPath=html.match(/<link rel="stylesheet" href="([^"]+)"/)[1];
const metrics=['baselineOut','addedOut','annualValueOut','paybackOut','netValueOut'];
const values=p=>Promise.all(metrics.map(id=>p.locator('#'+id).textContent()));
const calc=async p=>{await p.getByRole('button',{name:'Calculate ROI'}).click();await p.waitForFunction(()=>document.querySelector('#dataStatus').textContent==='Complete')};
(async()=>{
 const browser=await chromium.launch({headless:true,args:['--disable-background-networking'],...(process.env.SOLAREX_CHROMIUM_EXECUTABLE?{executablePath:process.env.SOLAREX_CHROMIUM_EXECUTABLE}:{})});
 const results=[];
 for(const width of [320,390,768,1440]){
  const ctx=await browser.newContext({viewport:{width,height:900},serviceWorkers:'block',permissions:[]});
  const attempted=[], seen=[], errors=[];
  await ctx.addInitScript(()=>{
   window.geoCalls=0;Object.defineProperty(navigator,'geolocation',{configurable:true,value:{getCurrentPosition(){window.geoCalls++;throw Error('GPS is unavailable')}}});
  });
  await ctx.route('**/*',async route=>{
   const url = route.request().url();
   const mount = url.startsWith(combined) ? combined : base;
   const body = url === mount ? [html, 'text/html'] :
     url === mount + scriptPath ? [app, 'application/javascript'] :
     url === mount + cssPath ? [css, 'text/css'] : null;
   if(body){seen.push(url);await route.fulfill({status:200,contentType:body[1],body:body[0]});return;}
   attempted.push(url);await route.abort();
  });
  const p=await ctx.newPage();p.on('pageerror',e=>errors.push(e.message));await p.goto(base);
  const destinations = ['technology', 'quartz', 'titan', 'contact'];
  const siteLinks = p.locator('footer a[data-site-link]');
  const paths = () => siteLinks.evaluateAll(links => links.map(link => link.href));
  const origin = new URL(base).origin;
  const privacy = p.getByRole('link', {name: 'Preview privacy notice'});
  assert.equal(await privacy.getAttribute('href'), '/solarex/contact/#privacy');
  assert.doesNotMatch(await p.locator('#pathways').innerText(), /oleophobic|superhydrophilic/i);
  assert.deepEqual(await paths(), destinations.map(name => origin + '/solarex/' + name + '/'));
  assert.equal(await p.getByRole('link', {name: /SolarEX PV Glass Coatings/i}).count(), 1);
  assert.equal(await p.locator('#dataMode,#locationQuery,#locateBtn').count(),0);
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth===document.documentElement.clientWidth),true);
  await p.locator('#manualSunHours').fill('1000');await calc(p);assert.deepEqual(await values(p),['90,000','9,000','€2,601','342','€10,565']);
  assert.match(await p.locator('#recommendation').textContent(),/No external environmental data was retrieved/);
  await p.locator('details.advanced > summary').click();
  await p.locator('#coatingCost').fill('');
  await p.getByRole('button',{name:'Calculate ROI'}).click();
  assert.equal(await p.locator('#dataStatus').textContent(),'Input required');
  assert.deepEqual(await values(p),Array(5).fill('—'));
  assert.match(await p.locator('#recommendation').textContent(),/explicit non-negative scenario coating cost/);
  await p.locator('#coatingCost').fill('0');await calc(p);
  assert.deepEqual(await values(p),['90,000','9,000','€2,601','0','€13,005']);
  await p.locator('#coatingCost').fill('2.44');
  for(const [id,overflow,normal] of [['energyPrice','1e308','0.289'],['coatingCost','1e308','2.44'],['serviceLife','1e308','5']]){
    await p.locator('#'+id).fill(overflow);
    await p.locator('#roiForm').dispatchEvent('submit');
    assert.equal(await p.locator('#dataStatus').textContent(),'Input required');
    assert.deepEqual(await values(p),Array(5).fill('—'));
    assert.match(await p.locator('#recommendation').textContent(),/supported numeric range/);
    await p.locator('#'+id).fill(normal);
  }
  await calc(p);assert.deepEqual(await values(p),['90,000','9,000','€2,601','342','€10,565']);
  await p.locator('details.advanced > summary').click();
  await p.getByRole('button',{name:'Middle East Quartz reference'}).click();await p.locator('#manualSunHours').fill('1000');await calc(p);assert.match(await p.locator('#recommendation').textContent(),/high-dust/);
  await p.locator('#manualRegion').selectOption('International');await p.locator('#manualSunHours').fill('1000');await calc(p);assert.match(await p.locator('#recommendation').textContent(),/water-assisted easy-clean review/);assert.doesNotMatch(await p.locator('#recommendation').textContent(),/oleophobic/i);
  await p.getByRole('button',{name:'Titan custom scenario'}).click();assert.equal(await p.locator('#gainPct').inputValue(),'');assert.equal(await p.locator('#serviceLife').inputValue(),'');
  await p.getByRole('button',{name:'Calculate ROI'}).click();assert.deepEqual(await values(p),Array(5).fill('—'));
  await p.locator('#gainPct').fill('0');await p.locator('#serviceLife').fill('3');await calc(p);assert.deepEqual(await values(p),['90,000','0','€0','—','-€2,440']);
  await p.locator('#energyPrice').fill('0.289');await p.locator('#gainPct').fill('2.5');await calc(p);assert.deepEqual(await values(p),['90,000','2,250','€650','1,370','-€489']);
  assert.match(await p.locator('#recommendation').textContent(),/your entered 2.50% illustrative/);
  // A forged legacy UI is not consumed; absence of old provider functions is confirmed.
  await p.evaluate(()=>{for(const [id,val] of [['dataMode','live'],['locationQuery','Private synthetic address'],['locateBtn','Use GPS']]){let i=document.createElement('input');i.id=id;i.value=val;document.querySelector('#roiForm').append(i)}});
  await calc(p);assert.deepEqual(await values(p),['90,000','2,250','€650','1,370','-€489']);
  assert.equal(await p.evaluate(()=>typeof locateWithGps==='undefined'&&typeof geocodeLocation==='undefined'&&typeof getAnnualProduction==='undefined'),true);
  assert.equal(await p.evaluate(()=>window.geoCalls),0);
  // Exercise the error fallback via a forged invalid submit; only the unsent email link appears.
  await p.locator('#serviceLife').fill('0');await p.locator('#roiForm').dispatchEvent('submit');assert.equal(await p.locator('#recommendation a').getAttribute('href'),'mailto:info@solarex.no');
  assert.equal(await p.evaluate(()=>localStorage.length+sessionStorage.length),0);assert.equal((await ctx.cookies()).length,0);
  assert.equal(await p.evaluate(async()=>await fetch('https://privacy-test.invalid/blocked').then(()=>false,()=>true)),true);
  assert.equal(attempted.length,0,JSON.stringify(attempted));assert.deepEqual(errors,[]);assert.equal(seen.length,3);
  await p.goto(combined);
  assert.equal(await privacy.getAttribute('href'), '/contact/#privacy');
  assert.deepEqual(await paths(), destinations.map(name => origin + '/' + name + '/'));
  assert.deepEqual(attempted, []);
  assert.deepEqual(errors, []);
  results.push({width,manual:true,titan:true,presets:true,forgedLegacy:true,errorMailto:true,coatingCostGuard:true,numericOverflowGuard:true,geoCalls:0,storage:0,externalRequests:0,cspBlocked:true});
  await ctx.close();
 }
 await browser.close();console.log(JSON.stringify(results,null,2));
})().catch(e=>{console.error(e);process.exitCode=1;setTimeout(()=>process.exit(1),500)});
