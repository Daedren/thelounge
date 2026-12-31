import {describe, it, expect, beforeEach} from "vitest";
import {
	canPinChannel,
	getPinnedChannels,
	isPinnedChannel,
	setPinnedChannel,
	setPinnedChannels,
} from "../../../client/js/helpers/pinnedChannels";
import type {ClientChan, ClientNetwork} from "../../../client/js/types";
import {ChanType} from "../../../shared/types/chan";

const network = (uuid: string) => ({uuid} as unknown as ClientNetwork);
const chan = (name: string, type = ChanType.CHANNEL) => ({name, type} as unknown as ClientChan);

describe("pinnedChannels", () => {
	beforeEach(() => {
		setPinnedChannels([]);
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

	it("unpins a channel", () => {
		const net = network("ddd");

		setPinnedChannel(net, chan("#lounge"), true);
		setPinnedChannel(net, chan("#lounge"), false);

		expect(isPinnedChannel(net, chan("#lounge"))).toBe(false);
		expect(getPinnedChannels()).toEqual([]);
	});

	it("loads a list from the server, replacing what was there", () => {
		setPinnedChannel(network("old"), chan("#gone"), true);

		setPinnedChannels([
			{networkUuid: "eee", name: "#one"},
			{networkUuid: "fff", name: "bob"},
		]);

		expect(getPinnedChannels()).toEqual([
			{networkUuid: "eee", name: "#one"},
			{networkUuid: "fff", name: "bob"},
		]);
		expect(isPinnedChannel(network("old"), chan("#gone"))).toBe(false);
	});

	it("only allows channels and queries to be pinned", () => {
		expect(canPinChannel(chan("#a", ChanType.CHANNEL))).toBe(true);
		expect(canPinChannel(chan("bob", ChanType.QUERY))).toBe(true);
		expect(canPinChannel(chan("network", ChanType.LOBBY))).toBe(false);
		expect(canPinChannel(chan("list_bans", ChanType.SPECIAL))).toBe(false);
	});
});
