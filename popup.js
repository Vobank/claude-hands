const { DEFAULT_SITES, DEFAULTS, normHost, originsFor, format, hotkeyLabel } = self.ClaudeHands;
const t = (key, ...args) => format(chrome.i18n.getMessage(key), ...args);
const $ = id => document.getElementById(id);
const keyButtons = [...document.querySelectorAll('.key')];
let recording = null;

document.documentElement.lang = chrome.i18n.getUILanguage();
for (const el of document.querySelectorAll('[data-i18n]')) el.textContent = t(el.dataset.i18n);
$('version').textContent = `v${chrome.runtime.getManifest().version}`;

const getSettings = () => chrome.storage.sync.get(DEFAULTS);

async function setSite(host, on) {
  const { sites } = await getSettings();
  await chrome.storage.sync.set({ sites: on ? [...new Set([...sites, host])] : sites.filter(s => s !== host) });
}

function showKeys(hotkeys) {
  for (const b of keyButtons) b.textContent = hotkeyLabel(hotkeys[b.dataset.key]);
}

chrome.tabs.query({ active: true, currentWindow: true }, async ([tab]) => {
  const settings = await getSettings();
  let host = null;
  try {
    const url = new URL(tab.url);
    if (url.protocol.startsWith('http')) host = normHost(url.hostname);
  } catch { /* best effort */ }

  $('host').textContent = host ?? t('popupUnsupported');
  $('site').disabled = !host;
  $('site').checked = !!host && settings.sites.includes(host);
  $('autosend').checked = settings.autoSend;
  showKeys(settings.hotkeys);

  $('site').onchange = () => {
    const on = $('site').checked;
    if (DEFAULT_SITES.includes(host)) return setSite(host, on);
    const origins = originsFor(host);
    if (!on) {
      setSite(host, false);
      chrome.permissions.remove({ origins });
      return;
    }
    // Свой сайт: просим доступ только к нему; панель в открытых вкладках подключит background.js
    chrome.permissions.request({ origins }, granted => {
      if (granted) setSite(host, true);
      else $('site').checked = false;
    });
  };
  $('autosend').onchange = () => chrome.storage.sync.set({ autoSend: $('autosend').checked });
});

// ---------- запись горячих клавиш ----------

for (const b of keyButtons) {
  b.onclick = () => {
    if (recording) stopRecording();
    recording = b;
    b.classList.add('rec');
    b.textContent = t('popupRecording');
  };
}

async function stopRecording() {
  recording?.classList.remove('rec');
  recording = null;
  showKeys((await getSettings()).hotkeys);
}

document.addEventListener('keydown', async e => {
  if (!recording) return;
  e.preventDefault();
  if (e.code === 'Escape') return stopRecording();
  if (/^(Control|Alt|Shift|Meta)/.test(e.code)) return;
  if (!e.ctrlKey && !e.altKey) {
    recording.textContent = t('popupNeedModifier');
    return;
  }
  const button = recording;
  const key = { code: e.code, ctrl: e.ctrlKey, alt: e.altKey, shift: e.shiftKey, meta: e.metaKey };
  const { hotkeys } = await getSettings();
  const name = button.dataset.key;
  const other = name === 'copy' ? 'paste' : 'copy';
  if (hotkeyLabel(hotkeys[other]) === hotkeyLabel(key)) {
    button.textContent = t('popupTaken');
    return;
  }
  await chrome.storage.sync.set({ hotkeys: { ...hotkeys, [name]: key } });
  stopRecording();
});

$('instr').onclick = async () => {
  await navigator.clipboard.writeText(t('instruction', t('taskExample')));
  $('instr').textContent = t('popupInstructionDone');
};
