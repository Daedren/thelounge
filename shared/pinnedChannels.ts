export type SharedPinnedChannel = {
	networkUuid: string;
	name: string;
};

export const MAX_PINNED_CHANNELS = 200;
const MAX_NETWORK_UUID_LENGTH = 100;
const MAX_CHANNEL_NAME_LENGTH = 200;

// IRC channel names are case insensitive, so pins are matched on the lowercased name
export const pinnedChannelKey = (networkUuid: string, name: string): string =>
	`${networkUuid}\u0000${name.toLowerCase()}`;

// Cleans up a list received from a client or read from a user's config. Anything that isn't
// a valid entry is dropped, duplicates are removed, and the list is capped in size.
export function sanitizePinnedChannels(input: unknown): SharedPinnedChannel[] {
	if (!Array.isArray(input)) {
		return [];
	}

	const seen = new Set<string>();
	const result: SharedPinnedChannel[] = [];

	for (const item of input) {
		if (typeof item !== "object" || item === null) {
			continue;
		}

		const {networkUuid, name} = item as Record<string, unknown>;

		if (
			typeof networkUuid !== "string" ||
			typeof name !== "string" ||
			networkUuid.length === 0 ||
			name.length === 0 ||
			networkUuid.length > MAX_NETWORK_UUID_LENGTH ||
			name.length > MAX_CHANNEL_NAME_LENGTH
		) {
			continue;
		}

		const key = pinnedChannelKey(networkUuid, name);

		if (seen.has(key)) {
			continue;
		}

		seen.add(key);
		result.push({networkUuid, name});

		if (result.length >= MAX_PINNED_CHANNELS) {
			break;
		}
	}

	return result;
}
