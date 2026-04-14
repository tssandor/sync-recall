// ABOUTME: Boots the Sync Recall plugin and connects Obsidian commands to the sync engine.
// ABOUTME: Persists plugin settings and sync state between Obsidian sessions.
import { Notice, Plugin } from "obsidian";

import { ObsidianSyncStore } from "./obsidian-sync-store";
import { RecallApiClient, RECALL_API_BASE_URL } from "./recall-api";
import { type RecallSyncState, type RecallSyncSummary, syncRecallCards } from "./sync-engine";
import { DEFAULT_SETTINGS, type SyncRecallSettings, SyncRecallSettingTab } from "./settings";

interface SyncRecallData {
	settings: SyncRecallSettings;
	syncState: RecallSyncState;
}

const EMPTY_SYNC_STATE: RecallSyncState = {
	cards: {},
};

export default class SyncRecallPlugin extends Plugin {
	settings: SyncRecallSettings = DEFAULT_SETTINGS;
	syncState: RecallSyncState = EMPTY_SYNC_STATE;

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
		const apiKey = this.settings.apiKey.trim();
		if (!apiKey) {
			new Notice("Add your API key in the plugin settings.");
			return;
		}

		const folderPath = this.settings.syncFolder.trim();
		if (!folderPath) {
			new Notice("Set a target folder in the plugin settings.");
			return;
		}

		new Notice(mode === "full-resync" ? "Sync Recall full resync started." : "Sync Recall started.");

		try {
			const result = await syncRecallCards({
				client: new RecallApiClient({
					apiKey,
					baseUrl: RECALL_API_BASE_URL,
				}),
				folderPath,
				mode,
				state: this.syncState,
				store: new ObsidianSyncStore(this.app),
			});

			this.syncState = result.state;
			await this.savePluginData();

			new Notice(formatSummary(result.summary));
		} catch (error) {
			console.error("Sync Recall failed", error);
			new Notice(formatError(error));
		}
	}

	async savePluginData(): Promise<void> {
		await this.saveData({
			settings: this.settings,
			syncState: this.syncState,
		} satisfies SyncRecallData);
	}

	private async loadPluginData(): Promise<void> {
		const data = await this.loadData() as Partial<SyncRecallData> | null;

		this.settings = {
			...DEFAULT_SETTINGS,
			...data?.settings,
		};
		this.syncState = normalizeState(data?.syncState);
	}
}

function normalizeState(syncState: RecallSyncState | undefined): RecallSyncState {
	if (!syncState) {
		return {
			cards: {},
		};
	}

	return {
		cards: syncState.cards ?? {},
	};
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
