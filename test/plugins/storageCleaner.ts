import {expect} from "vitest";
import Config from "../../server/config";
import {StorageCleaner} from "../../server/storageCleaner";
import {parseLogMaxAgeDays} from "../../server/models/network";
import {DeletionRequest} from "../../server/plugins/messageStorage/types";

describe("Storage cleaner per-network expiry", function () {
	let originalPolicy: typeof Config.values.storagePolicy;

	beforeEach(function () {
		originalPolicy = Config.values.storagePolicy;
	});

	afterEach(function () {
		Config.values.storagePolicy = originalPolicy;
	});

	function recordingDb() {
		const calls: DeletionRequest[] = [];
		const db = {
			isEnabled: true,
			deleteMessages(req: DeletionRequest) {
				calls.push({...req});
				return 0;
			},
		};
		return {db: db as any, calls};
	}

	it("uses the global policy for all networks when there are no overrides", function () {
		Config.values.storagePolicy = {enabled: true, maxAgeDays: 7, deletionPolicy: "everything"};
		const {db, calls} = recordingDb();
		new StorageCleaner(db, () => [{uuid: "a"}, {uuid: "b"}]).runDeletesNoLimit();

		expect(calls.length).to.equal(1);
		expect(calls[0].olderThanDays).to.equal(7);
		expect(calls[0].networks).to.equal(null);
		expect(calls[0].excludeNetworks).to.deep.equal([]);
	});

	it("applies a per-network maxAge and excludes that network from the global policy", function () {
		Config.values.storagePolicy = {enabled: true, maxAgeDays: 7, deletionPolicy: "everything"};
		const {db, calls} = recordingDb();
		new StorageCleaner(db, () => [
			{uuid: "a", logMaxAgeDays: 30},
			{uuid: "b"},
		]).runDeletesNoLimit();

		expect(calls.length).to.equal(2);
		expect(calls[0]).to.include({olderThanDays: 30});
		expect(calls[0].networks).to.deep.equal(["a"]);
		expect(calls[1]).to.include({olderThanDays: 7});
		expect(calls[1].networks).to.equal(null);
		expect(calls[1].excludeNetworks).to.deep.equal(["a"]);
	});

	it("keeps a network forever with -1, even when the global policy is disabled", function () {
		Config.values.storagePolicy = {enabled: false, maxAgeDays: 7, deletionPolicy: "everything"};
		const {db, calls} = recordingDb();
		const cleaner = new StorageCleaner(db, () => [
			{uuid: "a", logMaxAgeDays: -1},
			{uuid: "b", logMaxAgeDays: 3},
			{uuid: "c"},
		]);
		cleaner.runDeletesNoLimit();

		expect(calls.length).to.equal(1, "only network b should be cleaned");
		expect(calls[0]).to.include({olderThanDays: 3});
		expect(calls[0].networks).to.deep.equal(["b"]);
	});

	it("throws when nothing is cleaned and the global policy is disabled", function () {
		Config.values.storagePolicy = {enabled: false, maxAgeDays: 7, deletionPolicy: "everything"};
		const {db} = recordingDb();
		expect(() => new StorageCleaner(db, () => []).runDeletesNoLimit()).to.throw(
			"storage policy is disabled"
		);
	});

	it("parses logMaxAgeDays values", function () {
		expect(parseLogMaxAgeDays(undefined)).to.equal(undefined);
		expect(parseLogMaxAgeDays(null)).to.equal(undefined);
		expect(parseLogMaxAgeDays("")).to.equal(undefined);
		expect(parseLogMaxAgeDays("14")).to.equal(14);
		expect(parseLogMaxAgeDays(0)).to.equal(0);
		expect(parseLogMaxAgeDays(-1)).to.equal(-1);
		expect(parseLogMaxAgeDays(-2)).to.equal(undefined);
		expect(parseLogMaxAgeDays(1.5)).to.equal(undefined);
		expect(parseLogMaxAgeDays("abc")).to.equal(undefined);
	});
});
