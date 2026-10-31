// «Руки Claude»: панель на сайте чата. Копирует задачу для Claude Code и вставляет отчёт обратно.
// Сама ничего не выполняет и никуда не отправляет — задачу в Claude Code вставляет человек.
(() => {
  if (window.__claudeHands) return;
  window.__claudeHands = true;

  const {
    DEFAULTS, TASK_OPEN, TASK_CLOSE, TASK_RE, TASK_EXAMPLE, MESSAGE_SELECTORS, SEND_SELECTORS,
    normHost, fingerprint, hotkeyLabel, hotkeyMatch,
  } = self.ClaudeHands;
  const HOST = normHost(location.hostname);
  const EXAMPLE_FP = fingerprint(TASK_EXAMPLE);
  const COPIED_KEY = 'claude-hands:copied';

  const CSS = `
    :host { all: initial; --bg: #ffffff; --fg: #1f1f1f; --muted: #6b6b6b; --line: #d9d9d9; --btn: #f4f4f4; --btn-hover: #e8e8e8; --accent: #c96442; }
    @media (prefers-color-scheme: dark) {
      :host { --bg: #262624; --fg: #ececec; --muted: #a0a0a0; --line: #3d3d3a; --btn: #30302e; --btn-hover: #3b3b38; }
    }
    .panel { position: fixed; right: 0; z-index: 2147483647; font: 13px/1.2 system-ui, sans-serif; }
    .body { display: flex; flex-direction: column; gap: 6px; padding: 6px 8px 8px; background: var(--bg); border: 1px solid var(--line); border-right: 0; border-radius: 10px 0 0 10px; box-shadow: 0 4px 16px rgba(0,0,0,.18); }
    .head { display: flex; align-items: center; justify-content: space-between; }
    .grip { padding: 2px 4px; color: var(--muted); cursor: ns-resize; user-select: none; touch-action: none; letter-spacing: -2px; }
    .tab, .collapsed .body { display: none; }
    .collapsed .tab { display: block; padding: 8px 6px; border-right: 0; border-radius: 10px 0 0 10px; }
    button { font: inherit; color: var(--fg); background: var(--btn); border: 1px solid var(--line); border-radius: 7px; padding: 6px 10px; cursor: pointer; white-space: nowrap; }
    button:hover { background: var(--btn-hover); }
    button.ghost { background: none; border: 0; padding: 0 2px; color: var(--muted); font-size: 15px; line-height: 1; }
    .fresh [data-act="copy"], .fresh .tab { border-color: var(--accent); box-shadow: inset 3px 0 0 var(--accent); }
    .toast { position: fixed; right: 16px; bottom: 96px; z-index: 2147483647; max-width: 320px; padding: 10px 12px; font: 13px/1.35 system-ui, sans-serif; color: var(--fg); background: var(--bg); border: 1px solid var(--line); border-left: 3px solid var(--accent); border-radius: 8px; box-shadow: 0 4px 16px rgba(0,0,0,.18); opacity: 0; transition: opacity .2s; pointer-events: none; }
    .toast.show { opacity: 1; }
    .paste { position: fixed; inset: 0; z-index: 2147483647; display: grid; place-items: center; background: rgba(0,0,0,.4); font: 13px/1.4 system-ui, sans-serif; color: var(--fg); }
    .paste .box { width: min(420px, calc(100vw - 32px)); padding: 16px; display: grid; gap: 10px; background: var(--bg); border-radius: 10px; }
    .paste p { margin: 0; }
    .paste textarea { box-sizing: border-box; width: 100%; height: 90px; padding: 8px; font: inherit; color: var(--fg); background: var(--btn); border: 1px solid var(--line); border-radius: 7px; resize: none; }
  `;

  let settings = { ...DEFAULTS };
  let root = null;
  let lastInput = null;
  let toastTimer;
  let watchTimer = null;
  let copiedFp = readCopied();

  const enabled = () => settings.sites.includes(HOST);
  const visible = el => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0; };

  // Следим за новыми задачами в чате, чтобы подсветить кнопку
  const observer = new MutationObserver(() => {
    if (watchTimer) return;
    watchTimer = setTimeout(() => { watchTimer = null; checkFresh(); }, 1500);
  });

  chrome.storage.sync.get(DEFAULTS, s => { settings = s; render(); });
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== 'sync') return;
    for (const [key, change] of Object.entries(changes)) settings[key] = change.newValue ?? DEFAULTS[key];
    render();
  });

  // Запоминаем поле ввода чата, чтобы вставить отчёт туда, даже если фокус ушёл
  document.addEventListener('focusin', e => { if (isEditable(e.target)) lastInput = e.target; }, true);

  window.addEventListener('keydown', e => {
    if (!enabled() || e.repeat) return;
    const action = hotkeyMatch(settings.hotkeys.copy, e) ? copyTask
      : hotkeyMatch(settings.hotkeys.paste, e) ? pasteReport : null;
    if (!action) return;
    e.preventDefault();
    e.stopPropagation();
    action();
  }, true);

  function render() {
    if (!enabled()) {
      observer.disconnect();
      root?.host.remove();
      root = null;
      return;
    }
    if (!root) {
      const host = document.createElement('claude-hands');
      root = host.attachShadow({ mode: 'open' });
      root.innerHTML = `<style>${CSS}</style>
        <div class="panel">
          <button class="tab" data-act="expand" title="Руки Claude">✋</button>
          <div class="body">
            <div class="head">
              <span class="grip" title="Перетащить">⋮⋮</span>
              <button data-act="collapse" class="ghost" title="Свернуть">×</button>
            </div>
            <button data-act="copy">Задача →</button>
            <button data-act="paste">← Отчёт</button>
          </div>
        </div>
        <div class="toast"></div>`;
      // Не даём кнопкам забрать фокус и снять выделение в чате
      root.addEventListener('mousedown', e => { if (e.target.closest('button')) e.preventDefault(); });
      root.addEventListener('click', e => {
        const act = e.target.closest('[data-act]')?.dataset.act;
        if (act === 'copy') copyTask();
        if (act === 'paste') pasteReport();
        if (act === 'collapse' || act === 'expand') chrome.storage.sync.set({ collapsed: act === 'collapse' });
      });
      root.querySelector('.grip').addEventListener('pointerdown', startDrag);
      document.documentElement.append(host);
      observer.observe(document.body, { childList: true, subtree: true, characterData: true });
      checkFresh();
    }
    const panel = root.querySelector('.panel');
    panel.classList.toggle('collapsed', settings.collapsed);
    panel.style.top = `${settings.panelTop}%`;
    root.querySelector('[data-act="copy"]').title = `Скопировать последнюю задачу (${hotkeyLabel(settings.hotkeys.copy)})`;
    root.querySelector('[data-act="paste"]').title = `Вставить отчёт из буфера (${hotkeyLabel(settings.hotkeys.paste)})`;
  }

  function startDrag(e) {
    const grip = e.currentTarget;
    const panel = root.querySelector('.panel');
    const startY = e.clientY;
    const startTop = panel.getBoundingClientRect().top;
    const maxTop = innerHeight - panel.offsetHeight;
    grip.setPointerCapture(e.pointerId);
    const move = ev => { panel.style.top = `${Math.min(Math.max(startTop + ev.clientY - startY, 0), maxTop)}px`; };
    const up = () => {
      grip.removeEventListener('pointermove', move);
      grip.removeEventListener('pointerup', up);
      chrome.storage.sync.set({ panelTop: Math.round(panel.getBoundingClientRect().top / innerHeight * 100) });
    };
    grip.addEventListener('pointermove', move);
    grip.addEventListener('pointerup', up);
  }

  function toast(text) {
    if (!root) return;
    const el = root.querySelector('.toast');
    el.textContent = text;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), 3500);
  }

  // ---------- задача → буфер ----------

  // Последний настоящий блок [ЗАДАЧА] (пример из инструкции не считается)
  function lastMarked(text) {
    const tasks = [...text.matchAll(TASK_RE)]
      .map(m => m[1].trim())
      .filter(task => task && fingerprint(task) !== EXAMPLE_FP);
    return tasks.at(-1) ?? null;
  }

  // Блок [ЗАДАЧА] открыт, но ещё не закрыт — собеседник пишет
  const isWriting = text => text.lastIndexOf(TASK_OPEN) > text.lastIndexOf(TASK_CLOSE);

  function lastMessage() {
    for (const selector of MESSAGE_SELECTORS) {
      const nodes = document.querySelectorAll(selector);
      const text = nodes[nodes.length - 1]?.innerText.trim();
      if (text) return text;
    }
    return null;
  }

  function checkFresh() {
    if (!root) return;
    const text = document.body.innerText;
    const task = isWriting(text) ? null : lastMarked(text);
    root.querySelector('.panel').classList.toggle('fresh', !!task && fingerprint(task) !== copiedFp);
  }

  // Приоритет: выделенный текст → последний блок [ЗАДАЧА] → последнее сообщение собеседника
  async function copyTask() {
    let task = getSelection().toString().trim();
    if (!task) {
      const text = document.body.innerText;
      if (isWriting(text)) return toast('Собеседник ещё пишет задачу — подожди, пока он закончит');
      task = lastMarked(text) ?? lastMessage();
    }
    if (!task) return toast('Не нашёл сообщение. Выдели текст задачи и нажми ещё раз.');
    await writeClipboard(`[ЗАДАЧА ИЗ ЧАТА]\n${task}`);
    copiedFp = fingerprint(task);
    try { sessionStorage.setItem(COPIED_KEY, copiedFp); } catch {}
    checkFresh();
    toast(`Задача скопирована (${task.length} симв.) — вставь её в Claude Code`);
  }

  function readCopied() {
    try { return sessionStorage.getItem(COPIED_KEY); } catch { return null; }
  }

  async function writeClipboard(text) {
    try { await navigator.clipboard.writeText(text); return; } catch {}
    const prev = document.activeElement;
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.cssText = 'position:fixed;top:0;left:0;opacity:0';
    document.body.append(ta);
    ta.select();
    document.execCommand('copy');
    ta.remove();
    prev?.focus?.();
  }

  // ---------- буфер → чат ----------

  async function pasteReport() {
    let text;
    try { text = await navigator.clipboard.readText(); } catch { text = await askPaste(); }
    if (text == null) return;
    if (!text.trim()) return toast('В буфере пусто — скопируй отчёт из Claude Code');
    const input = findInput();
    if (!input) return toast('Не нашёл поле ввода — кликни в него и нажми ещё раз');
    insertText(input, text.trim());
    if (settings.autoSend) setTimeout(() => send(input), 400);
    else toast('Отчёт вставлен — проверь и отправь');
  }

  // Если браузер не дал прочитать буфер — просим вставить вручную в своё поле
  function askPaste() {
    return new Promise(resolve => {
      const box = document.createElement('div');
      box.className = 'paste';
      box.innerHTML = `<div class="box">
          <p>Браузер не дал прочитать буфер. Нажми <b>Ctrl+V</b> в поле ниже.</p>
          <textarea placeholder="Ctrl+V"></textarea>
          <button data-close>Отмена</button>
        </div>`;
      const done = value => { box.remove(); resolve(value); };
      const ta = box.querySelector('textarea');
      ta.addEventListener('paste', e => { e.preventDefault(); done(e.clipboardData.getData('text/plain')); });
      ta.addEventListener('keydown', e => { if (e.key === 'Escape') done(null); });
      box.querySelector('[data-close]').addEventListener('click', () => done(null));
      root.append(box);
      ta.focus();
    });
  }

  function isEditable(el) {
    if (!el || el.disabled || el.readOnly) return false;
    return el.tagName === 'TEXTAREA' || el.isContentEditable || (el.tagName === 'INPUT' && el.type === 'text');
  }

  function findInput() {
    const active = document.activeElement;
    if (isEditable(active)) return active;
    if (lastInput?.isConnected && visible(lastInput)) return lastInput;
    // Иначе — самое нижнее видимое поле ввода на странице
    const candidates = [...document.querySelectorAll('textarea, [contenteditable="true"], [contenteditable=""]')]
      .filter(el => isEditable(el) && visible(el));
    candidates.sort((a, b) => a.getBoundingClientRect().bottom - b.getBoundingClientRect().bottom);
    return candidates.at(-1) ?? null;
  }

  function insertText(el, text) {
    if (document.activeElement !== el) {
      el.focus();
      if (el.isContentEditable) {
        const range = document.createRange();
        range.selectNodeContents(el);
        range.collapse(false);
        getSelection().removeAllRanges();
        getSelection().addRange(range);
      } else {
        el.selectionStart = el.selectionEnd = el.value.length;
      }
    }
    if (el.isContentEditable) {
      // Редакторы чатов (ProseMirror, Quill, Lexical) лучше всего понимают вставку как paste
      const data = new DataTransfer();
      data.setData('text/plain', text);
      const paste = new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true });
      el.dispatchEvent(paste);
      if (paste.defaultPrevented) return;
    }
    if (document.execCommand('insertText', false, text)) return;
    const setter = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), 'value')?.set;
    if (setter) {
      setter.call(el, el.value + text);
      el.dispatchEvent(new Event('input', { bubbles: true }));
    } else {
      el.textContent += text;
    }
  }

  function send(input) {
    const scope = input.closest('form') ?? document;
    for (const selector of SEND_SELECTORS) {
      if (scope === document && selector.includes('submit')) continue;
      const button = [...scope.querySelectorAll(selector)].find(b => !b.disabled && visible(b));
      if (button) return button.click();
    }
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true, cancelable: true }));
  }
})();
