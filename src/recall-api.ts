// ABOUTME: Talks to the Recall public API and maps responses into the sync domain model.
// ABOUTME: Keeps HTTP request details out of the plugin lifecycle and sync engine.
import { requestUrl } from "obsidian";

import type { RecallCard, RecallCardSummary, RecallClient, RecallChunk } from "./sync-engine";

export const RECALL_API_BASE_URL = "https://api.getrecall.ai/api/v1";

interface RecallListCardsResponse {
	results: Array<{
		created_at: string;
		id: string;
		image?: string;
		source_url?: string;
		title: string;
	}>;
	total_count: number;
}

interface RecallGetCardResponse {
	card_id: string;
	chunks: Array<{
		chunk_id: string;
		content: string;
		source?: string;
		timestamps?: string[];
	}>;
	created_at: string;
	image?: string;
	source_url?: string;
	title: string;
}

interface RecallApiClientOptions {
	apiKey: string;
	baseUrl: string;
}

export class RecallApiClient implements RecallClient {
	private readonly apiKey: string;
	private readonly baseUrl: string;

	constructor(options: RecallApiClientOptions) {
		this.apiKey = options.apiKey;
		this.baseUrl = options.baseUrl.replace(/\/+$/, "");
	}

	async listCards(): Promise<RecallCardSummary[]> {
		const response = await this.getJson<RecallListCardsResponse>("/cards");

		return response.results.map((card) => ({
			id: card.id,
			title: card.title,
			createdAt: card.created_at,
			image: card.image,
			sourceUrl: card.source_url,
		}));
	}

	async getCard(cardId: string): Promise<RecallCard> {
		const response = await this.getJson<RecallGetCardResponse>(`/cards/${encodeURIComponent(cardId)}`);

		return {
			id: response.card_id,
			title: response.title,
			createdAt: response.created_at,
			image: response.image,
			sourceUrl: response.source_url,
			chunks: response.chunks.map(mapChunk),
		};
	}

	private async getJson<ResponseBody>(path: string): Promise<ResponseBody> {
		const response = await requestUrl({
			url: `${this.baseUrl}${path}`,
			headers: {
				Authorization: `Bearer ${this.apiKey}`,
			},
			throw: false,
		});

		if (response.status >= 200 && response.status < 300) {
			return response.json as ResponseBody;
		}

		throw new Error(extractErrorMessage(response.status, response.json, response.text));
	}
}

function mapChunk(chunk: RecallGetCardResponse["chunks"][number]): RecallChunk {
	return {
		id: chunk.chunk_id,
		content: chunk.content,
		source: chunk.source,
		timestamps: chunk.timestamps,
	};
}

function extractErrorMessage(status: number, json: unknown, text: string): string {
	if (typeof json === "object" && json !== null) {
		const detail = "detail" in json ? json.detail : undefined;
		if (typeof detail === "string" && detail.trim()) {
			return `Recall API returned ${status}: ${detail}`;
		}

		const message = "message" in json ? json.message : undefined;
		if (typeof message === "string" && message.trim()) {
			return `Recall API returned ${status}: ${message}`;
		}
	}

	if (text.trim()) {
		return `Recall API returned ${status}: ${text.trim()}`;
	}

	return `Recall API returned ${status}.`;
}
