export type StoreRow = Readonly<Record<string, unknown>>;
export interface Ports {
	now(): number;
	random(): string;
	report(id: string, socket: string): void;
	/** Bound values only. The adapter translates ? placeholders for its driver. */
	sql?: (statement: string, ...args: (string | number | null)[]) => readonly StoreRow[];
}
export interface Words {
	en: string;
	vi: string;
}
export interface Evidence extends Words {
	at?: number;
	actor?: string;
	alert?: boolean;
}
export interface Step {
	number: number;
	sqlite: string;
	postgres?: string;
}
export interface Events {
	action: {
		phase: "before" | "after";
		kinds: readonly string[];
		replay?: boolean;
		approve?: () => void;
	};
	outside: string;
	answer: string;
	trouble: {
		source: "visitor" | "server";
		status?: number;
	};
	job: {
		name: string;
		outcome: string;
	};
	version: {
		phase: "start" | "worked" | "rollback";
		version: string;
	};
	/** `before` inside the transaction that queues the message, `after` when the provider answers. */
	send: ({
		phase: "before";
	} & SendAsk) | {
		phase: "after";
		id: string;
		status: SendResult;
		providerId?: string;
	};
	/** `before` a model call or paid job, with the most it can cost. `after` with what it did cost; 0 gives the money back. */
	spend: ({
		phase: "before";
	} & SpendAsk) | {
		phase: "after";
		id: string;
		amountMinor: number;
	};
}
export type SendResult = "sent" | "delivered" | "bounced" | "failed" | "dead_letter";
export interface SendAsk {
	id: string;
	channel: "email" | "whatsapp" | "zalo" | "sms" | "webhook";
	audience: "internal" | "client" | "prospect" | "external";
	criticality: "critical" | "transactional" | "bulk";
	recipient: string;
	/** The reader's IANA time zone. */
	timeZone: string;
	subject?: string;
	body: string;
	sender?: string;
	/** Left out counts as a first contact. */
	firstContact?: boolean;
	emergency?: boolean;
	tenant: {
		id: string;
		brand: string;
		otherBrands: readonly string[];
		otherTenantIds?: readonly string[];
		otherPeople?: readonly string[];
	};
}
export interface SpendAsk {
	id: string;
	/** Who or what pays: a tenant, a project, a whole app. */
	scope: string;
	kind: "compute" | "egress" | "storage" | "model" | "other";
	/** Whole minor units, rounded up. */
	amountMinor: number;
	currency: string;
	/** What a prepaid wallet holds now, read in the same transaction. */
	wallet?: () => {
		availableMinor: number;
		currency: string;
	};
}
/** A guard said no. Show the reasons; they never hold the words of a message or who it was for. */
export declare class Refused extends Error {
	readonly name = "Refused";
	readonly reasons: readonly string[];
	constructor(what: string, reasons: readonly string[]);
}
export type Socket = keyof Events;
export type Hooks = {
	[K in Socket]?: (value: Events[K], ports: Ports) => Events[K] | void;
};
export interface Plug {
	readonly id: string;
	readonly does: Words;
	readonly guard: boolean;
	/** An app may switch it off by name. Every other plug is always on. */
	readonly optional?: true;
	readonly sockets: Hooks;
	readonly tables?: readonly Step[];
	evidence(ports: Ports): readonly Evidence[];
	/** Gates run on the exact code shipped to the app. */
	check?(): boolean;
}
export interface RecordOfWork {
	id: string;
	does: Words;
	evidence: readonly Evidence[];
	unavailable: boolean;
}
export declare const counts = "CREATE TABLE IF NOT EXISTS foundation_count (id text primary key, total integer not null, at bigint not null);";
export declare function count(p: Ports, id: string): void;
export declare function counted(p: Ports, id: string, text: Words): Evidence[];
export declare function ordered(input: readonly Plug[]): Plug[];
export declare function connect(input: readonly Plug[], ports: Ports, options?: {
	readonly off?: readonly string[];
}): {
	run: <K extends Socket>(socket: K, value: Events[K]) => Events[K];
	describe: () => RecordOfWork[];
};
export type Json = null | boolean | number | string | readonly Json[] | {
	readonly [key: string]: Json;
};
/** `id` names the person, not the account: two accounts of one person are one approver. */
export interface Actor {
	readonly id: string;
	readonly human: boolean;
}
/** Everything the approver has to see. Change any of it and the approval no longer covers it. */
export interface Ask {
	/** The tenant. Use one fixed word when the database holds a single business. */
	readonly scope: string;
	readonly kind: string;
	/** The one thing this is about. To do the same thing again, name a new subject (the week, the invoice, the post). */
	readonly subject: string;
	/** Who gains from it, when that is a person: they cannot approve it, whoever proposed it. */
	readonly forPerson?: string;
	/** Whole minor units, always with a currency. */
	readonly amountMinor?: number;
	readonly currency?: string;
	readonly body: Json;
}
type Verdict = "approve" | "reject" | "withdraw";
type State = "waiting" | "approved" | "rejected" | "withdrawn" | "replaced" | "expired" | "started" | "done" | "failed";
interface Proposal {
	readonly id: string;
	readonly version: number;
	readonly digest: string;
	readonly state: State;
	readonly ask: Ask;
	readonly proposer: Actor;
	readonly needs: number;
	readonly approvers: readonly string[];
	readonly result: Json;
}
interface Query {
	readonly sql: string;
	readonly params: readonly (string | number | null)[];
}
export type Row = Readonly<Record<string, unknown>>;
export type Steps<T> = Generator<Query, T, readonly Row[]>;
interface Policy {
	/** How many different people must approve. Asked when it is proposed and again when it starts; the higher answer counts. */
	needs(ask: Ask, proposer: Actor): number;
	/** May this person approve this? Asked at the approval and again at the start, so a right taken away in between counts. */
	mayApprove(person: string, ask: Ask): boolean | Steps<boolean>;
	/** How long a proposal can wait, approved or not, before it must be made again. */
	readonly ttlMs: number;
}
export declare class ApprovalError extends Error {
	readonly code: string;
	constructor(code: string, why: string, options?: ErrorOptions);
}
/** The fingerprint of an ask: the approver's screen sends back the one it showed, and start works it out again. */
export declare function digestOf(ask: Ask): string;
declare function read(scope: string, id: string): Steps<Proposal>;
declare function waiting(scope: string): Steps<readonly Proposal[]>;
declare function finish(scope: string, id: string, ok: boolean, result: Json): Steps<Proposal>;
interface Decision {
	readonly scope: string;
	readonly id: string;
	readonly by: Actor;
	readonly verdict: Verdict;
	readonly reason?: string;
	/** The one that was on the person's screen. */
	readonly digest: string;
}
interface Go {
	readonly again: boolean;
	readonly proposal: Proposal;
}
interface Approvals {
	readonly propose: (ask: Ask, by: Actor) => Steps<Proposal>;
	readonly decide: (decision: Decision) => Steps<Proposal>;
	readonly start: (ask: Ask, by: Actor) => Steps<Go>;
	readonly finish: typeof finish;
	readonly read: typeof read;
	readonly waiting: typeof waiting;
}
export declare function createApprovals(policy: Policy): Approvals;
export declare function runAsync<T>(steps: Steps<T>, query: (sql: string, params: readonly (string | number | null)[]) => Promise<readonly Row[]>): Promise<T>;
export declare function runSync<T>(steps: Steps<T>, query: (sql: string, params: readonly (string | number | null)[]) => readonly Row[]): T;
type Taken<R> = {
	readonly kind: "mine";
	readonly claim: string;
} | {
	readonly kind: "running";
	readonly why?: string;
} | {
	readonly kind: "kept";
	readonly value: R;
} | {
	readonly kind: "mismatch";
};
/** Where claims and answers live. Each call is one indivisible step in the store. `Tx` is the store's own transaction. */
export interface OnceStore<R, Tx = never> {
	/** Claims a key nobody holds, or one whose claim ran out with no answer. Every claim gets a name never used before. */
	take(key: string, fingerprint: string, holdMs: number): Promise<Taken<R>>;
	/** Keeps the answer if `claim` still holds the key (a claim that ran out and that nobody took over still holds it), else false. */
	keep(key: string, claim: string, value: R, tx?: Tx): Promise<boolean>;
	/** Gives the key back if `claim` still holds it and has no answer; otherwise does nothing. */
	drop(key: string, claim: string): Promise<void>;
}
interface Ask$1<R, Tx = never> {
	readonly store: OnceStore<R, Tx>;
	readonly key: string;
	/** Equal for equal requests, whatever order their fields came in: `canonicalJson(body)`. */
	readonly fingerprint: string;
	/** How long a crash may block the key, and how long a run may take. */
	readonly holdMs: number;
	/** How often a second ask looks again before it answers 'conflict' (50), and the rest between looks (100 ms). */
	readonly waits?: number;
	readonly pause?: () => Promise<unknown>;
}
type Idempotent<R> = {
	readonly kind: "applied";
	readonly value: R;
} | {
	readonly kind: "replayed";
	readonly value: R;
} | {
	readonly kind: "mismatch";
	readonly error: string;
} | {
	readonly kind: "conflict";
	readonly error: string;
};
interface Lost {
	readonly kind: "lost";
	readonly error: string;
}
interface Unkept<R> {
	readonly kind: "unkept";
	readonly value: R;
	readonly error: string;
}
type Keep<R, Tx = never> = (value: R, tx: Tx) => Promise<void>;
/** Runs `run` once per key; see the top of this file. A write outside the store's database ignores `keep` and just returns its answer. */
export declare function doOnce<R, Tx = never>(ask: Ask$1<R, Tx>, run: (keep: Keep<R, Tx>) => Promise<R>): Promise<Idempotent<R> | Lost | Unkept<R>>;
type ParseOk<T> = {
	readonly ok: true;
	readonly value: T;
};
type ParseErr = {
	readonly ok: false;
	readonly error: string;
};
type Parsed<T> = ParseOk<T> | ParseErr;
type VerbKind = "read" | "write" | "destroy";
interface VerbSpec {
	readonly verb: string;
	readonly kind: VerbKind;
	/** Targets the verb may touch per `perMs` window (bucket size; refills continuously). Ignored for reads. */
	readonly cap: number;
	readonly perMs: number;
}
export declare class WriteCaps {
	#private;
	constructor(specs: readonly VerbSpec[], now: () => number);
	/** ok(targets) and the targets spent, or an error naming why the call is refused. Nothing is spent on a refusal. */
	authorize(verb: string, targets: number): Parsed<number>;
}
export type OnceRun = (sql: string, params: readonly (string | number)[]) => readonly Readonly<Record<string, unknown>>[];
export declare function sqliteOnceStore<R>(run: OnceRun, now: () => number): OnceStore<R, OnceRun>;
interface AskHere {
	readonly key: string;
	/** Equal for equal requests, whatever order their fields came in. */
	readonly fingerprint: string;
}
/** Runs `write` once per key, inside the transaction the caller has open. `write` may not wait: nobody else gets in between. */
export declare function onceHere<R>(run: OnceRun, { key, fingerprint }: AskHere, write: () => R, now: number): Idempotent<R>;
/** Forgets every key whose claim ran out more than `ms` ago; an ask with that key is then new. Returns how many. */
export declare const forgetOnce: (run: OnceRun, ms: number, now: number) => number;
interface SecretHit {
	readonly id: string;
	readonly what: string;
	readonly match: string;
	readonly index: number;
}
/** Every credential-shaped string in `text` (fixed shapes, then high-entropy literals assigned to a secret-named key). */
export declare function findSecrets(text: string): SecretHit[];
interface LedgerLine {
	readonly account: string;
	readonly debitMinor?: number;
	readonly creditMinor?: number;
}
export interface JournalEntry {
	readonly id: string;
	readonly currency: string;
	readonly lines: readonly LedgerLine[];
	readonly memo?: string;
}
export interface Ledger {
	readonly currency: string;
	readonly entries: readonly JournalEntry[];
	readonly balances: ReadonlyMap<string, number>;
}
export declare function emptyLedger(currency: string): Ledger;
/** Post one balanced entry. Returns a new ledger; the old one is untouched. Re-posting an entry id is refused. */
export declare function postEntry(ledger: Ledger, entry: JournalEntry): Ledger;
/** The ledger-wide invariant: balances always sum to zero. */
export declare function trialBalance(ledger: Ledger): number;
/** Inside the host transaction. Zero allows the request. Otherwise wait until
 * the returned time, without claiming an intent or consuming another attempt. */
export declare function retryWindow(p: Ports, service: string, repeat: boolean, options?: {
	burst: number;
	perMs: number;
	cooldownMs: number;
	failures: number;
}): number;
/** True once when the service first stops. A response closes the incident. */
export declare function serviceResult(p: Ports, service: string, healthy: boolean, options?: {
	burst: number;
	perMs: number;
	cooldownMs: number;
	failures: number;
}, retryAfterMs?: number): boolean;
type BudgetLevel = "OK" | "WARN" | "THROTTLE" | "HARD_STOP";
interface BudgetReason {
	readonly code: string;
	readonly level: BudgetLevel;
	readonly message: string;
}
interface BudgetReport {
	readonly level: BudgetLevel;
	readonly reasons: readonly BudgetReason[];
	readonly spentMinor: number;
	readonly burnMinorPerHour: number;
	/** The share of spend that is egress, in percent with two decimals. */
	readonly egress_pct: number;
	/** Spend at the end of the period if the burn rate holds. */
	readonly projectedMinor: number;
	/** When the cap is reached at this rate, or null when it is not reached in this period. */
	readonly exhaustedAtMs: number | null;
}
export interface Budget {
	scope: string;
	capMinor: number;
	currency: string;
	startsAt: number;
	endsAt: number;
	setBy: string;
}
/** One budget per scope. Setting it again is how a person raises the cap or opens the next period. */
export declare function setBudget(ports: Ports, budget: Budget): void;
/** What the budget of this scope says now, or null when it has none. */
export declare function budgetReport(ports: Ports, scope: string): (BudgetReport & {
	readonly capMinor: number;
	readonly currency: string;
}) | null;
export declare const activityTable: string;
export declare const looksLikeOrder: (text: string) => boolean;
export interface SendConsent {
	/** The signed-in owner who agrees. The app checks that it is the owner before it calls. */
	approver: string;
	tenant: string;
	channel: SendAsk["channel"];
	audience: SendAsk["audience"];
	/** One address, or `@domain`. Needed for an internal consent. */
	recipient?: string;
	firstContact?: boolean;
	emergency?: boolean;
	/** When it runs out. Left out, it stands until it is taken back. */
	until?: number;
}
/** The owner agrees once, and messages like this may go until the day it ends or is taken back. */
export declare function grantSendConsent(ports: Ports, consent: SendConsent): string;
export declare function revokeSendConsent(ports: Ports, id: string): void;
/** Messages that need a person: no answer in time, or failed and never put aside. */
export declare function lateReceipts(ports: Ports): readonly string[];
export declare const catalog: {
	id: string;
	does: Words;
	guard: boolean;
	optional: boolean;
	tables: readonly Step[];
}[];
export declare const schema: (dialect?: "sqlite" | "postgres") => string;
export declare const createFoundation: (ports: Ports, options?: {
	readonly off?: readonly string[];
}) => {
	run: <K extends Socket>(socket: K, value: Events[K]) => Events[K];
	describe: () => RecordOfWork[];
};
export declare function checkFoundation(): string[];

export {};
