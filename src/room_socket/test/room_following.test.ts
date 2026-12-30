/** Following a room over made-up WebSockets, with texts for messages; the connections' tests follow one with their own. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FIRST_WAIT_BEFORE_REOPENING_MILLISECONDS, followRoom, LONGEST_WAIT_BEFORE_REOPENING_MILLISECONDS, type SendText, waitBeforeReopeningOf } from '../room_following.ts';
import { MadeUpWebSocket, settled } from './made_up_web_socket.ts';

/** A room followed that is over once it said "over": the WebSockets, what was held before each text, how to send now, and what stops it. */
const followed = async () => {
	const sockets: Array<MadeUpWebSocket> = [];
	const heldBefore: Array<string | undefined> = [];
	const sending: { current: SendText | undefined } = { current: undefined };
	const stop = followRoom<string>({
		address: 'ws://localhost:5181/',
		heldAfterText: ({ held, text }) => {
			heldBefore.push(held);
			return text;
		},
		isOver: (held) => held === 'over',
		onSendingChange: (sendText) => {
			sending.current = sendText;
		},
		openWebSocket: (address) => {
			const socket = new MadeUpWebSocket(address);
			sockets.push(socket);
			return socket;
		},
	});
	await settled();
	return { sockets, heldBefore, sending, stop };
};

beforeEach(() => {
	vi.useFakeTimers();
});

afterEach(() => {
	vi.useRealTimers();
});

describe('followRoom', () => {
	it('holds what each text left, and starts anew with each socket', async () => {
		const { sockets, heldBefore } = await followed();
		sockets[0]?.opens();
		sockets[0]?.brings('a');
		sockets[0]?.brings('b');
		sockets[0]?.closes();
		await settled(FIRST_WAIT_BEFORE_REOPENING_MILLISECONDS);
		sockets[1]?.opens();
		sockets[1]?.brings('c');
		await settled();
		expect(heldBefore).toEqual([undefined, 'a', undefined]);
	});

	it('opens no other socket once what is held is over', async () => {
		const { sockets } = await followed();
		sockets[0]?.opens();
		sockets[0]?.brings('over');
		sockets[0]?.closes();
		await settled(LONGEST_WAIT_BEFORE_REOPENING_MILLISECONDS * 10);
		expect(sockets).toHaveLength(1);
	});

	it('gives how to send while a socket is open, and takes it back when it closes and when it is stopped', async () => {
		const { sockets, sending, stop } = await followed();
		expect(sending.current).toBeUndefined();
		sockets[0]?.opens();
		await settled();
		sending.current?.('hello');
		expect(sockets[0]?.sent).toEqual(['hello']);
		sockets[0]?.closes();
		await settled();
		expect(sending.current).toBeUndefined();
		await settled(FIRST_WAIT_BEFORE_REOPENING_MILLISECONDS);
		sockets[1]?.opens();
		await settled();
		expect(sending.current).toBeTypeOf('function');
		stop();
		await settled();
		expect(sending.current).toBeUndefined();
	});
});

describe('waitBeforeReopeningOf', () => {
	it('is half a second, then one, then two, and at most five', () => {
		expect([0, 1, 2, 3, 4, 10].map(waitBeforeReopeningOf)).toEqual([500, 1000, 2000, 4000, 5000, 5000]);
	});
});
