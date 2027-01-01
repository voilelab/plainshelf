(() => {
  const SHOW_AFTER_MS = 700;

  const MESSAGES = {
    en: {
      downloading: 'Downloading the demo…',
      opening: 'Opening the shelf…',
      hint: 'The whole app runs in your browser, so the first visit takes longest.',
      failed: 'The demo could not be loaded',
      failedHint: 'Check your connection, then try again.',
      retry: 'Try again',
    },
    'zh-Hant': {
      downloading: '正在下載 demo…',
      opening: '正在開啟書架…',
      hint: '整個 app 都在你的瀏覽器裡執行，第一次載入會比較久。',
      failed: 'Demo 載入失敗',
      failedHint: '請檢查網路連線，然後再試一次。',
      retry: '再試一次',
    },
  };

  const messages = () => MESSAGES[document.documentElement.lang] ?? MESSAGES.en;

  function element(tag, css, ...children) {
    const el = document.createElement(tag);
    el.style.cssText = css;
    el.append(...children);
    return el;
  }

  const label = element('strong', '');
  label.id = 'plainshelf-demo-loading-label';
  const percentText = element('span', 'font-variant-numeric:tabular-nums');
  const fill = element('div', 'height:100%;width:0;border-radius:3px;background:#8a5a14');
  const track = element('div', 'height:6px;margin:10px 0;border-radius:3px;background:#d1d5db;overflow:hidden', fill);
  track.setAttribute('role', 'progressbar');
  track.setAttribute('aria-labelledby', label.id);
  const hint = element('div', 'font-size:12px;color:#4b5563');
  const retry = element('button', 'display:none;margin-top:12px;font:inherit;padding:6px 14px;border-radius:6px;' +
    'border:1px solid #9aa4b2;background:#fff;color:#1f2937;cursor:pointer');
  retry.type = 'button';
  retry.id = 'plainshelf-demo-retry';
  retry.addEventListener('click', () => location.reload());
  const card = element('div', 'position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);z-index:2147483646;' +
    'width:min(340px,calc(100vw - 32px));box-sizing:border-box;padding:16px;border-radius:10px;background:#f3f4f6;' +
    'box-shadow:0 2px 12px rgba(0,0,0,.25);font:14px system-ui,sans-serif;color:#1f2937',
  element('div', 'display:flex;justify-content:space-between;gap:12px', label, percentText), track, hint, retry);
  card.id = 'plainshelf-demo-loading';

  let percent = 0;
  let failed = false;

  function renderFailure() {
    label.textContent = messages().failed;
    percentText.textContent = '';
    track.style.display = 'none';
    hint.style.marginTop = '6px';
    hint.textContent = messages().failedHint;
    retry.style.display = 'block';
    retry.textContent = messages().retry;
    card.setAttribute('role', 'alert');
  }

  function render() {
    if (failed) {
      renderFailure();
      return;
    }
    label.textContent = percent < 100 ? messages().downloading : messages().opening;
    percentText.textContent = percent < 100 ? `${percent}%` : '';
    hint.textContent = messages().hint;
    fill.style.width = `${percent}%`;
    track.setAttribute('aria-valuenow', String(percent));
  }

  const { progressEvent, startupEndEvent } = window.plainshelfDemo;
  const langObserver = new MutationObserver(render);
  let showTimer;

  function show() {
    render();
    langObserver.observe(document.documentElement, { attributeFilter: ['lang'] });
    (document.body ?? document.documentElement).append(card);
  }

  function onProgress({ detail }) {
    percent = detail;
    showTimer ??= setTimeout(show, SHOW_AFTER_MS);
    if (card.isConnected) render();
  }

  addEventListener(progressEvent, onProgress);
  addEventListener(startupEndEvent, ({ detail }) => {
    removeEventListener(progressEvent, onProgress);
    clearTimeout(showTimer);
    failed = detail.failed;
    if (failed) {
      show();
      return;
    }
    langObserver.disconnect();
    card.remove();
  });
})();
