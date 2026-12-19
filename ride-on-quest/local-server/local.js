// Loaded by the loopback server only, after the platform scripts and before app.js.
(() => {
  const { shareCfg, i18n } = window.RQ;
  const origin = location.origin;
  shareCfg.DEFAULT_URL = origin;
  const migrate = shareCfg.migrate;
  shareCfg.migrate = settings => {
    // An imported save may still point to the public server. Keep an explicit opt-out.
    const url = settings.shareUrl === '' ? '' : origin;
    const changed = migrate(settings);
    if (settings.shareUrl === url) return changed;
    settings.shareUrl = url;
    return true;
  };

  const url = document.querySelector('#share-url');
  url.addEventListener('change', () => { url.value = url.value.trim() ? origin : ''; }, true);
  url.placeholder = origin;
  url.removeAttribute('data-i18n-ph');
  function hint(key, en, ja) {
    const field = document.querySelector('[data-i18n="' + key + '"]');
    if (field) field.textContent = ja;
    i18n.add('en', { [key]: en });
    i18n.add('ja', { [key]: ja });
  }
  hint('set.shareHint',
    'Ghosts stay on this PC. Other browser profiles on this PC can ride with them. Clear the URL to turn off sharing and reports. Enter the local address to turn them back on.',
    'ゴーストはこのパソコン内のブラウザ同士で共有します。URL を空にすると共有とレポートが止まります。再開するときはローカルの URL を入力してください。');
  hint('set.reportHint',
    'This PC creates the adventure log and monthly report offline. A keeps ride summaries in your browser. B also saves them in the local database.',
    '冒険記と月のレポートはこのパソコンで作ります。A は走りのまとめをブラウザだけに、B はローカルのデータベースにも保存します。');

  const button = document.createElement('button');
  const note = document.createElement('p');
  const translate = (en, ja) => i18n.lang === 'ja' ? ja : en;
  button.type = 'button';
  button.textContent = translate('Back up save and database on this PC', '記録とデータベースをこのパソコンに保存');
  note.className = 'hint';
  note.setAttribute('role', 'status');
  note.textContent = translate('Includes private ride data and sharing keys. Finish your ride first.',
    '走行データと共有の合言葉を含みます。走り終わってから保存してください。');
  document.querySelector('#backup-file').after(button, note);
  button.onclick = async () => {
    button.disabled = true;
    note.textContent = translate('Saving…', '保存中…');
    try {
      const { backup, platform } = window.RQ;
      const stored = await platform.backupGet();
      const ls = backup.collectLs(window.__rq?.store ?? window.localStorage);
      const save = backup.build({ ...stored, ls, from: platform.kind });
      const response = await fetch('/backup', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: backup.toText(save),
      });
      if (!response.ok) throw new Error('Backup failed');
      const { folder } = await response.json();
      note.textContent = translate('Saved in the data folder under ', 'データフォルダ内に保存しました ') + 'backups/' + folder;
    } catch {
      note.textContent = translate('Backup failed. Use Export save data and check available disk space.',
        '保存に失敗しました。記録を書き出して、ディスクの空き容量を確認してください。');
    } finally {
      button.disabled = false;
    }
  };
})();
