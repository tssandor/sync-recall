// ABOUTME: Defines Sync Recall settings and renders the Obsidian settings tab.
// ABOUTME: Keeps the user-configurable API key and folder separate from sync execution.
import { App, PluginSettingTab, Setting } from "obsidian";

import SyncRecallPlugin from "./main";

export interface SyncRecallSettings {
	apiKey: string;
	syncFolder: string;
}

export const DEFAULT_SETTINGS: SyncRecallSettings = {
	apiKey: "",
	syncFolder: "Recall",
};

export class SyncRecallSettingTab extends PluginSettingTab {
	plugin: SyncRecallPlugin;

	constructor(app: App, plugin: SyncRecallPlugin) {
		super(app, plugin);
		this.plugin = plugin;
	}

	display(): void {
		const { containerEl } = this;

		containerEl.empty();

		new Setting(containerEl)
			.setName("Recall API key")
			.setDesc("Stored in the plugin data file for this vault.")
			.addText((text) => {
				text.setPlaceholder("Enter key")
					.setValue(this.plugin.settings.apiKey)
					.onChange(async (value) => {
						this.plugin.settings.apiKey = value.trim();
						await this.plugin.savePluginData();
					});

				text.inputEl.type = "password";
			});

		new Setting(containerEl)
			.setName("Sync folder")
			.setDesc("Creates one note per saved card in this folder.")
			.addText((text) => text
				.setPlaceholder("Recall")
				.setValue(this.plugin.settings.syncFolder)
				.onChange(async (value) => {
					this.plugin.settings.syncFolder = value;
					await this.plugin.savePluginData();
				}));

		new Setting(containerEl)
			.setName("Run sync")
			.setDesc("Initial sync runs through the regular sync command when no prior state exists.")
			.addButton((button) => button
				.setButtonText("Sync now")
				.onClick(async () => {
					await this.plugin.runSync("incremental");
				}))
			.addButton((button) => button
				.setButtonText("Full resync")
				.onClick(async () => {
					await this.plugin.runSync("full-resync");
				}));
	}
}
