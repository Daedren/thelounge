import {reactive} from "vue";
import storage from "../localStorage";
import type {ClientChan, ClientNetwork} from "../types";
import {ChanType} from "../../../shared/types/chan";

const STORAGE_KEY = "thelounge.channels.pinned";

// Pinned channels are stored client side as "networkUuid" + "channel name" pairs,
// so a single list can hold channels from different networks. IRC channel names are
// case insensitive, so the name is lowercased in the key.
const makeKey = (networkUuid: string, channelName: string) =>
	`${networkUuid}\u0000${channelName.toLowerCase()}`;

const readStored = (): Set<string> => {
	const stored = storage.get(STORAGE_KEY);

	if (!stored) {
		return new Set();
	}

	try {
		const parsed = JSON.parse(stored);

		return new Set(Array.isArray(parsed) ? parsed.filter((v) => typeof v === "string") : []);
	} catch (e) {
		return new Set();
	}
};

// Reactive so that components reading it update when a channel is pinned or unpinned
const pinnedKeys = reactive(readStored()) as Set<string>;

export const isPinnedChannel = (network: ClientNetwork, channel: ClientChan): boolean =>
	pinnedKeys.has(makeKey(network.uuid, channel.name));

export const setPinnedChannel = (
	network: ClientNetwork,
	channel: ClientChan,
	pinned: boolean
): void => {
	const key = makeKey(network.uuid, channel.name);

	if (pinned) {
		pinnedKeys.add(key);
	} else {
		pinnedKeys.delete(key);
	}

	storage.set(STORAGE_KEY, JSON.stringify([...pinnedKeys]));
};

// Lobbies and special lists can't be pinned, only joined channels and queries
export const canPinChannel = (channel: ClientChan): boolean =>
	channel.type === ChanType.CHANNEL || channel.type === ChanType.QUERY;
