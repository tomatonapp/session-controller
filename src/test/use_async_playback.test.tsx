/** The hook that plays a finished async session back as a connection, on a made-up page with a room made up for the test: what it passes on of the room, what it gives once the session is over, and what it reads. What each input does to the playback is `async_playback.test.ts`'s. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { RecordedSecond } from '../async_recording.ts';
import type { AsyncRoomConnection } from '../async_room_connection.ts';
import { type AsyncRoomMessage, asyncSessionMessageOf, asyncViewMessageOf } from '../room_socket/async_room_messages.ts';
import { useAsyncPlayback } from '../use_async_playback.ts';
import { asyncSessionOf, finishedAsyncSessionOf, recordedSecondsOf } from './async_sessions.ts';
import { drawHook } from './made_up_page.ts';

const RECORDING = recordedSecondsOf(30);

/** A room made up for a test: what it sends whoever subscribed, and the actions it was sent. */
const makeRoom = () => {
	const listeners = new Set<(message: AsyncRoomMessage) => void>();
	const actions: Array<unknown> = [];
	const connection: AsyncRoomConnection = {
		subscribe: (react) => {
			listeners.add(react);
			return () => listeners.delete(react);
		},
		sendAction: (action) => actions.push(action),
	};
	return { connection, actions, listeners, sends: (message: AsyncRoomMessage): void => listeners.forEach((react) => react(message)) };
};

/** The hook on a made-up page, subscribed to as the session controller does, with a server that answers a read after `readMilliseconds`: what was given, and from which second each read was. */
const drawnPlayback = async ({ readMilliseconds = 0 }: { readonly readMilliseconds?: number } = {}) => {
	const room = makeRoom();
	const given: Array<AsyncRoomMessage> = [];
	const reads: Array<number> = [];
	const server = { isDown: false };
	const readSeconds = async (from: number): Promise<ReadonlyArray<RecordedSecond>> => {
		reads.push(from);
		await new Promise((resolve) => setTimeout(resolve, readMilliseconds));
		if (server.isDown) {
			throw new Error('the server cannot be reached');
		}
		return RECORDING.slice(from, from + 10);
	};
	const held = { connection: room.connection };
	const page = await drawHook(() => useAsyncPlayback({ connection: held.connection, readSeconds }));
	const unsubscribe = page.valuesNow().connection.subscribe((message) => given.push(message));
	return { ...page, room, held, given, reads, server, unsubscribe, roomSends: (message: AsyncRoomMessage) => page.doing(() => room.sends(message)) };
};

/** The hook once the room has said that its session is over. */
const drawnOver = async (options: Parameters<typeof drawnPlayback>[0] = {}) => {
	const drawn = await drawnPlayback(options);
	await drawn.roomSends(asyncSessionMessageOf(finishedAsyncSessionOf()));
	return drawn;
};

beforeEach(() => {
	vi.useFakeTimers();
});

afterEach(() => {
	vi.useRealTimers();
	vi.unstubAllGlobals();
});

describe('useAsyncPlayback, while the session goes on', () => {
	it("passes the room's messages and the person's actions on unchanged, and has no playback", async () => {
		const { room, given, reads, valuesNow, roomSends } = await drawnPlayback();
		const messages = [asyncSessionMessageOf(asyncSessionOf()), asyncViewMessageOf({ elapsedMilliseconds: 120, view: 'next' })];
		await roomSends(messages[0] as AsyncRoomMessage);
		await roomSends(messages[1] as AsyncRoomMessage);
		valuesNow().connection.sendAction({ step: 1 });
		expect(given).toEqual(messages);
		expect([room.actions, valuesNow().playback, reads]).toEqual([[{ step: 1 }], undefined, []]);
	});

	it('leaves the room when it is left', async () => {
		const { room, unsubscribe } = await drawnPlayback();
		expect(room.listeners.size).toBe(1);
		unsubscribe();
		expect(room.listeners.size).toBe(0);
	});
});

describe('useAsyncPlayback, once the session is over', () => {
	it('passes that on, is paused at the end, reads nothing, and drops an action', async () => {
		const { room, given, reads, valuesNow, pass } = await drawnOver();
		await pass(5000);
		valuesNow().connection.sendAction({ step: 1 });
		expect(given).toEqual([asyncSessionMessageOf(finishedAsyncSessionOf())]);
		expect(valuesNow().playback).toEqual({ positionMilliseconds: 30_000, endMilliseconds: 30_000, isPlaying: false, isLoading: false, hasFailedToLoad: false });
		expect([room.actions, reads]).toEqual([[], []]);
	});

	it('plays 30 seconds in 30 seconds, each line in order, by three reads, and gives the result again at the end', async () => {
		const { given, reads, valuesNow, doing, pass } = await drawnOver({ readMilliseconds: 100 });
		await doing(() => valuesNow().handlers.onPlay());
		expect(valuesNow().playback).toMatchObject({ positionMilliseconds: 0, isPlaying: true, isLoading: true });
		await pass(100);
		expect(valuesNow().playback).toMatchObject({ isPlaying: true, isLoading: false });
		await pass(29_990);
		expect(valuesNow().playback?.isPlaying).toBe(true);
		await pass(10);
		expect(valuesNow().playback).toMatchObject({ positionMilliseconds: 30_000, isPlaying: false });
		const lines = RECORDING.flatMap((second) => second.lines);
		expect(given.slice(1)).toEqual([
			asyncSessionMessageOf({ actorIndex: 1, sessionMilliseconds: 30_000, elapsedMilliseconds: 0, millisecondsUntilStart: 0, view: 'at 0' }),
			...lines.slice(1).map(asyncViewMessageOf),
			asyncSessionMessageOf(finishedAsyncSessionOf()),
		]);
		expect(reads).toEqual([0, 10, 20]);
	});

	it('pauses, and goes to another time', async () => {
		const { given, valuesNow, doing, pass } = await drawnOver();
		await doing(() => valuesNow().handlers.onPlay());
		await pass(600);
		await doing(() => valuesNow().handlers.onPause());
		const countWhenPaused = given.length;
		await pass(5000);
		expect(given.length).toBe(countWhenPaused);
		await doing(() => valuesNow().handlers.onSeek(4300));
		expect(given.at(-1)).toMatchObject({ type: 'asyncSession', elapsedMilliseconds: 4300, view: 'at 4260' });
		expect(valuesNow().playback).toMatchObject({ positionMilliseconds: 4300, isPlaying: false });
	});

	it('says that a read failed, and Play reads again', async () => {
		const { reads, server, valuesNow, doing, pass } = await drawnOver();
		server.isDown = true;
		await doing(() => valuesNow().handlers.onPlay());
		await pass(0);
		expect(valuesNow().playback).toMatchObject({ isPlaying: false, isLoading: false, hasFailedToLoad: true });
		server.isDown = false;
		await doing(() => valuesNow().handlers.onPlay());
		await pass(0);
		expect(valuesNow().playback).toMatchObject({ isPlaying: true, hasFailedToLoad: false });
		expect(reads).toEqual([0, 0]);
	});

	it('gives the same connection and handlers at each drawing, and others for another connection, whose playback begins anew', async () => {
		const { held, valuesNow, doing, draw, pass } = await drawnOver();
		const { connection, handlers } = valuesNow();
		await doing(() => handlers.onPlay());
		await pass(300);
		expect([valuesNow().connection === connection, valuesNow().handlers === handlers]).toEqual([true, true]);
		held.connection = makeRoom().connection;
		await draw();
		expect([valuesNow().connection === connection, valuesNow().playback]).toEqual([false, undefined]);
	});
});
