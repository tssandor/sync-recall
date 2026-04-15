// ABOUTME: Verifies Recall API requests and lightweight connection checks.
// ABOUTME: Keeps the HTTP client behavior correct without calling the live API in tests.
import assert from "node:assert/strict";
import test from "node:test";

import { RecallApiClient } from "../src/recall-api";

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
