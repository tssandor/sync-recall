// ABOUTME: Adapts Obsidian vault operations to the sync engine storage interface.
// ABOUTME: Creates folders, updates files, renames files, and moves deleted notes to trash.
import { App, normalizePath, TFile } from "obsidian";

import type { SyncStore } from "./sync-engine";

export class ObsidianSyncStore implements SyncStore {
	private readonly app: App;

	constructor(app: App) {
		this.app = app;
	}

	async ensureFolder(path: string): Promise<void> {
		const normalizedPath = normalizePath(path);
		if (!normalizedPath) {
			return;
		}

		await ensureFolderPath(this.app, normalizedPath);
	}

	async hasFile(path: string): Promise<boolean> {
		return this.getFile(path) !== null;
	}

	async createFile(path: string, content: string): Promise<void> {
		const normalizedPath = normalizePath(path);
		await ensureParentFolder(this.app, normalizedPath);
		await this.app.vault.create(normalizedPath, content);
	}

	async updateFile(path: string, content: string): Promise<void> {
		const file = this.requireFile(path);
		await this.app.vault.modify(file, content);
	}

	async renameFile(fromPath: string, toPath: string): Promise<void> {
		const file = this.requireFile(fromPath);
		const normalizedPath = normalizePath(toPath);
		await ensureParentFolder(this.app, normalizedPath);
		await this.app.fileManager.renameFile(file, normalizedPath);
	}

	async trashFile(path: string): Promise<void> {
		const file = this.requireFile(path);
		await this.app.fileManager.trashFile(file);
	}

	private getFile(path: string): TFile | null {
		const file = this.app.vault.getAbstractFileByPath(normalizePath(path));
		return file instanceof TFile ? file : null;
	}

	private requireFile(path: string): TFile {
		const file = this.getFile(path);
		if (!file) {
			throw new Error(`Missing Obsidian file at ${normalizePath(path)}`);
		}

		return file;
	}
}

async function ensureParentFolder(app: App, filePath: string): Promise<void> {
	const lastSlash = filePath.lastIndexOf("/");
	if (lastSlash === -1) {
		return;
	}

	await ensureFolderPath(app, filePath.slice(0, lastSlash));
}

async function ensureFolderPath(app: App, folderPath: string): Promise<void> {
	let currentPath = "";

	for (const segment of folderPath.split("/")) {
		currentPath = currentPath ? `${currentPath}/${segment}` : segment;

		if (!app.vault.getAbstractFileByPath(currentPath)) {
			await app.vault.createFolder(currentPath);
		}
	}
}
