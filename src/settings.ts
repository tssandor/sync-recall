// ABOUTME: Defines Sync Recall settings and renders the Obsidian settings tab.
// ABOUTME: Keeps the user-configurable API key and folder separate from sync execution.
import { App, PluginSettingTab, Setting } from "obsidian";

import { formatLastSyncStatus } from "./plugin-data";
import SyncRecallPlugin from "./main";
import { getSyncLogPath } from "./sync-log";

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
			.setName("Connection")
			.setDesc("Checks whether the current key can reach your saved cards.")
			.addButton((button) => button
				.setButtonText("Test connection")
				.onClick(async () => {
					await this.plugin.testConnection();
				}));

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
			.setName("Last sync")
			.setDesc(formatLastSyncStatus(this.plugin.lastSyncAt));

		new Setting(containerEl)
			.setName("Sync log")
			.setDesc(`Written to ${getSyncLogPath(this.app.vault.configDir)}`);

		new Setting(containerEl)
			.setName("Run sync")
			.setDesc("Initial sync runs through the regular sync command when no prior state exists.")
			.addButton((button) => button
				.setButtonText("Sync now")
				.onClick(async () => {
					await this.plugin.runSync("incremental");
					this.display();
				}))
			.addButton((button) => button
				.setButtonText("Full resync")
				.onClick(async () => {
					await this.plugin.runSync("full-resync");
					this.display();
				}));

		new Setting(containerEl)
			.setName("Stored sync state")
			.setDesc("Clears the saved card mapping and last sync timestamp without deleting notes.")
			.addButton((button) => button
				.setWarning()
				.setButtonText("Clear sync state")
				.onClick(async () => {
					await this.plugin.clearSyncState();
					this.display();
				}));
	}
}
