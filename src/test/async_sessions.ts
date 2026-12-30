/** What the tests of an async room share: an async session made up for them, and its recording, of views that are plain strings, since a view is JSON the session controller passes on unread. */
import type { RecordedSecond } from '../async_recording.ts';
import type { AsyncSession } from '../room_socket/async_room_messages.ts';

/** A minute's session of actor 1, 90 ms after its first tick began, with `changes` made to it. */
export const asyncSessionOf = (changes: Partial<AsyncSession> = {}): AsyncSession => ({
	actorIndex: 1,
	sessionMilliseconds: 60_000,
	elapsedMilliseconds: 90,
	millisecondsUntilStart: 0,
	view: 'the view at 90 ms',
	...changes,
});

/** The same session `millisecondsUntilStart` before its first tick, with `changes` made to it. */
export const waitingAsyncSessionOf = ({ millisecondsUntilStart = 5000, ...changes }: Partial<AsyncSession> = {}): AsyncSession =>
	asyncSessionOf({ elapsedMilliseconds: 0, millisecondsUntilStart, view: 'the view at the start', ...changes });

/** The recording of a finished session of `seconds` seconds, as a server gives it: a tick each 250 ms, the first of every second after 0 at 10 ms past its beginning, as ticks seldom begin with a second. */
export const recordedSecondsOf = (seconds: number): ReadonlyArray<RecordedSecond> =>
	Array.from({ length: seconds }, (_, second) => ({
		second,
		lines: [0, 250, 500, 750].map((after) => {
			const elapsedMilliseconds = second * 1000 + after + (second === 0 ? 0 : 10);
			return { elapsedMilliseconds, view: `at ${elapsedMilliseconds}` };
		}),
	}));

/** How a session of 30 seconds ended for actor 1, with `changes` made to it. */
export const finishedAsyncSessionOf = (changes: Partial<AsyncSession> = {}): AsyncSession =>
	asyncSessionOf({ sessionMilliseconds: 30_000, elapsedMilliseconds: 30_000, view: 'the last view', result: [3, 5], ...changes });
