// Loaded in the private installation only, before app.js reads the saved settings.
(() => {
  const { shareCfg, i18n } = window.RQ;
  const base = new URL('.', document.currentScript.src).href.replace(/\/$/, '');
  const migrate = shareCfg.migrate;
  shareCfg.DEFAULT_URL = base;
  shareCfg.migrate = settings => {
    const url = settings.shareUrl === '' ? '' : base;
    const changed = migrate(settings);
    if (settings.shareUrl === url) return changed;
    settings.shareUrl = url;
    return true;
  };
  const url = document.querySelector('#share-url');
  url.addEventListener('change', () => { url.value = url.value.trim() ? base : ''; }, true);
  url.placeholder = base;
  url.removeAttribute('data-i18n-ph');

  function hint(key, en, ja) {
    const field = document.querySelector('[data-i18n="' + key + '"]');
    if (field) field.textContent = ja;
    i18n.add('en', { [key]: en });
    i18n.add('ja', { [key]: ja });
  }
  hint('set.shareHint',
    'This private host keeps shared route ghosts and race times. Clear the URL to disable sharing and reports. Enter the address again to restore them.',
    'このサーバーにゴーストとレース記録を保存します。URL を空にすると共有とレポートが止まります。再開するには URL を入力してください。');
  hint('set.reportHint',
    'Your host formats the adventure log and monthly report without AI. A keeps ride summaries in this browser. B also stores summaries including power and heart rate in the private database.',
    '冒険記と月のレポートはこのサーバーで作成します。A は記録をブラウザだけに、B はパワーや心拍を含む走行のまとめをサーバーにも保存します。');
  const translate = (en, ja) => i18n.lang === 'ja' ? ja : en;
  const button = document.createElement('button');
  button.type = 'button';
  button.id = 'host-backup';
  button.textContent = translate('Download save and database', '記録とデータベースをダウンロード');
  const note = document.createElement('p');
  note.className = 'hint';
  note.setAttribute('role', 'status');
  note.textContent = translate('Finish your ride first. The ZIP includes private records and sharing keys.',
    '走り終わってから保存してください。ZIP には走行データと共有の合言葉が含まれます。');
  document.querySelector('#backup-file').after(button, note);

  button.onclick = async () => {
    button.disabled = true;
    note.textContent = translate('Preparing backup…', '保存中…');
    try {
      const { backup, platform, zip } = window.RQ;
      const ls = backup.collectLs(window.__rq?.store ?? window.localStorage);
      const profile = backup.build({ ...await platform.backupGet(), ls, from: platform.kind });
      // Keep progress and sharing keys in the browser. Download only the server tables.
      const response = await fetch(base + '/backup', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}', redirect: 'error',
      });
      if (!response.ok) throw new Error('Backup failed');
      const sql = new Uint8Array(await response.arrayBuffer());
      if (!new TextDecoder().decode(sql.slice(-64)).endsWith('COMMIT;\n-- End of ride backup\n')) {
        throw new Error('Incomplete download');
      }
      const bytes = zip.makeZip([
        { name: 'save.json', data: new TextEncoder().encode(backup.toText(profile)) },
        { name: 'database.sql', data: sql },
      ]);
      const link = document.createElement('a');
      link.href = URL.createObjectURL(new Blob([bytes], { type: 'application/zip' }));
      link.download = backup.fileName().replace('.json', '.zip');
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 60000);
      note.textContent = translate('Check your downloads for ', 'ダウンロードを確認してください ') + link.download;
    } catch {
      note.textContent = translate('Download failed. Export your save separately and check the host.',
        'ダウンロードに失敗しました。記録を書き出してサーバーを確認してください。');
    } finally {
      button.disabled = false;
    }
  };
})();
