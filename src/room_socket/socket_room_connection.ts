/**
 * The connection to a room over a WebSocket: the `RoomConnection` the page
 * that holds the session controller makes, for one actor of the room or for
 * the audience.
 *
 * The socket is only read: opening it is what asks the room for the session,
 * and nothing is sent on it. An action is sent with the function the page
 * hands over (`sendAction`), a request, which has an answer; what the action
 * did comes back over the socket, as it does to every page of the room.
 */
import { isSessionOver, type LiveSession, type RoomConnection, type ShownViews } from '../room_connection.ts';
import { type LiveSessionMessage, readLiveSessionMessage } from './live_session_message.ts';
import { followRoom, type OpenWebSocket } from './room_following.ts';

/** The live session held after `message` arrived on a socket that gave `held` before it (undefined for its first message): the views of both, since a message after the first holds only the views its action brought, and everything else from the message. */
export const liveSessionWithMessage = ({ held, message }: { readonly held: LiveSession | undefined; readonly message: LiveSessionMessage }): LiveSession => {
	const { type: _type, views, ...now } = message;
	const heldViews: ReadonlyArray<ShownViews> = held?.views ?? [];
	return { ...now, views: [...heldViews, ...views] };
};

/** What hands a live session over: to the session controller, and to whoever made the connection. */
type HandOver = (liveSession: LiveSession) => void;

/** The live session held after the socket brought `text`: `held` with its message, handed over; `held` as it was, and nothing handed over, for a text that is not a live session message. */
const liveSessionAfterText = ({ held, text, handOver }: { readonly held: LiveSession | undefined; readonly text: string; readonly handOver: HandOver }): LiveSession | undefined => {
	const message = readLiveSessionMessage(text);
	if (message === undefined) {
		return held;
	}
	const liveSession = liveSessionWithMessage({ held, message });
	handOver(liveSession);
	return liveSession;
};

export type SocketRoomConnectionOptions = {
	/** The address of the room's socket for the actor, which the page works out (on this computer, `ws://<host>/api/rooms/<room id>/socket?actor=<n>`). */
	readonly address: string;
	/** Sends the action the person chose, for the scene they were shown: the page's, which says to the room who sends. */
	readonly sendAction: RoomConnection['sendAction'];
	/** Told whether the socket is open, each time that changes. */
	readonly onSocketOpen?: (isOpen: boolean) => void;
	/** Told each live session handed over, as it is held: every view so far. */
	readonly onLiveSession?: (liveSession: LiveSession) => void;
	/** Opens a WebSocket: a test gives a made-up one; the page gives none, and the browser's own is used. */
	readonly openWebSocket?: OpenWebSocket;
};

/** The connection to a room for one actor, over a WebSocket that is only read. Subscribing follows the room (`followRoom`), and nothing is handed over once it is unsubscribed from. */
export const socketRoomConnectionOf = ({ address, sendAction, onSocketOpen, onLiveSession, openWebSocket }: SocketRoomConnectionOptions): RoomConnection => ({
	subscribe: (react) => {
		const handOver: HandOver = (liveSession) => {
			onLiveSession?.(liveSession);
			react(liveSession);
		};
		return followRoom<LiveSession>({ address, heldAfterText: ({ held, text }) => liveSessionAfterText({ held, text, handOver }), isOver: isSessionOver, onSocketOpen, openWebSocket });
	},
	sendAction,
});
