// ABOUTME: Appends structured sync diagnostics to a persistent log file in the vault.
// ABOUTME: Keeps failures inspectable after transient Obsidian notices disappear.
export interface SyncLogAdapter {
	exists(path: string, sensitive?: boolean): Promise<boolean>;
	write(path: string, data: string): Promise<void>;
	append(path: string, data: string): Promise<void>;
}

export interface SyncLogEntry {
	[key: string]: unknown;
}

export function getSyncLogPath(configDir: string): string {
	return `${configDir}/plugins/sync-recall/sync-log.jsonl`;
}

export async function appendSyncLog(
	adapter: SyncLogAdapter,
	path: string,
	entry: SyncLogEntry,
): Promise<void> {
	const line = `${JSON.stringify(entry)}\n`;
	if (await adapter.exists(path)) {
		await adapter.append(path, line);
		return;
	}

	await adapter.write(path, line);
}
