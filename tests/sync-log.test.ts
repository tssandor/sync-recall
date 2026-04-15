// ABOUTME: Verifies durable sync logging writes append-only entries to the vault adapter.
// ABOUTME: Keeps failure diagnostics inspectable even after Obsidian notices disappear.
import assert from "node:assert/strict";
import test from "node:test";

import { appendSyncLog } from "../src/sync-log";

class MemoryLogAdapter {
	files = new Map<string, string>();

	async exists(path: string): Promise<boolean> {
		return this.files.has(path);
	}

	async write(path: string, data: string): Promise<void> {
		this.files.set(path, data);
	}

	async append(path: string, data: string): Promise<void> {
		this.files.set(path, `${this.files.get(path) ?? ""}${data}`);
	}
}

test("appendSyncLog creates the log file and appends later entries", async () => {
	const adapter = new MemoryLogAdapter();

	await appendSyncLog(adapter, ".obsidian/plugins/sync-recall/sync-log.jsonl", {
		event: "sync_started",
		mode: "full-resync",
		timestamp: "2026-04-15T01:00:00.000Z",
	});

	await appendSyncLog(adapter, ".obsidian/plugins/sync-recall/sync-log.jsonl", {
		error: "boom",
		event: "sync_failed",
		mode: "full-resync",
		timestamp: "2026-04-15T01:01:00.000Z",
	});

	const content = adapter.files.get(".obsidian/plugins/sync-recall/sync-log.jsonl");
	assert.ok(content);

	const lines = content.trim().split("\n").map((line) => JSON.parse(line) as Record<string, unknown>);
	assert.deepEqual(lines, [
		{
			event: "sync_started",
			mode: "full-resync",
			timestamp: "2026-04-15T01:00:00.000Z",
		},
		{
			error: "boom",
			event: "sync_failed",
			mode: "full-resync",
			timestamp: "2026-04-15T01:01:00.000Z",
		},
	]);
});
