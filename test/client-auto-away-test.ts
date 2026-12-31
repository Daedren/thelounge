import {expect, vi} from "vitest";
import sinon from "ts-sinon";
import {NetworkConfig} from "../server/models/network";
import ClientManager from "../server/clientManager";
import Client from "../server/client";
import Config from "../server/config";

describe("Client automatic away", function () {
	const networkConfig: NetworkConfig = {
		uuid: "67363f03-d903-498b-8e52-031ebb912791",
		awayMessage: "",
		name: "Super Nice Network",
		nick: "thelounge0001",
		host: "example.org",
		port: 6667,
		tls: false,
		userDisconnected: false,
		rejectUnauthorized: true,
		password: "",
		username: "thelounge",
		realname: "thelounge26",
		leaveMessage: "",
		sasl: "",
		saslAccount: "",
		saslPassword: "",
		commands: [],
		ignoreList: [],
		proxyHost: "",
		proxyPort: 1080,
		proxyUsername: "",
		proxyEnabled: false,
		proxyPassword: "",
		channels: [],
	};

	let defaultDelay: number;
	let raw: sinon.SinonStub;
	let client: Client;

	// Build a client with one connected network whose raw() calls we can inspect.
	function setup() {
		const manager = new ClientManager();
		// quit() reaches into the socket server, so provide an empty one
		manager.sockets = {
			sockets: {adapter: {rooms: new Map()}, sockets: new Map()},
		} as any;

		client = new Client(manager, "test", {
			log: false,
			password: "foo",
			sessions: {},
			clientSettings: {awayMessage: "Gone fishing"},
			networks: [networkConfig],
		});

		const network = client.networkFromConfig(networkConfig);
		raw = sinon.stub();
		network.irc = {raw, quit: sinon.stub()} as any;
		client.networks = [network];

		// Simulate an already-attached client; attach/detach are what we exercise
		client.attachedClients["socket-1"] = {token: "", openChannel: -1};
	}

	beforeEach(function () {
		vi.useFakeTimers();
		defaultDelay = Config.values.autoAwayDelay;
		Config.values.autoAwayDelay = 300;
		setup();
	});

	afterEach(function () {
		vi.useRealTimers();
		Config.values.autoAwayDelay = defaultDelay;
	});

	it("sends AWAY once after the delay when no client reattaches", function () {
		client.clientDetach("socket-1");

		vi.advanceTimersByTime(299_999);
		sinon.assert.notCalled(raw);

		vi.advanceTimersByTime(1);
		sinon.assert.calledOnce(raw);
		sinon.assert.calledWithExactly(raw, "AWAY", "Gone fishing");
	});

	it("sends nothing when a client reattaches before the delay expires", function () {
		client.clientDetach("socket-1");
		vi.advanceTimersByTime(60_000);

		client.clientAttach("socket-2", "");
		vi.advanceTimersByTime(60 * 60_000);

		// Neither AWAY nor the un-AWAY that normally follows an attach
		sinon.assert.notCalled(raw);
		expect(client.autoAwayTimer).toBeUndefined();
	});

	it("clears AWAY on reattach once AWAY was actually sent", function () {
		client.clientDetach("socket-1");
		vi.advanceTimersByTime(300_000);
		sinon.assert.calledOnceWithExactly(raw, "AWAY", "Gone fishing");

		client.clientAttach("socket-2", "");
		sinon.assert.calledTwice(raw);
		sinon.assert.calledWithExactly(raw.secondCall, "AWAY");
	});

	it("does not start a second timer while one is already pending", function () {
		client.clientDetach("socket-1");
		vi.advanceTimersByTime(200_000);

		client.attachedClients["socket-3"] = {token: "", openChannel: -1};
		client.clientDetach("socket-3");
		client.clientDetach("socket-3");

		// The original timer still fires at the original 300s mark
		vi.advanceTimersByTime(100_000);
		sinon.assert.calledOnce(raw);
	});

	it("sets AWAY immediately when autoAwayDelay is 0", function () {
		Config.values.autoAwayDelay = 0;

		client.clientDetach("socket-1");
		sinon.assert.calledOnceWithExactly(raw, "AWAY", "Gone fishing");
		expect(client.autoAwayTimer).toBeUndefined();
	});

	it("does not set AWAY when the client has no automatic away message", function () {
		client.awayMessage = "";

		client.clientDetach("socket-1");
		vi.advanceTimersByTime(600_000);

		sinon.assert.notCalled(raw);
	});

	it("uses the user's autoAwayDelay setting over the config value", function () {
		client.config.clientSettings.autoAwayDelay = 60;

		client.clientDetach("socket-1");
		vi.advanceTimersByTime(59_999);
		sinon.assert.notCalled(raw);

		vi.advanceTimersByTime(1);
		sinon.assert.calledOnce(raw);
	});

	it("accepts a numeric string from the settings form", function () {
		client.config.clientSettings.autoAwayDelay = "0";

		client.clientDetach("socket-1");
		sinon.assert.calledOnceWithExactly(raw, "AWAY", "Gone fishing");
	});

	it("falls back to the config value when the user's setting is invalid", function () {
		client.config.clientSettings.autoAwayDelay = "-5";
		expect(client.getAutoAwayDelay()).toBe(300);

		client.config.clientSettings.autoAwayDelay = "";
		expect(client.getAutoAwayDelay()).toBe(300);

		client.config.clientSettings.autoAwayDelay = "soon";
		expect(client.getAutoAwayDelay()).toBe(300);
	});

	it("cancels the pending timer when the client quits", function () {
		client.clientDetach("socket-1");
		client.quit();

		vi.advanceTimersByTime(600_000);
		sinon.assert.notCalled(raw);
		expect(client.autoAwayTimer).toBeUndefined();
	});

	it("does not start a timer for a client that is quitting", function () {
		client.quit();
		// Socket disconnect handlers call clientDetach after quit() has run
		client.clientDetach("socket-1");

		vi.advanceTimersByTime(600_000);
		sinon.assert.notCalled(raw);
		expect(client.autoAwayTimer).toBeUndefined();
	});
});
