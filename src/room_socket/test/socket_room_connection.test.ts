/**
 * The connection to a room over a WebSocket, with WebSockets made up for the
 * tests, which Effect's socket module reads as it reads the browser's. The
 * connection is a fiber, which does its work after whatever woke it, so a
 * test lets it (`settled`, on vitest's fake timers, which `Effect.sleep`
 * keeps to) before it looks.
 */
import type * as Socket from 'effect/socket/Socket';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { LiveSession } from '../../room_connection.ts';
import { liveSessionOf, shownViewsOf } from '../../test/live_sessions.ts';
import { liveSessionMessageOf } from '../live_session_message.ts';
import {
	FIRST_WAIT_BEFORE_REOPENING_MILLISECONDS,
	LONGEST_WAIT_BEFORE_REOPENING_MILLISECONDS,
	liveSessionWithMessage,
	socketRoomConnectionOf,
	waitBeforeReopeningOf,
} from '../socket_room_connection.ts';

const ADDRESS = 'ws://localhost:5181/api/rooms/r/socket?actor=0';

/** How long Effect gives a WebSocket to open before it counts it as closed, in milliseconds. */
const OPENING_MILLISECONDS = 10_000;

/** The `readyState` of a WebSocket, as the browser numbers them. */
const CONNECTING = 0;
const OPEN = 1;
const CLOSED = 3;

/** A WebSocket made up for a test: the test opens it, has it bring a message and closes it, and reads what was sent on it and whether the connection closed it. */
class MadeUpWebSocket implements Socket.WebSocketLike {
	readyState = CONNECTING;
	isClosedByConnection = false;
	readonly sent: Array<unknown> = [];
	readonly address: string;
	readonly #listeners = new Map<string, Set<(event: Socket.WebSocketEvent) => void>>();

	constructor(address: string) {
		this.address = address;
	}

	addEventListener(type: string, listener: (event: Socket.WebSocketEvent) => void): void {
		this.#listeners.set(type, (this.#listeners.get(type) ?? new Set()).add(listener));
	}

	removeEventListener(type: string, listener: (event: Socket.WebSocketEvent) => void): void {
		this.#listeners.get(type)?.delete(listener);
	}

	send(data: unknown): void {
		this.sent.push(data);
	}

	close(): void {
		this.isClosedByConnection = true;
		this.readyState = CLOSED;
	}

	/** Tells each listener of `type` that `event` happened. */
	#tell({ type, event }: { readonly type: string; readonly event: Socket.WebSocketEvent }): void {
		for (const listener of [...(this.#listeners.get(type) ?? [])]) {
			listener(event);
		}
	}

	/** The room took the socket. */
	opens(): void {
		this.readyState = OPEN;
		this.#tell({ type: 'open', event: { type: 'open' } });
	}

	/** The room sent `text`. */
	brings(text: string): void {
		this.#tell({ type: 'message', event: { type: 'message', data: text } });
	}

	/** The room closed the socket, or it was lost. */
	closes(): void {
		this.readyState = CLOSED;
		this.#tell({ type: 'close', event: { type: 'close', code: 1006 } });
	}
}

/** The text of the message that sends a live session of `views` (views by scene) and `changes`, as the room sends it. */
const messageText = ({ views, ...changes }: { readonly views: ReadonlyArray<ReadonlyArray<unknown>> } & Partial<Omit<LiveSession, 'views'>>): string =>
	JSON.stringify(liveSessionMessageOf(liveSessionOf({ viewCount: 0, scene: 1, ...changes, views: shownViewsOf(views).filter(({ views: shown }) => shown.length > 0) })));

/** Lets the connection do what woke it, and `milliseconds` pass. */
const settled = async (milliseconds = 0): Promise<void> => {
	await vi.advanceTimersByTimeAsync(milliseconds);
};

/** A connection with made-up WebSockets, subscribed to: the live sessions handed over, those it told of, whether the socket is open each time that changed, the WebSockets, what stops it and the actions it sent. */
const subscribed = async () => {
	const sockets: Array<MadeUpWebSocket> = [];
	const handed: Array<LiveSession> = [];
	const told: Array<LiveSession> = [];
	const openings: Array<boolean> = [];
	const sentActions: Array<unknown> = [];
	const connection = socketRoomConnectionOf({
		address: ADDRESS,
		sendAction: (sent) => sentActions.push(sent),
		onSocketOpen: (isOpen) => openings.push(isOpen),
		onLiveSession: (liveSession) => told.push(liveSession),
		openWebSocket: (address) => {
			const socket = new MadeUpWebSocket(address);
			sockets.push(socket);
			return socket;
		},
	});
	const stop = connection.subscribe((liveSession) => handed.push(liveSession));
	await settled();
	return { connection, sockets, handed, told, openings, sentActions, stop };
};

/** `subscribed`, with its first socket opened. */
const subscribedAndOpen = async () => {
	const connection = await subscribed();
	connection.sockets[0]?.opens();
	await settled();
	return connection;
};

/** The views of a live session, in order. */
const viewsOf = (liveSession: LiveSession | undefined): ReadonlyArray<unknown> => liveSession?.views.flatMap(({ views }) => views) ?? [];

beforeEach(() => {
	vi.useFakeTimers();
});

afterEach(() => {
	vi.useRealTimers();
});

describe('socketRoomConnectionOf', () => {
	it('opens the socket at the address it was given when it is subscribed to, and sends nothing on it', async () => {
		const { sockets } = await subscribedAndOpen();
		sockets[0]?.brings(messageText({ views: [['a']] }));
		await settled();
		expect(sockets.map(({ address, sent }) => [address, sent])).toEqual([[ADDRESS, []]]);
	});

	it('hands over the whole session of the first message, and after each later one the session with its views added', async () => {
		const { sockets, handed } = await subscribedAndOpen();
		sockets[0]?.brings(messageText({ views: [['a'], ['b']], scene: 2 }));
		await settled();
		sockets[0]?.brings(messageText({ views: [[], [], ['c', 'd']], scene: 3 }));
		await settled();
		expect(handed.map(viewsOf)).toEqual([['a', 'b'], ['a', 'b', 'c', 'd']]);
		expect(handed.map(({ scene }) => scene)).toEqual([2, 3]);
	});

	it('hands over each of two messages that arrive together, in order', async () => {
		const { sockets, handed } = await subscribedAndOpen();
		sockets[0]?.brings(messageText({ views: [['a']] }));
		sockets[0]?.brings(messageText({ views: [[], ['b']], scene: 2 }));
		await settled();
		expect(handed.map(viewsOf)).toEqual([['a'], ['a', 'b']]);
	});

	it('changes what holds now and no view for a message with no views', async () => {
		const { sockets, handed } = await subscribedAndOpen();
		sockets[0]?.brings(messageText({ views: [['a']], isActive: true, awaitedActors: [0, 1] }));
		sockets[0]?.brings(messageText({ views: [], isActive: true, submittedAction: { target: 2 }, awaitedActors: [1] }));
		await settled();
		expect([viewsOf(handed[1]), handed[1]?.submittedAction, handed[1]?.awaitedActors]).toEqual([['a'], { target: 2 }, [1]]);
	});

	it('passes over a message that is not a live session', async () => {
		const { sockets, handed } = await subscribedAndOpen();
		sockets[0]?.brings('{"type":"show"}');
		await settled();
		expect(handed).toEqual([]);
	});

	it('tells whether the socket is open each time that changes, and each live session it handed over', async () => {
		const { sockets, openings, told } = await subscribedAndOpen();
		sockets[0]?.brings(messageText({ views: [['a']] }));
		await settled();
		sockets[0]?.closes();
		await settled(FIRST_WAIT_BEFORE_REOPENING_MILLISECONDS);
		sockets[1]?.closes();
		await settled();
		expect([openings, told.map(viewsOf)]).toEqual([[true, false], [['a']]]);
	});

	it('opens a socket that closed again, later each time, and the new one starts from no views', async () => {
		const { sockets, handed } = await subscribedAndOpen();
		sockets[0]?.brings(messageText({ views: [['a'], ['b']] }));
		sockets[0]?.closes();
		await settled(FIRST_WAIT_BEFORE_REOPENING_MILLISECONDS - 1);
		expect(sockets).toHaveLength(1);
		await settled(1);
		sockets[1]?.closes();
		await settled(FIRST_WAIT_BEFORE_REOPENING_MILLISECONDS * 2 - 1);
		expect(sockets).toHaveLength(2);
		await settled(1);
		expect(sockets).toHaveLength(3);
		sockets[2]?.opens();
		sockets[2]?.brings(messageText({ views: [['a'], ['b'], ['c']] }));
		await settled();
		expect(viewsOf(handed.at(-1))).toEqual(['a', 'b', 'c']);
	});

	it('waits the first time again once a socket opened', async () => {
		const { sockets } = await subscribed();
		sockets[0]?.closes();
		await settled(FIRST_WAIT_BEFORE_REOPENING_MILLISECONDS);
		sockets[1]?.opens();
		await settled();
		sockets[1]?.closes();
		await settled(FIRST_WAIT_BEFORE_REOPENING_MILLISECONDS);
		expect(sockets).toHaveLength(3);
	});

	it('counts a socket that does not open within ten seconds as closed, and opens another', async () => {
		const { sockets } = await subscribed();
		await settled(OPENING_MILLISECONDS);
		expect(sockets).toHaveLength(1);
		await settled(FIRST_WAIT_BEFORE_REOPENING_MILLISECONDS);
		expect(sockets).toHaveLength(2);
	});

	it.each([
		['its result', { result: [2, 1] }],
		['that it failed', { failed: { scene: 2 } }],
	])('does not open again a socket that closed on a session that is over, with %s', async (_, ending) => {
		const { sockets } = await subscribedAndOpen();
		sockets[0]?.brings(messageText({ views: [['a']], ...ending }));
		sockets[0]?.closes();
		await settled(LONGEST_WAIT_BEFORE_REOPENING_MILLISECONDS * 10);
		expect(sockets).toHaveLength(1);
	});

	it('closes the socket when the subscription stops, hands nothing over after, and does not open it again', async () => {
		const { sockets, handed, openings, stop } = await subscribedAndOpen();
		stop();
		const isClosedAtOnce = sockets[0]?.isClosedByConnection;
		sockets[0]?.brings(messageText({ views: [['a']] }));
		sockets[0]?.closes();
		await settled(LONGEST_WAIT_BEFORE_REOPENING_MILLISECONDS * 10);
		expect([isClosedAtOnce, handed, openings, sockets.length]).toEqual([true, [], [true], 1]);
	});

	it('closes a socket that has not opened yet when the subscription stops', async () => {
		const { sockets, stop } = await subscribed();
		stop();
		await settled(OPENING_MILLISECONDS * 2);
		expect([sockets[0]?.isClosedByConnection, sockets.length]).toEqual([true, 1]);
	});

	it('stops a socket waiting to be opened again when the subscription stops', async () => {
		const { sockets, stop } = await subscribed();
		sockets[0]?.closes();
		await settled(FIRST_WAIT_BEFORE_REOPENING_MILLISECONDS - 1);
		stop();
		await settled(LONGEST_WAIT_BEFORE_REOPENING_MILLISECONDS * 10);
		expect(sockets).toHaveLength(1);
	});

	it('sends an action with the function it was handed, whether or not the socket is open, and nothing on the socket', async () => {
		const { connection, sockets, sentActions } = await subscribedAndOpen();
		connection.sendAction({ scene: 1, action: { target: 2 } });
		sockets[0]?.closes();
		await settled();
		connection.sendAction({ scene: 1, action: { target: 0 } });
		expect(sentActions).toEqual([
			{ scene: 1, action: { target: 2 } },
			{ scene: 1, action: { target: 0 } },
		]);
		expect(sockets[0]?.sent).toEqual([]);
	});
});

describe('waitBeforeReopeningOf', () => {
	it('is half a second, then one, then two, and at most five', () => {
		expect([0, 1, 2, 3, 4, 10].map(waitBeforeReopeningOf)).toEqual([500, 1000, 2000, 4000, 5000, 5000]);
	});
});

describe('liveSessionWithMessage', () => {
	it('is the message without its type for the first message', () => {
		const liveSession = liveSessionOf({ viewCount: 2 });
		expect(liveSessionWithMessage({ held: undefined, message: liveSessionMessageOf(liveSession) })).toEqual(liveSession);
	});

	it('adds the views of the message to those held, and takes everything else from the message', () => {
		const held = liveSessionOf({ viewCount: 1, isActive: true });
		const message = liveSessionMessageOf(liveSessionOf({ viewCount: 0, views: [{ scene: 1, views: ['x'] }], scene: 2, result: [1, 0] }));
		expect(liveSessionWithMessage({ held, message })).toEqual({ ...liveSessionOf({ viewCount: 0, scene: 2, result: [1, 0] }), views: [{ scene: 0, views: [0] }, { scene: 1, views: ['x'] }] });
	});
});
