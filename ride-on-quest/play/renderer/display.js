// Keep the whole document in fullscreen, including the trainer controls and dialogs.
(() => {
  const root = document.documentElement;
  if (!document.fullscreenEnabled || !root.requestFullscreen || !document.exitFullscreen) return;

  const ja = window.RQ?.i18n?.lang === 'ja';
  const installedFull = matchMedia('(display-mode: fullscreen)');
  const controls = ['#settings h2', '#b-resume'].map(selector => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'fullscreen-toggle';
    const error = document.createElement('span');
    error.className = 'hint';
    error.setAttribute('role', 'status');
    error.hidden = true;
    document.querySelector(selector).after(button, error);

    button.onclick = async () => {
      error.hidden = true;
      try {
        if (document.fullscreenElement) await document.exitFullscreen();
        else await root.requestFullscreen();
      } catch {
        error.textContent = ja ? '全画面表示を切り替えられません。' : 'The browser couldn’t switch fullscreen mode.';
        error.hidden = false;
      }
    };
    return button;
  });

  function sync() {
    const active = !!document.fullscreenElement;
    for (const button of controls) {
      // An installed window can already be fullscreen without a Fullscreen API session.
      button.hidden = installedFull.matches && !active;
      button.textContent = active
        ? (ja ? '全画面表示を終了' : 'Exit fullscreen')
        : (ja ? '全画面表示' : 'Enter fullscreen');
    }
  }
  document.addEventListener('fullscreenchange', sync);
  installedFull.addEventListener('change', sync);
  sync();
})();
