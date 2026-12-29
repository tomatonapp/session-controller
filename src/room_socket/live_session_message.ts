/**
 * The one message a room sends a page over its socket, which the page only
 * reads: the page sends its person's action as a request, which has an
 * answer.
 *
 * On one open socket the messages come in order and none is lost, so
 * nothing in a message counts them, and the room closes the socket after
 * the last message of a session that is over. This file holds nothing of the
 * browser, so Node runs it as it is, for a back end to write the message
 * with.
 */
import { Option, Schema } from 'effect';
import { type LiveSession, REVEALED } from '../room_connection.ts';
import type { IsSameType } from '../same_type.ts';

/** The `type` of the message that tells a page how its session stands. */
export const LIVE_SESSION_MESSAGE_TYPE = 'liveSession';

/** A live session of the actor a socket is for, as the room sends it: in the first message after the socket opens every view so far, in each after only the views the action that made it brought (none when no scene was performed), and in both how the session stands now, said whole. */
export type LiveSessionMessage = { readonly type: typeof LIVE_SESSION_MESSAGE_TYPE } & LiveSession;

/** The message that sends `liveSession`, as the room writes it. */
export const liveSessionMessageOf = (liveSession: LiveSession): LiveSessionMessage => ({ type: LIVE_SESSION_MESSAGE_TYPE, ...liveSession });

/** A whole number from `minimum` up. */
const wholeNumberFrom = (minimum: number) => Schema.Int.check(Schema.isGreaterThanOrEqualTo(minimum));

/** A live session, as `LiveSession` declares it. The views and the info are the tomaton's own, passed on unread. */
const LiveSessionShape = Schema.Struct({
	actorIndex: wholeNumberFrom(REVEALED),
	views: Schema.Array(Schema.Struct({ scene: wholeNumberFrom(0), views: Schema.Array(Schema.Unknown) })),
	scene: wholeNumberFrom(1),
	isActive: Schema.Boolean,
	info: Schema.optionalKey(Schema.Unknown),
	submittedAction: Schema.optionalKey(Schema.Record(Schema.String, Schema.Unknown)),
	awaitedActors: Schema.Array(Schema.Int),
	result: Schema.optionalKey(Schema.Array(Schema.Int)),
	failed: Schema.optionalKey(Schema.Struct({ scene: wholeNumberFrom(1) })),
	hasRevealedViews: Schema.optionalKey(Schema.Boolean),
});

/** Compiles only while `LiveSessionShape` says exactly what `LiveSession` declares. */
const LIVE_SESSION_SHAPE_IS_DECLARED: IsSameType<typeof LiveSessionShape.Type, LiveSession> = true;

/** A live session message as the socket brings it: JSON text of the live session with its `type`. */
const LiveSessionMessageText = Schema.fromJsonString(Schema.Struct({ type: Schema.Literal(LIVE_SESSION_MESSAGE_TYPE), ...LiveSessionShape.fields }));

/** The live session message a socket's message holds (its data, the JSON text the room sent), read for its type and shape although the room is the site's own; undefined for anything else. */
export const readLiveSessionMessage = (data: unknown): LiveSessionMessage | undefined => Option.getOrUndefined(Schema.decodeUnknownOption(LiveSessionMessageText)(data));
