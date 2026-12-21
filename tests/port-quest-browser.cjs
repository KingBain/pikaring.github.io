// Optional browser proof. Serve ride-on-quest/ and pass BASE_URL ARTIFACT_DIR.
const {chromium}=require('playwright'),fs=require('node:fs'),assert=require('node:assert/strict');
const [base,out]=process.argv.slice(2);
fs.mkdirSync(out,{recursive:true});
const prefix='rq.montreal.aq-b39a483b7c14b2bf.';
const prior={'rq.heroes':'{"wizard":{"level":5,"best":6}}','rq.lang':'en','rq.settings':JSON.stringify({rider:69,ftp:187,units:'metric',effect:40,courseId:'around'}),
  'rq.records':'[]','rq.resume':'{"fixture":1}','roq.montreal.old-port.v1':'unchanged','rq.player':'{"xp":12}'};
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',
    args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  const reload=process.env.RELOAD_QUEST==='1';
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
        const probe=`window.proof={music:[],subscriptions:0,clocks:0,starts:0,steps:0};
          const music=RQ.music.scene;RQ.music.scene=x=>{if(proof.music.at(-1)!==x.kind)proof.music.push(x.kind);return music(x)};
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
    const page=await enter('?world=montreal');
    const shot=async name=>{
      await page.waitForTimeout(['dialogue','reward'].includes(name)?1800:350);
      await page.screenshot({path:out+'/'+name+'.png'});
      console.log(name,await page.evaluate(()=>[RQ.music.current(),proof.music,__rq.run?.clock,__rq.run?.stats.stars,__rq.errors]));
    };
    await page.click('.free-btn');
    await page.locator('.who').nth(1).click();
    await page.click('.side-btn.r');
    await page.click('.go-btn');
    await page.click('.ask-sim');
    await page.waitForFunction(()=>__rq.ride?.ridden>1);
    await page.evaluate(()=>{__rq.hour=12;__rq.timeScale=15;window.scene=__rq.scene});
    await page.waitForFunction(()=>__rq.ride.clock>=32);
    await page.click('#b-pause');
    await shot('pause');
    const dist=await page.evaluate(()=>__rq.ride.ridden);
    await page.evaluate(()=>{__rq.timeScale=4});
    await page.click('#port-quest');
    assert.ok(await page.evaluate(d=>__rq.worldRide===__rq.ride && __rq.scene===scene && __rq.ride.ridden>=d && proof.starts===1 && proof.clocks===1 && proof.subscriptions===1,dist));
    await page.evaluate(()=>{__rq.timeScale=6});
    await page.waitForSelector('.field .talk:not([hidden])');
    await page.evaluate(()=>{__rq.timeScale=1});
    await shot('dialogue');
    await page.evaluate(()=>{__rq.timeScale=15});
    await page.waitForSelector('.battle');
    await page.evaluate(()=>{
      __rq.timeScale=5;
      // Follow the cadence prompts. The original battle judges every interval.
      const follow=()=>{
        if(__rq.run?.seg?.type!=='battle')return;
        const b=__rq.battle;
        if(b.phase==='reel')RQ.trainer.state.sim.cad=RQ.battle.bandCenter(b);
        requestAnimationFrame(follow);
      };
      follow();
    });
    await page.waitForFunction(()=>__rq.battle?.phase==='reel');
    await page.waitForSelector('.battle:not(.pre) .foe img');
    await page.waitForTimeout(1500);
    await shot('battle');
    await page.evaluate(()=>{__rq.timeScale=10});
    await page.waitForFunction(()=>__rq.run?.seg?.home);
    await page.evaluate(()=>{__rq.timeScale=6});
    await page.waitForSelector('.field .talk:not([hidden])');
    await page.evaluate(()=>{__rq.timeScale=.5});
    await shot('reward');
    await page.click('#b-pause');
    const saved=await page.evaluate(()=>__rq.resume.load());
    const backup=await page.evaluate(()=>Object.fromEntries(Object.entries(localStorage).filter(([k])=>k.startsWith(RQ.experiment.prefix+'rq.resume'))));
    assert.equal(saved.run.stats.battles.length,1);
    await page.waitForTimeout(320);
    assert.equal(await page.evaluate(()=>__rq.run.clock),saved.run.clock);
    assert.ok(saved.run.stats.stars>0);
    assert.equal(saved.run.stats.wins,1);
    assert.deepEqual(await page.evaluate(()=>proof.music.slice(-3)),['field','battle','cooldown']);
    assert.deepEqual(await page.evaluate(()=>__rq.errors),[]);
    if(reload){
      await page.reload();
      await page.waitForSelector('.resume-ask');
      await shot('checkpoint');
      await page.locator('.resume-ask button').first().click();
      await page.waitForSelector('.field');
      assert.ok(await page.evaluate(s=>__rq.worldRide.road===s.road && __rq.worldRide.dir===s.dir &&
        Math.abs(__rq.worldRide.s-s.s)<.1 && Math.abs(__rq.worldRide.ridden-s.ridden)<.1,saved.pos));
      await page.click('#b-sim');
    } else await page.click('#b-resume');
    await page.evaluate(()=>{__rq.timeScale=16});
    await page.waitForSelector('.extra .skip');
    await shot('ride');
    const end=await page.evaluate(()=>{__rq.resume.snapshot();return __rq.resume.load()});
    assert.deepEqual(end.run.stats.battles,saved.run.stats.battles);
    assert.equal(end.run.stats.stars,saved.run.stats.stars);
    assert.ok(end.rec.dist>saved.rec.dist && saved.rec.dist>=dist);
    assert.deepEqual(end.outing.parts.map(p=>p.kind),['ride','quest']);
    assert.ok(await page.evaluate(()=>proof.starts===1 && proof.clocks===1 && proof.subscriptions===1));
    await page.click('.extra .skip');
    await page.waitForSelector('.report');
    await shot('report');
    const store=await page.evaluate(()=>({...localStorage}));
    assert.deepEqual(Object.fromEntries(Object.entries(store).filter(([key])=>!key.startsWith(prefix))),prior);
    assert.equal(JSON.parse(store[prefix+'rq.records']).length,1);
    assert.deepEqual(await page.evaluate(()=>__rq.errors),[]);
    assert.ok(JSON.parse(store[prefix+'rq.player']).xp>0);
    assert.equal(JSON.parse(store[prefix+'rq.heroes']).wizard.setNo,1);
    // A failed FIT export can leave the checkpoint behind after XP was saved.
    await page.evaluate(data=>Object.assign(localStorage,data),backup);
    await page.reload();
    await page.waitForSelector('.free-btn');
    assert.equal(await page.locator('.resume-ask').count(),0);
    assert.deepEqual(page.errors,[]);
  } finally {await browser.close()}
})();
