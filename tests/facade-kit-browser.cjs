// Optional headless smoke test; uses installed Playwright + Chromium, not Node CI.
// Start a static server, then: node tests/facade-kit-browser.cjs BASE_URL ARTIFACT_DIR
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {chromium}=require('playwright');
(async()=>{
  const base=process.argv[2]||'http://127.0.0.1:3000';
  const out=process.argv[3]||'/workspace/issue34';fs.mkdirSync(out,{recursive:true});
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',headless:true,
    args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  try {
    const page=await browser.newPage({viewport:{width:1440,height:1000}});
    const errors=[];page.on('pageerror',e=>errors.push(e.message));
    const address=base+'/play/montreal/facades/';
    await page.goto(base+'/');assert.equal(await page.locator('#pin').isVisible(),true);
    await page.goto(address);await page.waitForSelector('canvas[data-ready=true]');
    const canvas=page.locator('canvas');
    const initial=await canvas.screenshot();
    await page.locator('#distant').click();await page.waitForSelector('canvas[data-detail=far]');
    const distant=await canvas.screenshot({path:path.join(out,'distant-scene.png')});assert.notDeepEqual(initial,distant);
    await page.screenshot({path:path.join(out,'distant.png'),fullPage:true});
    assert.equal(await page.locator('#distant').getAttribute('aria-pressed'),'true');
    await page.locator('#street').click();await page.waitForSelector('canvas[data-detail=near]');
    await page.locator('#seed').fill('canal');await page.locator('#seed-form button').click();
    assert.notDeepEqual(initial,await canvas.screenshot());
    await page.locator('#seed').fill('saint-paul-34');await page.locator('#seed-form button').click();
    assert.deepEqual(initial,await canvas.screenshot(),'same seed restores the same rendered geometry');
    await page.locator('#ride').focus();await page.keyboard.press('ArrowRight');
    assert.notDeepEqual(initial,await canvas.screenshot(),'ride position moves camera');
    await page.locator('#ride').fill('-22');await page.locator('#ride').dispatchEvent('input');
    const evidence=[];
    for(const [name,width,height] of [['desktop',1440,1000],['phone-landscape',844,390],['phone-portrait',390,844]]) {
      await page.setViewportSize({width,height});
      await page.waitForFunction(()=>Math.abs(document.querySelector('canvas').clientWidth-document.querySelector('canvas').width/devicePixelRatio)<2);
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'no horizontal overflow');
      await page.screenshot({path:path.join(out,name+'.png'),fullPage:true});
      await canvas.screenshot({path:path.join(out,name+'-scene.png')});
      evidence.push({name,width,height,scene:await canvas.evaluate(c=>({...c.dataset}))});
      await page.locator('#distant').click();await page.waitForSelector('canvas[data-detail=far]');
      await page.locator('#street').click();await page.waitForSelector('canvas[data-detail=near]');
    }
    // Exercise Chromium's actual app window display mode, not a matchMedia stub.
    const app=await chromium.launchPersistentContext(fs.mkdtempSync(path.join(out,'app-profile-')),
      {executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',headless:true,viewport:{width:844,height:390},
       args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--app='+address]});
    try {
      const appPage=app.pages()[0];await appPage.waitForSelector('canvas[data-ready=true]');
      assert.equal(await appPage.evaluate(()=>matchMedia('(display-mode: standalone)').matches),true);
      await appPage.locator('#distant').click();await appPage.waitForSelector('canvas[data-detail=far]');
      await appPage.locator('#street').click();await appPage.waitForSelector('canvas[data-detail=near]');
      await appPage.screenshot({path:path.join(out,'standalone-app-window.png'),fullPage:true});
      await appPage.evaluate(()=>document.documentElement.requestFullscreen());
      assert.equal(await appPage.evaluate(()=>document.fullscreenElement===document.documentElement),true);
      await appPage.screenshot({path:path.join(out,'fullscreen.png'),fullPage:true});
    } finally {await app.close();}
    assert.deepEqual(errors,[]);
    await page.locator('footer a').click();await page.locator('#pin').waitFor();
    const broken=await browser.newPage();await broken.route('**/facades/atlas.svg',r=>r.abort());
    await broken.goto(address);await broken.locator('#status').filter({hasText:'could not load'}).waitFor();
    assert.ok(await broken.locator('#notes').isVisible(),'notes remain when assets fail');
    fs.writeFileSync(path.join(out,'browser-results.json'),JSON.stringify({browser:await browser.version(),mode:'headless Chromium software WebGL; phone viewport emulation; Chromium app-window standalone and fullscreen; no physical phone',evidence,errors},null,2)+'\n');
    console.log('Passed: rendering, seed repeatability, distance LOD, ride movement, three viewports, standalone app window, fullscreen, missing-atlas fallback.');
  } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
