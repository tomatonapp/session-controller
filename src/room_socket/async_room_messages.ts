/**
 * The messages of an async room's socket, each as JSON text: the two the room
 * sends a page, `asyncSession` and `asyncView`, and the one a page sends the
 * room, `action`.
 *
 * On one open socket the messages come in order and none is lost, so nothing
 * in a message counts them. This file holds nothing of the browser, so Node
 * runs it as it is, for a back end to write and read the messages with.
 */
import { Option, Schema } from 'effect';
import { ACTION_MESSAGE_TYPE, type ActionMessage, ActionMessageShape, type TomatonAction } from '../messenger/messages.ts';
import { REVEALED } from '../room_connection.ts';
import type { IsSameType } from '../same_type.ts';

/** The `type` of the message that tells a page how its session stands. */
export const ASYNC_SESSION_MESSAGE_TYPE = 'asyncSession';
/** The `type` of the message that brings a page the view of a tick. */
export const ASYNC_VIEW_MESSAGE_TYPE = 'asyncView';

/** How the session of an async app stands for one viewer, an actor or the audience, or, once it is over, revealed. Each time in it is a whole number of milliseconds, from 0. */
export type AsyncSession = {
	/** Whose views these are: an actor's index, -1 for the audience, or -2 for the revealed view of a session that is over. */
	readonly actorIndex: number;
	/** How long the session lasts, unless its rules end it before. */
	readonly sessionMilliseconds: number;
	/** The session's time now: 0 until the first tick. */
	readonly elapsedMilliseconds: number;
	/** How long it is until the first tick, counted from when the message is sent; 0 once the ticks have begun. */
	readonly millisecondsUntilStart: number;
	/** What the viewer is shown now, the tomaton's own, which the session controller passes on unread. */
	readonly view: unknown;
	/** How the session ended, one whole number for each actor, once it is over. */
	readonly result?: ReadonlyArray<number>;
	/** The session's time when it failed, which ended it. */
	readonly failed?: { readonly elapsedMilliseconds: number };
};

/** The view of a tick, for the viewer a socket is for. */
export type AsyncView = {
	/** The session's time at the tick, a whole number of milliseconds. */
	readonly elapsedMilliseconds: number;
	readonly view: unknown;
};

/** Sent when the socket opens, when the session starts its first tick, and when it is over. */
export type AsyncSessionMessage = { readonly type: typeof ASYNC_SESSION_MESSAGE_TYPE } & AsyncSession;

/** Sent for each tick whose view differs from the one before. */
export type AsyncViewMessage = { readonly type: typeof ASYNC_VIEW_MESSAGE_TYPE } & AsyncView;

/** What an async room sends a page over its socket. */
export type AsyncRoomMessage = AsyncSessionMessage | AsyncViewMessage;

/** The message that sends `asyncSession`, as the room writes it. */
export const asyncSessionMessageOf = (asyncSession: AsyncSession): AsyncSessionMessage => ({ type: ASYNC_SESSION_MESSAGE_TYPE, ...asyncSession });

/** The message that sends `asyncView`, as the room writes it. */
export const asyncViewMessageOf = (asyncView: AsyncView): AsyncViewMessage => ({ type: ASYNC_VIEW_MESSAGE_TYPE, ...asyncView });

/** The message that sends `action`, as a page writes it: the frame's own. It names no actor, since the room knows whom the socket is for. */
export const asyncActionMessageOf = (action: TomatonAction): ActionMessage => ({ type: ACTION_MESSAGE_TYPE, action });

const Milliseconds = Schema.Int.check(Schema.isGreaterThanOrEqualTo(0));

/** An async session, as `AsyncSession` declares it. */
const AsyncSessionShape = Schema.Struct({
	actorIndex: Schema.Int.check(Schema.isGreaterThanOrEqualTo(REVEALED)),
	sessionMilliseconds: Milliseconds,
	elapsedMilliseconds: Milliseconds,
	millisecondsUntilStart: Milliseconds,
	view: Schema.Unknown,
	result: Schema.optionalKey(Schema.Array(Schema.Int)),
	failed: Schema.optionalKey(Schema.Struct({ elapsedMilliseconds: Milliseconds })),
});

/** Compiles only while `AsyncSessionShape` says exactly what `AsyncSession` declares. */
const ASYNC_SESSION_SHAPE_IS_DECLARED: IsSameType<typeof AsyncSessionShape.Type, AsyncSession> = true;

/** The view of a tick, as `AsyncView` declares it. */
const AsyncViewShape = Schema.Struct({ elapsedMilliseconds: Milliseconds, view: Schema.Unknown });

/** Compiles only while `AsyncViewShape` says exactly what `AsyncView` declares. */
const ASYNC_VIEW_SHAPE_IS_DECLARED: IsSameType<typeof AsyncViewShape.Type, AsyncView> = true;

/** What the room sends as the socket brings it: JSON text of one of the two messages. */
const AsyncRoomMessageText = Schema.fromJsonString(
	Schema.Union([
		Schema.Struct({ type: Schema.Literal(ASYNC_SESSION_MESSAGE_TYPE), ...AsyncSessionShape.fields }),
		Schema.Struct({ type: Schema.Literal(ASYNC_VIEW_MESSAGE_TYPE), ...AsyncViewShape.fields }),
	]),
);

/** The message of the room a socket's message holds (its data, the JSON text the room sent), read for its type and shape although the room is the site's own; undefined for anything else. */
export const readAsyncRoomMessage = (data: unknown): AsyncRoomMessage | undefined => Option.getOrUndefined(Schema.decodeUnknownOption(AsyncRoomMessageText)(data));

/** What a page sends as the room's end of the socket is given it: JSON text of an `action`. */
const AsyncActionMessageText = Schema.fromJsonString(ActionMessageShape);

/** The `action` a socket's message holds (its data, the text a page sent), for a back end; undefined for anything else, since anyone may send anything on a socket. That the action is one the tomaton takes is not checked. */
export const readAsyncActionMessage = (data: unknown): ActionMessage | undefined => Option.getOrUndefined(Schema.decodeUnknownOption(AsyncActionMessageText)(data));
