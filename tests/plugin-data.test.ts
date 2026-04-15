// ABOUTME: Verifies persisted plugin metadata like last sync status and cleared state.
// ABOUTME: Keeps settings-panel behavior predictable without booting the Obsidian runtime.
import assert from "node:assert/strict";
import test from "node:test";

import { clearSyncMetadata, formatLastSyncStatus, normalizePluginData } from "../src/plugin-data";

test("normalizePluginData fills missing sync metadata with defaults", () => {
	const data = normalizePluginData({
		settings: {
			apiKey: "secret",
		},
	});

	assert.deepEqual(data, {
		lastSyncAt: null,
		settings: {
			apiKey: "secret",
			syncFolder: "Recall",
		},
		syncState: {
			cards: {},
		},
	});
});

test("clearSyncMetadata resets sync state and last sync timestamp", () => {
	const cleared = clearSyncMetadata(normalizePluginData({
		lastSyncAt: "2025-01-15T10:30:00.000Z",
		syncState: {
			cards: {
				card_alpha: {
					contentHash: "abc123",
					filePath: "Recall/Alpha - card_alpha.md",
				},
			},
		},
	}));

	assert.deepEqual(cleared.syncState, {
		cards: {},
	});
	assert.equal(cleared.lastSyncAt, null);
});

test("formatLastSyncStatus shows a fallback when sync has not run", () => {
	assert.equal(formatLastSyncStatus(null), "Never synced.");
});

test("formatLastSyncStatus formats a stored timestamp", () => {
	const label = formatLastSyncStatus(
		"2025-01-15T10:30:00.000Z",
		(date) => `formatted:${date.toISOString()}`,
	);

	assert.equal(label, "Last successful sync: formatted:2025-01-15T10:30:00.000Z");
});
