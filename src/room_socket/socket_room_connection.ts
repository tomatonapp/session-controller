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
import { Effect, Fiber, Layer, Option } from 'effect';
import * as Socket from 'effect/socket/Socket';
import { isSessionOver, type LiveSession, type RoomConnection, type ShownViews } from '../room_connection.ts';
import { type LiveSessionMessage, readLiveSessionMessage } from './live_session_message.ts';

/** The wait before a socket that closed is opened again the first time, in milliseconds; each wait after is twice the one before. */
export const FIRST_WAIT_BEFORE_REOPENING_MILLISECONDS = 500;
/** The longest wait before a socket that closed is opened again, in milliseconds. */
export const LONGEST_WAIT_BEFORE_REOPENING_MILLISECONDS = 5000;

/** The wait before a socket is opened again, in milliseconds, after it closed `closesInARow` times without opening in between (0 for the first time). */
export const waitBeforeReopeningOf = (closesInARow: number): number => Math.min(FIRST_WAIT_BEFORE_REOPENING_MILLISECONDS * 2 ** closesInARow, LONGEST_WAIT_BEFORE_REOPENING_MILLISECONDS);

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

/** Hands over each live session an open socket brings (`pull` gives its messages' texts, in order), until it closes; gives the last, or none when it brought none. It starts from no views, since a socket's first message gives them all. */
const handOverUntilClosed = ({ pull, handOver }: { readonly pull: Effect.Effect<ReadonlyArray<string>, Socket.SocketError>; readonly handOver: HandOver }) =>
	Effect.gen(function* () {
		let held: LiveSession | undefined;
		while (true) {
			// Every close fails `pull`, whatever its code: here it is how the socket's messages end, and not an error.
			const texts = yield* Effect.option(pull);
			if (Option.isNone(texts)) {
				return held;
			}
			held = texts.value.reduce<LiveSession | undefined>((before, text) => liveSessionAfterText({ held: before, text, handOver }), held);
		}
	});

/** What following one socket gave: whether it opened, and the live session it held when it closed (none when it brought none). */
type SocketFollowed = { readonly hasOpened: boolean; readonly held: LiveSession | undefined };

/** Follows one socket from its opening to its close: says that it opened and that it closed, and hands over each live session it brings. */
const followSocket = ({ socket, handOver, onSocketOpen }: { readonly socket: Socket.Socket; readonly handOver: HandOver; readonly onSocketOpen?: (isOpen: boolean) => void }) =>
	Effect.gen(function* () {
		// Opens the socket, and gives its messages once it is open.
		const pull = yield* Socket.readerString(socket);
		onSocketOpen?.(true);
		const held = yield* handOverUntilClosed({ pull, handOver });
		onSocketOpen?.(false);
		return { hasOpened: true, held } satisfies SocketFollowed;
	}).pipe(
		// Leaving the scope closes the socket: when it has closed already, and when the fiber is interrupted.
		Effect.scoped,
		// The socket could not be opened, or did not open within the ten seconds Effect gives it.
		Effect.catch(() => Effect.succeed({ hasOpened: false, held: undefined } satisfies SocketFollowed)),
	);

/** Follows the room until its session is over: a socket that closes is opened again after a wait, longer each time one closes without having opened. One that closes on a session that is over is not opened again, since nothing comes after its last message. */
const followRoom = ({ address, handOver, onSocketOpen }: { readonly address: string; readonly handOver: HandOver; readonly onSocketOpen?: (isOpen: boolean) => void }) =>
	Effect.gen(function* () {
		// A WebSocket is opened at `address` each time this socket is read.
		const socket = yield* Socket.makeWebSocket(address);
		let closesInARow = 0;
		while (true) {
			const followed = yield* followSocket({ socket, handOver, onSocketOpen });
			if (followed.held !== undefined && isSessionOver(followed.held)) {
				return;
			}
			closesInARow = followed.hasOpened ? 0 : closesInARow;
			yield* Effect.sleep(waitBeforeReopeningOf(closesInARow));
			closesInARow += 1;
		}
	});

type OpenWebSocket = (address: string) => Socket.WebSocketLike;

/** Where the connection's WebSockets come from: `openWebSocket`, or the browser's own when there is none. */
const webSocketsFrom = (openWebSocket: OpenWebSocket | undefined) =>
	openWebSocket === undefined ? Socket.layerWebSocketConstructorGlobal : Layer.succeed(Socket.WebSocketConstructor, openWebSocket);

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

/** The connection to a room for one actor, over a WebSocket that is only read. Subscribing starts a fiber of Effect's that follows the room, and unsubscribing interrupts it wherever it is: an open socket is closed, a wait is ended, and nothing is handed over after. */
export const socketRoomConnectionOf = ({ address, sendAction, onSocketOpen, onLiveSession, openWebSocket }: SocketRoomConnectionOptions): RoomConnection => ({
	subscribe: (react) => {
		const handOver: HandOver = (liveSession) => {
			onLiveSession?.(liveSession);
			react(liveSession);
		};
		const following = Effect.runFork(followRoom({ address, handOver, onSocketOpen }).pipe(Effect.provide(webSocketsFrom(openWebSocket))));
		return () => {
			Effect.runFork(Fiber.interrupt(following));
		};
	},
	sendAction,
});
