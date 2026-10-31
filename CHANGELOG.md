# Changelog

All notable changes to this project are documented here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and the project uses [Semantic Versioning](https://semver.org/).

## [1.2.0] — 2026-10-31

### Added
- English interface. The language follows the browser; `[TASK]` and `[ЗАДАЧА]` markers are both recognized.
- The copied task ends with a request for Claude Code to reply with a `[REPORT]` block, so no setup is needed on the Claude Code side.
- Any site can be turned on from the popup; access is requested for that site only.
- The panel follows the site's light or dark theme.
- Unit tests, end-to-end tests in headless Chrome, CI and automatic releases with a ready-to-install zip.

### Changed
- The extension no longer asks for access to all websites on install, only to the built-in chats.

## [1.1.0] — 2026-10-31

### Added
- Configurable hotkeys (default `Alt+Shift+X` / `Alt+Shift+V`).
- The **Task →** button is highlighted when a new task appears.
- The panel can be dragged along the edge and collapsed.
- Icons.

### Fixed
- The example in the instructions is no longer copied as a task.
- A task that is still being written is no longer replaced by the previous one.

## [1.0.0] — 2026-10-31

### Added
- A panel with **Task →** and **← Report** buttons on chat sites.
- Instructions for the chat that teach the assistant to wrap tasks in a block.
