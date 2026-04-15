// ABOUTME: Boots the Sync Recall plugin and connects Obsidian commands to the sync engine.
// ABOUTME: Persists plugin settings and sync state between Obsidian sessions.
import { Notice, Plugin, requestUrl } from "obsidian";

import { ObsidianSyncStore } from "./obsidian-sync-store";
import { clearSyncMetadata, normalizePluginData, type StoredSyncRecallData, type SyncRecallData } from "./plugin-data";
import { DEFAULT_SETTINGS, type SyncRecallSettings } from "./plugin-settings";
import { RecallApiClient, RECALL_API_BASE_URL } from "./recall-api";
import { type RecallSyncState, type RecallSyncSummary, syncRecallCards } from "./sync-engine";
import { SyncRecallSettingTab } from "./settings";
import { appendSyncLog, getSyncLogPath } from "./sync-log";

export default class SyncRecallPlugin extends Plugin {
	settings: SyncRecallSettings = DEFAULT_SETTINGS;
	syncState: RecallSyncState = { cards: {} };
	lastSyncAt: string | null = null;

	async onload(): Promise<void> {
		await this.loadPluginData();

		this.addCommand({
			id: "sync-cards",
			name: "Sync cards",
			callback: async () => {
				await this.runSync("incremental");
			},
		});

		this.addCommand({
			id: "full-resync-cards",
			name: "Full resync cards",
			callback: async () => {
				await this.runSync("full-resync");
			},
		});

		this.addSettingTab(new SyncRecallSettingTab(this.app, this));
	}

	async runSync(mode: "incremental" | "full-resync"): Promise<void> {
		const apiKey = this.getApiKey();
		if (!apiKey) {
			return;
		}

		const folderPath = this.getFolderPath();
		if (!folderPath) {
			return;
		}

		const startedAt = new Date().toISOString();
		const startedMs = Date.now();
		await this.logEvent({
			event: "sync_started",
			folderPath,
			mode,
			timestamp: startedAt,
		});

		new Notice(mode === "full-resync" ? "Full resync started." : "Sync started.");

		try {
			const result = await syncRecallCards({
				client: this.createRecallClient(apiKey),
				folderPath,
				mode,
				state: this.syncState,
				store: new ObsidianSyncStore(this.app),
			});

			this.syncState = result.state;
			this.lastSyncAt = new Date().toISOString();
			await this.savePluginData();
			await this.logEvent({
				durationMs: Date.now() - startedMs,
				event: "sync_finished",
				folderPath,
				lastSyncAt: this.lastSyncAt,
				mode,
				summary: result.summary,
				timestamp: this.lastSyncAt,
			});

			new Notice(formatSummary(result.summary));
		} catch (error) {
			console.error("Sync Recall failed", error);
			await this.logEvent({
				durationMs: Date.now() - startedMs,
				error: formatError(error),
				event: "sync_failed",
				folderPath,
				mode,
				stack: error instanceof Error ? error.stack : undefined,
				timestamp: new Date().toISOString(),
			});
			new Notice(formatError(error));
		}
	}

	async testConnection(): Promise<void> {
		const apiKey = this.getApiKey();
		if (!apiKey) {
			return;
		}

		try {
			const cardCount = await this.createRecallClient(apiKey).testConnection();
			await this.logEvent({
				cardCount,
				event: "connection_test_succeeded",
				timestamp: new Date().toISOString(),
			});
			new Notice(`Connection worked. ${cardCount} cards are visible.`);
		} catch (error) {
			console.error("Sync Recall connection test failed", error);
			await this.logEvent({
				error: formatError(error),
				event: "connection_test_failed",
				stack: error instanceof Error ? error.stack : undefined,
				timestamp: new Date().toISOString(),
			});
			new Notice(formatError(error));
		}
	}

	async clearSyncState(): Promise<void> {
		const clearedData = clearSyncMetadata({
			settings: this.settings,
			syncState: this.syncState,
			lastSyncAt: this.lastSyncAt,
		});

		this.syncState = clearedData.syncState;
		this.lastSyncAt = clearedData.lastSyncAt;
		await this.savePluginData();
		await this.logEvent({
			event: "sync_state_cleared",
			timestamp: new Date().toISOString(),
		});
		new Notice("Stored sync state cleared.");
	}

	async savePluginData(): Promise<void> {
		await this.saveData({
			settings: this.settings,
			syncState: this.syncState,
			lastSyncAt: this.lastSyncAt,
		} satisfies SyncRecallData);
	}

	private async loadPluginData(): Promise<void> {
		const data = normalizePluginData(await this.loadData() as StoredSyncRecallData | null);

		this.settings = data.settings;
		this.syncState = data.syncState;
		this.lastSyncAt = data.lastSyncAt;
	}

	private createRecallClient(apiKey: string): RecallApiClient {
		return new RecallApiClient({
			apiKey,
			baseUrl: RECALL_API_BASE_URL,
			request: requestUrl,
		});
	}

	private getApiKey(): string | null {
		const apiKey = this.settings.apiKey.trim();
		if (!apiKey) {
			new Notice("Add your API key in the plugin settings.");
			return null;
		}

		return apiKey;
	}

	private getFolderPath(): string | null {
		const folderPath = this.settings.syncFolder.trim();
		if (!folderPath) {
			new Notice("Set a target folder in the plugin settings.");
			return null;
		}

		return folderPath;
	}

	private async logEvent(entry: Record<string, unknown>): Promise<void> {
		try {
			await appendSyncLog(this.app.vault.adapter, getSyncLogPath(this.app.vault.configDir), entry);
		} catch (error) {
			console.error("Sync Recall logging failed", error);
		}
	}
}

function formatSummary(summary: RecallSyncSummary): string {
	return [
		"Sync Recall finished:",
		`${summary.created} created,`,
		`${summary.updated} updated,`,
		`${summary.trashed} trashed,`,
		`${summary.unchanged} unchanged.`,
	].join(" ");
}

function formatError(error: unknown): string {
	if (error instanceof Error) {
		return `Sync Recall failed: ${error.message}`;
	}

	return "Sync Recall failed.";
}
