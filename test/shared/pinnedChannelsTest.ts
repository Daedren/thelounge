import {describe, it, expect} from "vitest";
import {
	MAX_PINNED_CHANNELS,
	pinnedChannelKey,
	sanitizePinnedChannels,
} from "../../shared/pinnedChannels";

describe("sanitizePinnedChannels", () => {
	it("keeps valid entries in order", () => {
		expect(
			sanitizePinnedChannels([
				{networkUuid: "a", name: "#one"},
				{networkUuid: "b", name: "#two"},
			])
		).toEqual([
			{networkUuid: "a", name: "#one"},
			{networkUuid: "b", name: "#two"},
		]);
	});

	it("returns an empty list for anything that is not an array", () => {
		expect(sanitizePinnedChannels(undefined)).toEqual([]);
		expect(sanitizePinnedChannels("nope")).toEqual([]);
		expect(sanitizePinnedChannels({networkUuid: "a", name: "#x"})).toEqual([]);
	});

	it("drops entries with missing, empty or wrong-typed fields", () => {
		expect(
			sanitizePinnedChannels([
				null,
				"text",
				{networkUuid: "a"},
				{networkUuid: "", name: "#x"},
				{networkUuid: "a", name: ""},
				{networkUuid: 5, name: "#x"},
				{networkUuid: "a", name: {x: 1}},
			])
		).toEqual([]);
	});

	it("drops overly long values", () => {
		expect(
			sanitizePinnedChannels([
				{networkUuid: "u".repeat(101), name: "#x"},
				{networkUuid: "a", name: "#".repeat(201)},
			])
		).toEqual([]);
	});

	it("removes duplicates, ignoring channel name case", () => {
		expect(
			sanitizePinnedChannels([
				{networkUuid: "a", name: "#Lounge"},
				{networkUuid: "a", name: "#lounge"},
			])
		).toEqual([{networkUuid: "a", name: "#Lounge"}]);
	});

	it("caps the list size", () => {
		const many = Array.from({length: MAX_PINNED_CHANNELS + 50}, (_, i) => ({
			networkUuid: "a",
			name: `#chan${i}`,
		}));

		expect(sanitizePinnedChannels(many)).toHaveLength(MAX_PINNED_CHANNELS);
	});

	it("builds keys that ignore channel name case", () => {
		expect(pinnedChannelKey("a", "#Lounge")).toBe(pinnedChannelKey("a", "#lounge"));
		expect(pinnedChannelKey("a", "#x")).not.toBe(pinnedChannelKey("b", "#x"));
	});
});
