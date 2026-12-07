(() => {
  const ZIP_URL = '/_demo/shelf.zip';
  const MAX_IMPORT_BYTES = 512 << 20;

  function button(label, onClick) {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = label;
    b.style.cssText = 'font:inherit;padding:4px 10px;border-radius:6px;border:1px solid #9aa4b2;background:#fff;color:#1f2937;cursor:pointer';
    b.addEventListener('click', onClick);
    return b;
  }

  async function exportShelf() {
    const res = await window.plainshelfRequest({ method: 'GET', url: ZIP_URL, headers: {} });
    if (res.status !== 200) {
      alert(`Export failed: ${new TextDecoder().decode(res.body)}`);
      return;
    }
    const url = URL.createObjectURL(new Blob([res.body], { type: 'application/zip' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `plainshelf-${new Date().toISOString().slice(0, 10)}.zip`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function importShelf() {
    // File input activation requires transient user activation (WHATWG HTML,
    // https://html.spec.whatwg.org/multipage/input.html#file-upload-state-(type=file)).
    // Open the picker before storage checks can outlive that activation.
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.zip,application/zip';
    input.addEventListener('change', async () => {
      const file = input.files?.[0];
      if (!file) return;

      if (!(await window.plainshelfDemo.hasStorage())) {
        alert('This browser cannot keep the demo shelf (no OPFS), so an imported shelf would be lost on reload.');
        return;
      }
      if (file.size > MAX_IMPORT_BYTES) {
        alert('Import failed: the zip is larger than 512 MiB.');
        return;
      }
      if (!confirm(`Replace every book in this demo with "${file.name}"?`)) return;
      const body = new Uint8Array(await file.arrayBuffer());
      const res = await window.plainshelfRequest({
        method: 'PUT', url: ZIP_URL, headers: { 'Content-Type': 'application/zip' }, body,
      });
      if (res.status !== 204) {
        alert(`Import failed: ${new TextDecoder().decode(res.body)}`);
        return;
      }
      await window.plainshelfReloadAll();
    });
    input.click();
  }

  const DISMISS_KEY = 'plainshelf-demo-persist-dismissed';
  const demo = window.plainshelfDemo;

  function dismissed() {
    try { return localStorage.getItem(DISMISS_KEY) === '1'; } catch { return false; }
  }

  function dismiss() {
    try { localStorage.setItem(DISMISS_KEY, '1'); } catch {  }
  }

  function setShown(el, visible) {
    el.style.display = visible ? 'flex' : 'none';
  }

  async function refresh(note, prompt, setAlert) {
    if (!(await demo.hasStorage())) {
      note.textContent = 'Not saved: this browser has no storage for the demo, so a reload starts over.';
      note.style.color = '#92400e';
      note.style.fontWeight = '600';
      setShown(prompt, false);
      setAlert(true);
      return;
    }
    const kept = await demo.persisted();
    note.textContent = kept
      ? 'Kept in this browser, which has agreed not to clear it. Export to keep a copy elsewhere.'
      : 'Kept only in this browser, which may clear it. Export to keep a copy.';
    const showsDeclineMessage = !kept && prompt.dataset.declined === '1';
    if (!showsDeclineMessage) setShown(prompt, !kept && demo.canPersist() && !dismissed());
    setAlert(prompt.style.display !== 'none');
  }

  function persistPrompt(onDone) {
    const prompt = document.createElement('div');
    prompt.id = 'plainshelf-demo-persist';
    prompt.style.cssText = 'flex-basis:100%;display:none;flex-wrap:wrap;gap:6px;align-items:center;font-size:12px';
    const text = document.createElement('span');
    text.style.flexBasis = '100%';
    text.textContent = 'Ask the browser to keep this shelf, so it is not cleared when space runs low?';
    const keep = button('Keep this shelf', async () => {
      keep.disabled = true;
      const granted = await demo.persist().catch(() => false);
      keep.disabled = false;
      if (granted) return onDone();
      prompt.dataset.declined = '1';
      text.textContent = 'The browser declined. Some browsers agree only for a bookmarked, installed or often visited site. You can ask again in Settings.';
      dismiss();
      keep.remove();
      later.textContent = 'OK';
    });
    const later = button('Not now', () => {
      dismiss();
      setShown(prompt, false);
      onDone();
    });
    prompt.append(text, keep, later);
    return prompt;
  }

  function toggleButton() {
    const toggle = document.createElement('button');
    toggle.type = 'button';
    toggle.id = 'plainshelf-demo-toggle';
    toggle.setAttribute('aria-controls', 'plainshelf-demo-panel');
    toggle.style.cssText = 'font:inherit;font-weight:600;display:flex;align-items:center;gap:6px;padding:4px 8px;' +
      'border:0;border-radius:6px;background:transparent;color:inherit;cursor:pointer';
    const label = document.createElement('span');
    label.textContent = 'Demo';
    const dot = document.createElement('span');
    dot.id = 'plainshelf-demo-alert';
    dot.setAttribute('aria-hidden', 'true');
    dot.style.cssText = 'display:none;width:8px;height:8px;border-radius:50%;background:#d97706';
    const caret = document.createElement('span');
    caret.setAttribute('aria-hidden', 'true');
    caret.style.fontSize = '10px';
    toggle.append(label, dot, caret);
    return { toggle, dot, caret };
  }

  function mount() {
    const bar = document.createElement('div');
    bar.id = 'plainshelf-demo-bar';
    bar.setAttribute('role', 'toolbar');
    bar.setAttribute('aria-label', 'Demo shelf');
    bar.style.cssText = 'position:fixed;right:12px;bottom:12px;z-index:2147483647;display:flex;flex-wrap:wrap;gap:6px;align-items:center;' +
      'max-width:min(360px,calc(100vw - 24px));box-sizing:border-box;' +
      'padding:4px;border-radius:8px;background:rgba(243,244,246,.95);box-shadow:0 1px 4px rgba(0,0,0,.2);font:13px system-ui,sans-serif;color:#1f2937';
    const { toggle, dot, caret } = toggleButton();
    const panel = document.createElement('div');
    panel.id = 'plainshelf-demo-panel';
    panel.style.cssText = 'flex-basis:100%;flex-wrap:wrap;gap:6px;align-items:center;padding:0 4px 4px';
    const note = document.createElement('span');
    note.id = 'plainshelf-demo-note';
    note.textContent = 'Kept only in this browser, which may clear it. Export to keep a copy.';
    note.style.cssText = 'flex-basis:100%;font-size:12px;color:#4b5563';
    const setOpen = (open) => {
      setShown(panel, open);
      toggle.setAttribute('aria-expanded', String(open));
      caret.textContent = open ? '\u25BE' : '\u25B4';
    };
    toggle.addEventListener('click', () => setOpen(toggle.getAttribute('aria-expanded') !== 'true'));
    const setAlert = (on) => { dot.style.display = on ? 'inline-block' : 'none'; };
    const update = () => refresh(note, prompt, setAlert).catch(() => {});
    const prompt = persistPrompt(update);
    panel.append(button('Export shelf', exportShelf), button('Import shelf…', importShelf), note, prompt);
    bar.append(toggle, panel);
    setOpen(!matchMedia('(max-width: 600px)').matches);
    document.body.append(bar);
    addEventListener(demo.persistEvent, update);
    update();
  }

  if (document.body) mount();
  else document.addEventListener('DOMContentLoaded', mount);
})();
