// Run with Playwright, a static server and a disposable browser profile.
const {chromium}=require('playwright'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const [base,out]=process.argv.slice(2);
fs.mkdirSync(out,{recursive:true});
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',
    args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  try {
    const page=await browser.newPage({viewport:{width:844,height:390}});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    page.on('console',m=>{if(m.type()==='error' && /WebGL|shader/i.test(m.text())) errors.push(m.text());});
    await page.goto(base+'/');await page.locator('#pin').waitFor();
    for(const [name,side,edge,metres] of [
      ['climb','out-back','aq-97-516019',65],
      ['canal','right','aq-16-15282',26],
      ['canal-west','left','aq-16-15224',18]
    ]) {
      const course=side==='out-back'?'mount-royal':'old-port';
      await page.goto(base+'/play/montreal/ride.html?course='+course);
      await page.locator('main:visible').waitFor();
      await page.evaluate(async({course,side,edge,metres})=>{
        const {circuit}=await import('./circuit.mjs');
        const graph=await (await fetch('roads.json')).json();
        const lap=circuit(graph,side,RQ);
        const {ride}=lap;
        const leg=ride.plan.seq.find(l=>ride.net.roads[l.road].key===edge);
        const road=ride.net.roads[leg.road];
        Object.assign(ride,{road:leg.road,dir:leg.dir,s:side==='out-back'?road.len-metres:metres});
        localStorage.setItem('roq.montreal.'+course+'.v1',JSON.stringify(lap.snapshot()));
      },{course,side,edge,metres});
      for(const night of [false,true]) {
        await page.reload();await page.locator('main:visible').waitFor();
        assert.match(await page.locator('#start').innerText(),/Resume/);
        await page.locator('#night').setChecked(night);
        await page.locator('#start').click();
        if(side==='out-back')await page.locator('#camera-toggle').click();
        await page.waitForSelector('#street-canvas[data-ready=true]');
        await page.screenshot({path:path.join(out,name+(night?'-night':'-day')+'.png')});
      }
    }
    // Use the original game's clock and camera on the same canal approach.
    await page.goto(base+'/?world=montreal');
    await page.evaluate(()=>localStorage.setItem('rq.lang','en'));
    await page.fill('#pin','4567');
    await page.click('.free-btn');
    await page.click('.go-btn');
    await page.click('.ask-sim');
    await page.waitForFunction(()=>window.__rq?.scene && __rq.ride);
    await page.evaluate(()=>{
      const r=__rq.ride;
      RQ.ride.relocate(r,{road:r.net.byName.get('aq-16-15282'),dir:1,s:20},r.plan);
      __rq.hour=12;
    });
    await page.waitForFunction(()=>__rq.camera.position.z>4600);
    for(const night of [false,true]) {
      await page.evaluate(night=>{__rq.hour=night?0:12;},night);
      await page.waitForFunction(night=>{
        const mill=__rq.scene.getObjectByName('five-roses');
        const variant=mill?.children.find(c=>c.visible);
        return mill?.visible && variant && variant.children[1].material.fog===!night;
      },night);
      await page.screenshot({path:path.join(out,'game-canal-'+(night?'night':'day')+'.png')});
    }
    assert.equal(await page.locator('.ride3d canvas').count(),1);
    assert.deepEqual(await page.evaluate(()=>__rq.errors),[]);
    assert.deepEqual(errors,[]);
    console.log(browser.version(),'Skyline checks passed');
  } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
