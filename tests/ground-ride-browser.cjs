// Optional Playwright review. Run against each revision's Pages root.
const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs');
const [base,out,mode='after']=process.argv.slice(2);
fs.mkdirSync(out,{recursive:true});
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',
    args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  try {
    const results=[];
    for(const side of ['right','left']) {
      const page=await browser.newPage({viewport:{width:844,height:390}});
      const errors=[],external=[];
      page.on('pageerror',e=>errors.push(e.message));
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
      await page.locator('.side-btn.'+side[0]).click();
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
      const data=await page.evaluate(()=>{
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
        const resources=performance.getEntriesByType('resource');
        return {webgl2:groundReview.capabilities.isWebGL2,
          nonAudio:resources.filter(e=>!e.name.includes("/assets/audio/")).reduce((n,e)=>n+e.encodedBodySize,0),
          bytes:resources.reduce((n,e)=>n+e.encodedBodySize,0),
          lc:resources.filter(e=>e.name.endsWith('old-port.lc')).length};
      });
      const frames=async n=>page.evaluate(async n=>{
        for(let i=0;i<n;i++)await new Promise(requestAnimationFrame);
      },n);
      data.side=side;data.samples=[];
      const approach=side==='left'?6:-6;
      const stops=process.env.REVIEW_BIRDS
        ? [['marina',210],['sail',263],['wheel',326],['basin',551],['beacon',853],['river',1110],
           ['quay',1195],['port',1520],['bend',1760],['canal',1950],['urban',4328]]
        : process.env.REVIEW_SIGNS
        ? [['port',134+approach],['wheel',324+approach],['beacon',side==='left'?844:805],['canal',1925+approach],
           ['mcgill',3317+approach],['square',3810+approach],['notre-dame',4065+approach],
           ['flag',4335+approach],['boulevard',4402+approach],['cone',4534+approach],
           ['paul',5068+approach],['turn',5170]]
        : process.env.REVIEW_DENSITY
        ? [['beacon',853],['south',1450],['bend',1770],['canal',1950],['approach',2360],['smith',2430],
           ['turn',2500],['mcgill',3570],['square',3780],['corner',4328],['paul',4485]]
        : process.env.REVIEW_FURNITURE
        ? [['quay',216],['wheel',364],['docks',430],['beacon',853],['market',4030],
           ['corner',side==='left'?4355:4328],['terrace',4485],['shops',4631]]
        : process.env.REVIEW_PLANTS
        ? [['wheel',360],['beacon',853],['green',1380],['bank',1770],['canal',1950],
           ['smith',2430],['urban',3570],['inland',4361]]
        : [['marina',210],['beacon',853],['inland',4361]];
      if(side==='left')stops.reverse();
      for(const [name,at] of stops) {
        await page.evaluate(d=>seek(d),side==='right'?at:5214.512-at);
        await frames(20);
        await page.evaluate(()=>{__rq.timeScale=1});
        await frames(8);
        const info=await page.evaluate(()=>{
          const renderer=groundReview,gl=renderer.getContext(),r=__rq.ride;
          let swimming=0,flying=0,wings=0,textured=false,furniture=0,legends=0;
          __rq.scene.traverse(o=>{
            if(o.material?.uniforms?.groundTiles?.value)textured=true;
            if(o.visible && o.name.startsWith('furniture-'))furniture+=o.count;
            if(o.visible && o.name==='swimming-geese')swimming+=o.count;
            if(o.visible && o.name==='flying-geese')flying+=o.count;
            if(o.visible && o.name==='goose-wing')wings+=o.count;
            if(o.name==='street-legends')legends++;
          });
          return {swimming,flying,wings,distance:r.ridden,road:RQ.ride.info(r).roadName,textured,furniture,legends,
            triangles:renderer.info.render.triangles,calls:renderer.info.render.calls,textures:renderer.info.memory.textures,error:gl.getError()};
        });
        assert.equal(info.error,0);
        assert.equal(info.textured,mode==='after' || mode==='baseline');
        if(process.env.REVIEW_FURNITURE)
          assert.equal(info.furniture>0,mode==='after'||mode==='webgl1');
        if(process.env.REVIEW_SIGNS) {
          assert.equal(info.legends,mode==='after'||mode==='webgl1'?1:0);
          if(side==='left' && name==='turn')assert.ok(await page.locator('.turn.urban').isVisible());
        }
        if(process.env.REVIEW_BIRDS && mode!=='baseline'){
          assert.equal(info.wings,2*info.flying);
          if(name==='marina')assert.ok(info.swimming>0 && info.flying>0);
          if(name==='urban')assert.equal(info.swimming,0);
        }
        data.samples.push(info);
        await page.screenshot({path:out+'/'+side+'-'+name+'.png'});
        if(name==='beacon') {
          const perf=await page.evaluate(async()=>{
            window.hold=false;
            const start=performance.now(),frame=groundReview.info.render.frame;
            while(performance.now()-start<1800)await new Promise(requestAnimationFrame);
            return (groundReview.info.render.frame-frame)*1000/(performance.now()-start);
          });
          data.fps=perf;
          if(process.env.REVIEW_MOTION)for(let j=0;j<6;j++){
            await frames(3);
            await page.screenshot({path:out+"/"+side+"-move"+j+".png"});
          }
          await page.evaluate(()=>{__rq.hour=23});
          await frames(5);
          if(process.env.REVIEW_BIRDS)assert.ok(await page.evaluate(()=>
            __rq.scene.children.every(o=>!['flying-geese','swimming-geese','goose-wing'].includes(o.name)||!o.visible)));
          await page.screenshot({path:out+'/'+side+'-night.png'});
          await page.evaluate(()=>{__rq.hour=12});
        }
      }
      assert.deepEqual(errors,[]);
      assert.deepEqual(external,[]);
      results.push(data);
      console.log(JSON.stringify(data));
      await page.close();
    }
    fs.writeFileSync(out+'/report.json',JSON.stringify(results,null,2)+'\n');
  } finally {await browser.close()}
})();
