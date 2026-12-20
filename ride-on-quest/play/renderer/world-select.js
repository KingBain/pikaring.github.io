// The PIN preserves the query. Never install the island package in a city boot.
if (new URLSearchParams(location.search).get('world') === 'montreal') {
  window.RQ = window.RQ || {};
  const prefix = 'rq.montreal.aq-b39a483b7c14b2bf.';
  RQ.experiment = {prefix, storage() {
    const store = window.localStorage;
    const keys = () => Object.keys(store).filter(k => k.startsWith(prefix));
    return {
      get length() { return keys().length; },
      key(i) { return keys()[i]?.slice(prefix.length) ?? null; },
      getItem: k => store.getItem(prefix+k),
      setItem: (k,v) => store.setItem(prefix+k,v),
      removeItem: k => store.removeItem(prefix+k)
    };
  }};
} else {
  document.write('<script src="../assets/map/map-data.js"><\/script>');
}
