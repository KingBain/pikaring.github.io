// Optional full-loop software-WebGL review. Start the static server first.
// node tests/pilot-buildings-browser.cjs BASE_URL ARTIFACT_DIR
const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
(async()=>{
  const base=process.argv[2]||'http://127.0.0.1:3000',out=process.argv[3]||'/workspace/issue35';fs.mkdirSync(out,{recursive:true});
  const options={executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',headless:true,args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']};
  const browser=await chromium.launch(options);
  try {
    const page=await browser.newPage({viewport:{width:844,height:390}}),errors=[];page.on('pageerror',e=>errors.push(e.message));
    await page.goto(base+'/');await page.locator('#pin').waitFor();
    await page.goto(base+'/play/montreal/ride.html');await page.locator('main:not([hidden])').waitFor();
    await page.locator('#start').click();await page.waitForSelector('#street-canvas[data-ready=true]');
    assert.equal(await page.locator('#street-canvas').isVisible(),true);
    await page.locator('#camera-toggle').click();assert.equal(await page.locator('#street-canvas').isHidden(),true);
    await page.locator('#camera-toggle').click();assert.equal(await page.locator('#street-canvas').isVisible(),true);
    await page.locator('#pause').click();assert.equal(await page.locator('main').isVisible(),true);
    await page.reload();await page.locator('main:not([hidden])').waitFor();assert.match(await page.locator('#start').innerText(),/Resume/);
    await page.locator('#start').click();await page.waitForSelector('#street-canvas[data-ready=true]');
    await page.screenshot({path:path.join(out,'pilot-landscape.png')});
    await page.setViewportSize({width:390,height:844});await page.screenshot({path:path.join(out,'pilot-portrait.png')});
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    await page.locator('#pause').click();
    // Reuse the public renderer in an isolated review canvas, with no changes to game state.
    await page.goto(base+'/play/montreal/facades/');await page.waitForSelector('canvas[data-ready=true]');
    const summary=await page.evaluate(async()=>{
      const {createStreetView}=await import('../street-view.mjs');
      const {decode}=await import('../../renderer/montreal-grid.mjs');
      const {populate,polygonDistance,roadSegments,pointDistance,inside,groundAt}=await import('../streets.mjs');
      const graph=await (await fetch('../roads.json')).json();
      const grid=decode(await (await fetch('../terrain.bin')).arrayBuffer());
      const shore=await new Promise((resolve,reject)=>{const i=new Image();i.onload=()=>resolve(i);i.onerror=reject;i.src='../shore.png';});
      const {registry,shoreMask}=await import('../landmarks.mjs');
      const wet=shoreMask(shore);
      const {berths,inBasin}=await import('../harbour.mjs');
      for(const [x,z,kind,length,beam] of berths)
        for(let i=x-beam/2;i<=x+beam/2;i+=.5)for(let j=z-length/2;j<=z+length/2;j+=.5)
          if(!wet(i,j) && !inBasin(i,j))throw Error('Dry berth: '+kind+' at '+x+', '+z);
      const quay=registry(graph,grid,wet).find(p=>p.id==='quay-beacon');
      let waterDistance=Infinity;
      for(let x=Math.round(quay.x/3)-5;x<=Math.round(quay.x/3)+5;x++)
        for(let z=Math.round(quay.z/3)-5;z<=Math.round(quay.z/3)+5;z++)
          if(wet(3*x,3*z))waterDistance=Math.min(waterDistance,Math.hypot(3*x-quay.x,3*z-quay.z));
      if(!(waterDistance>quay.radius && waterDistance<15))throw Error('Beacon left the shoreline');
      const canvas=document.createElement('canvas');canvas.style.cssText='position:fixed;inset:0;width:100vw;height:100vh';document.body.replaceChildren(canvas);
      const view=await createStreetView(THREE,canvas,{graph,grid,shore}),p=view.population;
      const checkCanvas=document.createElement('canvas');
      const repeat=await createStreetView(THREE,checkCanvas,{graph,grid,shore});
      if(JSON.stringify(repeat.population)!==JSON.stringify(p))throw Error('Non-reproducible population');repeat.dispose();
      const course=graph.courses.find(c=>c.id==='old-port'),byId=new Map(graph.roads.edges.map(e=>[e.id,e]));
      const legs=[];let length=0;
      for(let i=0;i<course.roads.length;i++) {
        const e=byId.get(course.roads[i]),pts=course.directions[i]===1?e.pts:[...e.pts].reverse();
        for(let j=1;j<pts.length;j++) {
          const a=[pts[j-1][1]*25,pts[j-1][0]*25],b=[pts[j][1]*25,pts[j][0]*25],len=Math.hypot(b[0]-a[0],b[1]-a[1]);
          legs.push({road:e.id,street:e.name,a,b,len,at:length});length+=len;
        }
      }
      function pose(at,sign=1) {
        const leg=legs.find(l=>l.at+l.len>=at)||legs.at(-1),t=Math.max(0,Math.min(1,(at-leg.at)/leg.len));
        return {x:leg.a[0]+(leg.b[0]-leg.a[0])*t,z:leg.a[1]+(leg.b[1]-leg.a[1])*t,
          dx:sign*(leg.b[0]-leg.a[0])/leg.len,dz:sign*(leg.b[1]-leg.a[1])/leg.len,street:leg.street,road:leg.road,at};
      }
      // Independent full-population road/reserve audit, using the runtime shoreline.
      let clearance=Infinity,reserveMargin=Infinity;
      for(const b of p.buildings) {
        if(b.bounds.some(([x,z])=>inBasin(x,z)))throw Error('Building in basin: '+b.id);
        for(const s of roadSegments(graph))clearance=Math.min(clearance,polygonDistance(b.bounds,s.a,s.b));
        for(const r of p.reserves){if(inside([r.x,r.z],b.bounds))throw Error('Blocked reservation');reserveMargin=Math.min(reserveMargin,Math.min(...b.bounds.map((v,i)=>pointDistance([r.x,r.z],v,b.bounds[(i+1)%4])))-r.radius);}
      }
      if(clearance<6||reserveMargin<0)throw Error('Unsafe population');
      window.review={view,canvas,grid,pose,legs,length};
      const distances=[];for(let at=0;at<length;at+=5){const pos=pose(at);distances.push(Math.min(...p.buildings.map(b=>Math.hypot(b.x-pos.x,b.z-pos.z))));}
      return {waterDistance,repeatIdentical:true,within60Metres:distances.filter(d=>d<=60).length/distances.length,maxDistanceToFacade:Math.max(...distances),buildings:p.buildings.length,fixed:p.fixed.map(f=>f.sourceId),rejects:p.rejects,reservations:p.reserves,
        clearance,reserveMargin,length,streets:Object.fromEntries([...new Set(p.buildings.map(b=>b.street))].map(s=>[s,p.buildings.filter(b=>b.street===s).length]))};
    });
    await page.setViewportSize({width:844,height:390});
    const frames=await page.evaluate(async()=>{
      const {view,canvas,pose,length}=window.review;let maxTriangles=0,maxCalls=0,maxChunks=0;
      for(let at=0;at<=length;at+=5) {
        view.draw(pose(at));
        maxTriangles=Math.max(maxTriangles,+canvas.dataset.triangles);maxCalls=Math.max(maxCalls,+canvas.dataset.drawCalls);maxChunks=Math.max(maxChunks,+canvas.dataset.chunks);
        if(at%50===0)await new Promise(requestAnimationFrame);
      }
      return {forwardSamples:Math.floor(length/5)+1,maxTriangles,maxCalls,maxChunks};
    });
    // Capture each kilometre plus distinct street and landmark approaches in both directions.
    const captures=[];
    for(const at of [0,180,500,853,1000,1500,2000,2500,3000,3500,4000,4500,5000]) {
      await page.evaluate(at=>review.view.draw(review.pose(at)),at);
      const name='loop-'+String(at).padStart(4,'0')+'.png';await page.screenshot({path:path.join(out,name)});captures.push(name);
    }
    for(const [name,road] of [['quay','aq-16-23723'],['saint-paul','aq-97-455372'],['mcgill','aq-97-430456'],['place-armes','aq-85-88215'],['bonsecours','aq-97-547777']])for(const sign of [1,-1]) {
      await page.evaluate(({road,sign})=>{const l=review.legs.find(l=>l.road===road);review.view.draw(review.pose(l.at+l.len*.25,sign));},{road,sign});
      const file=name+(sign===1?'-forward.png':'-reverse.png');await page.screenshot({path:path.join(out,file)});captures.push(file);
    }
    for(const [name,road] of [['basilica','aq-85-88215'],['market','aq-97-547777'],['clock','aq-16-23726'],['wheel','aq-16-23724']]) {
      for(const sign of [1,-1]) {
        await page.evaluate(({road,sign})=>{
          const {legs,view,pose,length}=review;
          const l=legs.find(l=>l.road===road);
          const at=(l.at+l.len/2-sign*(road==='aq-16-23724'?78:65)+length)%length;
          view.draw(pose(at,sign));
        },{road,sign});
        const file=name+(sign===1?'-forward.png':'-reverse.png');
        await page.screenshot({path:path.join(out,file)});
        captures.push(file);
      }
    }
    // Batch updates to resolve sub-millisecond work on the browser clock.
    // This excludes GPU uploads, rendering, and the rest of the ride.
    const animation=await page.evaluate(async()=>{
      const {architecture}=await import('../../assets/landmark/architecture.mjs');
      const results={};
      for(const far of [false,true]) {
        const model=architecture(THREE,'wheel',far);
        const {spin}=model.userData,times=[];
        for(let i=0;i<100; i++) {
          const start=performance.now();
          for(let j=0;j<1000;j++)spin((i*1000+j)/30);
          if(i>=10)times.push((performance.now()-start)/1000);
        }
        times.sort((a,b)=>a-b);
        results[far?'far':'near']={medianMs:times[45],p95BatchMeanMs:times[85]};
      }
      return results;
    });
    const reverse=await page.evaluate(async()=>{const {view,pose,length}=review;let count=0;for(let at=length;at>=0;at-=5){view.draw(pose(at,-1));count++;if(count%10===0)await new Promise(requestAnimationFrame);}return count;});
    assert.deepEqual(errors,[]);
    // Optional art failure leaves the existing map ride usable.
    const fallback=await browser.newPage();await fallback.route('**/facades/atlas.svg',r=>r.abort());
    await fallback.goto(base+'/play/montreal/ride.html');await fallback.locator('main:not([hidden])').waitFor();
    await fallback.locator('#start').click();assert.equal(await fallback.locator('#street-canvas').isHidden(),true);
    const mountain=await browser.newPage();await mountain.goto(base+'/play/montreal/ride.html?course=mount-royal');await mountain.locator('main:not([hidden])').waitFor();
    await mountain.locator('#start').click();assert.equal(await mountain.locator('#street-canvas').isHidden(),true);
    await mountain.locator('#camera-toggle').click();await mountain.waitForSelector('#street-canvas[data-ready=true]');
    const app=await chromium.launchPersistentContext(fs.mkdtempSync(path.join(out,'app-profile-')),{...options,viewport:{width:844,height:390},args:[...options.args,'--app='+base+'/play/montreal/ride.html']});
    try {const p=app.pages()[0];await p.locator('main:not([hidden])').waitFor();assert.equal(await p.evaluate(()=>matchMedia('(display-mode: standalone)').matches),true);await p.locator('#start').click();await p.waitForSelector('#street-canvas[data-ready=true]');await p.evaluate(()=>document.documentElement.requestFullscreen());assert.equal(await p.evaluate(()=>!!document.fullscreenElement),true);await p.screenshot({path:path.join(out,'standalone.png')});}finally{await app.close();}
    fs.writeFileSync(path.join(out,'browser-results.json'),JSON.stringify({browser:await browser.version(),mode:'headless Chromium software WebGL; phone viewport and app-window emulation only',...summary,...frames,animation,reverseSamples:reverse,captures,errors},null,2)+'\n');
    console.log(JSON.stringify({...summary,...frames,animation,reverseSamples:reverse,errors}));
  } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
