// Optional browser proof. Serve ride-on-quest/ and pass BASE_URL ARTIFACT_DIR.
const {chromium}=require('playwright'),fs=require('node:fs'),assert=require('node:assert/strict');
const [base,out]=process.argv.slice(2);
fs.mkdirSync(out,{recursive:true});
const prefix='rq.montreal.aq-b39a483b7c14b2bf.';
const prior={'rq.lang':'en','rq.settings':JSON.stringify({rider:69,ftp:187,units:'metric',effect:40,courseId:'around'}),
  'rq.records':'[]','rq.resume':'{"fixture":1}','roq.montreal.old-port.v1':'unchanged','rq.player':'{"xp":12}'};
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',
    args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  const results=[];
  try {
    async function enter(suffix,missing) {
      const page=await browser.newPage({viewport:{width:844,height:390}});
      page.setDefaultTimeout(45000);
      page.errors=[];
      page.on('pageerror',e=>{page.errors.push(e.message);console.error(e.message)});
      page.on('console',m=>{if(/error|warning/.test(m.type())&&!missing&&!m.text().includes('404'))console.log(m.text().slice(0,250))});
      if(missing)await page.route('**/'+missing,r=>r.abort());
      await page.route('**/renderer/app.js',async route=>{
        const response=await route.fetch();
        const probe=`window.proof={subscriptions:0,clocks:0,starts:0,steps:0};
          const listen=RQ.trainer.onChange,interval=window.setInterval,create=RQ.view3d.create,step=RQ.ride.step;
          RQ.trainer.onChange=f=>{proof.subscriptions++;return listen(f)};
          window.setInterval=(f,d,...args)=>{if(d===50)proof.clocks++;return interval(f,d,...args)};
          RQ.view3d.create=(host,o)=>{proof.starts++;proof.hero=o.heroId;return create(host,o)};
          RQ.ride.step=(ride,...args)=>{if(ride===window.__rq?.ride)proof.steps++;return step(ride,...args)};`;
        await route.fulfill({response,body:probe+'\n'+await response.text()});
      });
      await page.goto(base+'/'+suffix);
      await page.evaluate(prior=>Object.assign(localStorage,prior),prior);
      await page.fill('#pin','4567');
      await page.waitForURL(suffix.startsWith('#')?'**/montreal/':'**/game.html*');
      return page;
    }
    async function ride(side) {
      const city=side!=='default',page=await enter(city?'?world=montreal':'');
      const shot=name=>page.screenshot({path:out+'/'+side+'-'+name+'.png'});
      await page.locator('.free-btn').first().waitFor();
      if(city) {
        await page.evaluate(async()=>{
          await __rq.startRide('around');
          await __rq.startRun('warrior');
          await __rq.startRace();
          __rq.showTrial();
          if (__rq.ride || __rq.run || proof.starts)throw Error('Unavailable mode started');
        });
      }
      await page.locator('.free-btn').first().click();
      await page.locator('.go-btn').waitFor();
      if(city){
        assert.equal(await page.locator('.course-card').count(),1);
        await page.locator('.who').nth(1).click();
        await page.locator('.side-btn.'+side[0]).click();
        await shot('menu');
      }
      await page.locator('.go-btn').click();
      await page.locator('.ask-sim').click();
      await page.waitForFunction(()=>window.__rq?.ride?.ridden>1 && window.__rq?.scene);
      await shot('start');
      if(city) {
        await page.evaluate(()=>{__rq.timeScale=4});
        await page.waitForFunction(()=>__rq.ride.ridden>30);
        if (side==='left')await page.locator('.turn.urban:not([hidden])').waitFor();
        await shot('turn');
        await page.waitForFunction(()=>__rq.ride.ridden>110);
        await page.evaluate(()=>{__rq.timeScale=1});
        await shot('after');
      }
      const state=await page.evaluate(()=>{
        const r=__rq.ride,i=RQ.ride.info(r);
        const [x,y]=RQ.ui.mapXY(i.lat,i.lon);
        const road=r.net.roads[r.road],a=road.grid[i.i],b=road.grid[i.i+1];
        const err=RQ.montreal?Math.hypot(x-.5-a[1]-(b[1]-a[1])*i.t,y-.5-a[0]-(b[0]-a[0])*i.t)*25:null;
        return {...proof,mapErrorMetres:err,world:RQ.mapData.worldId||'legacy',distance:r.ridden,road:i.roadName,
          heroFrames:__rq.heroFrames,clock:r.clock,grade:i.grade,mass:RQ.ui.massKg(),
          canvas:document.querySelectorAll('.ride3d canvas').length,
          pilot:performance.getEntriesByType('resource').some(r=>r.name.endsWith('/pilot.mjs')),
          landmark:!!__rq.scene.getObjectByName('clock'),errors:__rq.errors};
      });
      console.log(side,state);
      assert.deepEqual(state.errors,[]);
      assert.equal(state.world,city?'montreal':'legacy');
      assert.equal(state.clocks,1);assert.equal(state.subscriptions,1);assert.equal(state.starts,1);
      assert.equal(state.canvas,1);assert.equal(state.pilot,false);assert.ok(state.heroFrames>0);
      if(city){
        assert.ok(state.mapErrorMetres<.1);
        assert.equal(state.road,side==='left'?'Rue Saint-Paul Est':'Route verte - Axe 1');
        assert.equal(state.mass,79);assert.equal(state.hero,'wizard');assert.equal(state.landmark,true);
        await page.click('#b-pause');await shot('pause');
        const clock=await page.evaluate(()=>__rq.ride.clock);
        await page.waitForTimeout(400);
        assert.equal(await page.evaluate(()=>__rq.ride.clock),clock);
        await page.click('#b-resume');await page.waitForFunction(t=>__rq.ride.clock>t+.2,clock);
        if(side==='left') {
          // Exercise the normal timer completion without a 60 minute wait.
          await page.evaluate(()=>{__rq.ride.total=__rq.ride.clock+.3;});
        } else {
          await page.click('#b-pause');await page.click('#b-quit');
        }
        await page.waitForSelector('.report');await shot('summary');
        const store=await page.evaluate(()=>({...localStorage}));
        assert.deepEqual(Object.fromEntries(Object.entries(store).filter(([key])=>!key.startsWith(prefix))),prior);
        assert.equal(JSON.parse(store[prefix+'rq.records'])[0].course,'old-port');
      }
      assert.deepEqual(await page.evaluate(()=>__rq.errors),[]);
      assert.deepEqual(page.errors,[]);results.push({side,...state});await page.close();
    }
    for(const side of ['right','left','default'])await ride(side);
    const preview=await enter('#montreal');
    await preview.waitForSelector('canvas');await preview.close();
    for(const asset of ['roads.json','terrain.bin','shore.png','facades/atlas.svg','buildings/footprint.glb']) {
      const page=await enter('?world=montreal',asset);
      await page.getByText('Old Port could not load.',{exact:false}).waitFor();
      assert.ok(await page.evaluate(()=>!RQ.net && !RQ.mapData && !window.__rq));
      await page.close();
    }
    fs.writeFileSync(out+'/results.json',JSON.stringify(results,null,2)+'\n');
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
