const test = require('node:test');
const assert = require('node:assert/strict');
const { validateMap } = require('../tools/validate-map.cjs');
const example = require('./fixtures/montreal-mini.json');

test('the pilot loop supports reverse traversal of its last road', () => {
  assert.doesNotThrow(() => validateMap(example));
});

function rejects(name, change, expected) {
  test(name, () => {
    const map = structuredClone(example);
    change(map);
    assert.throws(() => validateMap(map), expected);
  });
}

rejects('missing endpoint field', m => { delete m.roads.edges[0].b; }, /road north\.b must be a stable ID/);
rejects('missing referenced endpoint', m => { delete m.roads.nodes.market; }, /road north\.b unknown node market/);
rejects('geometry disagrees with its endpoint', m => { m.roads.edges[0].pts[1] = [0, 1]; }, /geometry/);
rejects('duplicate road IDs', m => { m.roads.edges[1].id = 'north'; }, /duplicate ID north/);
rejects('unsupported version', m => { m.schemaVersion = 2; }, /schemaVersion/);
rejects('another world', m => { m.worldId = 'other'; }, /worldId/);
rejects('inverted longitude', m => { m.island.lon1 = -74; }, /bounds/);
rejects('incomplete water mask', m => { m.island.water.pop(); }, /water row count/);
rejects('missing elevation', m => { m.island.elev[1][0] = null; }, /elev\[1\]\[0\]/);
rejects('out-of-bounds landmark', m => { m.landmarks[0].at = [3, 0]; }, /outside grid/);
rejects('disconnected course', m => { m.courses[0].roads = ['east', 'north', 'diagonal']; }, /disconnected/);
rejects('unknown course for race', m => { m.roles.race = 'missing'; }, /roles.race/);
rejects('open trial route', m => {
  m.courses.push({ id: 'short', start: 'port', end: 'market', loop: false, roads: ['north'] });
  m.roles.trial = 'short';
}, /roles.trial must be a loop/);
rejects('trial start outside the loop', m => {
  m.roads.nodes.extra = [1, 0];
  m.trialStarts.push('extra');
}, /outside trial course/);
