(function (root) {
  const PAGES = {
    play: 'https://kingbain.github.io/ride-on-quest/play/',
    guide: '../../guide/battle.html',
    privacy: '../../privacy-game.html',
    terms: '../../terms.html',
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = PAGES;
  else (root.RQ = root.RQ || {}).pages = PAGES;
})(typeof window !== 'undefined' ? window : globalThis);
