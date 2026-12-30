/** The playback of a finished async session as plain data: what each input does to it, which message it gives, when it is due next and what it reads. */
import { describe, expect, it } from 'vitest';
import { type AsyncPlayback, asyncPlaybackAfter, type AsyncPlaybackInput, isAsyncPlaybackLoading, makeAsyncPlayback, MILLISECONDS_LOADED_AHEAD, nextLineDueAtOf } from '../async_playback.ts';
import { type AsyncRoomMessage, asyncSessionMessageOf } from '../room_socket/async_room_messages.ts';
import { finishedAsyncSessionOf, recordedSecondsOf } from './async_sessions.ts';

const FINISHED = finishedAsyncSessionOf();
const RECORDING = recordedSecondsOf(30);

/** What reading from second `from` gives: ten seconds of the recording at most. */
const readFrom = (from: number): AsyncPlaybackInput => ({ kind: 'secondsRead', from, seconds: RECORDING.slice(from, from + 10) });
const seekTo = (positionMilliseconds: number): AsyncPlaybackInput => ({ kind: 'seek', positionMilliseconds });
const PLAY: AsyncPlaybackInput = { kind: 'play' };
const PAUSE: AsyncPlaybackInput = { kind: 'pause' };
const DUE: AsyncPlaybackInput = { kind: 'due' };
const READ_FAILED: AsyncPlaybackInput = { kind: 'readFailed' };

/** A message in short: an `asyncView` as its view, an `asyncSession` as its time, its view and its result. */
const inShort = (message: AsyncRoomMessage): unknown => (message.type === 'asyncView' ? message.view : [message.elapsedMilliseconds, message.view, message.result]);

/** The playback after `inputs`, each at the time beside it, from `playback`, and each message it gave, in short. */
const after = ({ playback = makeAsyncPlayback(FINISHED), inputs }: { readonly playback?: AsyncPlayback; readonly inputs: ReadonlyArray<readonly [now: number, input: AsyncPlaybackInput]> }) => {
	const messages: Array<unknown> = [];
	const last = inputs.reduce((before, [now, input]) => {
		const { playback: next, message } = asyncPlaybackAfter({ playback: before, input, now });
		if (message !== undefined) {
			messages.push(inShort(message));
		}
		return next;
	}, playback);
	return { playback: last, messages };
};

/** The playback playing from its start since 1000 on the page's clock, with its first ten seconds loaded. */
const playingFromStart = () =>
	after({
		inputs: [
			[900, PLAY],
			[1000, readFrom(0)],
		],
	}).playback;

describe('makeAsyncPlayback', () => {
	it('is paused at the end, with nothing due and nothing to read', () => {
		const playback = makeAsyncPlayback(finishedAsyncSessionOf({ elapsedMilliseconds: 30_020 }));
		expect(playback).toMatchObject({ positionMilliseconds: 30_020, isPlaying: false, reading: undefined, hasFailedToLoad: false });
		expect([nextLineDueAtOf(playback), isAsyncPlaybackLoading(playback)]).toEqual([undefined, false]);
		expect(asyncPlaybackAfter({ playback, input: DUE, now: 5 })).toEqual({ playback, message: undefined });
	});
});

describe('Play', () => {
	it('at the end begins again from 0, waiting for its first seconds, and then says how the session stood, with no result', () => {
		const asked = after({ inputs: [[900, PLAY]] });
		expect(asked.playback).toMatchObject({ positionMilliseconds: 0, isPlaying: true, reading: { from: 0 }, playedFrom: undefined });
		expect([asked.messages, isAsyncPlaybackLoading(asked.playback)]).toEqual([[], true]);
		const { message, playback } = asyncPlaybackAfter({ playback: asked.playback, input: readFrom(0), now: 1000 });
		expect(message).toEqual({ type: 'asyncSession', actorIndex: 1, sessionMilliseconds: 30_000, elapsedMilliseconds: 0, millisecondsUntilStart: 0, view: 'at 0' });
		expect([playback.playedFrom, playback.reading, isAsyncPlaybackLoading(playback), nextLineDueAtOf(playback)]).toEqual([{ now: 1000, positionMilliseconds: 0 }, undefined, false, 1250]);
	});

	it('anywhere else goes on from the position', () => {
		const { playback, messages } = after({
			playback: playingFromStart(),
			inputs: [
				[1600, PAUSE],
				[5000, PLAY],
				[5150, DUE],
			],
		});
		expect(messages).toEqual(['at 500', 'at 750']);
		expect(playback).toMatchObject({ positionMilliseconds: 750, isPlaying: true, playedFrom: { now: 5000, positionMilliseconds: 600 } });
	});

	it('does nothing while it plays', () => {
		const playback = playingFromStart();
		expect(asyncPlaybackAfter({ playback, input: PLAY, now: 1100 }).playback).toBe(playback);
	});
});

describe('Pause', () => {
	it('stops the position where the clock has it, with nothing due', () => {
		const { playback, messages } = after({
			playback: playingFromStart(),
			inputs: [
				[1300.7, PAUSE],
				[9000, DUE],
			],
		});
		expect(messages).toEqual(['at 250']);
		expect(playback).toMatchObject({ positionMilliseconds: 300, isPlaying: false });
		expect(nextLineDueAtOf(playback)).toBeUndefined();
	});
});

describe('a time that is due', () => {
	it('gives the line it is for, and the next is due as the recording has it, across a second too', () => {
		let playback = playingFromStart();
		const messages: Array<unknown> = [];
		const dueAts: Array<number | undefined> = [];
		for (let count = 0; count < 5; count += 1) {
			const now = nextLineDueAtOf(playback) ?? 0;
			dueAts.push(now);
			const next = asyncPlaybackAfter({ playback, input: DUE, now });
			playback = next.playback;
			messages.push(next.message);
		}
		expect(dueAts).toEqual([1250, 1500, 1750, 2010, 2260]);
		expect(messages[3]).toEqual({ type: 'asyncView', elapsedMilliseconds: 1010, view: 'at 1010' });
	});

	it('gives the last line alone when several have passed, counts from the clock and not from when it was told, and gives no line twice', () => {
		const { playback, messages } = after({
			playback: playingFromStart(),
			inputs: [
				[2700, DUE],
				[2701, DUE],
			],
		});
		expect(messages).toEqual(['at 1510']);
		expect([playback.positionMilliseconds, nextLineDueAtOf(playback)]).toEqual([1701, 2760]);
	});

	it('gives the last line of a second that was passed, until the first of the next', () => {
		expect(after({ playback: playingFromStart(), inputs: [[2005, DUE]] }).messages).toEqual(['at 750']);
	});
});

describe('a seek', () => {
	const loaded = playingFromStart();
	const paused = after({ playback: loaded, inputs: [[1100, PAUSE]] }).playback;

	it('while paused says how the session stood at that time, with the view of that time, and stays paused', () => {
		const { message, playback } = asyncPlaybackAfter({ playback: paused, input: seekTo(4400.4), now: 2000 });
		expect(message).toEqual({ type: 'asyncSession', actorIndex: 1, sessionMilliseconds: 30_000, elapsedMilliseconds: 4400, millisecondsUntilStart: 0, view: 'at 4260' });
		expect([playback.isPlaying, nextLineDueAtOf(playback)]).toEqual([false, undefined]);
	});

	it('while playing goes on playing from there, back as well', () => {
		const { playback, messages } = after({
			playback: loaded,
			inputs: [
				[1100, seekTo(4400)],
				[1210, DUE],
				[1300, seekTo(100)],
				[1450, DUE],
			],
		});
		expect(messages).toEqual([[4400, 'at 4260', undefined], 'at 4510', [100, 'at 0', undefined], 'at 250']);
		expect(playback.isPlaying).toBe(true);
	});

	it('before the first tick of a second shows that tick, and it is not given again', () => {
		const { messages } = after({
			playback: loaded,
			inputs: [
				[1100, seekTo(2000)],
				[1105, DUE],
				[1110, DUE],
			],
		});
		expect(messages).toEqual([[2000, 'at 2010', undefined]]);
	});

	it('to a second that is not loaded waits for it, whether it plays or not, and the clock stands still', () => {
		const sought = after({ playback: loaded, inputs: [[1100, seekTo(15_300)]] });
		expect(sought.playback).toMatchObject({ positionMilliseconds: 15_300, reading: { from: 15 }, playedFrom: undefined, isPlaying: true });
		expect([sought.messages, isAsyncPlaybackLoading(sought.playback)]).toEqual([[], true]);
		const read = after({ playback: sought.playback, inputs: [[4000, readFrom(15)]] });
		expect(read.messages).toEqual([[15_300, 'at 15260', undefined]]);
		expect(nextLineDueAtOf(read.playback)).toBe(4210);
	});

	it('to the end, or past it, gives the finished session again and stops', () => {
		for (const positionMilliseconds of [30_000, 99_999]) {
			const { message, playback } = asyncPlaybackAfter({ playback: loaded, input: seekTo(positionMilliseconds), now: 1100 });
			expect(message).toEqual(asyncSessionMessageOf(FINISHED));
			expect(playback).toMatchObject({ positionMilliseconds: 30_000, isPlaying: false, reading: undefined });
		}
	});

	it('before the start is to the start', () => {
		expect(after({ playback: loaded, inputs: [[1100, seekTo(-5)]] }).messages).toEqual([[0, 'at 0', undefined]]);
	});
});

describe('the end', () => {
	const NEAR_END: ReadonlyArray<readonly [number, AsyncPlaybackInput]> = [
		[0, seekTo(29_800)],
		[10, PLAY],
		[100, readFrom(29)],
	];

	it('is due after the last line, gives the finished session again, with its result, and stops playing', () => {
		const near = after({ inputs: NEAR_END }).playback;
		expect(nextLineDueAtOf(near)).toBe(300);
		const { playback, messages } = after({ playback: near, inputs: [[300, DUE]] });
		expect(messages).toEqual([[30_000, 'the last view', [3, 5]]]);
		expect(playback).toMatchObject({ positionMilliseconds: 30_000, isPlaying: false });
		expect(nextLineDueAtOf(playback)).toBeUndefined();
	});

	it("gives a failed session's failure", () => {
		const failed = finishedAsyncSessionOf({ result: undefined, failed: { elapsedMilliseconds: 30_000 } });
		const near = after({ playback: makeAsyncPlayback(failed), inputs: NEAR_END }).playback;
		expect(asyncPlaybackAfter({ playback: near, input: DUE, now: 300 }).message).toEqual(asyncSessionMessageOf(failed));
	});

	it('is reached when the recording has nothing of the last second', () => {
		const { messages, playback } = after({
			inputs: [
				[0, seekTo(29_800)],
				[10, PLAY],
				[100, { kind: 'secondsRead', from: 29, seconds: [] }],
				[300, DUE],
			],
		});
		expect(messages).toEqual([
			[29_800, 'the last view', undefined],
			[30_000, 'the last view', [3, 5]],
		]);
		expect(playback.isPlaying).toBe(false);
	});
});

describe('what is read', () => {
	it('is the next seconds once the position is within 3 seconds of the end of what is loaded, and one read at a time', () => {
		expect(MILLISECONDS_LOADED_AHEAD).toBe(3000);
		const before = after({ playback: playingFromStart(), inputs: [[7999, DUE]] }).playback;
		expect(before.reading).toBeUndefined();
		const near = after({ playback: before, inputs: [[8000, DUE]] }).playback;
		expect(near.reading).toEqual({ from: 10 });
		const nearer = after({ playback: near, inputs: [[8500, DUE]] }).playback;
		expect(nearer.reading).toBe(near.reading);
		expect(after({ playback: nearer, inputs: [[8600, readFrom(10)]] }).playback.reading).toBeUndefined();
	});

	it('that comes in time leaves the clock as it was', () => {
		const { playback } = after({
			playback: playingFromStart(),
			inputs: [
				[9000, DUE],
				[9100, readFrom(10)],
				[11_010, DUE],
			],
		});
		expect(playback).toMatchObject({ positionMilliseconds: 10_010, playedFrom: { now: 1000, positionMilliseconds: 0 } });
	});

	it('that comes late holds the position where it is missing, and the clock goes on from there once it has come', () => {
		const held = after({
			playback: playingFromStart(),
			inputs: [
				[9000, DUE],
				[11_500, DUE],
			],
		});
		expect(held.messages).toEqual(['at 7760', 'at 9760']);
		expect(held.playback).toMatchObject({ positionMilliseconds: 10_000, playedFrom: undefined, isPlaying: true });
		expect([isAsyncPlaybackLoading(held.playback), nextLineDueAtOf(held.playback)]).toEqual([true, undefined]);
		const { playback } = after({ playback: held.playback, inputs: [[12_000, readFrom(10)]] });
		expect(nextLineDueAtOf(playback)).toBe(12_010);
	});

	it('is kept, so a seek back reads nothing', () => {
		const { playback } = after({
			playback: playingFromStart(),
			inputs: [
				[8000, DUE],
				[8100, readFrom(10)],
				[8200, PAUSE],
				[8300, seekTo(0)],
				[8400, seekTo(12_000)],
			],
		});
		expect([playback.reading, playback.loadedSeconds.size]).toEqual([undefined, 20]);
	});

	it('is nothing past the end', () => {
		const { playback } = after({
			inputs: [
				[0, seekTo(20_000)],
				[100, readFrom(20)],
				[200, seekTo(29_000)],
			],
		});
		expect(playback.reading).toBeUndefined();
	});
});

describe('a read that failed', () => {
	const failed = after({
		inputs: [
			[900, PLAY],
			[1000, READ_FAILED],
		],
	}).playback;

	it('stops the playing, is told, and is not tried again by itself', () => {
		expect(failed).toMatchObject({ isPlaying: false, hasFailedToLoad: true, reading: undefined, positionMilliseconds: 0 });
		expect(isAsyncPlaybackLoading(failed)).toBe(false);
		expect(after({ playback: failed, inputs: [[2000, DUE]] }).playback.reading).toBeUndefined();
	});

	it('is tried again by Play and by a seek', () => {
		for (const input of [PLAY, seekTo(0)]) {
			expect(after({ playback: failed, inputs: [[2000, input]] }).playback).toMatchObject({ hasFailedToLoad: false, reading: { from: 0 } });
		}
		const { messages } = after({
			playback: failed,
			inputs: [
				[2000, PLAY],
				[2100, readFrom(0)],
			],
		});
		expect(messages).toEqual([[0, 'at 0', undefined]]);
	});

	it('stops the playing where the clock had it, when it was of seconds still to come', () => {
		const { playback } = after({
			playback: playingFromStart(),
			inputs: [
				[8000, DUE],
				[8300, READ_FAILED],
			],
		});
		expect(playback).toMatchObject({ positionMilliseconds: 7300, isPlaying: false, hasFailedToLoad: true });
	});
});
