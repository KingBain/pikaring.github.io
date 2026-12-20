// Course distances are horizontal metres. All cues and saves use the same
// oriented sequence as the shared ride engine, including reverse rides.
const landmarks = new Map([
  ['aq-16-23723', 'Old Port'],
  ['aq-85-88215', 'Place d’Armes'],
  ['aq-97-547777', 'Bonsecours Market']
]);

export function circuit(map, side, {roadnet: RN, ride: RD, saveMap}, saved = null) {
  if (!['left','right'].includes(side) || map.worldId !== 'montreal') throw Error('Invalid ride');
  const course = map.courses.find(c => c.id === 'old-port');
  const net = RN.build(map.roads, map.grid);
  const codec = saveMap.create(map, net, RN);
  const plan = RN.coursePlan(net, course, side);
  const start = RN.courseStart(net, course, side);
  const cues = [], places = [];
  let length = 0, ascent = 0;
  for (const [i, leg] of plan.seq.entries()) {
    const r = net.roads[leg.road];
    leg.offset = length;
    if (landmarks.has(r.key)) places.push({name: landmarks.get(r.key), at: length + r.len/2,
      point: RN.pointAt(r, r.len/2)});
    length += r.len;
    ascent += leg.dir > 0 ? r.up : r.down;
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
    const leg = plan.seq.find(l => net.roads[l.road].key === saved.pos?.roadId);
    const road = leg && net.roads[leg.road];
    const s = saved.pos?.s;
    if (!road || saved.worldId !== codec.identity.worldId || saved.revision !== map.revision ||
        saved.course !== course.id || saved.side !== side || saved.pos.dir !== leg.dir ||
        !Number.isFinite(s) || s < 0 || s > road.len || !Number.isFinite(saved.clock) || saved.clock < 0)
      throw Error('Incompatible checkpoint');
    const ridden = leg.offset + (leg.dir > 0 ? s : road.len-s);
    if (ridden >= length) throw Error('Completed checkpoint');
    Object.assign(ride, {road:leg.road, dir:leg.dir, s, ridden, clock:saved.clock});
  }
  function snapshot() {
    if (ride.done) return null;
    const {road, dir, s} = ride;
    return {...codec.identity, side, course:course.id, clock:ride.clock, pos:codec.encode({road, dir, s})};
  }
  function advance(dt, speed) {
    if (ride.done) return;
    const v = Math.min(RD.MAX_SPEED, Math.max(0, speed));
    const remaining = length - ride.ridden;
    const finishing = v * dt >= remaining;
    RD.step(ride, finishing ? remaining/v : dt, v);
    // Land exactly at the start line even with rounding at the last joint.
    if (finishing || ride.done) Object.assign(ride, start, {done:true, ridden:length});
  }
  const cue = () => cues.find(c => c.at > ride.ridden) ?? cues.at(-1);
  return {ride, side, length, ascent, places, cue, snapshot, advance};
}
