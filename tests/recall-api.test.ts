// ABOUTME: Verifies Recall API requests and lightweight connection checks.
// ABOUTME: Keeps the HTTP client behavior correct without calling the live API in tests.
import assert from "node:assert/strict";
import test from "node:test";

import { RecallApiClient, RECALL_API_BASE_URL } from "../src/recall-api";

test("the default Recall API base url uses the live backend host", () => {
	assert.equal(RECALL_API_BASE_URL, "https://backend.getrecall.ai/api/v1");
});

test("testConnection returns the number of visible cards", async () => {
	let requestedUrl = "";
	let authorizationHeader = "";

	const client = new RecallApiClient({
		apiKey: "secret",
		baseUrl: "https://api.example.com",
		request: async (request) => {
			requestedUrl = request.url;
			authorizationHeader = request.headers.Authorization ?? "";

			return {
				json: {
					results: [
						{
							created_at: "Jan 15, 2025",
							id: "card_alpha",
							title: "Alpha",
						},
						{
							created_at: "Jan 16, 2025",
							id: "card_beta",
							title: "Beta",
						},
					],
					total_count: 2,
				},
				status: 200,
				text: "",
			};
		},
	});

	const cardCount = await client.testConnection();

	assert.equal(cardCount, 2);
	assert.equal(requestedUrl, "https://api.example.com/cards");
	assert.equal(authorizationHeader, "Bearer secret");
});

test("api errors surface nested detail messages", async () => {
	const client = new RecallApiClient({
		apiKey: "secret",
		baseUrl: "https://api.example.com",
		request: async () => ({
			json: {
				detail: {
					message: "Invalid API key",
				},
			},
			status: 401,
			text: "{\"detail\":{\"message\":\"Invalid API key\"}}",
		}),
	});

	await assert.rejects(
		() => client.testConnection(),
		(error: unknown) => {
			assert.equal((error as Error).message, "Recall API returned 401: Invalid API key");
			return true;
		},
	);
});
