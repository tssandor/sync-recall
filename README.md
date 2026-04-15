# Sync Recall

Sync Recall cards into an Obsidian folder.

This repository starts from the official Obsidian sample plugin scaffold and is being adapted into a Recall-to-Obsidian sync plugin.

## Current behavior

- `Sync cards` performs the initial import when no sync state exists and performs incremental sync on later runs.
- `Full resync cards` rewrites every managed note and moves notes for deleted Recall cards to trash.
- Each Recall card is stored as one markdown file inside the configured sync folder.
- Sync diagnostics are appended to `plugins/sync-recall/sync-log.jsonl` under the vault config directory.
- The settings tab lets you store the Recall key, test the connection, review the last successful sync time, and clear the stored sync state.
- The Recall API key is stored in the plugin data file for the vault because the Obsidian API exposed in this scaffold does not provide a secure key store.

## Development

- Install dependencies with `npm install`.
- Run `npm run dev` to rebuild `main.js` while editing.
- Copy `manifest.json`, `main.js`, and `styles.css` into `.obsidian/plugins/sync-recall/` for manual testing in a vault.
