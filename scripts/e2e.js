// E2E: грузит расширение в headless Chrome (CDP через pipe) и проверяет панель на локальной странице чата.
// Прогоняет ru/en и два вида поля ввода (contenteditable и textarea).
//   npm run e2e                  — проверки
//   npm run screenshots          — проверки + скриншоты в docs/
// Путь к Chrome можно задать через CHROME_PATH.
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const os = require('node:os');

const ROOT = path.join(__dirname, '..');
const SHOTS = process.argv.includes('--screenshots') ? path.join(ROOT, 'docs') : null;
const CHROME = process.env.CHROME_PATH ?? {
  win32: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  darwin: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  linux: '/usr/bin/google-chrome',
}[process.platform];

const sleep = ms => new Promise(r => setTimeout(r, ms));
const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');

const TEXT = {
  ru: {
    user: 'Нужно разобраться со структурой моего сайта и обновить зависимости.',
    assistant: 'Сначала посмотрю, что лежит в проекте.\n\n[ЗАДАЧА]\nВ папке ~/projects/site выведи дерево файлов (2 уровня) и содержимое package.json. В отчёте — дерево и список зависимостей с версиями.\n[/ЗАДАЧА]',
    placeholder: 'Напишите сообщение…',
    report: '[ОТЧЁТ]\nДерево: src/, public/, package.json. Зависимостей: 12.\n[/ОТЧЁТ]',
    header: '[ЗАДАЧА ИЗ ЧАТА]',
    copyLabel: 'Задача →',
    popupHeading: 'Горячие клавиши',
  },
  en: {
    user: 'I need to understand how my website is structured and update its dependencies.',
    assistant: "First, let's see what's in the project.\n\n[TASK]\nIn ~/projects/site, print the file tree (2 levels) and the contents of package.json. In the report, include the tree and the list of dependencies with versions.\n[/TASK]",
    placeholder: 'Write a message…',
    report: '[REPORT]\nTree: src/, public/, package.json. 12 dependencies.\n[/REPORT]',
    header: '[TASK FROM CHAT]',
    copyLabel: 'Task →',
    popupHeading: 'Hotkeys',
  },
};

const chatPage = (text, inputKind) => `<!doctype html><html><head><meta charset="utf-8"><title>Chat</title><style>
  body { margin: 0; font: 15px/1.55 -apple-system, 'Segoe UI', Roboto, sans-serif; background: #f7f7f5; color: #1f1f1f; }
  main { max-width: 720px; margin: 0 auto; padding: 32px 24px 140px; }
  .msg { white-space: pre-wrap; margin: 0 0 22px; }
  .user { margin-left: auto; max-width: 80%; width: fit-content; background: #ebe9e4; padding: 10px 14px; border-radius: 14px; }
  .composer { position: fixed; left: 50%; bottom: 24px; transform: translateX(-50%); width: min(720px, calc(100% - 48px)); display: flex; gap: 8px; align-items: flex-end; background: #fff; border: 1px solid #ddd; border-radius: 16px; padding: 10px 10px 10px 16px; box-shadow: 0 2px 10px rgba(0,0,0,.06); }
  #input { flex: 1; min-height: 24px; max-height: 160px; overflow: auto; outline: none; border: 0; font: inherit; resize: none; white-space: pre-wrap; }
  #input:empty::before { content: attr(data-placeholder); color: #999; }
  .send { border: 0; background: #1f1f1f; color: #fff; border-radius: 10px; width: 34px; height: 34px; font-size: 16px; }
</style></head><body><main>
  <div class="msg user">${esc(text.user)}</div>
  <div class="msg assistant" data-message-author-role="assistant">${esc(text.assistant)}</div>
</main>
<form class="composer" onsubmit="event.preventDefault(); window.__sent = true;">
  ${inputKind === 'textarea'
    ? `<textarea id="input" rows="1" placeholder="${esc(text.placeholder)}"></textarea>`
    : `<div id="input" contenteditable="true" data-placeholder="${esc(text.placeholder)}"></div>`}
  <button class="send" type="submit" aria-label="Send">↑</button>
</form></body></html>`;

// Копия расширения, которой разрешён локальный тестовый сайт
function prepareExtension() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'claude-hands-ext-'));
  for (const name of ['manifest.json', 'shared.js', 'content.js', 'background.js', 'popup.html', 'popup.js', 'icons', '_locales']) {
    fs.cpSync(path.join(ROOT, name), path.join(dir, name), { recursive: true });
  }
  const manifest = JSON.parse(fs.readFileSync(path.join(dir, 'manifest.json'), 'utf8'));
  manifest.content_scripts[0].matches.push('http://127.0.0.1/*');
  fs.writeFileSync(path.join(dir, 'manifest.json'), JSON.stringify(manifest));
  return dir;
}

// Минимальный клиент CDP поверх --remote-debugging-pipe
function launchChrome(lang) {
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'claude-hands-profile-'));
  const proc = spawn(CHROME, [
    '--headless=new', `--user-data-dir=${profile}`, '--remote-debugging-pipe', '--enable-unsafe-extension-debugging',
    '--no-first-run', '--no-default-browser-check', `--lang=${lang}`, `--accept-lang=${lang}`, '--window-size=1000,600',
    ...(process.env.CI ? ['--no-sandbox'] : []),
    'about:blank',
  ], { stdio: ['ignore', 'ignore', 'ignore', 'pipe', 'pipe'] });

  let nextId = 1;
  let buffer = '';
  const pending = new Map();
  const events = [];
  proc.stdio[4].on('data', chunk => {
    buffer += chunk.toString('utf8');
    let end;
    while ((end = buffer.indexOf('\0')) >= 0) {
      const msg = JSON.parse(buffer.slice(0, end));
      buffer = buffer.slice(end + 1);
      const call = pending.get(msg.id);
      if (!call) { events.push(msg); continue; }
      pending.delete(msg.id);
      msg.error ? call.reject(new Error(`${call.method}: ${msg.error.message}`)) : call.resolve(msg.result);
    }
  });

  const send = (method, params = {}, sessionId) => new Promise((resolve, reject) => {
    const id = nextId++;
    pending.set(id, { resolve, reject, method });
    proc.stdio[3].write(JSON.stringify({ id, method, params, sessionId }) + '\0');
  });
  const evaluate = async (session, expression) => {
    const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }, session);
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
    return r.result.value;
  };
  const attach = async targetId => (await send('Target.attachToTarget', { targetId, flatten: true })).sessionId;
  const press = async (session, code, modifiers) => {
    const base = { code, key: code.slice(3), modifiers, windowsVirtualKeyCode: code.charCodeAt(3) };
    await send('Input.dispatchKeyEvent', { type: 'rawKeyDown', ...base }, session);
    await send('Input.dispatchKeyEvent', { type: 'keyUp', ...base }, session);
  };
  // Профиль удаляем только после выхода Chrome: до этого он ещё дописывает файлы
  const exited = new Promise(resolve => proc.once('exit', resolve));
  const close = async () => {
    proc.kill();
    await exited;
    try { fs.rmSync(profile, { recursive: true, force: true, maxRetries: 5 }); } catch { /* best effort cleanup */ }
  };
  return { send, evaluate, attach, press, events, close };
}

async function runCase(lang, inputKind, extDir) {
  const text = TEXT[lang];
  const results = [];
  const check = (name, ok, detail = '') => {
    results.push(ok);
    console.log(`  ${ok ? '✔' : '✘'} ${name}${!ok && detail ? ` — ${detail}` : ''}`);
  };
  const ALT_SHIFT = 1 | 8;

  const server = http.createServer((req, res) => {
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
    res.end(chatPage(text, inputKind));
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const url = `http://127.0.0.1:${server.address().port}/`;
  const chrome = launchChrome(lang);
  const { send, evaluate, attach, press } = chrome;
  const panel = expr => `(p => ${expr})(document.querySelector('claude-hands')?.shadowRoot?.querySelector('.panel'))`;

  try {
    const { id } = await send('Extensions.loadUnpacked', { path: extDir });
    check('extension loads', !!id);

    // Сервис-воркер поднялся — значит, манифест и background.js без ошибок
    let worker;
    for (let i = 0; i < 40 && !worker; i++) {
      const { targetInfos } = await send('Target.getTargets');
      worker = targetInfos.find(t => t.type === 'service_worker' && t.url === `chrome-extension://${id}/background.js`);
      if (!worker) await sleep(250);
    }
    check('background service worker starts', !!worker);
    const sw = await attach(worker.targetId);
    const setSites = change => evaluate(sw, `chrome.storage.sync.get(self.ClaudeHands.DEFAULTS).then(s => chrome.storage.sync.set({ sites: ${change} }))`);
    await setSites(`[...s.sites, '127.0.0.1']`);
    check('dynamic script sync works', Array.isArray(await evaluate(sw, 'chrome.scripting.getRegisteredContentScripts()')));

    await send('Browser.grantPermissions', { permissions: ['clipboardReadWrite', 'clipboardSanitizedWrite'], origin: url.slice(0, -1) });
    const page = await attach((await send('Target.createTarget', { url: 'about:blank' })).targetId);
    await send('Runtime.enable', {}, page);
    await send('Emulation.setFocusEmulationEnabled', { enabled: true }, page);
    await send('Emulation.setDeviceMetricsOverride', { width: 1000, height: 600, deviceScaleFactor: 1, mobile: false }, page);
    await send('Page.navigate', { url }, page);
    await sleep(2500);
    const shot = async name => {
      if (!SHOTS || inputKind !== 'editable') return;
      const { data } = await send('Page.captureScreenshot', { format: 'png' }, page);
      fs.writeFileSync(path.join(SHOTS, `${name}-${lang}.png`), Buffer.from(data, 'base64'));
    };

    check('panel is injected', await evaluate(page, panel('!!p')));
    check('panel is localized', await evaluate(page, panel(`p.querySelector('[data-act=copy]').textContent`)) === text.copyLabel);
    check('panel follows the light page theme', await evaluate(page, `document.querySelector('claude-hands').dataset.theme`) === 'light');
    check('new task is highlighted', await evaluate(page, panel(`p.classList.contains('fresh')`)));
    await shot('task');

    await press(page, 'KeyX', ALT_SHIFT);
    await sleep(600);
    const copied = await evaluate(page, 'navigator.clipboard.readText()');
    check('Alt+Shift+X copies the task with header and report request',
      copied.startsWith(text.header) && copied.includes('package.json') && /\[(ОТЧЁТ|REPORT)\]/.test(copied), JSON.stringify(copied));
    check('only the task block is copied', !copied.includes(text.user) && !/\[\/?(ЗАДАЧА|TASK)\]/.test(copied), JSON.stringify(copied));
    check('highlight clears after copy', !(await evaluate(page, panel(`p.classList.contains('fresh')`))));

    await evaluate(page, `navigator.clipboard.writeText(${JSON.stringify(text.report)})`);
    await press(page, 'KeyV', ALT_SHIFT);
    await sleep(800);
    const inserted = await evaluate(page, `(el => el.value ?? el.innerText)(document.getElementById('input'))`);
    const norm = s => s.replace(/\s+/g, ' ').trim();
    check('Alt+Shift+V pastes the report into the chat input', norm(inserted) === norm(text.report), JSON.stringify(inserted));
    check('report is not sent without auto-send', !(await evaluate(page, '!!window.__sent')));
    await shot('report');

    await evaluate(sw, 'chrome.storage.sync.set({ autoSend: true })');
    await evaluate(page, `(el => { if (el.value !== undefined) el.value = ''; else el.textContent = ''; })(document.getElementById('input'))`);
    await press(page, 'KeyV', ALT_SHIFT);
    await sleep(1000);
    check('auto-send clicks the send button', await evaluate(page, '!!window.__sent'));

    await evaluate(page, `document.body.style.background = 'transparent'; document.documentElement.style.background = '#1e1e1e'`);
    await sleep(2000);
    check('panel switches to a dark page theme', await evaluate(page, `document.querySelector('claude-hands').dataset.theme`) === 'dark');

    await evaluate(sw, 'chrome.storage.sync.set({ collapsed: true })');
    await sleep(300);
    check('panel collapses', await evaluate(page, panel(`p.classList.contains('collapsed')`)));
    await setSites(`s.sites.filter(h => h !== '127.0.0.1')`);
    await sleep(300);
    check('panel disappears when the site is disabled', await evaluate(page, `!document.querySelector('claude-hands')`));

    const popup = await attach((await send('Target.createTarget', { url: `chrome-extension://${id}/popup.html` })).targetId);
    await send('Runtime.enable', {}, popup);
    await sleep(800);
    const popupText = await evaluate(popup, 'document.body.textContent');
    check('popup renders localized text and hotkeys',
      popupText.includes(text.popupHeading) && popupText.includes('Alt+Shift+X') && popupText.includes('Alt+Shift+V'));

    const exceptions = chrome.events.filter(e => e.method === 'Runtime.exceptionThrown');
    check('no uncaught exceptions', exceptions.length === 0,
      exceptions.map(e => e.params.exceptionDetails.exception?.description).join('; '));
  } catch (e) {
    check('run without errors', false, e.message);
  } finally {
    server.close();
    await chrome.close();
  }
  return results;
}

(async () => {
  if (!CHROME || !fs.existsSync(CHROME)) {
    console.error(`Chrome not found${CHROME ? ` at ${CHROME}` : ''}. Set CHROME_PATH.`);
    process.exit(1);
  }
  if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
  const extDir = prepareExtension();
  const all = [];
  for (const lang of ['ru', 'en']) {
    for (const inputKind of ['editable', 'textarea']) {
      console.log(`${lang} / ${inputKind}`);
      all.push(...await runCase(lang, inputKind, extDir));
    }
  }
  fs.rmSync(extDir, { recursive: true, force: true });
  const failed = all.filter(ok => !ok).length;
  console.log(`\n${all.length - failed}/${all.length} checks passed`);
  process.exit(failed ? 1 : 0);
})();
