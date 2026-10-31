// Фоновый скрипт: подключает панель к сайтам, которые пользователь добавил сам.
// Встроенные чаты подключены статически в manifest.json; для остальных доступ запрашивается по одному сайту.
importScripts('shared.js');

const { DEFAULT_SITES, DEFAULTS, CONTENT_SCRIPTS, originsFor, hostFromOrigin } = self.ClaudeHands;

// Синхронизации идут строго по очереди, иначе регистрация скриптов может задвоиться
let queue = Promise.resolve();
const scheduleSync = () => { queue = queue.then(syncScripts).catch(console.error); };

// Регистрируем content script ровно для своих сайтов, на которые есть разрешение
async function syncScripts() {
  const { sites } = await chrome.storage.sync.get(DEFAULTS);
  const { origins = [] } = await chrome.permissions.getAll();
  const granted = new Set(origins.map(hostFromOrigin));
  const wanted = sites.filter(host => !DEFAULT_SITES.includes(host) && granted.has(host));

  const registered = await chrome.scripting.getRegisteredContentScripts();
  if (registered.length) await chrome.scripting.unregisterContentScripts({ ids: registered.map(s => s.id) });
  if (wanted.length) {
    await chrome.scripting.registerContentScripts(wanted.map(host => ({
      id: `site-${host}`,
      matches: originsFor(host),
      js: CONTENT_SCRIPTS,
      runAt: 'document_idle',
    })));
  }
}

chrome.runtime.onInstalled.addListener(scheduleSync);
chrome.runtime.onStartup.addListener(scheduleSync);
chrome.permissions.onRemoved.addListener(scheduleSync);
chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'sync' && changes.sites) scheduleSync();
});

// Доступ выдан из окна настроек: включаем сайт и сразу показываем панель в открытых вкладках
chrome.permissions.onAdded.addListener(async ({ origins = [] }) => {
  const hosts = [...new Set(origins.map(hostFromOrigin))].filter(host => !DEFAULT_SITES.includes(host));
  if (!hosts.length) return;
  const { sites } = await chrome.storage.sync.get(DEFAULTS);
  await chrome.storage.sync.set({ sites: [...new Set([...sites, ...hosts])] });
  const tabs = await chrome.tabs.query({ url: hosts.flatMap(originsFor) });
  for (const tab of tabs) {
    chrome.scripting.executeScript({ target: { tabId: tab.id }, files: CONTENT_SCRIPTS }).catch(() => {});
  }
});
