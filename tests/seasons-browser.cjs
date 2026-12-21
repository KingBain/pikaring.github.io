// Optional Playwright review. Run against each revision's Pages root.
const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs');
const [base,out,mode='after']=process.argv.slice(2);
fs.mkdirSync(out,{recursive:true});
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',
    args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  try {
    const results=[];
    {
      const page=await browser.newPage({viewport:{width:844,height:390}});
      const errors=[],external=[];
      page.on('pageerror',e=>console.error(e.message)||errors.push(e.message));
      page.on('console',m=>{if(/Shader Error|GL_INVALID|VALIDATE_STATUS|WebGL: INVALID/.test(m.text()))errors.push(m.text())});
      page.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith(base+'/'))external.push(r.url())});
      if(mode==='missing')await page.route('**/old-port.lc',route=>route.abort());
      if(mode==='webgl1')await page.addInitScript(()=>{
        const get=HTMLCanvasElement.prototype.getContext;
        HTMLCanvasElement.prototype.getContext=function(type,...args){return type==='webgl2'?null:get.call(this,type,...args)};
      });
      await page.goto(base+'/?world=montreal');
      await page.evaluate(()=>localStorage.setItem('rq.lang','en'));
      await page.fill('#pin','4567');
      await page.waitForURL('**/game.html*');
      await page.locator('.free-btn').first().click();
      await page.locator('.who').nth(1).click();
      await page.locator('.side-btn.r').click();
      await page.evaluate(()=>{
        const Renderer=THREE.WebGLRenderer;
        window.renderers=[];
        THREE.WebGLRenderer=class extends Renderer {
          constructor(...args){super(...args); renderers.push(this)}
        };
      });
      await page.locator('.go-btn').click();
      await page.locator('.ask-sim').click();
      await page.waitForFunction(()=>window.__rq?.ride?.ridden>1 && window.__rq?.scene);
      await page.evaluate(()=>{
        window.groundReview=renderers.find(o=>o.domElement.closest('.ride3d'));
        __rq.hour=12;
        const step=RQ.ride.step;
        // Advance the real course through junctions, holding only distance for the photo.
        RQ.ride.step=(r,dt,v)=>step(r,dt,window.hold?0:v);
        window.seek=at=>{
          const r=__rq.ride;
          window.hold=true;__rq.timeScale=5;
          while(r.ridden<at-.001)step(r,Math.min(1,(at-r.ridden)/10),10);
        };
        window.originalScene=__rq.scene;
      });
      const shot=name=>page.screenshot({path:out+'/'+name+'.png'});
      const wait=ms=>page.waitForTimeout(ms);
      await page.click('#b-settings');
      await page.selectOption('#season','winter');
      await page.selectOption('#weather','clear');
      await page.check('#low-effects');
      assert.ok(await page.isDisabled('#weather'));
      await page.uncheck('#low-effects');
      await page.selectOption('#weather','seasonal');
      await shot('settings');
      await page.click('#settings-close');
      const change=season=>page.evaluate(season=>{
        const pick=document.querySelector('#season'),low=document.querySelector('#low-effects');
        low.checked=season==='low';
        pick.value=low.checked?'winter':season;
        pick.dispatchEvent(new Event('change',{bubbles:true}));
      },season);
      const seasons=['summer','spring','autumn','winter'];
      for(const distance of mode==='after'?[1950,2430,3570,5062,5170]:mode==='signs'?[5062]:[2430]){
        await page.evaluate(d=>seek(d),distance);
        await wait(1100);
        await page.evaluate(()=>{__rq.timeScale=1});
        for(const season of [...seasons,'low']){
          await change(season);
          await wait(420);
          const info=await page.evaluate(async measure=>{
            const {render,memory}=groundReview.info;
            const start=performance.now(),frame=render.frame;
            if(measure)while(performance.now()-start<1800)await new Promise(requestAnimationFrame);
            return {fps:measure?(render.frame-frame)*1000/(performance.now()-start):null,calls:render.calls,
              points:render.points,textures:memory.textures,error:groundReview.getContext().getError(),
              same:originalScene===__rq.scene,weather:!!__rq.scene.getObjectByName('montreal-weather')?.visible};
          },mode==='after' && distance===2430);
          console.log(distance,season,info);
          assert.equal(info.error,0);
          assert.ok(info.same);
          assert.equal(info.weather,!['summer','low'].includes(season));
          results.push({distance,season,...info});
          await shot(distance+'-'+season);
        }
      }
      await page.evaluate(()=>{__rq.hour=23});
      await wait(800);
      await shot('night');
      if(mode==='after'){
        await page.evaluate(()=>{__rq.hour=12});
        await change('winter');
        await page.click('#b-pause');
        await page.click('#port-quest');
        await page.click('.field .skip');
        await page.waitForSelector('.battle:not(.pre) .foe img');
        await wait(1750);
        for(const season of seasons){
          await change(season);
          await wait(400);
          assert.ok(await page.evaluate(()=>!__rq.scene.getObjectByName('montreal-weather')?.visible));
          await shot('battle-'+season);
        }
        await change('low');
      }
      assert.deepEqual(await page.evaluate(()=>__rq.errors),[]);
      assert.deepEqual(errors,[]);
      assert.deepEqual(external,[]);
      await page.reload();
      await page.waitForSelector('.free-btn',{state:'attached'});
      assert.equal(await page.inputValue('#season'),'winter');
      assert.ok(await page.isChecked('#low-effects'));
    }
    fs.writeFileSync(out+'/review.json',JSON.stringify(results,null,2)+'\n');
  } finally {await browser.close()}
})();
