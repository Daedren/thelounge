import {describe, it, expect, beforeEach, vi} from "vitest";
import {
	isPinnedChannel,
	setPinnedChannel,
	canPinChannel,
} from "../../../client/js/helpers/pinnedChannels";
import storage from "../../../client/js/localStorage";
import type {ClientChan, ClientNetwork} from "../../../client/js/types";
import {ChanType} from "../../../shared/types/chan";

const network = (uuid: string) => ({uuid} as unknown as ClientNetwork);
const chan = (name: string, type = ChanType.CHANNEL) => ({name, type} as unknown as ClientChan);

describe("pinnedChannels", () => {
	let data: Map<string, string>;

	beforeEach(() => {
		data = new Map();
		vi.spyOn(storage, "get").mockImplementation((key: string) => data.get(key) ?? null);
		vi.spyOn(storage, "set").mockImplementation((key: string, value: string) => {
			data.set(key, value);
		});
	});

	it("pins a channel and keeps it separate per network", () => {
		const netA = network("aaa");
		const netB = network("bbb");

		setPinnedChannel(netA, chan("#lounge"), true);

		expect(isPinnedChannel(netA, chan("#lounge"))).toBe(true);
		expect(isPinnedChannel(netB, chan("#lounge"))).toBe(false);
	});

	it("matches channel names case insensitively", () => {
		const net = network("ccc");

		setPinnedChannel(net, chan("#Lounge"), true);

		expect(isPinnedChannel(net, chan("#lounge"))).toBe(true);
	});

	it("unpins and persists the list to storage", () => {
		const net = network("ddd");

		setPinnedChannel(net, chan("#lounge"), true);
		expect(JSON.parse(data.get("thelounge.channels.pinned") ?? "[]")).toContain(
			"ddd\u0000#lounge"
		);

		setPinnedChannel(net, chan("#lounge"), false);

		expect(isPinnedChannel(net, chan("#lounge"))).toBe(false);
		expect(data.get("thelounge.channels.pinned")).not.toContain("ddd\u0000#lounge");
	});

	it("only allows channels and queries to be pinned", () => {
		expect(canPinChannel(chan("#a", ChanType.CHANNEL))).toBe(true);
		expect(canPinChannel(chan("bob", ChanType.QUERY))).toBe(true);
		expect(canPinChannel(chan("network", ChanType.LOBBY))).toBe(false);
		expect(canPinChannel(chan("list_bans", ChanType.SPECIAL))).toBe(false);
	});
});
