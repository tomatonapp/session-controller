/**
 * The five messages between the session controller, on the site's page, and a
 * sync app's frontend in the sandboxed frame: the site's end of them. They pass
 * by `postMessage` alone, each told apart by its `type`. An async app's are in
 * `async_messages.ts`.
 *
 *   frame -> site   ready    the frame's listener is in place; the version of the messages it speaks
 *   site -> frame   config   who takes part, and the app strings the page chose: once after ready, and again when they change
 *   site -> frame   show     a view, and the view before it when the view change to it is to be played; numbered
 *   frame -> site   shown    the `show` of that number is shown: its view change has been played to its end
 *   frame -> site   action   the action the person chose: the tomaton's one action, as its value
 *
 * The messages are a public contract: an app's frontend is written against
 * types generated for the app (`readFrontendTypes` of
 * `@tomatonapp/tomaton-app`), which say the same messages with the app's own
 * view, info, action and strings in them, and a published app keeps speaking
 * the version it was built against. The types here are generic in those,
 * and the devkit's tests check that the two say the same. This file holds
 * no JSX and nothing of the browser, so Node runs it as it is.
 */
import { Option, Schema } from 'effect';
import type { IsSameType } from '../same_type.ts';

export const READY_MESSAGE_TYPE = 'ready';
export const SHOWN_MESSAGE_TYPE = 'shown';
export const ACTION_MESSAGE_TYPE = 'action';
export const CONFIG_MESSAGE_TYPE = 'config';
export const SHOW_MESSAGE_TYPE = 'show';

/** The version of the messages this end speaks, which `ready` says: the only one there is. */
export const MESSAGES_VERSION = 1;

/** The tomaton's one action as an actor sends it: a value of the tomaton's `actionSchema`, which is always an object. The room checks it against the tomaton. */
export type TomatonAction = { readonly [field: string]: unknown };

/** One actor of the session, in actor order, as `config` tells the frame. */
export type ConfigActor = {
	/** The name they take part under: a person's own, or an agent's in the person's locale. */
	readonly name: string;
	/** Their icon, a PNG as a data: URL: the site's for a person, the app's for an agent. */
	readonly icon: string;
	readonly isAgent: boolean;
};

/** What is not a view: who takes part, and the app strings of the person's locale (`Strings`, the app's own). */
export type ConfigMessage<Strings = unknown> = {
	readonly type: typeof CONFIG_MESSAGE_TYPE;
	readonly actors: ReadonlyArray<ConfigActor>;
	readonly strings: Strings;
	/** Which of the app's locales the strings are. */
	readonly locale: string;
};

/**
 * A view to show (`View`, the tomaton's own): with `previousView`, the frame
 * plays the view change between the two; with `view` alone, it draws it at
 * once. `isActive`, `info`, `submittedAction`, `awaitedActors` and `result` are
 * given with the latest view of the session only, since they are what holds
 * now.
 */
export type ShowMessage<View = unknown, Info = unknown, Action = TomatonAction> = {
	readonly type: typeof SHOW_MESSAGE_TYPE;
	/** Which `show` it is, counted by the site from 1: the frame says it back in `shown`. A view sent again (to a frame loaded again) has the number it had. */
	readonly showNumber: number;
	readonly view: View;
	readonly previousView?: View;
	/** With every view, so that the frame keeps nothing. */
	readonly isSoundOn: boolean;
	/** Whose view it is: an actor's index, or -1 for the audience. */
	readonly actorIndex: number;
	/** Whether the person is active now; when not, the frame offers no UX. */
	readonly isActive: boolean;
	/** What the person chooses the action from, the tomaton's `info` for them: whether or not they are active, and never for the audience. */
	readonly info?: Info;
	/** What the person sent for the scene, which they may change until it is applied. */
	readonly submittedAction?: Action;
	/** The actors the session waits for, by index. */
	readonly awaitedActors: ReadonlyArray<number>;
	/** How the session ended, once it is over. */
	readonly result?: ReadonlyArray<number>;
};

export type MessageToFrame<View = unknown, Info = unknown, Action = TomatonAction, Strings = unknown> =
	| ConfigMessage<Strings>
	| ShowMessage<View, Info, Action>;

/** The frame can take messages. */
export type ReadyMessage = {
	readonly type: typeof READY_MESSAGE_TYPE;
	readonly version: typeof MESSAGES_VERSION;
};

/**
 * The `show` numbered `showNumber` is shown: its view change has been played
 * to its end, or its view was drawn at once, so the site counts the interval
 * to the next view from then. It is a hint and never a condition, since the
 * frame runs code nobody reviewed: a frame that never says it is moved on
 * from after the longest a view change may take, and one that says it early
 * only cuts its own view change short.
 */
export type ShownMessage = {
	readonly type: typeof SHOWN_MESSAGE_TYPE;
	readonly showNumber: number;
};

/** The action the person chose. */
export type ActionMessage<Action = TomatonAction> = {
	readonly type: typeof ACTION_MESSAGE_TYPE;
	readonly action: Action;
};

export type MessageToSite<Action = TomatonAction> = ReadyMessage | ShownMessage | ActionMessage<Action>;

/** A `ready`, only of the version this end speaks. */
export const ReadyMessageShape = Schema.Struct({ type: Schema.Literal(READY_MESSAGE_TYPE), version: Schema.Literal(MESSAGES_VERSION) });

/** An `action` whose action is an object. */
export const ActionMessageShape = Schema.Struct({ type: Schema.Literal(ACTION_MESSAGE_TYPE), action: Schema.Record(Schema.String, Schema.Unknown) });

/** What the frame may send, as `MessageToSite` declares it: `ready`, `shown` with the number of a `show` (a whole number from 1), or `action`. */
const MessageToSiteShape = Schema.Union([
	ReadyMessageShape,
	Schema.Struct({ type: Schema.Literal(SHOWN_MESSAGE_TYPE), showNumber: Schema.Int.check(Schema.isGreaterThanOrEqualTo(1)) }),
	ActionMessageShape,
]);

/** Compiles only while `MessageToSiteShape` says exactly what `MessageToSite` declares. */
const MESSAGE_TO_SITE_SHAPE_IS_DECLARED: IsSameType<typeof MessageToSiteShape.Type, MessageToSite> = true;

/** What the frame sent, which is untrusted, read for its shape before anything is done with it, keeping only the fields each message declares; undefined for anything else. */
export const readMessageToSite = (data: unknown): MessageToSite | undefined => Option.getOrUndefined(Schema.decodeUnknownOption(MessageToSiteShape)(data));
