// Проверки целостности расширения: манифест, файлы, локализация
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

globalThis.self = globalThis;
require('../shared.js');
const H = self.ClaudeHands;

const ROOT = path.join(__dirname, '..');
const read = file => fs.readFileSync(path.join(ROOT, file), 'utf8');
const manifest = JSON.parse(read('manifest.json'));
const locales = fs.readdirSync(path.join(ROOT, '_locales'));
const messages = Object.fromEntries(locales.map(l => [l, JSON.parse(read(`_locales/${l}/messages.json`))]));

test('package.json and manifest.json versions match', () => {
  assert.equal(JSON.parse(read('package.json')).version, manifest.version);
});

test('every file referenced by the manifest exists', () => {
  const files = [
    manifest.background.service_worker,
    manifest.action.default_popup,
    ...Object.values(manifest.icons),
    ...Object.values(manifest.action.default_icon),
    ...manifest.content_scripts.flatMap(s => s.js),
  ];
  for (const file of files) assert.ok(fs.existsSync(path.join(ROOT, file)), `missing ${file}`);
});

test('built-in chats in shared.js match static content scripts', () => {
  const [script] = manifest.content_scripts;
  assert.deepEqual(script.js, H.CONTENT_SCRIPTS);
  for (const host of H.DEFAULT_SITES) {
    assert.ok(script.matches.includes(`https://${host}/*`), `${host} is not in content_scripts.matches`);
  }
  for (const pattern of script.matches) {
    const host = H.hostFromOrigin(pattern);
    assert.ok(H.DEFAULT_SITES.includes(host), `${pattern} is not in DEFAULT_SITES`);
  }
});

test('extension does not request access to all sites at install', () => {
  assert.equal(manifest.host_permissions, undefined);
  assert.ok(!manifest.content_scripts.some(s => s.matches.includes('<all_urls>')));
});

test('default locale exists and all locales have the same keys', () => {
  assert.ok(locales.includes(manifest.default_locale));
  const reference = Object.keys(messages[manifest.default_locale]).sort();
  for (const locale of locales) assert.deepEqual(Object.keys(messages[locale]).sort(), reference, locale);
});

test('every message used in code exists', () => {
  const used = new Set();
  for (const file of ['content.js', 'popup.js']) {
    for (const [, key] of read(file).matchAll(/\bt\('(\w+)'/g)) used.add(key);
  }
  for (const [, key] of read('popup.html').matchAll(/data-i18n="(\w+)"/g)) used.add(key);
  for (const [, key] of JSON.stringify(manifest).matchAll(/__MSG_(\w+)__/g)) used.add(key);
  for (const key of used) {
    for (const locale of locales) assert.ok(messages[locale][key], `${locale}: missing "${key}"`);
  }
});

test('instruction example in every locale is skipped as a task', () => {
  for (const locale of locales) {
    const { instruction, taskExample } = messages[locale];
    const text = H.format(instruction.message, taskExample.message);
    assert.equal(H.findLastTask(text, [taskExample.message]), null, locale);
    assert.equal(H.isWriting(text), false, locale);
  }
});
