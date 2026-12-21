import {createTerrain} from '../renderer/ui/montreal-view3d.mjs';
import {circuit} from './circuit.mjs';
import {createStreetView} from './street-view.mjs';

const $ = selector => document.querySelector(selector);
const mountain = new URLSearchParams(location.search).get('course') === 'mount-royal';
const courseId = mountain ? 'mount-royal' : 'old-port';
const key = 'roq.montreal.' + courseId + '.v1';
const trainer = RQ.trainer;
const km = m => (m/1000).toFixed(2);
const status = message => { $('#status').textContent = message; };
const bike = () => trainer.state.src === 'ble';
let streetView, streetMode=!mountain;
let frameId, view, lap, running = false, speed = 0, last, lastSave, useBike;
function save() {
  try {
    const checkpoint = lap.snapshot();
    if (checkpoint) localStorage.setItem(key, JSON.stringify(checkpoint));
    else localStorage.removeItem(key);
  } catch { status('Storage unavailable. Progress may be lost.'); }
}

function setup(saved) {
  if (saved && saved.course !== courseId) throw Error('Wrong course');
  lap = circuit(view.graph, mountain ? 'out-back' : saved?.side ?? $('#side').value, RQ, saved);
  $('#side').value = lap.side;
  $('#side').disabled = !!saved;
  $('#reset').hidden = !saved;
  $('#summary').textContent = km(lap.length) + ' km · ' + (mountain ? lap.ascent.toFixed(1) : Math.round(lap.ascent)) + ' m ascent';
  $('#route').textContent = ['Waterfront', ...lap.places.map(p => p.name), 'Waterfront'].join(' → ');
  if (mountain) {
    document.title = 'Mount Royal · Ride on Quest';
    $('small').textContent = 'MONTRÉAL / MANUAL RESISTANCE';
    $('h1').textContent = 'Mount Royal';
    $('#setup label').hidden = true;
    $('#route').textContent = 'Waterfront → lookout (' + km(lap.summit.at) + ' km, +' +
      Math.round(lap.summit.ascent) + ' m) → waterfront';
  }
  $('#places').replaceChildren();
  for (const place of lap.places) {
    const label = document.createElement('div');
    label.className = 'place';
    label.textContent = place.name;
    $('#places').append(label);
    place.label = label;
  }
  $('progress').max = lap.length;
  controls();
  draw();
}

function controls() {
  const resume = lap.ride.ridden > 0;
  const lookout = mountain && lap.ride.ridden === lap.summit.at;
  if (mountain && lap.ride.ridden >= lap.summit.at) {
    $('h1').textContent = lookout ? 'Lookout reached' : 'Waterfront return';
    $('#route').textContent = km(lap.length-lap.ride.ridden) + ' km to the waterfront · ' +
      Math.round(lap.climbed()) + ' m climbed';
  }
  $('#connect').textContent = bike() ? 'Bike connected' : 'Connect bike';
  $('#connect').disabled = bike();
  $('#start').textContent = (resume ? 'Resume' : 'Start') + (bike() ? ' ride' : ' demo') +
    (resume ? ' · ' + km(lap.ride.ridden) + ' km' : '');
  if (lookout) $('#start').textContent = bike() ? 'Start descent' : 'Start descent · demo';
}

function draw() {
  const {ride, length} = lap;
  const road = ride.net.roads[ride.road], info = RQ.ride.info(ride);
  const a = road.grid[info.i], b = road.grid[info.i+1];
  const pos = axis => (a[axis] + (b[axis]-a[axis])*info.t)*ride.net.cell;
  const scale = Math.max(9600/innerWidth, (innerHeight<550?9300:8500)/innerHeight);
  const overview = mountain ? Math.max(3700/innerHeight, 4250/(innerWidth >= 700 ? innerWidth-375 : innerWidth))
    : Math.max(2700/innerHeight, 1200/innerWidth);
  const camera = running ? {x:pos(1), z:pos(0), zoom:scale/1.5}
    : {x:Math.max(0, (mountain ? 3070 : 4520) - (innerWidth >= 700 ? 190*overview : 0)), z:mountain ? 2250 : 3800, zoom:scale/overview};
  const inStreet=running && streetMode && !!streetView;
  $('#street-canvas').hidden=!inStreet;$('canvas').hidden=!!inStreet;
  $('#camera-toggle').textContent=inStreet?'Map view':'Street view';
  const vx=ride.dir*(b[1]-a[1]),vz=ride.dir*(b[0]-a[0]),headingLength=Math.hypot(vx,vz);
  const night = $('#night').checked;
  const frame = inStreet ? streetView.draw({night,time:lap.ride.clock,x:pos(1),z:pos(0),dx:vx/headingLength,dz:vz/headingLength}) :
    view.draw({...camera,night, yaw:0, pitch:1.2, visible:view.courses.map(c => c.id === courseId)});
  $('#rider').hidden = !running || inStreet;
  $('#rider').style.transform = 'rotate(' + Math.atan2(ride.dir*(b[1]-a[1]),ride.dir*(a[0]-b[0])) + 'rad)';
  const g = view.graph.grid;
  for (const {label,point} of lap.places) {
    const [x,y] = frame.project(6000*(point.lon-g.lon0)/(g.lon1-g.lon0),6000*(point.lat-g.lat0)/(g.lat1-g.lat0));
    label.hidden = !running || (mountain && inStreet) || x < 74 || x > innerWidth-74 || y < 145 || y > innerHeight-80;
    label.style.left = x+'px';
    label.style.top = y+'px';
  }
  const cue = lap.cue();
  const place = lap.places.find(p => Math.abs(p.at-ride.ridden) < 40);
  $('#checkpoint').textContent = place?.name ?? '';
  if (place) place.label.hidden = true;
  $('#cue').textContent = cue.action + ' · ' + Math.ceil(cue.at-ride.ridden) + ' m · ' + cue.name;
  if (mountain) {
    const grade = info.grade * 100;
    const hint = grade >= 3 ? 'Uphill · higher resistance' : grade <= -2 ? 'Downhill · ease resistance' : 'Steady';
    $('#stats').textContent = km(ride.ridden)+' / '+km(length)+' km · '+Math.round(lap.climbed())+
      ' m climbed · '+(speed*3.6).toFixed(1)+' km/h';
    $('#slope').textContent = (grade > 0 ? '+' : '') + grade.toFixed(1) + '% · ' + hint;
  } else {
    $('#stats').textContent = km(ride.ridden)+' / '+km(length)+' km  ·  '+(speed*3.6).toFixed(1)+' km/h  ·  '+
      (info.grade*100).toFixed(1)+'%  ·  '+Math.round(info.ele)+' m elevation';
  }
  $('progress').value = ride.ridden;
}

function pause() {
  if (!running) return;
  running = false;
  cancelAnimationFrame(frameId);
  status('');
  if (!mountain) trainer.setGrade(0);
  trainer.tick(performance.now());
  save();
  speed = 0;
  $('section').hidden = true;
  $('main').hidden = false;
  $('#side').disabled = !lap.ride.done;
  $('#reset').hidden = lap.ride.done;
  controls();
  if (lap.ride.done) {
    $('h1').textContent = mountain ? 'Ride complete' : 'Loop complete';
    $('#route').textContent = 'Waterfront finish · ' + Math.floor(lap.ride.clock/60) + ' min ' +
      Math.floor(lap.ride.clock%60) + ' s';
    $('#setup').hidden = true;
    $('#start').textContent = 'Ride again';
  }
  draw();
}

function tick(now) {
  if (!running) return;
  frameId = requestAnimationFrame(tick);
  if (now-last < 50) return;
  let dt = Math.min(.5, (now-last)/1000);
  last = now;
  if (useBike) {
    trainer.tick(now);
    if (!bike() || trainer.state.stale) {
      pause();
      status('Bike signal lost. Ride paused.');
      return;
    }
  }
  const power = useBike ? trainer.state.power : 150;
  status((useBike ? 'Bike' : 'Demo') + ' · ' + Math.round(power) + ' W');
  const grade = RQ.ride.info(lap.ride).grade;
  if (useBike && !mountain) trainer.setGrade(grade);
  while (dt > 0 && !lap.ride.done) {
    const step = Math.min(.05, dt);
    speed = RQ.phys.physStep(speed, power, grade, 85, step);
    if (lap.advance(step, speed) === 'lookout') return pause();
    dt -= step;
  }
  if (lap.ride.done) return pause();
  if (now-lastSave >= 3000) { save(); lastSave = now; }
  draw();
}

try {
  view = await createTerrain(THREE, $('canvas'));
  let artWarning='';
  try {streetView=await createStreetView(THREE,$('#street-canvas'),view,courseId);}
  catch(error){console.warn('Street art unavailable',error);artWarning='Street art unavailable. Map view is ready.';}
  $('#camera-toggle').hidden=!streetView;
  $('#night').onchange=draw;
  $('#camera-toggle').onclick=()=>{streetMode=!streetMode;draw();};
  status(artWarning);
  let saved;
  try { saved = JSON.parse(localStorage.getItem(key)); }
  catch { status('Cannot read saved ride. Starting at the waterfront.'); }
  try { setup(saved); }
  catch (err) {
    if (!saved) throw err;
    status('Checkpoint unavailable. Starting at the waterfront.');
    setup();
  }
  $('main').hidden = false;
  // A pause can fall inside the trainer’s one-second command throttle.
  // Keep servicing neutral load and stale readings while the panel is open.
  setInterval(() => { if (!running && bike()) trainer.tick(performance.now()); }, 500);
  trainer.onChange(() => {
    if (!running && !lap.ride.done && !$('#start').disabled) controls();
  });
  $('#side').onchange = () => setup();
  $('#connect').onclick = async () => {
    if (!navigator.bluetooth) return status('Bluetooth unavailable. Try demo mode.');
    $('#connect').disabled = $('#start').disabled = true;
    await trainer.connect(null, {readOnly:mountain});
    status(bike() ? (mountain ? 'Bike ready · manual resistance' : 'Bike ready · slope control if supported') : 'Bike connection cancelled or failed.');
    $('#start').disabled = false;
    controls();
  };
  $('#reset').onclick = () => {
    if (confirm('Discard this ride and return to the waterfront?')) {
      setup();
      save();
    }
  };
  $('#start').onclick = () => {
    if (lap.ride.done) return location.reload();
    useBike = bike();
    status('');
    running = true;
    $('section').hidden = false;
    $('main').hidden = true;
    last = lastSave = performance.now();
    frameId = requestAnimationFrame(tick);
  };
  $('#pause').onclick = pause;
  window.addEventListener('resize', draw);
  window.addEventListener('pagehide', pause);
  document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
} catch (err) {
  console.error(err);
  status('Could not load the ride. Check WebGL and reload.');
}
