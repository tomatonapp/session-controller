/**
 * The playback: which view the frame is sent and when, each change made at
 * a time the test gives, in milliseconds.
 */
import { describe, expect, it } from 'vitest';
import {
	counterInWords,
	DEFAULT_SECONDS_BETWEEN_VIEWS,
	dueAtOf,
	intervalChoicesOf,
	isAtFirst,
	isAtLatest,
	isMoving,
	isSecondsBetweenViews,
	LONGEST_SECONDS_FOR_A_VIEW_CHANGE,
	makePlayback,
	MAX_SECONDS_BETWEEN_VIEWS,
	type Playback,
	type PlaybackChange,
	type PlaybackAfterChange,
	playbackAfter,
	SECONDS_BETWEEN_VIEWS_WHILE_FOLLOWING,
} from '../playback.ts';

/** The playback after each of `changes` in turn, each at the time given with it, and every view sent on the way. */
const run = ({ from = makePlayback(DEFAULT_SECONDS_BETWEEN_VIEWS), changes }: { readonly from?: Playback; readonly changes: ReadonlyArray<readonly [number, PlaybackChange]> }) => {
	let playback = from;
	const sent: Array<PlaybackAfterChange['viewToSend']> = [];
	for (const [now, change] of changes) {
		const afterChange = playbackAfter({ playback, change, now });
		playback = afterChange.playback;
		if (afterChange.viewToSend !== undefined) {
			sent.push(afterChange.viewToSend);
		}
	}
	return { playback, sent };
};

/** The room giving the session again. */
const received = ({ viewCount, isOver = false }: { readonly viewCount: number; readonly isOver?: boolean }): PlaybackChange => ({ kind: 'sessionReceived', viewCount, isOver });
const command = (name: Extract<PlaybackChange, { kind: 'command' }>['command']): PlaybackChange => ({ kind: 'command', command: name });
const DUE: PlaybackChange = { kind: 'due' };
const SHOWN: PlaybackChange = { kind: 'shown' };
/** The interval between two views while following, in milliseconds. */
const GAP = SECONDS_BETWEEN_VIEWS_WHILE_FOLLOWING * 1000;
/** The interval between two views while playing, when the person has not chosen, in milliseconds. */
const INTERVAL = DEFAULT_SECONDS_BETWEEN_VIEWS * 1000;
/** The longest a view change may take, in milliseconds. */
const LONGEST = LONGEST_SECONDS_FOR_A_VIEW_CHANGE * 1000;

/** A page opened on a session of `viewCount` views, at time 0. */
const opened = (viewCount: number, isOver = false): Playback => run({ changes: [[0, received({ viewCount, isOver })]] }).playback;

describe('a page just opened', () => {
	it('sends the latest view alone, and follows', () => {
		const { playback, sent } = run({ changes: [[0, received({ viewCount: 5 })]] });
		expect(sent).toEqual([{ index: 4, isAnimated: false }]);
		expect(playback).toMatchObject({ shownIndex: 4, mode: 'following', viewCount: 5 });
		expect(isMoving(playback)).toBe(true);
	});

	it('pauses at the latest view of a session that is over', () => {
		expect(opened(5, true).mode).toBe('paused');
	});

	it('sends nothing for a session of no views', () => {
		expect(run({ changes: [[0, received({ viewCount: 0 })]] }).sent).toEqual([]);
	});

	it('sends the first view, alone, for a session of one', () => {
		expect(run({ changes: [[0, received({ viewCount: 1 })]] }).sent).toEqual([{ index: 0, isAnimated: false }]);
	});
});

describe('the room gives new views', () => {
	it('at the latest, sends the first at once when the view before was shown longer ago than the interval, with its view change', () => {
		const from = opened(3);
		const { playback } = run({ from, changes: [[10_000, received({ viewCount: 4 })]] });
		expect(dueAtOf(playback)).toBe(0 + GAP);
		expect(run({ from: playback, changes: [[10_000, DUE]] }).sent).toEqual([{ index: 3, isAnimated: true }]);
	});

	it('sends several that arrive at once one at a time, in order, each the interval after the frame said the view before is shown', () => {
		const from = run({ from: opened(3), changes: [[10_000, received({ viewCount: 6 })]] }).playback;
		const first = run({ from, changes: [[10_000, DUE]] });
		expect(first.sent).toEqual([{ index: 3, isAnimated: true }]);
		const shown = run({ from: first.playback, changes: [[10_800, SHOWN]] }).playback;
		expect(dueAtOf(shown)).toBe(10_800 + GAP);
		const all = run({ from: shown, changes: [[10_800 + GAP, DUE], [12_000, SHOWN], [12_000 + GAP, DUE], [13_000, SHOWN]] });
		expect(all.sent).toEqual([
			{ index: 4, isAnimated: true },
			{ index: 5, isAnimated: true },
		]);
		expect(all.playback).toMatchObject({ shownIndex: 5, mode: 'following' });
		expect(dueAtOf(all.playback)).toBeUndefined();
	});

	it('waits for the view change to be shown, however long it takes, up to the longest a view change may take', () => {
		const sent = run({ from: opened(3), changes: [[10_000, received({ viewCount: 5 })], [10_000, DUE]] }).playback;
		expect(sent.shownAt).toBeUndefined();
		expect(dueAtOf(sent)).toBe(10_000 + LONGEST);
		expect(dueAtOf(run({ from: sent, changes: [[14_000, SHOWN]] }).playback)).toBe(14_000 + GAP);
	});

	it('moves on from a view change the frame never says is shown, after the longest a view change may take', () => {
		const { playback, sent } = run({ from: opened(3), changes: [[10_000, received({ viewCount: 5 })], [10_000, DUE], [10_000 + LONGEST, DUE]] });
		expect(sent).toEqual([
			{ index: 3, isAnimated: true },
			{ index: 4, isAnimated: true },
		]);
		expect(playback.shownIndex).toBe(4);
	});

	it('counts the interval from the first time a view change is said to be shown, and not from a second', () => {
		const sent = run({ from: opened(3), changes: [[10_000, received({ viewCount: 5 })], [10_000, DUE], [10_700, SHOWN], [10_900, SHOWN]] }).playback;
		expect(dueAtOf(sent)).toBe(10_700 + GAP);
	});

	it('takes a view sent alone as shown when it is sent: a `shown` for it changes nothing', () => {
		const { playback } = run({ from: opened(3), changes: [[200, SHOWN], [300, received({ viewCount: 4 })]] });
		expect(playback.shownAt).toBe(0);
		expect(dueAtOf(playback)).toBe(GAP);
	});

	it('pauses once it reaches the end of a session that is over', () => {
		const { playback, sent } = run({ from: opened(3), changes: [[10_000, received({ viewCount: 4, isOver: true })], [10_000, DUE]] });
		expect(sent).toEqual([{ index: 3, isAnimated: true }]);
		expect(playback.mode).toBe('paused');
	});

	it('keeps them, and sends nothing, while the person looks at an earlier view', () => {
		const { playback, sent } = run({ from: opened(5), changes: [[1000, command('previous')], [2000, received({ viewCount: 7 })], [99_000, DUE]] });
		expect(sent).toEqual([{ index: 3, isAnimated: false }]);
		expect(playback).toMatchObject({ shownIndex: 3, viewCount: 7, mode: 'paused' });
		expect(dueAtOf(playback)).toBeUndefined();
	});

	it('keeps them while paused at the latest', () => {
		const { playback, sent } = run({ from: opened(5), changes: [[1000, command('togglePlaying')], [2000, received({ viewCount: 6 })], [99_000, DUE]] });
		expect(sent).toEqual([]);
		expect(playback).toMatchObject({ shownIndex: 4, viewCount: 6, mode: 'paused' });
	});
});

describe('a session shown afresh', () => {
	it('shows a session of fewer views than before at its latest', () => {
		expect(run({ from: opened(6), changes: [[100, received({ viewCount: 2 })]] }).sent).toEqual([{ index: 1, isAnimated: false }]);
	});
});

describe('the buttons and the slider', () => {
	it('Next sends the next view with its view change, at once', () => {
		const { playback, sent } = run({ from: opened(5), changes: [[100, command('first')], [200, command('next')]] });
		expect(sent).toEqual([
			{ index: 0, isAnimated: false },
			{ index: 1, isAnimated: true },
		]);
		expect(playback.mode).toBe('paused');
	});

	it('Next at the latest does nothing', () => {
		expect(run({ from: opened(5), changes: [[100, command('next')]] }).sent).toEqual([]);
	});

	it('Next onto the latest follows', () => {
		expect(run({ from: opened(5), changes: [[100, command('previous')], [200, command('next')]] }).playback.mode).toBe('following');
	});

	it('Previous, First, Last and the slider send the view alone, at once', () => {
		const { sent } = run({ from: opened(6), changes: [[1, command('previous')], [2, command('first')], [3, { kind: 'seek', index: 2 }], [4, command('last')]] });
		expect(sent).toEqual([
			{ index: 4, isAnimated: false },
			{ index: 0, isAnimated: false },
			{ index: 2, isAnimated: false },
			{ index: 5, isAnimated: false },
		]);
	});

	it('the slider keeps to the views there are, and sends nothing for the view shown', () => {
		expect(run({ from: opened(4), changes: [[1, { kind: 'seek', index: 99 }]] }).sent).toEqual([]);
		expect(run({ from: opened(4), changes: [[1, { kind: 'seek', index: -3 }]] }).sent).toEqual([{ index: 0, isAnimated: false }]);
	});

	it('the latest follows, and any earlier view pauses', () => {
		expect(run({ from: opened(4), changes: [[1, command('first')]] }).playback.mode).toBe('paused');
		expect(run({ from: opened(4), changes: [[1, command('first')], [2, command('last')]] }).playback.mode).toBe('following');
	});
});

describe('Play and Pause', () => {
	it('Play at an earlier view sends the next at once, and each one after it the person\'s interval after the view before was shown', () => {
		const first = run({ from: opened(4), changes: [[0, command('first')], [1000, command('togglePlaying')]] });
		expect(first.sent.at(-1)).toEqual({ index: 1, isAnimated: true });
		expect(first.playback.mode).toBe('playing');
		expect(dueAtOf(first.playback)).toBe(1000 + LONGEST);
		const shown = run({ from: first.playback, changes: [[1900, SHOWN]] }).playback;
		expect(dueAtOf(shown)).toBe(1900 + INTERVAL);
		const { playback, sent } = run({ from: shown, changes: [[1900 + INTERVAL, DUE], [3500, SHOWN], [3500 + INTERVAL, DUE]] });
		expect(sent).toEqual([
			{ index: 2, isAnimated: true },
			{ index: 3, isAnimated: true },
		]);
		expect(playback.mode).toBe('following');
	});

	it('Play at the view before the latest sends the latest, and follows', () => {
		const { playback, sent } = run({ from: opened(5), changes: [[0, command('previous')], [1000, command('togglePlaying')]] });
		expect(sent.at(-1)).toEqual({ index: 4, isAnimated: true });
		expect(playback.mode).toBe('following');
	});

	it('Next while playing goes on to the next view, and the one after comes the interval after its view change is shown', () => {
		const from = run({ from: opened(6), changes: [[0, command('first')], [0, command('togglePlaying')], [2000, command('next')]] }).playback;
		expect(from).toMatchObject({ shownIndex: 2, mode: 'playing' });
		expect(dueAtOf(from)).toBe(2000 + LONGEST);
		expect(dueAtOf(run({ from, changes: [[2600, SHOWN]] }).playback)).toBe(2600 + INTERVAL);
	});

	it('a jump while playing goes on playing from there', () => {
		const { playback } = run({ from: opened(6), changes: [[0, command('first')], [0, command('togglePlaying')], [100, { kind: 'seek', index: 3 }]] });
		expect(playback).toMatchObject({ shownIndex: 3, mode: 'playing' });
		expect(dueAtOf(playback)).toBe(100 + INTERVAL);
	});

	it('Pause stops what moves, following included, and Play at the latest follows again', () => {
		const paused = run({ from: opened(4), changes: [[1, command('togglePlaying')]] }).playback;
		expect(paused.mode).toBe('paused');
		expect(run({ from: paused, changes: [[2, command('togglePlaying')]] }).playback.mode).toBe('following');
	});

	it('Play at the end of a session that is over goes back to the first view, alone, and plays', () => {
		const { playback, sent } = run({ from: opened(4, true), changes: [[1, command('togglePlaying')]] });
		expect(sent).toEqual([{ index: 0, isAnimated: false }]);
		expect(playback.mode).toBe('playing');
		expect(dueAtOf(playback)).toBe(1 + INTERVAL);
	});

	it('the timer does nothing while paused', () => {
		const paused = run({ from: opened(4), changes: [[0, command('first')]] }).playback;
		expect(run({ from: paused, changes: [[99_000, DUE]] }).sent).toEqual([]);
	});
});

describe('the interval', () => {
	it('takes an interval there can be between two views, counted from when the view before was shown', () => {
		const from = run({ from: opened(4), changes: [[0, command('first')], [0, command('togglePlaying')], [3000, SHOWN]] }).playback;
		const { playback } = run({ from, changes: [[3500, { kind: 'interval', secondsBetweenViews: 2 }]] });
		expect(playback.secondsBetweenViews).toBe(2);
		expect(dueAtOf(playback)).toBe(5000);
	});

	it('takes no wait at all: the next view is due as soon as the view change is shown', () => {
		const from = run({ from: opened(4), changes: [[0, command('first')], [0, command('togglePlaying')], [0, { kind: 'interval', secondsBetweenViews: 0 }], [3000, SHOWN]] }).playback;
		expect(dueAtOf(from)).toBe(3000);
	});

	it('refuses an interval there cannot be', () => {
		for (const secondsBetweenViews of [-1, Number.NaN, MAX_SECONDS_BETWEEN_VIEWS + 1]) {
			expect(run({ from: opened(2), changes: [[0, { kind: 'interval', secondsBetweenViews }]] }).playback.secondsBetweenViews).toBe(DEFAULT_SECONDS_BETWEEN_VIEWS);
		}
	});
});

describe('the small parts', () => {
	it('isSecondsBetweenViews takes a number of seconds from 0 a browser can wait', () => {
		expect([0, 1, 0.5, MAX_SECONDS_BETWEEN_VIEWS].every(isSecondsBetweenViews)).toBe(true);
		expect([-1, Number.POSITIVE_INFINITY, '5', MAX_SECONDS_BETWEEN_VIEWS + 1].some(isSecondsBetweenViews)).toBe(false);
	});

	it('intervalChoicesOf gives a few intervals, the one chosen among them, from the shortest', () => {
		expect(intervalChoicesOf(1)).toEqual([0, 0.5, 1, 2, 3, 5]);
		expect(intervalChoicesOf(4)).toEqual([0, 0.5, 1, 2, 3, 4, 5]);
	});

	it('counterInWords counts from 1, and says when there is no view yet', () => {
		expect(counterInWords(opened(7))).toBe('View 7 of 7');
		expect(counterInWords(makePlayback(5))).toBe('No view yet');
	});

	it('isAtLatest says whether the latest view was sent', () => {
		expect(isAtLatest(opened(3))).toBe(true);
		expect(isAtLatest(run({ from: opened(3), changes: [[1, command('first')]] }).playback)).toBe(false);
	});

	it('isAtFirst says whether the first view was sent, or none', () => {
		expect(isAtFirst(makePlayback(5))).toBe(true);
		expect(isAtFirst(opened(3))).toBe(false);
		expect(isAtFirst(run({ from: opened(3), changes: [[1, command('first')]] }).playback)).toBe(true);
	});
});
