// ABOUTME: Normalizes and formats persisted plugin data like sync state and timestamps.
// ABOUTME: Keeps data-shaping rules reusable across the plugin runtime and tests.
import { DEFAULT_SETTINGS, type SyncRecallSettings } from "./plugin-settings";
import type { RecallSyncState } from "./sync-engine";

export interface StoredSyncRecallData {
	settings?: Partial<SyncRecallSettings>;
	syncState?: RecallSyncState;
	lastSyncAt?: string | null;
}

export interface SyncRecallData {
	settings: SyncRecallSettings;
	syncState: RecallSyncState;
	lastSyncAt: string | null;
}

export function normalizePluginData(data?: StoredSyncRecallData | null): SyncRecallData {
	return {
		settings: {
			...DEFAULT_SETTINGS,
			...data?.settings,
		},
		syncState: normalizeState(data?.syncState),
		lastSyncAt: typeof data?.lastSyncAt === "string" ? data.lastSyncAt : null,
	};
}

export function clearSyncMetadata(data: SyncRecallData): SyncRecallData {
	return {
		...data,
		lastSyncAt: null,
		syncState: {
			cards: {},
		},
	};
}

export function formatLastSyncStatus(
	lastSyncAt: string | null,
	formatDate: (date: Date) => string = defaultFormatDate,
): string {
	if (!lastSyncAt) {
		return "Never synced.";
	}

	const date = new Date(lastSyncAt);
	if (Number.isNaN(date.getTime())) {
		return "Never synced.";
	}

	return `Last successful sync: ${formatDate(date)}`;
}

function defaultFormatDate(date: Date): string {
	return new Intl.DateTimeFormat(undefined, {
		dateStyle: "medium",
		timeStyle: "short",
	}).format(date);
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
