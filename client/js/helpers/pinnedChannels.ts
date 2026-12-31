import {reactive} from "vue";
import type {ClientChan, ClientNetwork} from "../types";
import {ChanType} from "../../../shared/types/chan";
import {
	pinnedChannelKey,
	sanitizePinnedChannels,
	SharedPinnedChannel,
} from "../../../shared/pinnedChannels";

// Reactive so that components reading it update when pins change
const pins = reactive(new Map<string, SharedPinnedChannel>());

export const setPinnedChannels = (list: SharedPinnedChannel[]): void => {
	pins.clear();

	for (const pin of sanitizePinnedChannels(list)) {
		pins.set(pinnedChannelKey(pin.networkUuid, pin.name), pin);
	}
};

export const getPinnedChannels = (): SharedPinnedChannel[] => [...pins.values()];

export const isPinnedChannel = (network: ClientNetwork, channel: ClientChan): boolean =>
	pins.has(pinnedChannelKey(network.uuid, channel.name));

// Updates the local list only. The caller sends the new list on to be saved.
export const setPinnedChannel = (
	network: ClientNetwork,
	channel: ClientChan,
	pinned: boolean
): void => {
	const key = pinnedChannelKey(network.uuid, channel.name);

	if (pinned) {
		pins.set(key, {networkUuid: network.uuid, name: channel.name});
	} else {
		pins.delete(key);
	}
};

// Lobbies and special lists can't be pinned, only joined channels and queries
export const canPinChannel = (channel: ClientChan): boolean =>
	channel.type === ChanType.CHANNEL || channel.type === ChanType.QUERY;
