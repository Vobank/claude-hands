// Общие настройки для content.js и popup.js
const TASK_EXAMPLE = 'Цель, нужные пути и данные, что считается готовым результатом и что прислать в отчёте.';

self.ClaudeHands = {
  DEFAULTS: {
    sites: [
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
    ],
    autoSend: false,
    collapsed: false,
    panelTop: 45, // положение панели, % высоты окна
    hotkeys: {
      copy: { code: 'KeyX', alt: true, shift: true },
      paste: { code: 'KeyV', alt: true, shift: true },
    },
  },

  // Блок задачи, который собеседник пишет по INSTRUCTION
  TASK_OPEN: '[ЗАДАЧА]',
  TASK_CLOSE: '[/ЗАДАЧА]',
  TASK_RE: /\[ЗАДАЧА\]([\s\S]*?)\[\/ЗАДАЧА\]/g,
  TASK_EXAMPLE,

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

  normHost: host => host.replace(/^www\./, ''),

  // Отпечаток текста без пробелов: innerText и textContent расставляют их по-разному
  fingerprint: text => text.replace(/\s+/g, ''),

  hotkeyLabel: k => [
    k.ctrl && 'Ctrl', k.alt && 'Alt', k.shift && 'Shift', k.meta && 'Win',
    k.code.replace(/^(Key|Digit)/, ''),
  ].filter(Boolean).join('+'),

  hotkeyMatch: (k, e) => e.code === k.code && e.ctrlKey === !!k.ctrl && e.altKey === !!k.alt
    && e.shiftKey === !!k.shift && e.metaKey === !!k.meta,

  INSTRUCTION: `Работаем так: у меня на компьютере есть Claude Code — он работает с файлами, запускает команды и пишет код. Ты до компьютера не дотягиваешься, поэтому, когда нужно что-то сделать на ПК, оформи задачу для Claude Code отдельным блоком в конце сообщения:

[ЗАДАЧА]
${TASK_EXAMPLE}
[/ЗАДАЧА]

Правила:
- одна задача в сообщении;
- задача самодостаточная: Claude Code не видит этот чат;
- удаление, отправка данных наружу и прочее необратимое — только если я прямо об этом попросил.

Я сам передаю задачу Claude Code и возвращаюсь с блоком [ОТЧЁТ]…[/ОТЧЁТ]. Опирайся на отчёт и предлагай следующий шаг.`,
};
