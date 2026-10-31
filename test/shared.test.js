const { test } = require('node:test');
const assert = require('node:assert/strict');

globalThis.self = globalThis;
require('../shared.js');
const H = self.ClaudeHands;

test('findLastTask returns the last complete task, trimmed', () => {
  const page = 'intro [ЗАДАЧА] first [/ЗАДАЧА] reply [ЗАДАЧА]\n  second line\n[/ЗАДАЧА] tail';
  assert.equal(H.findLastTask(page), 'second line');
});

test('findLastTask understands English markers', () => {
  assert.equal(H.findLastTask('[TASK]\nrun tests\n[/TASK]'), 'run tests');
});

test('findLastTask skips the instruction example regardless of whitespace', () => {
  const example = 'Goal, relevant paths and data.';
  const page = `[TASK]\nreal task\n[/TASK] later [TASK]\nGoal,  relevant\npaths and data.\n[/TASK]`;
  assert.equal(H.findLastTask(page, [example]), 'real task');
  assert.equal(H.findLastTask(`[TASK]${example}[/TASK]`, [example]), null);
});

test('findLastTask ignores empty blocks and pages without tasks', () => {
  assert.equal(H.findLastTask('[ЗАДАЧА]   [/ЗАДАЧА]'), null);
  assert.equal(H.findLastTask('just a chat'), null);
});

test('payload and report headers are not task markers', () => {
  const page = '[ЗАДАЧА ИЗ ЧАТА] [TASK FROM CHAT] [ОТЧЁТ] done [/ОТЧЁТ]';
  assert.equal(H.findLastTask(page), null);
  assert.equal(H.isWriting(page), false);
});

test('isWriting detects an unfinished task block', () => {
  assert.equal(H.isWriting('[TASK] done [/TASK] then [TASK] still typ'), true);
  assert.equal(H.isWriting('[ЗАДАЧА] done [/ЗАДАЧА]'), false);
  assert.equal(H.isWriting('no tasks'), false);
});

test('hotkeyLabel formats shortcuts', () => {
  assert.equal(H.hotkeyLabel(H.DEFAULTS.hotkeys.copy), 'Alt+Shift+X');
  assert.equal(H.hotkeyLabel({ code: 'Digit1', ctrl: true }), 'Ctrl+1');
});

test('hotkeyMatch requires exact modifiers', () => {
  const key = { code: 'KeyX', alt: true, shift: true };
  const event = { code: 'KeyX', altKey: true, shiftKey: true, ctrlKey: false, metaKey: false };
  assert.equal(H.hotkeyMatch(key, event), true);
  assert.equal(H.hotkeyMatch(key, { ...event, ctrlKey: true }), false);
  assert.equal(H.hotkeyMatch(key, { ...event, code: 'KeyC' }), false);
});

test('originsFor and hostFromOrigin round-trip', () => {
  assert.deepEqual(H.originsFor('example.com'), ['*://example.com/*', '*://www.example.com/*']);
  assert.deepEqual(H.originsFor('localhost'), ['*://localhost/*']);
  for (const origin of H.originsFor('example.com')) assert.equal(H.hostFromOrigin(origin), 'example.com');
  assert.equal(H.hostFromOrigin('https://www.Perplexity.ai/*'), 'perplexity.ai');
});

test('format substitutes numbered placeholders', () => {
  assert.equal(H.format('{0} of {1}', 1, 2), '1 of 2');
  assert.equal(H.format('no args {0}'), 'no args ');
});
