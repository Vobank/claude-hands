// Общая логика без API браузера: её используют content.js, popup.js, background.js и тесты.
self.ClaudeHands ??= (() => {
  // Сайты, где панель работает сразу. Совпадают с content_scripts в manifest.json (это проверяет тест).
  const DEFAULT_SITES = [
    'claude.ai',
    'chatgpt.com',
    'chat.openai.com',
    'gemini.google.com',
    'chat.deepseek.com',
    'grok.com',
    'perplexity.ai',
    'chat.mistral.ai',
    'copilot.microsoft.com',
    'poe.com',
    'chat.qwen.ai',
  ];

  // Блок задачи: [ЗАДАЧА]…[/ЗАДАЧА] или [TASK]…[/TASK]
  const TASK_RE = /\[(?:ЗАДАЧА|TASK)\]([\s\S]*?)\[\/(?:ЗАДАЧА|TASK)\]/g;
  const OPEN_RE = /\[(?:ЗАДАЧА|TASK)\]/g;
  const CLOSE_RE = /\[\/(?:ЗАДАЧА|TASK)\]/g;

  const lastIndexOf = (text, re) => {
    let index = -1;
    for (const match of text.matchAll(re)) index = match.index;
    return index;
  };

  // Отпечаток текста без пробелов: innerText и рендер markdown расставляют их по-разному
  const fingerprint = text => text.replace(/\s+/g, '');

  const normHost = host => host.toLowerCase().replace(/^www\./, '');
  const isPlainHost = host => /^[\d.]+$|^localhost$|^\[/.test(host);

  return {
    DEFAULT_SITES,
    DEFAULTS: {
      sites: DEFAULT_SITES,
      autoSend: false,
      collapsed: false,
      panelTop: 45, // положение панели, % высоты окна
      hotkeys: {
        copy: { code: 'KeyX', alt: true, shift: true },
        paste: { code: 'KeyV', alt: true, shift: true },
      },
    },
    CONTENT_SCRIPTS: ['shared.js', 'content.js'],

    // Последнее сообщение собеседника, если блока задачи нет (от точных к общим)
    MESSAGE_SELECTORS: [
      '[data-message-author-role="assistant"]', // ChatGPT
      '.font-claude-response',                   // Claude
      '.font-claude-message',
      '[data-testid="assistant-message"]',
      'model-response message-content',          // Gemini
      '.ds-markdown',                            // DeepSeek
      '.prose',
      '[class*="markdown"]',
    ],

    // Кнопка отправки для режима «сразу отправлять» (по приоритету)
    SEND_SELECTORS: [
      'button[data-testid="send-button"]',
      'button[aria-label*="send" i]',
      'button[aria-label*="отправ" i]',
      'button[type="submit"]',
    ],

    normHost,
    fingerprint,

    // Последний настоящий блок задачи; примеры из инструкции (ignore) пропускаются
    findLastTask(text, ignore = []) {
      const skip = new Set(ignore.map(fingerprint));
      const tasks = [...text.matchAll(TASK_RE)]
        .map(match => match[1].trim())
        .filter(task => task && !skip.has(fingerprint(task)));
      return tasks.at(-1) ?? null;
    },

    // Блок задачи открыт, но ещё не закрыт — собеседник пишет
    isWriting: text => lastIndexOf(text, OPEN_RE) > lastIndexOf(text, CLOSE_RE),

    // Шаблоны разрешений и динамических content scripts для сайта, добавленного пользователем
    originsFor: host => (isPlainHost(host) ? [`*://${host}/*`] : [`*://${host}/*`, `*://www.${host}/*`]),
    hostFromOrigin: origin => normHost(origin.replace(/^[^:]+:\/\//, '').replace(/\/.*$/, '')),

    format: (template, ...args) => template.replace(/\{(\d)\}/g, (_, i) => args[i] ?? ''),

    hotkeyLabel: k => [
      k.ctrl && 'Ctrl', k.alt && 'Alt', k.shift && 'Shift', k.meta && 'Win',
      k.code.replace(/^(Key|Digit)/, ''),
    ].filter(Boolean).join('+'),

    hotkeyMatch: (k, e) => e.code === k.code && e.ctrlKey === !!k.ctrl && e.altKey === !!k.alt
      && e.shiftKey === !!k.shift && e.metaKey === !!k.meta,
  };
})();
