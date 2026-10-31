# Claude Hands

[![CI](https://github.com/Vobank/claude-hands/actions/workflows/ci.yml/badge.svg)](https://github.com/Vobank/claude-hands/actions/workflows/ci.yml)
[![Release](https://img.shields.io/github/v/release/Vobank/claude-hands)](https://github.com/Vobank/claude-hands/releases/latest)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

**English** · [Русский](README.ru.md)

A browser extension that gives the AI in your browser a pair of hands. It connects any web chat (Claude, ChatGPT, Gemini, DeepSeek and others) to [Claude Code](https://claude.com/claude-code) on your computer. The chat writes a task, Claude Code does it, and the report goes back to the chat. Each hand-off takes one click or one hotkey.

You stay in the loop: every task passes through your hands, so you see it before it runs.

![The panel highlights a new task in the chat](docs/task-en.png)

## How it works

```mermaid
sequenceDiagram
    participant Chat as Web chat
    participant You
    participant CC as Claude Code
    Chat->>You: [TASK] … [/TASK]
    You->>CC: "Task →" (Alt+Shift+X), then Ctrl+V
    CC->>You: [REPORT] … [/REPORT]
    You->>Chat: "← Report" (Alt+Shift+V)
```

## Install

Works in Chrome, Edge, Brave, Opera, Yandex Browser and other Chromium browsers (version 110+).

1. Download `claude-hands-vX.Y.Z.zip` from [Releases](https://github.com/Vobank/claude-hands/releases/latest) and unzip it.
   Or clone the repository: `git clone https://github.com/Vobank/claude-hands`.
2. Open `chrome://extensions` (`edge://extensions`, `browser://extensions` in Yandex Browser).
3. Turn on **Developer mode**.
4. Click **Load unpacked** and select the extension folder.
5. Reload chat tabs that were already open.

## Quick start

1. Open a chat, click the extension icon, then **Copy instructions for the chat**. Send them as the first message. From then on, the assistant wraps tasks for your computer in a block:
   ```
   [TASK]
   …
   [/TASK]
   ```
2. When a task appears, the **Task →** button lights up. Press it or `Alt+Shift+X`.
3. Paste the task into Claude Code. The copied text already asks Claude Code to finish with a `[REPORT]` block, so no setup is needed on that side.
4. Copy the report, return to the chat and press **← Report** or `Alt+Shift+V`. The report lands in the message box.

![The report is inserted into the message box](docs/report-en.png)

## Features

- **Any chat.** Popular chats work out of the box. For any other site, tick **Show panel on …** in the popup. Access is requested for that one site only.
- **Smart task pick-up.** The order is: your text selection, then the latest `[TASK]` block, then the assistant's last message. If the block is still being written, the extension asks you to wait instead of copying the previous task. The example in the instructions is never taken as a task.
- **Reliable paste.** Works with the editors chats are built on (ProseMirror, Quill, Lexical) and with plain text areas. Optional auto-send.
- **Configurable hotkeys.** Change them in the popup.
- **Unobtrusive panel.** It follows the site's light or dark theme, can be dragged along the edge and collapses into a small tab.
- **English and Russian.** The language follows the browser. Task markers in both languages are recognized: `[TASK]` and `[ЗАДАЧА]`.

## Privacy and permissions

The extension makes **no network requests** and collects nothing. It copies text from the page to your clipboard and pastes text from your clipboard into the message box. Settings are stored with `chrome.storage.sync`. Details: [PRIVACY.md](PRIVACY.md).

| Permission | Why |
|---|---|
| Access to the built-in chat sites | Show the panel there |
| `storage` | Save settings |
| `clipboardWrite` | Copy the task |
| `activeTab` | Show the current site in the popup so you can turn the panel on |
| `scripting` + optional site access | Show the panel on sites you add yourself (requested one site at a time) |

On the first paste, the browser asks for permission to read the clipboard. If you decline, a small window opens where you can paste the report with `Ctrl+V`.

## Troubleshooting

| Problem | Fix |
|---|---|
| No panel on the site | Click the extension icon and tick **Show panel on …**, then reload the tab. |
| Wrong text copied | Select the task text with the mouse and press **Task →**. A selection always wins. |
| Report pasted in the wrong place | Click into the chat's message box and press **← Report** again. |
| A hotkey doesn't work | The site may already use it. Pick another one in the popup. |

## Development

No dependencies, no build step. The extension is plain JavaScript (Manifest V3).

```sh
npm test               # unit and consistency tests
npm run e2e            # end-to-end: loads the extension into headless Chrome and drives a test chat
npm run screenshots    # the same, and refreshes images in docs/
```

`npm run e2e` needs Google Chrome. If it is not in the default location, set `CHROME_PATH`.

| File | Purpose |
|---|---|
| `manifest.json` | Extension manifest |
| `shared.js` | Shared logic without browser APIs: task parsing, hotkeys, built-in sites |
| `content.js` | The panel on chat pages |
| `background.js` | Turns the panel on for sites the user adds |
| `popup.html`, `popup.js` | Settings popup |
| `_locales/` | English and Russian strings |
| `test/` | Unit tests (`node:test`) |
| `scripts/e2e.js` | End-to-end tests in Chrome |

**Releasing:** bump `version` in `manifest.json` and `package.json`, add a section to [CHANGELOG.md](CHANGELOG.md), then push a `vX.Y.Z` tag. CI runs the tests and publishes a release with a ready-to-install zip.

## License

[MIT](LICENSE)
