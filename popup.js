const { DEFAULTS, INSTRUCTION, normHost, hotkeyLabel } = self.ClaudeHands;
const $ = id => document.getElementById(id);
const keyButtons = [...document.querySelectorAll('.key')];
let recording = null;

const getSettings = () => chrome.storage.sync.get(DEFAULTS);

function showKeys(hotkeys) {
  for (const b of keyButtons) b.textContent = hotkeyLabel(hotkeys[b.dataset.key]);
}

chrome.tabs.query({ active: true, currentWindow: true }, async ([tab]) => {
  const settings = await getSettings();
  let host = null;
  try {
    const url = new URL(tab.url);
    if (url.protocol.startsWith('http')) host = normHost(url.hostname);
  } catch {}

  $('host').textContent = host ?? '— страница не поддерживается';
  $('site').disabled = !host;
  $('site').checked = !!host && settings.sites.includes(host);
  $('autosend').checked = settings.autoSend;
  showKeys(settings.hotkeys);

  $('site').onchange = async () => {
    const { sites } = await getSettings();
    const next = $('site').checked ? [...new Set([...sites, host])] : sites.filter(s => s !== host);
    chrome.storage.sync.set({ sites: next });
  };
  $('autosend').onchange = () => chrome.storage.sync.set({ autoSend: $('autosend').checked });
});

// ---------- запись горячих клавиш ----------

for (const b of keyButtons) {
  b.onclick = () => {
    if (recording) stopRecording();
    recording = b;
    b.classList.add('rec');
    b.textContent = 'Нажми сочетание…';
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
    recording.textContent = 'Нужен Ctrl или Alt';
    return;
  }
  const key = { code: e.code, ctrl: e.ctrlKey, alt: e.altKey, shift: e.shiftKey, meta: e.metaKey };
  const { hotkeys } = await getSettings();
  const name = recording.dataset.key;
  const other = name === 'copy' ? 'paste' : 'copy';
  if (hotkeyLabel(hotkeys[other]) === hotkeyLabel(key)) {
    recording.textContent = 'Уже занято';
    return;
  }
  await chrome.storage.sync.set({ hotkeys: { ...hotkeys, [name]: key } });
  stopRecording();
});

$('instr').onclick = async () => {
  await navigator.clipboard.writeText(INSTRUCTION);
  $('instr').textContent = 'Скопировано ✓ — вставь в чат';
};
