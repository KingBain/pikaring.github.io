// Course distances are horizontal metres. All cues and saves use the same
// oriented sequence as the shared ride engine, including reverse rides.
const landmarks = new Map([
  ['aq-16-23723', 'Old Port'],
  ['aq-85-88215', 'Place d’Armes'],
  ['aq-97-547777', 'Bonsecours Market']
]);

export function circuit(map, side, {roadnet: RN, ride: RD, saveMap}, saved = null) {
  const mountain = side === 'out-back';
  if ((!mountain && !['left','right'].includes(side)) || map.worldId !== 'montreal') throw Error('Invalid ride');
  const course = map.courses.find(c => c.id === (mountain ? 'mount-royal' : 'old-port'));
  const net = RN.build(map.roads, map.grid);
  const codec = saveMap.create(map, net, RN);
  const direction = mountain ? 'right' : side;
  const plan = RN.coursePlan(net, course, direction);
  const start = RN.courseStart(net, course, direction);
  const summitIndex = plan.seq.length;
  if (mountain) plan.seq.push(...RN.coursePlan(net, course, 'left').seq);
  let summit = null;
  const profile = [];
  const cues = [], places = [];
  let length = 0, ascent = 0;
  for (const [i, leg] of plan.seq.entries()) {
    const r = net.roads[leg.road];
    leg.offset = length;
    if (landmarks.has(r.key)) places.push({name: landmarks.get(r.key), at: length + r.len/2,
      point: RN.pointAt(r, r.len/2)});
    if (mountain) {
      // Store cumulative climbing at each sample in travel order, including
      // the small uphill sections on the way back to the waterfront.
      let gain = ascent;
      const points = leg.dir > 0 ? r.points : [...r.points].reverse();
      points.forEach((point, j) => {
        if (j) gain += Math.max(0, point[2] - points[j-1][2]);
        if (j || !i) profile.push({at:length + (leg.dir > 0 ? point[3] : r.len-point[3]), gain});
      });
    }
    length += r.len;
    ascent += leg.dir > 0 ? r.up : r.down;
    if (mountain && i+1 === summitIndex) {
      summit = {at:length, ascent, name:'Mount Royal lookout', point:RD.pointAt(r, leg.dir > 0 ? r.len : 0)};
      places.push(summit);
      cues.push({at:length, action:'Stop', name:summit.name});
      continue;
    }
    if (mountain && i+1 === plan.seq.length) break;
    const next = plan.seq[(i+1) % plan.seq.length];
    const turn = RN.outgoing(net, leg.road, leg.dir).options.find(t => t.road === next.road && t.dir === next.dir);
    if (!turn) throw Error('Disconnected loop');
    if (i === plan.seq.length-1) break;
    if (Math.abs(turn.ang) > Math.PI/5 || turn.name !== r.name) {
      const action = Math.abs(turn.ang) < Math.PI/7 ? 'Straight' : turn.ang > 0 ? 'Left' : 'Right';
      cues.push({at: length, action, name: turn.name});
    }
  }
  cues.push({at: length, action: 'Finish', name: 'Waterfront'});
  const ride = RD.createRide({net, start, plan, goal: length, minutes: Infinity, quiet: true});
  if (saved) {
    const leg = plan.seq.find(l => net.roads[l.road].key === saved.pos?.roadId && l.dir === saved.pos?.dir);
    const road = leg && net.roads[leg.road];
    const s = saved.pos?.s;
    if (!road || saved.worldId !== codec.identity.worldId || saved.revision !== map.revision ||
        saved.course !== course.id || saved.side !== side ||
        !Number.isFinite(s) || s < 0 || s > road.len || !Number.isFinite(saved.clock) || saved.clock < 0)
      throw Error('Incompatible checkpoint');
    const ridden = leg.offset + (leg.dir > 0 ? s : road.len-s);
    if (mountain && ridden === summit.at && leg.offset < summit.at) throw Error('Invalid turnaround');
    if (ridden >= length) throw Error('Completed checkpoint');
    Object.assign(ride, {road:leg.road, dir:leg.dir, s, ridden, clock:saved.clock});
  }
  function climbed() {
    let lo = 0, hi = profile.length - 1;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (profile[mid].at <= ride.ridden) lo = mid;
      else hi = mid;
    }
    const a = profile[lo], b = profile[hi];
    return a.gain + (b.gain-a.gain)*(ride.ridden-a.at)/(b.at-a.at);
  }
  function snapshot() {
    if (ride.done) return null;
    const {road, dir, s} = ride;
    return {...codec.identity, side, course:course.id, clock:ride.clock, pos:codec.encode({road, dir, s})};
  }
  function advance(dt, speed) {
    if (ride.done) return;
    const v = Math.min(RD.MAX_SPEED, Math.max(0, speed));
    const outbound = mountain && ride.ridden < summit.at;
    const remaining = (outbound ? summit.at : length) - ride.ridden;
    const finishing = v * dt >= remaining;
    RD.step(ride, finishing ? remaining/v : dt, v);
    if (outbound && (finishing || ride.ridden >= summit.at)) {
      // Snap to the first return position before saving the lookout stop.
      Object.assign(ride, RN.courseStart(net, course, 'left'), {ridden:summit.at});
      return 'lookout';
    }
    // Land exactly at the start line even with rounding at the last joint.
    if (finishing || ride.done) {
      const finish = mountain ? {...start, dir:-start.dir} : start;
      Object.assign(ride, finish, {done:true, ridden:length});
    }
  }
  const cue = () => cues.find(c => c.at > ride.ridden) ?? cues.at(-1);
  return {ride, side, length, ascent, places, cue, snapshot, advance, summit, climbed:mountain ? climbed : null};
}
