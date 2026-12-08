# Security Policy

Claude Hands is a Manifest V3 browser extension that moves text between a web chat and
[Claude Code](https://claude.com/claude-code) running on your computer. This document describes what the
code does today.

## How data moves

- **There is no local server and no network endpoint.** The extension makes no network requests of its own
  (no `fetch`, no WebSocket, no remote code; see also [PRIVACY.md](PRIVACY.md)). The hand-off to Claude Code
  happens through **your clipboard**: **Task →** copies the last `[TASK]...[/TASK]` block found in the chat page
  (wrapped in a short header and footer) to the clipboard, and you paste it into Claude Code yourself.
  **← Report** reads the clipboard and inserts the text into the chat's input field.
- The clipboard is shared with every program on your computer, and the browser may sync it if you use
  clipboard history or sync features. Do not copy secrets through this flow.
- Settings (enabled sites, hotkeys, panel position, auto-send flag) are kept in `chrome.storage.sync`.
  A short fingerprint of the last copied task is kept in the page's `sessionStorage`.

## Permissions (`manifest.json`)

- `storage` - save settings.
- `activeTab` and `scripting` - inject the panel into sites you add yourself (`chrome.scripting` content script
  registration / `executeScript`, using only the extension's own files `shared.js` and `content.js`).
- `clipboardWrite` - copy the task. Clipboard reading uses the page's `navigator.clipboard.readText()` after
  you press the button or hotkey; if the browser refuses, a paste box is shown instead.
- **Content scripts** run only on these built-in chat sites: claude.ai, chatgpt.com, chat.openai.com,
  gemini.google.com, chat.deepseek.com, grok.com, perplexity.ai, chat.mistral.ai, copilot.microsoft.com,
  poe.com, chat.qwen.ai.
- **Optional host permissions** (`*://*/*`) are requested one site at a time, only when you turn on a site
  in the popup, and can be revoked there.

## Threat model: what to be aware of

- **Prompt injection.** The task text comes from a web chat, which may have been influenced by untrusted
  content (a web page, a file, a search result). The extension does not interpret or run the task; it only copies
  it. Claude Code, however, acts on what you paste, so read every task before you run it, and keep Claude Code's own
  permission prompts on.
- **Reports can contain private data.** A report from Claude Code may include file contents or paths from
  your machine. **← Report** inserts it into a third-party chat site. The optional **auto-send** setting
  (off by default) also clicks the chat's send button about 0.4 seconds after pasting, so you cannot review
  the text first. Leave it off if reports may contain anything sensitive.
- **Page scripts can see the panel.** The panel lives in an open shadow DOM on the chat page. Scripts of the page
  you are on (and other extensions with access to it) can read the page text, the pasted report and can interact
  with the panel. Only enable the extension on sites you trust, and keep the list of added sites short.
- **Malicious or compromised chat site.** It can show you a harmful `[TASK]` block or read what you insert
  into its input; the extension cannot prevent that.
- **Installed from a folder.** The documented install is "Load unpacked" from a downloaded release or a clone,
  so there is no store signature or automatic update. Download releases only from the
  [official repository](https://github.com/Vobank/claude-hands/releases) and verify what you load.

## Supported versions

Only the latest release (see [Releases](https://github.com/Vobank/claude-hands/releases/latest)) is supported.

## Reporting a vulnerability

Please do not open a public issue for a security problem. Use GitHub private vulnerability reporting:
open the [Security tab](https://github.com/Vobank/claude-hands/security) of this repository and choose
"Report a vulnerability". Reports are handled on a best-effort basis.
