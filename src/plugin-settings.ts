// ABOUTME: Defines the persisted configuration for the Sync Recall plugin.
// ABOUTME: Keeps shared settings types and defaults free of UI and plugin runtime dependencies.
export interface SyncRecallSettings {
	apiKey: string;
	syncFolder: string;
}

export const DEFAULT_SETTINGS: SyncRecallSettings = {
	apiKey: "",
	syncFolder: "Recall",
};
