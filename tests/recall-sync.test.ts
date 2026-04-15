// ABOUTME: Verifies initial, incremental, and full Recall sync behavior without loading Obsidian.
// ABOUTME: Uses in-memory doubles so the sync engine can be developed with fast deterministic tests.
import assert from "node:assert/strict";
import test from "node:test";

import {
	type RecallCard,
	type RecallClient,
	type RecallSyncState,
	type SyncStore,
	syncRecallCards,
} from "../src/sync-engine";

class MemoryStore implements SyncStore {
	files = new Map<string, string>();
	folders = new Set<string>();
	calls: string[] = [];

	async ensureFolder(path: string): Promise<void> {
		this.folders.add(path);
		this.calls.push(`ensure:${path}`);
	}

	async hasFile(path: string): Promise<boolean> {
		return this.files.has(path);
	}

	async createFile(path: string, content: string): Promise<void> {
		if (this.files.has(path)) {
			throw new Error(`File already exists at ${path}`);
		}

		this.files.set(path, content);
		this.calls.push(`create:${path}`);
	}

	async updateFile(path: string, content: string): Promise<void> {
		if (!this.files.has(path)) {
			throw new Error(`Missing file at ${path}`);
		}

		this.files.set(path, content);
		this.calls.push(`update:${path}`);
	}

	async renameFile(fromPath: string, toPath: string): Promise<void> {
		const content = this.files.get(fromPath);
		if (content === undefined) {
			throw new Error(`Missing file at ${fromPath}`);
		}

		this.files.delete(fromPath);
		this.files.set(toPath, content);
		this.calls.push(`rename:${fromPath}->${toPath}`);
	}

	async trashFile(path: string): Promise<void> {
		this.files.delete(path);
		this.calls.push(`trash:${path}`);
	}
}

function createClient(cards: RecallCard[]): RecallClient {
	const cardsById = new Map(cards.map((card) => [card.id, card]));

	return {
		async listCards() {
			return cards.map(({ id, title, createdAt, image, sourceUrl }) => ({
				id,
				title,
				createdAt,
				image,
				sourceUrl,
			}));
		},
		async getCard(cardId: string) {
			const card = cardsById.get(cardId);
			if (!card) {
				throw new Error(`Missing card ${cardId}`);
			}

			return card;
		},
	};
}

function createCard(overrides: Partial<RecallCard> & Pick<RecallCard, "id" | "title">): RecallCard {
	return {
		id: overrides.id,
		title: overrides.title,
		createdAt: overrides.createdAt ?? "Jan 15, 2025",
		sourceUrl: overrides.sourceUrl,
		image: overrides.image,
		chunks: overrides.chunks ?? [
			{
				id: `${overrides.id}-chunk-1`,
				content: `${overrides.title} body`,
			},
		],
	};
}

function emptyState(): RecallSyncState {
	return {
		cards: {},
	};
}

test("initial sync creates one markdown file per Recall card", async () => {
	const store = new MemoryStore();
	const client = createClient([
		createCard({
			id: "card_alpha",
			title: "Alpha",
			sourceUrl: "https://example.com/alpha",
		}),
		createCard({
			id: "card_beta",
			title: "Beta",
			chunks: [
				{
					id: "card_beta_chunk_1",
					content: "First beta chunk",
				},
				{
					id: "card_beta_chunk_2",
					content: "Second beta chunk",
				},
			],
		}),
	]);

	const result = await syncRecallCards({
		client,
		store,
		folderPath: "Recall",
		mode: "incremental",
		state: emptyState(),
	});

	assert.deepEqual(result.summary, {
		created: 2,
		fetched: 2,
		renamed: 0,
		trashed: 0,
		unchanged: 0,
		updated: 0,
	});
	assert.equal(store.folders.has("Recall"), true);
	assert.deepEqual([...store.files.keys()].sort(), [
		"Recall/Alpha - card_alpha.md",
		"Recall/Beta - card_beta.md",
	]);

	const alphaContent = store.files.get("Recall/Alpha - card_alpha.md");
	assert.ok(alphaContent);
	assert.match(alphaContent, /recall_id: card_alpha/);
	assert.match(alphaContent, /# Alpha/);
	assert.match(alphaContent, /https:\/\/example\.com\/alpha/);
});

test("incremental sync updates changed cards, creates new cards, and trashes deleted cards", async () => {
	const store = new MemoryStore();
	const firstClient = createClient([
		createCard({
			id: "card_alpha",
			title: "Alpha",
			chunks: [
				{
					id: "card_alpha_chunk_1",
					content: "Original alpha body",
				},
			],
		}),
		createCard({
			id: "card_removed",
			title: "Removed card",
		}),
	]);

	const initialResult = await syncRecallCards({
		client: firstClient,
		store,
		folderPath: "Recall",
		mode: "incremental",
		state: emptyState(),
	});

	store.calls = [];

	const secondClient = createClient([
		createCard({
			id: "card_alpha",
			title: "Alpha",
			chunks: [
				{
					id: "card_alpha_chunk_1",
					content: "Updated alpha body",
				},
			],
		}),
		createCard({
			id: "card_new",
			title: "Brand new",
		}),
	]);

	const result = await syncRecallCards({
		client: secondClient,
		store,
		folderPath: "Recall",
		mode: "incremental",
		state: initialResult.state,
	});

	assert.deepEqual(result.summary, {
		created: 1,
		fetched: 2,
		renamed: 0,
		trashed: 1,
		unchanged: 0,
		updated: 1,
	});
	assert.deepEqual(store.calls, [
		"ensure:Recall",
		"update:Recall/Alpha - card_alpha.md",
		"create:Recall/Brand new - card_new.md",
		"trash:Recall/Removed card - card_removed.md",
	]);
	assert.equal(store.files.has("Recall/Removed card - card_removed.md"), false);

	const alphaContent = store.files.get("Recall/Alpha - card_alpha.md");
	assert.ok(alphaContent);
	assert.match(alphaContent, /Updated alpha body/);
});

test("full resync rewrites existing files even when hashes are unchanged", async () => {
	const store = new MemoryStore();
	const client = createClient([
		createCard({
			id: "card_alpha",
			title: "Alpha",
		}),
	]);

	const initialResult = await syncRecallCards({
		client,
		store,
		folderPath: "Recall",
		mode: "incremental",
		state: emptyState(),
	});

	store.calls = [];

	const result = await syncRecallCards({
		client,
		store,
		folderPath: "Recall",
		mode: "full-resync",
		state: initialResult.state,
	});

	assert.deepEqual(result.summary, {
		created: 0,
		fetched: 1,
		renamed: 0,
		trashed: 0,
		unchanged: 0,
		updated: 1,
	});
	assert.deepEqual(store.calls, [
		"ensure:Recall",
		"update:Recall/Alpha - card_alpha.md",
	]);
});

test("sync truncates long titles so filenames stay writable", async () => {
	const store = new MemoryStore();
	const client = createClient([
		createCard({
			id: "card_long",
			title: "A".repeat(400),
		}),
	]);

	const result = await syncRecallCards({
		client,
		store,
		folderPath: "Recall",
		mode: "incremental",
		state: emptyState(),
	});

	assert.deepEqual(result.summary, {
		created: 1,
		fetched: 1,
		renamed: 0,
		trashed: 0,
		unchanged: 0,
		updated: 0,
	});

	const [filePath] = [...store.files.keys()];
	assert.ok(filePath);
	assert.ok(filePath.endsWith(" - card_long.md"));
	assert.ok(filePath.length < 200);
});

test("sync errors include the failing card and file path", async () => {
	const store = new MemoryStore();
	store.createFile = async () => {
		throw new Error("boom");
	};

	const client = createClient([
		createCard({
			id: "card_alpha",
			title: "Alpha",
		}),
	]);

	await assert.rejects(
		() => syncRecallCards({
			client,
			store,
			folderPath: "Recall",
			mode: "incremental",
			state: emptyState(),
		}),
		(error: unknown) => {
			assert.equal(
				(error as Error).message,
				'Failed to sync card "Alpha" (card_alpha) to "Recall/Alpha - card_alpha.md": boom',
			);
			return true;
		},
	);
});
