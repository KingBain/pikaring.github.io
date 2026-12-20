// Persistent road IDs are independent of the numeric indices used during a ride.
(function (root) {
  function create(map, net, roadnet) {
    const legacy = map.worldId == null && map.revision == null && net.version === 'fl1u3d';
    const worldId = legacy ? 'legacy' : map.worldId;
    const revision = legacy ? net.version : map.revision;
    if (!worldId || !revision) throw new Error('Missing save map identity');
    const identity = { worldId, revision };
    const matches = tag => tag ? tag.worldId === worldId && tag.revision === revision : legacy;
    const ids = map.roads.edges.map(e => legacy ? e.name : e.id);
    const indices = new Map(ids.map((id, i) => [id, i]));
    if (ids.some(id => typeof id !== 'string' || !id) || indices.size !== net.roads.length ||
        ids.length !== net.roads.length) throw new Error('Invalid save road IDs');
    const courses = new Map(map.courses.map(c => [c.id, c]));
    const primary = legacy ? courses.get('around') : courses.get(map.roles.default);
    if (!primary) throw new Error('Missing default course');

    function valid(road, s, dir) {
      return Number.isInteger(road) && !!net.roads[road] && Number.isFinite(s) &&
        s >= 0 && s <= net.roads[road].len && (dir === 1 || dir === -1);
    }

    function encode(pos) {
      if (!pos) return null;
      const { road, ...rest } = pos;
      if (!valid(road, pos.s, pos.dir)) throw new Error('Invalid save position');
      return { ...rest, roadId: ids[road] };
    }

    // Only interpret v1 numbers on the exact network that produced them.
    function restore(snap) {
      const v1 = snap.v === 1;
      const compatible = v1 ? legacy : !!snap.map && matches(snap.map);
      const lookup = key => v1 ? key : indices.get(key);
      function decode(pos) {
        if (!compatible || !pos) return null;
        const { roadId, ...rest } = pos;
        const road = lookup(v1 ? pos.road : roadId);
        return valid(road, pos.s, pos.dir) ? { ...rest, road } : null;
      }
      snap.pos = decode(snap.pos);
      snap.trialStart = decode(snap.trialStart);
      const trial = snap.kind === 'trial';
      const courseId = snap.ghost?.course ?? snap.outing?.course;
      delete snap.positionReset;
      const reset = !snap.pos || (trial && !snap.trialStart) ||
        (!trial && courseId != null && !courses.has(courseId));
      if (reset) {
        const start = roadnet.courseStart(net, primary, 'right');
        if (!valid(start.road, start.s, start.dir)) throw new Error('Invalid default spawn');
        snap.pos = start;
        snap.positionReset = true;
        snap.ghost = trial ? null : { course: primary.id, side: 'right' };
        if (trial) snap.trialStart = { ...start, name: primary.start };
        if (snap.outing) {
          snap.outing.course = trial ? 'trial' : primary.id;
          snap.outing.ghost = snap.ghost;
        }
        snap.rec.ghostFrom = snap.rec.samples.length;
      }
      // Keep FIT coordinates, times and effort, but never credit old road coverage.
      for (const sample of snap.rec.samples) {
        if (sample.rd == null) continue;
        const road = lookup(sample.rd);
        if (compatible && valid(road, sample.rs, sample.rdir)) sample.rd = road;
        else {
          delete sample.rd;
          delete sample.rs;
          delete sample.rdir;
        }
      }
      return snap;
    }

    // Apply the same rules after backup import. Do not rewrite storage on read.
    function settings(value) {
      const keep = matches(value.courseMap) && courses.has(value.courseId);
      return { ...value, courseMap: identity, courseId: keep ? value.courseId : primary.id };
    }

    function badges(value) {
      const c = value?.c || {};
      const known = matches(c.roadMap) && Array.isArray(c.roads) ? c.roads : [];
      const keys = c.roadMap ? known : known.map(i => ids[i]);
      return { ...value, c: { ...c, roadMap: identity, roads: [...new Set(keys.filter(k => indices.has(k)))] } };
    }

    return { identity, ids, encode, restore, settings, badges };
  }
  if (typeof module !== 'undefined' && module.exports) module.exports = { create };
  else root.RQ.saveMap = { create };
})(typeof window !== 'undefined' ? window : globalThis);
