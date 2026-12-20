/* 走っている途中の控え（2026-11-10 試走の指摘「間違ってリロードを押してしまったら、それまでの走りはどうなるのか」→ ユーザー判断 85B）。
   旅・女王の試練の間、数秒ごとに、記録（1 秒ごとの点）と旅の進みを localStorage に書いておく。読み直して開いたら
   「続きから走る／ここまでを保存する（FIT とまとめ）／捨てる」を選ぶ（app.js）。
   置き場所：localStorage（Electron 版もブラウザ版も。Electron の localStorage はディスクに残り、ほかの記録 rq.* と同じ所）。
   - rq.resume      … 控えの本体（旅の進み・位置・その日の走りの区切りなど。記録の点は入れない）
   - rq.resume.c<slot><i> … 記録の点を CHUNK 個ずつ、列に分けて（埋まった塊は 1 回だけ書く。書くのは最後の塊だけなので、長い旅でも軽い）
   1 時間で 200〜300 KB ほど（スマホの Bluefy〔WebKit〕の localStorage の上限 5 MB に入る）。書けなかったら（上限）その回はあきらめ、走りは止めない。
   画面に触らない（storage を渡す）。node のテストで確かめる（tests/resume.test.js）。 */
(function (root) {
  const KEY = 'rq.resume', CHUNK = 600, V = 2;
  const MAX_AGE_MS = 24 * 3600 * 1000;   // これより古い控えは出さない（次の日まで残っていたら捨てる）
  const MIN_SAMPLES = 30;                // 30 秒より短い走りは、聞かずに捨てる
  const COLS = ['t', 'p', 'c', 'hr', 's', 'd', 'k', 'lat', 'lon', 'alt', 'rd', 'rs', 'rdir'];

  // 記録の点 → 列（t は t0 からの ms）
  function packSamples(samples, t0, from = 0, to = samples.length) {
    const o = {};
    for (const c of COLS) o[c] = [];
    for (let i = from; i < to; i++) { const s = samples[i]; for (const c of COLS) o[c].push(c === 't' ? s.t - t0 : s[c] === undefined ? null : s[c]); }
    return o;
  }
  function unpackSamples(cols, t0, into = []) {
    const n = (cols && cols.t || []).length;
    for (let i = 0; i < n; i++) {
      const s = { t: t0 + cols.t[i], p: cols.p[i], c: cols.c[i], hr: cols.hr[i], s: cols.s[i], d: cols.d[i], k: cols.k[i] };
      if (cols.lat && cols.lat[i] != null) { s.lat = cols.lat[i]; s.lon = cols.lon[i]; s.alt = cols.alt[i]; s.rd = cols.rd[i]; s.rs = cols.rs[i]; s.rdir = cols.rdir[i]; }
      into.push(s);
    }
    return into;
  }

  // 旅の状態（course.js の run）を JSON にできる形へ：関数（rng・areaNow・talkPages）と、別に持つ話の記録（talkLog）を除く
  const SKIP = new Set(['rng', 'areaNow', 'talkPages', 'talkLog']);
  function packRun(run) {
    if (!run) return null;
    return JSON.parse(JSON.stringify(run, (k, v) => (typeof v === 'function' || (SKIP.has(k)) ? undefined : v)));
  }
  // 戻す：関数を入れ直す。戦闘の途中だったら、その戦闘ははじめから（戦闘の中の進みは控えない）
  function unpackRun(o, { rng = Math.random, areaNow = null, talkLog = null } = {}) {
    if (!o) return null;
    const run = { ...o, rng, areaNow, talkLog };
    if (run.endPlan == null) delete run.endPlan;   // Infinity は JSON で null になる（app.js は endPlan || Infinity で読む）
    return run;
  }

  // 書く。st：{ kind: 'quest'|'trial', rec, run, ... }。書いた塊の数を覚えておく（w.chunks）ので、同じ塊は書き直さない。返り値：書けたか
  // Stage a new writer's chunks separately. Commit the header last, so a failed
  // first save after migration cannot destroy the only readable v1 snapshot.
  function save(storage, st, w, map) {
    const { rec, run, pos, trialStart, ...rest } = st;
    if (!rec || !Array.isArray(rec.samples)) return false;
    const n = rec.samples.length, full = Math.floor(n / CHUNK);
    const fresh = w.t0 !== rec.t0;
    const staged = [];
    try {
      let previous;
      if (fresh) {
        const raw = storage.getItem(KEY);
        try { previous = JSON.parse(raw); } catch (_) { /* A corrupt header must not disable future saves. */ }
      }
      const slot = fresh ? (previous?.slot === 'a' ? 'b' : 'a') : w.slot;
      const header = JSON.stringify({ ...rest, positionReset: undefined, v: V, map: map.identity, slot,
        pos: map.encode(pos), trialStart: map.encode(trialStart),
        at: st.at || Date.now(), n, chunks: full + 1,
        rec: { t0: rec.t0, pauseMs: rec.pauseMs, dist: rec.dist, date: +rec.date, acc: rec.acc,
          ghostFrom: rec.ghostFrom || 0, sim: !!rec.sim }, run: packRun(run) });
      for (let i = fresh ? 0 : w.chunks; i <= full; i++) {
        const cols = packSamples(rec.samples, rec.t0, i * CHUNK, Math.min(n, (i + 1) * CHUNK));
        cols.rd = cols.rd.map(index => index == null ? null : map.ids[index]);
        const key = KEY + '.c' + slot + i;
        storage.setItem(key, JSON.stringify(cols));
        if (fresh) staged.push(key);
      }
      storage.setItem(KEY, header);
      Object.assign(w, { chunks: full, t0: rec.t0, slot });
      if (fresh) clear(storage, true, slot);
      return true;
    } catch (_) {
      // Free any partially staged copy without touching the committed slot.
      for (const key of staged) {
        try { storage.removeItem(key); } catch (_) { /* Storage unavailable. */ }
      }
      return false;
    }
  }

  function validRun(run) {
    if (!run || typeof run.heroId !== 'string' || !Array.isArray(run.stats?.battles)) return false;
    return run.done === true || ['field', 'battle'].includes(run.seg?.type);
  }

  // Decode without writing. A rejected snapshot stays available for recovery.
  function load(storage, now, map) {
    try {
      const o = JSON.parse(storage.getItem(KEY));
      if (!o || ![1, V].includes(o.v) || !Number.isFinite(o.at) || now - o.at >= MAX_AGE_MS ||
          !Number.isFinite(o.rec?.t0) || !Number.isFinite(o.rec.dist) ||
          !Number.isFinite(o.rec.date) || (o.outing && !Array.isArray(o.outing.parts)) ||
          !Number.isSafeInteger(o.n) || o.n < 0 || o.chunks !== Math.floor(o.n / CHUNK) + 1 ||
          !['trial', 'quest'].includes(o.kind) || (o.kind === 'quest' && !validRun(o.run)) ||
          (o.v === V && !['a', 'b'].includes(o.slot))) return null;
      const samples = [], slot = o.v === 1 ? '' : o.slot;
      for (let i = 0; i < o.chunks; i++) {
        const cols = JSON.parse(storage.getItem(KEY + '.c' + slot + i));
        const needed = Math.min(CHUNK, o.n - samples.length);
        if (!COLS.every(k => Array.isArray(cols?.[k]) && cols[k].length >= needed &&
            cols[k].length === cols.t.length && cols[k].length <= CHUNK)) return null;
        unpackSamples(cols, o.rec.t0, samples);
      }
      const rec = { ...o.rec, samples: samples.slice(0, o.n), date: new Date(o.rec.date),
        acc: o.rec.acc || { p: 0, c: 0, hr: 0, s: 0, n: 0 }, pauseMs: o.rec.pauseMs || 0 };
      if (o.rec.ghostFrom > 0) rec.ghostFrom = Math.min(o.rec.ghostFrom, rec.samples.length);
      return map.restore({ ...o, rec });
    } catch (_) { return null; }
  }

  function forMap(map) {
    return { ...api, save: (storage, st, w = {}) => save(storage, st, w, map),
      load: (storage, now = Date.now()) => load(storage, now, map) };
  }
  // 聞く値うちがあるか（短すぎる走りは聞かずに捨てる）
  const worthAsking = snap => !!snap && snap.rec.samples.length >= MIN_SAMPLES;
  // 続きから走れるか：旅の途中（試練・試練のあとの 1 戦・走りきったあとは、ここまでを保存するか捨てるだけ）
  const canContinue = snap => !!snap && snap.kind === 'quest' && !!snap.run && !snap.run.done && !snap.run.trial && !!snap.run.seg;

  // 消す（onlyChunks：記録の点の塊だけ消す）
  function clear(storage, onlyChunks = false, keepSlot = null) {
    try {
      const ks = [];
      for (let i = 0; i < storage.length; i++) {
        const k = storage.key(i);
        if (k && k.startsWith(KEY + '.c') && (!keepSlot || !k.startsWith(KEY + '.c' + keepSlot))) ks.push(k);
      }
      ks.forEach(k => storage.removeItem(k));
      if (!onlyChunks) storage.removeItem(KEY);
    } catch (e) { /* 読めない localStorage（プライベートなど）は何もしない */ }
  }

  // 読み直すまでの時間を、一時停止と同じく記録の時刻のすき間にする（FIT ではタイマーの停止。1 つの FIT のまま）
  function bridgeGap(rec, now = Date.now()) {
    const nextT = rec.t0 + rec.samples.length * 1000 + rec.pauseMs;
    if (now > nextT) rec.pauseMs += now - nextT;
    return rec;
  }

  // まとめのあとの保存（2026-11-11 見直し A1）：FIT を書けたら（save が成り立ったら）控えを消す。失敗したら控えは残す（次に開いたとき「ここまでを保存する」でやり直せる）。
  // t0：その走りの始まり。控えが別の走りに替わっていたら（保存の途中で次の走りを始めた）、消さない。返り値：{ ok, r（save の返り値）| error }
  async function saveThenClear(storage, t0, save) {
    let r;
    try { r = await save(); } catch (e) { return { ok: false, error: (e && e.message) || String(e) }; }
    try { const o = JSON.parse(storage.getItem(KEY) || 'null'); if (o && o.rec && o.rec.t0 === t0) clear(storage); } catch (e) { /* 読めない localStorage は何もしない */ }
    return { ok: true, r };
  }

  const api = { KEY, saveThenClear, CHUNK, MAX_AGE_MS, MIN_SAMPLES, packSamples, unpackSamples, packRun, unpackRun, forMap, clear, worthAsking, canContinue, bridgeGap };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else (root.RQ = root.RQ || {}).resume = api;
})(typeof window !== 'undefined' ? window : globalThis);
