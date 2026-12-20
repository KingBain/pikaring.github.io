(function (root) {
  const DEFAULT_URL = '';
  const shareCore = () => typeof module !== "undefined" && module.exports ? require("../platform/sharecore.js") : root.RQ.shareCore;

  // Drop remote defaults from existing saves without touching local ride history.
  function migrate(settings) {
    if (settings.shareUrl && shareCore().baseUrl(settings.shareUrl)) return false;
    if (!settings.shareUrl && !settings.shareAuto && settings.reportMode === "local") return false;
    settings.shareUrl = DEFAULT_URL;
    settings.shareAuto = false;
    settings.reportMode = "local";
    return true;
  }

  const api = { DEFAULT_URL, migrate };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else (root.RQ = root.RQ || {}).shareCfg = api;
})(typeof window !== 'undefined' ? window : globalThis);
