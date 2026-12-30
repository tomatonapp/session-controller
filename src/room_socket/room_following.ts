/**
 * Following a room over a WebSocket, whatever its messages are: a fiber that
 * opens the socket, reads what it brings, and opens it again when it closes,
 * until the session is over.
 */
import { Effect, Fiber, Layer, Option } from 'effect';
import * as Socket from 'effect/socket/Socket';

/** The wait before a socket that closed is opened again the first time, in milliseconds; each wait after is twice the one before. */
export const FIRST_WAIT_BEFORE_REOPENING_MILLISECONDS = 500;
/** The longest wait before a socket that closed is opened again, in milliseconds. */
export const LONGEST_WAIT_BEFORE_REOPENING_MILLISECONDS = 5000;

/** The wait before a socket is opened again, in milliseconds, after it closed `closesInARow` times without opening in between (0 for the first time). */
export const waitBeforeReopeningOf = (closesInARow: number): number => Math.min(FIRST_WAIT_BEFORE_REOPENING_MILLISECONDS * 2 ** closesInARow, LONGEST_WAIT_BEFORE_REOPENING_MILLISECONDS);

/** Opens a WebSocket at an address. */
export type OpenWebSocket = (address: string) => Socket.WebSocketLike;

/** Sends a text on an open socket. */
export type SendText = (text: string) => void;

/** What a socket's messages are to whoever follows the room, who holds a `Held` of them: the session as they told it. */
type SocketReading<Held> = {
	/** What is held after the socket brought `text`; `held` is undefined for a socket's first message, since each socket starts anew. */
	readonly heldAfterText: (brought: { readonly held: Held | undefined; readonly text: string }) => Held | undefined;
	/** Told whether the socket is open, each time that changes. */
	readonly onSocketOpen?: (isOpen: boolean) => void;
	/** Told how to send on the socket while it is open, and undefined once it no longer is. */
	readonly onSendingChange?: (sendText: SendText | undefined) => void;
};

/** Reads what an open socket brings (`pull` gives its messages' texts, in order), until it closes; gives what is then held, or none when it brought none. */
const readUntilClosed = <Held>({ pull, heldAfterText }: { readonly pull: Effect.Effect<ReadonlyArray<string>, Socket.SocketError> } & Pick<SocketReading<Held>, 'heldAfterText'>) =>
	Effect.gen(function* () {
		let held: Held | undefined;
		while (true) {
			// Every close fails `pull`, whatever its code: here it is how the socket's messages end, and not an error.
			const texts = yield* Effect.option(pull);
			if (Option.isNone(texts)) {
				return held;
			}
			held = texts.value.reduce<Held | undefined>((before, text) => heldAfterText({ held: before, text }), held);
		}
	});

/** Hands over how to send on the open `socket`, until the scope is left. A text the socket refuses is lost. */
const offerSending = ({ socket, onSendingChange }: { readonly socket: Socket.Socket } & Pick<SocketReading<unknown>, 'onSendingChange'>) =>
	Effect.gen(function* () {
		const { write } = yield* socket.writer;
		yield* Effect.acquireRelease(
			Effect.sync(() => onSendingChange?.((text) => void Effect.runFork(Effect.ignore(write(text))))),
			() => Effect.sync(() => onSendingChange?.(undefined)),
		);
	});

/** What following one socket gave: whether it opened, and what was held when it closed (none when it brought none). */
type SocketFollowed<Held> = { readonly hasOpened: boolean; readonly held: Held | undefined };

/** Follows one socket from its opening to its close: says that it opened and that it closed, and reads what it brings. */
const followSocket = <Held>({ socket, heldAfterText, onSocketOpen, onSendingChange }: { readonly socket: Socket.Socket } & SocketReading<Held>) =>
	Effect.gen(function* () {
		// Opens the socket, and gives its messages once it is open.
		const pull = yield* Socket.readerString(socket);
		yield* offerSending({ socket, onSendingChange });
		onSocketOpen?.(true);
		const held = yield* readUntilClosed({ pull, heldAfterText });
		onSocketOpen?.(false);
		const followed: SocketFollowed<Held> = { hasOpened: true, held };
		return followed;
	}).pipe(
		// Leaving the scope closes the socket: when it has closed already, and when the fiber is interrupted.
		Effect.scoped,
		// The socket could not be opened, or did not open within the ten seconds Effect gives it.
		Effect.catch(() => Effect.succeed<SocketFollowed<Held>>({ hasOpened: false, held: undefined })),
	);

/** What a room is followed with: its socket's address, how its messages are read, and when what they told is a session that is over. */
type RoomToFollow<Held> = SocketReading<Held> & {
	readonly address: string;
	readonly isOver: (held: Held) => boolean;
};

/** Follows the room until its session is over: a socket that closes is opened again after a wait, longer each time one closes without having opened. One that closes on a session that is over is not opened again, since nothing comes after its last message. */
const followUntilOver = <Held>({ address, isOver, ...reading }: RoomToFollow<Held>) =>
	Effect.gen(function* () {
		// A WebSocket is opened at `address` each time this socket is read.
		const socket = yield* Socket.makeWebSocket(address);
		let closesInARow = 0;
		while (true) {
			const followed = yield* followSocket({ socket, ...reading });
			if (followed.held !== undefined && isOver(followed.held)) {
				return;
			}
			closesInARow = followed.hasOpened ? 0 : closesInARow;
			yield* Effect.sleep(waitBeforeReopeningOf(closesInARow));
			closesInARow += 1;
		}
	});

/** Where the WebSockets come from: `openWebSocket`, or the browser's own when there is none. */
const webSocketsFrom = (openWebSocket: OpenWebSocket | undefined) =>
	openWebSocket === undefined ? Socket.layerWebSocketConstructorGlobal : Layer.succeed(Socket.WebSocketConstructor, openWebSocket);

/** Starts a fiber that follows the room; gives what stops it, wherever it is: an open socket is closed, a wait is ended, and nothing is read after. */
export const followRoom = <Held>({ openWebSocket, ...room }: RoomToFollow<Held> & { readonly openWebSocket?: OpenWebSocket }): (() => void) => {
	const following = Effect.runFork(followUntilOver(room).pipe(Effect.provide(webSocketsFrom(openWebSocket))));
	return () => {
		Effect.runFork(Fiber.interrupt(following));
	};
};
