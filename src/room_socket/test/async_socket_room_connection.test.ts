/** The connection to an async room over a WebSocket, with made-up ones. How a socket is opened again is `room_following.test.ts`'s too. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { asyncSessionOf, waitingAsyncSessionOf } from '../../test/async_sessions.ts';
import { type AsyncRoomMessage, asyncSessionMessageOf, asyncViewMessageOf } from '../async_room_messages.ts';
import { asyncSocketRoomConnectionOf } from '../async_socket_room_connection.ts';
import { FIRST_WAIT_BEFORE_REOPENING_MILLISECONDS, LONGEST_WAIT_BEFORE_REOPENING_MILLISECONDS } from '../room_following.ts';
import { MadeUpWebSocket, settled } from './made_up_web_socket.ts';

const ADDRESS = 'ws://localhost:5181/api/rooms/r/socket?actor=1';

const WAITING = asyncSessionMessageOf(waitingAsyncSessionOf());
const STARTED = asyncSessionMessageOf(asyncSessionOf());
const VIEW = asyncViewMessageOf({ elapsedMilliseconds: 120, view: 'next' });

/** A connection subscribed to, with its first socket open: the messages handed over, whether the socket is open each time that changed, the WebSockets and what stops it. */
const subscribedAndOpen = async () => {
	const sockets: Array<MadeUpWebSocket> = [];
	const handed: Array<AsyncRoomMessage> = [];
	const openings: Array<boolean> = [];
	const connection = asyncSocketRoomConnectionOf({
		address: ADDRESS,
		onSocketOpen: (isOpen) => openings.push(isOpen),
		openWebSocket: (address) => {
			const socket = new MadeUpWebSocket(address);
			sockets.push(socket);
			return socket;
		},
	});
	const stop = connection.subscribe((message) => handed.push(message));
	await settled();
	sockets[0]?.opens();
	await settled();
	return { connection, sockets, handed, openings, stop };
};

beforeEach(() => {
	vi.useFakeTimers();
});

afterEach(() => {
	vi.useRealTimers();
});

describe('asyncSocketRoomConnectionOf', () => {
	it('hands over both messages of the room in order, and passes over any other', async () => {
		const { sockets, handed } = await subscribedAndOpen();
		for (const message of [WAITING, { type: 'liveSession' }, STARTED, VIEW]) {
			sockets[0]?.brings(JSON.stringify(message));
		}
		await settled();
		expect([sockets[0]?.address, handed]).toEqual([ADDRESS, [WAITING, STARTED, VIEW]]);
	});

	it('sends an action over the socket, as text that names no actor', async () => {
		const { connection, sockets } = await subscribedAndOpen();
		connection.sendAction({ step: 1 });
		expect(sockets[0]?.sent).toEqual(['{"type":"action","action":{"step":1}}']);
	});

	it('drops an action while the socket is not open, and sends it on none after', async () => {
		const { connection, sockets } = await subscribedAndOpen();
		sockets[0]?.closes();
		await settled();
		connection.sendAction({ step: 1 });
		await settled(FIRST_WAIT_BEFORE_REOPENING_MILLISECONDS);
		sockets[1]?.opens();
		await settled();
		connection.sendAction({ step: 2 });
		expect(sockets.map(({ sent }) => sent)).toEqual([[], ['{"type":"action","action":{"step":2}}']]);
	});

	it('opens again a socket that closed while the session goes on, and asks nothing of it', async () => {
		const { sockets, handed, openings } = await subscribedAndOpen();
		sockets[0]?.brings(JSON.stringify(STARTED));
		sockets[0]?.closes();
		await settled(FIRST_WAIT_BEFORE_REOPENING_MILLISECONDS);
		sockets[1]?.opens();
		sockets[1]?.brings(JSON.stringify(STARTED));
		await settled();
		expect([sockets.length, handed, openings, sockets[1]?.sent]).toEqual([2, [STARTED, STARTED], [true, false, true], []]);
	});

	it.each([
		['its result', { result: [2, 1] }],
		['that it failed', { failed: { elapsedMilliseconds: 90 } }],
	])('does not open again a socket that closed on a session that is over, with %s', async (_, ending) => {
		const { sockets } = await subscribedAndOpen();
		sockets[0]?.brings(JSON.stringify(asyncSessionMessageOf(asyncSessionOf(ending))));
		sockets[0]?.closes();
		await settled(LONGEST_WAIT_BEFORE_REOPENING_MILLISECONDS * 10);
		expect(sockets).toHaveLength(1);
	});

	it('hands nothing over and sends nothing once the subscription stops', async () => {
		const { connection, sockets, handed, stop } = await subscribedAndOpen();
		stop();
		await settled();
		sockets[0]?.brings(JSON.stringify(STARTED));
		connection.sendAction({ step: 1 });
		await settled(LONGEST_WAIT_BEFORE_REOPENING_MILLISECONDS * 10);
		expect([handed, sockets[0]?.sent, sockets[0]?.isClosedByConnection, sockets.length]).toEqual([[], [], true, 1]);
	});
});
