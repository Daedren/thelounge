import SqliteMessageStorage from "./plugins/messageStorage/sqlite";
import Config from "./config";
import {DeletionRequest} from "./plugins/messageStorage/types";
import log from "./log";
import {MessageType} from "../shared/types/msg";

const status_types = [
	MessageType.AWAY,
	MessageType.BACK,
	MessageType.INVITE,
	MessageType.JOIN,
	MessageType.KICK,
	MessageType.MODE,
	MessageType.MODE_CHANNEL,
	MessageType.MODE_USER,
	MessageType.NICK,
	MessageType.PART,
	MessageType.QUIT,
	MessageType.CTCP, // not technically a status, but generally those are only of interest temporarily
	MessageType.CTCP_REQUEST,
	MessageType.CHGHOST,
	MessageType.TOPIC,
	MessageType.TOPIC_SET_BY,
];

// The part of a network config the cleaner needs.
// `logMaxAgeDays` overrides `storagePolicy.maxAgeDays` for that network:
// a number of days, or -1 to keep that network's messages forever.
export type NetworkLogPolicy = {
	uuid: string;
	logMaxAgeDays?: number;
};

export class StorageCleaner {
	db: SqliteMessageStorage;
	messageTypes: MessageType[] | null;
	limit: number;
	ticker?: ReturnType<typeof setTimeout>;
	errCount: number;
	isStopped: boolean;
	getNetworks: () => NetworkLogPolicy[];

	constructor(db: SqliteMessageStorage, getNetworks: () => NetworkLogPolicy[] = () => []) {
		this.errCount = 0;
		this.isStopped = true;
		this.db = db;
		this.limit = 200;
		this.getNetworks = getNetworks;

		const policy = Config.values.storagePolicy;

		switch (policy.deletionPolicy) {
			case "statusOnly":
				this.messageTypes = status_types;
				break;
			case "everything":
				this.messageTypes = null;
				break;
			default:
				// exhaustive switch guard, blows up when user specifies a invalid policy enum
				this.messageTypes = assertNoBadPolicy(policy.deletionPolicy);
		}
	}

	// One request per network with its own maxAge, plus one for all other networks
	// when the global storage policy is enabled. Networks with -1 are never cleaned.
	private genDeletionRequests(): DeletionRequest[] {
		const policy = Config.values.storagePolicy;
		const overrides = this.getNetworks().filter(
			(network) => typeof network.logMaxAgeDays === "number"
		);
		const requests: DeletionRequest[] = [];

		for (const network of overrides) {
			if (network.logMaxAgeDays === -1) {
				continue;
			}

			requests.push({
				limit: this.limit,
				messageTypes: this.messageTypes,
				olderThanDays: network.logMaxAgeDays as number,
				networks: [network.uuid],
			});
		}

		if (policy.enabled) {
			requests.push({
				limit: this.limit,
				messageTypes: this.messageTypes,
				olderThanDays: policy.maxAgeDays,
				networks: null,
				excludeNetworks: overrides.map((network) => network.uuid),
			});
		}

		return requests;
	}

	runDeletesNoLimit(): number {
		const requests = this.genDeletionRequests();

		if (requests.length === 0) {
			// this is meant to be used by cli tools, so we guard against this
			throw new Error("storage policy is disabled");
		}

		return requests.reduce(
			(total, req) => total + this.db.deleteMessages({...req, limit: -1}),
			0
		);
	}

	private runDeletes() {
		if (this.isStopped) {
			return;
		}

		if (!this.db.isEnabled) {
			// TODO: remove this once the server is intelligent enough to wait for init
			this.schedule(30 * 1000);
			return;
		}

		let hitLimit = false;

		try {
			for (const req of this.genDeletionRequests()) {
				const numDeleted = this.db.deleteMessages(req);

				if (numDeleted >= req.limit) {
					hitLimit = true;
				}
			}

			this.errCount = 0; // reset when it works
		} catch (err: any) {
			this.errCount++;
			log.error("can't clean messages", err.message);

			if (this.errCount === 2) {
				log.error("Cleaning failed too many times, will not retry");
				this.stop();
				return;
			}
		}

		// need to recheck here as the field may have changed since the await
		if (this.isStopped) {
			return;
		}

		if (hitLimit) {
			this.schedule(5000); // give others a chance to execute queries
		} else {
			this.schedule(5 * 60 * 1000);
		}
	}

	private schedule(ms: number) {
		this.ticker = setTimeout(() => {
			try {
				this.runDeletes();
			} catch (err) {
				log.error("storageCleaner: unexpected failure");
				throw err;
			}
		}, ms);
	}

	start() {
		this.isStopped = false;
		this.schedule(0);
	}

	stop() {
		this.isStopped = true;

		if (!this.ticker) {
			return;
		}

		clearTimeout(this.ticker);
	}
}

function assertNoBadPolicy(_: never): never {
	throw new Error(
		`Invalid deletion policy "${Config.values.storagePolicy.deletionPolicy}" in the \`storagePolicy\` object, fix your config.`
	);
}
