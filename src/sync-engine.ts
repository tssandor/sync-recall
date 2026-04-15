// ABOUTME: Syncs Recall cards into markdown files through a storage adapter.
// ABOUTME: Keeps the sync rules testable without loading the Obsidian runtime.
export interface RecallChunk {
	id: string;
	content: string;
	source?: string;
	timestamps?: string[];
}

export interface RecallCardSummary {
	id: string;
	title: string;
	createdAt: string;
	image?: string;
	sourceUrl?: string;
}

export interface RecallCard extends RecallCardSummary {
	chunks: RecallChunk[];
}

export interface RecallClient {
	listCards(): Promise<RecallCardSummary[]>;
	getCard(cardId: string): Promise<RecallCard>;
}

export interface SyncStore {
	ensureFolder(path: string): Promise<void>;
	hasFile(path: string): Promise<boolean>;
	createFile(path: string, content: string): Promise<void>;
	updateFile(path: string, content: string): Promise<void>;
	renameFile(fromPath: string, toPath: string): Promise<void>;
	trashFile(path: string): Promise<void>;
}

export interface RecallSyncStateEntry {
	filePath: string;
	contentHash: string;
}

export interface RecallSyncState {
	cards: Record<string, RecallSyncStateEntry>;
}

export interface RecallSyncSummary {
	created: number;
	fetched: number;
	renamed: number;
	trashed: number;
	unchanged: number;
	updated: number;
}

export interface RecallSyncResult {
	state: RecallSyncState;
	summary: RecallSyncSummary;
}

export interface RecallSyncRequest {
	client: RecallClient;
	folderPath: string;
	mode: "incremental" | "full-resync";
	state: RecallSyncState;
	store: SyncStore;
}

const MAX_TITLE_BYTES = 120;

export async function syncRecallCards(request: RecallSyncRequest): Promise<RecallSyncResult> {
	const summary: RecallSyncSummary = {
		created: 0,
		fetched: 0,
		renamed: 0,
		trashed: 0,
		unchanged: 0,
		updated: 0,
	};
	const nextState: RecallSyncState = {
		cards: {},
	};

	await request.store.ensureFolder(request.folderPath);

	for (const cardSummary of await request.client.listCards()) {
		try {
			const card = await request.client.getCard(cardSummary.id);
			const existingEntry = request.state.cards[card.id];
			const filePath = buildCardPath(request.folderPath, card);
			const content = renderCard(card);
			const contentHash = await hashContent(content);

			summary.fetched += 1;

			if (existingEntry && existingEntry.filePath !== filePath && await request.store.hasFile(existingEntry.filePath)) {
				await request.store.renameFile(existingEntry.filePath, filePath);
				summary.renamed += 1;
			}

			const fileExists = await request.store.hasFile(filePath);
			const shouldRewrite = (
				request.mode === "full-resync"
				|| !existingEntry
				|| existingEntry.contentHash !== contentHash
				|| !fileExists
			);

			if (!fileExists) {
				await request.store.createFile(filePath, content);
				summary.created += 1;
			} else if (shouldRewrite) {
				await request.store.updateFile(filePath, content);
				summary.updated += 1;
			} else {
				summary.unchanged += 1;
			}

			nextState.cards[card.id] = {
				filePath,
				contentHash,
			};
		} catch (error) {
			const filePath = buildCardPath(request.folderPath, cardSummary);
			throw new Error(
				`Failed to sync card "${cardSummary.title}" (${cardSummary.id}) to "${filePath}": ${formatErrorMessage(error)}`,
			);
		}
	}

	for (const [cardId, entry] of Object.entries(request.state.cards)) {
		if (nextState.cards[cardId]) {
			continue;
		}

		if (await request.store.hasFile(entry.filePath)) {
			await request.store.trashFile(entry.filePath);
			summary.trashed += 1;
		}
	}

	return {
		state: nextState,
		summary,
	};
}

function buildCardPath(folderPath: string, card: RecallCardSummary): string {
	return `${trimSlashes(folderPath)}/${truncateToBytes(sanitizePathSegment(card.title), MAX_TITLE_BYTES)} - ${card.id}.md`;
}

function trimSlashes(path: string): string {
	return path.replace(/^\/+/, "").replace(/\/+$/, "");
}

function sanitizePathSegment(value: string): string {
	const sanitized = value
		.replace(/[\\/:*?"<>|]/g, " ")
		.replace(/\s+/g, " ")
		.trim()
		.replace(/\.+$/, "");

	return sanitized || "Untitled";
}

function renderCard(card: RecallCard): string {
	const lines = [
		"---",
		`recall_id: ${sanitizeFrontmatterValue(card.id)}`,
		`title: ${sanitizeFrontmatterValue(card.title)}`,
		`created_at: ${sanitizeFrontmatterValue(card.createdAt)}`,
	];

	if (card.sourceUrl) {
		lines.push(`source_url: ${sanitizeFrontmatterValue(card.sourceUrl)}`);
	}

	if (card.image) {
		lines.push(`image: ${sanitizeFrontmatterValue(card.image)}`);
	}

	lines.push(
		"---",
		"",
		`# ${card.title}`,
		"",
	);

	if (card.sourceUrl) {
		lines.push(`Source: ${card.sourceUrl}`, "");
	}

	if (card.image) {
		lines.push(`Image: ${card.image}`, "");
	}

	for (const chunk of card.chunks) {
		const content = chunk.content.trim();
		if (!content) {
			continue;
		}

		lines.push(content);

		const details: string[] = [];
		if (chunk.source) {
			details.push(chunk.source);
		}
		if (chunk.timestamps?.length) {
			details.push(chunk.timestamps.join(", "));
		}
		if (details.length) {
			lines.push("", `_Source: ${details.join(" | ")}_`);
		}

		lines.push("");
	}

	return `${lines.join("\n").trimEnd()}\n`;
}

function sanitizeFrontmatterValue(value: string): string {
	return value.replace(/\r?\n/g, " ").trim();
}

function truncateToBytes(value: string, maxBytes: number): string {
	if (new TextEncoder().encode(value).length <= maxBytes) {
		return value;
	}

	let truncated = "";
	for (const character of value) {
		const candidate = `${truncated}${character}`;
		if (new TextEncoder().encode(candidate).length > maxBytes) {
			break;
		}

		truncated = candidate;
	}

	return truncated.trimEnd() || "Untitled";
}

async function hashContent(content: string): Promise<string> {
	const data = new TextEncoder().encode(content);
	const digest = await crypto.subtle.digest("SHA-256", data);

	return Array.from(new Uint8Array(digest))
		.map((value) => value.toString(16).padStart(2, "0"))
		.join("");
}

function formatErrorMessage(error: unknown): string {
	if (error instanceof Error) {
		return error.message;
	}

	return String(error);
}
