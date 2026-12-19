import { createHash, randomBytes } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';

export class RequestError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export function check(condition, message = 'invalid record') {
  if (!condition) throw new RequestError(422, message);
}

const digest = key => createHash('sha256').update(key).digest('hex');
const positive = n => Number.isFinite(n) && n > 0;
const label = (s, max) => typeof s === 'string' && s.trim() && s.length <= max && !/[\x00-\x1f<>]/.test(s);
export const month = s => typeof s === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(s);

function checkGhost(g) {
  check(g.v === 1 && label(g.net, 64) && label(g.course, 64) && label(g.name, 64));
  check(label(g.hero, 32) && ['left', 'right'].includes(g.side) && positive(g.sec));
  check(Array.isArray(g.route) && g.route.length > 0 && g.route.length <= 600);
  for (const r of g.route) {
    check(Array.isArray(r) && r.length === 2 && label(r[0], 128) && [1, -1].includes(r[1]));
  }
  check(Array.isArray(g.pts) && g.pts.length >= 2 && g.pts.length <= 8000);
  let previous = 0;
  for (const p of g.pts) {
    check(Array.isArray(p) && p.length === 3 && p.every(Number.isFinite));
    // Two points can have the same timestamp at a junction.
    check(p[0] >= previous && p[0] <= g.sec && Number.isInteger(p[1]) && p[1] >= 0 && p[1] < g.route.length);
    previous = p[0];
  }
  // Allow-list fields. Raw samples and extra rider information never enter the ghost table.
  const { v, net, course, hero, name, side, sec, route, pts } = g;
  const record = { v, net, course, hero, name, side, sec, route, pts };
  if (g.race != null) {
    const { laps, time } = g.race;
    check(Number.isSafeInteger(laps) && laps > 0 && positive(time));
    record.race = { laps, time };
  }
  return record;
}

function checkRide(r) {
  check(r.v === 1 && Number.isSafeInteger(r.start) && r.start > 0 && positive(r.sec));
  check(typeof r.day === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(r.day)
    && Number.isFinite(Date.parse(r.day)) && new Date(r.day).toISOString().startsWith(r.day));
  check(r.kind == null || label(r.kind, 32));
  const out = { v: r.v, start: r.start, day: r.day, kind: r.kind, sec: r.sec };
  for (const field of ['ftp', 'hrMax', 'km', 'avgP', 'np', 'IF', 'tss', 'kj']) {
    check(r[field] == null || Number.isFinite(r[field]));
    out[field] = r[field];
  }
  for (const [field, size] of [['zones', 7], ['hrZones', 5]]) {
    const values = r[field];
    check(values == null || (Array.isArray(values) && values.length === size && values.every(Number.isFinite)));
    out[field] = values;
  }
  function metrics(value, fields) {
    if (value == null) return null;
    check(typeof value === 'object' && !Array.isArray(value));
    return Object.fromEntries(fields.map(key => {
      check(value[key] == null || Number.isFinite(value[key]));
      return [key, value[key]];
    }));
  }
  out.hr = metrics(r.hr, ['avg', 'max']);
  out.peaks = metrics(r.peaks, ['s5', 'm1', 'm5', 'm20']);
  out.steady = metrics(r.steady, ['sec', 'p', 'hr', 'ef']);
  out.drift = metrics(r.drift, ['min', 'pct']);
  if (out.drift) {
    out.drift.first = metrics(r.drift.first, ['p', 'hr']);
    out.drift.second = metrics(r.drift.second, ['p', 'hr']);
  }
  return out;
}

export function ownerKey(key) {
  if (!/^[0-9a-f]{32,64}$/.test(key ?? '')) throw new RequestError(401, 'invalid owner key');
  return digest(key);
}

export function openRecords(filename) {
  const db = new DatabaseSync(filename);
  db.exec('PRAGMA busy_timeout=3000; PRAGMA trusted_schema=OFF;');
  db.exec([
    'CREATE TABLE IF NOT EXISTS ghosts (id TEXT UNIQUE, key_hash TEXT, created INTEGER, net TEXT, course TEXT, side TEXT, laps INTEGER, seconds REAL, payload TEXT)',
    'CREATE INDEX IF NOT EXISTS lookup ON ghosts(net, course, laps, side, created)',
    'CREATE TABLE IF NOT EXISTS rides (owner TEXT, start INTEGER, month TEXT, payload TEXT, PRIMARY KEY(owner, start))',
  ].join(';\n'));

  return {
    close() { db.close(); },
    addGhost(input) {
      const g = checkGhost(input);
      const id = randomBytes(12).toString('hex');
      const key = randomBytes(32).toString('hex');
      db.prepare('INSERT INTO ghosts VALUES (?, ?, unixepoch(), ?, ?, ?, ?, ?, ?)')
        .run(id, digest(key), g.net, g.course, g.side, g.race?.laps ?? null, g.race?.time ?? null, JSON.stringify(g));
      return { id, key };
    },
    ghosts(params, race) {
      const net = params.get('net'), course = params.get('course'), side = params.get('dir');
      const max = race ? 30 : 20;
      const limit = Number(params.get('limit') ?? (race ? 12 : 10));
      check(label(net, 64) && label(course, 64) && Number.isSafeInteger(limit) && limit > 0, 'invalid search');
      const select = 'SELECT id, created, payload FROM ghosts WHERE net=? AND course=? ';
      let rows;
      if (race) {
        const laps = Number(params.get('laps')), near = Number(params.get('near'));
        check(Number.isSafeInteger(laps) && laps > 0 && params.has('near') && Number.isFinite(near) && near >= 0);
        rows = db.prepare(select + 'AND laps=? ORDER BY abs(seconds - ?), rowid DESC LIMIT ?')
          .all(net, course, laps, near, Math.min(limit, max));
      } else {
        check(side === null || ['left', 'right'].includes(side));
        rows = db.prepare(select + 'AND laps IS NULL AND (? IS NULL OR side=?) ORDER BY rowid DESC LIMIT ?')
          .all(net, course, side, side, Math.min(limit, max));
      }
      return rows.map(({ id, created, payload }) => ({ id, created, ...JSON.parse(payload) }));
    },
    deleteGhost(id, key) {
      if (!db.prepare('SELECT 1 FROM ghosts WHERE id=?').get(id)) throw new RequestError(404, 'unknown ghost');
      if (!key || !db.prepare('DELETE FROM ghosts WHERE id=? AND key_hash=?').run(id, digest(key)).changes) {
        throw new RequestError(403, 'invalid deletion key');
      }
    },
    saveRide(owner, input) {
      const ride = checkRide(input);
      db.prepare('INSERT OR REPLACE INTO rides VALUES (?, ?, ?, ?)')
        .run(owner, ride.start, ride.day.slice(0, 7), JSON.stringify(ride));
    },
    rides(owner, from, to) {
      check(month(from) && month(to) && from <= to, 'invalid month range');
      return db.prepare('SELECT payload FROM rides WHERE owner=? AND month BETWEEN ? AND ? ORDER BY start DESC')
        .all(owner, from, to).map(row => JSON.parse(row.payload));
    },
    deleteRides(owner) {
      return db.prepare('DELETE FROM rides WHERE owner=?').run(owner).changes;
    },
  };
}
