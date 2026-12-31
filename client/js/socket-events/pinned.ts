import socket from "../socket";
import storage from "../localStorage";
import {getPinnedChannels, setPinnedChannels} from "../helpers/pinnedChannels";
import {sanitizePinnedChannels, SharedPinnedChannel} from "../../../shared/pinnedChannels";

// Used only in public mode, where the server doesn't store anything per user
const LOCAL_STORAGE_KEY = "thelounge.channels.pinned";

let storedOnServer = true;

// Called with the list from the init event. null means the server doesn't store pins.
export function loadPinnedChannels(fromServer: SharedPinnedChannel[] | null | undefined): void {
	if (fromServer === null) {
		storedOnServer = false;

		let stored: unknown = [];

		try {
			stored = JSON.parse(storage.get(LOCAL_STORAGE_KEY) || "[]");
		} catch (e) {
			stored = [];
		}

		setPinnedChannels(sanitizePinnedChannels(stored));
		return;
	}

	storedOnServer = true;
	setPinnedChannels(fromServer ?? []);
}

// Sends the current list to the server, so that it is kept for the user on every device
export function savePinnedChannels(): void {
	const channels = getPinnedChannels();

	if (!storedOnServer) {
		storage.set(LOCAL_STORAGE_KEY, JSON.stringify(channels));
		return;
	}

	socket.emit("pinned:set", {channels});
}

socket.on("pinned:all", function (data) {
	setPinnedChannels(data.channels);
});
