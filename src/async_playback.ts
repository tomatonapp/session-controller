/**
 * The playback of an async session that is over: where in the session's time
 * it is, whether it plays, and which seconds of the recording it has and
 * needs. It speaks as a room does, giving the room's own two messages by the
 * page's clock, so that whatever shows a session that goes on shows a
 * recording too. It is plain data with one pure function from each input to
 * the next state and the message to give, as `async_controller_state.ts` is.
 *
 * Every time here is a whole number of milliseconds, so that a time worked out
 * from the clock is never a fraction before the line it is for.
 */
import { type RecordedSecond, viewAt } from './async_recording.ts';
import { type AsyncRoomMessage, type AsyncSession, asyncSessionMessageOf, type AsyncView, asyncViewMessageOf } from './room_socket/async_room_messages.ts';

const SECOND_MILLISECONDS = 1000;

/** How long before the position reaches the end of what is loaded the seconds after it are asked for. */
export const MILLISECONDS_LOADED_AHEAD = 3000;

export type AsyncPlayback = {
	/** The session as the room told that it was over: its last view, with its result or its failure. */
	readonly finishedSession: AsyncSession;
	/** Where in the session's time the playback was at its last input. */
	readonly positionMilliseconds: number;
	readonly isPlaying: boolean;
	/** The time on the page's clock and the position from which the position now goes on with the clock; undefined while it stands still, paused or at a second that is not loaded. */
	readonly playedFrom: { readonly now: number; readonly positionMilliseconds: number } | undefined;
	/** Whether the view at the position is still to be given, with how the session stood, as after a seek. */
	readonly isSeeking: boolean;
	/** The session's time of the view last given. */
	readonly givenMilliseconds: number;
	/** The lines of each second read so far, by its number: none for a second in which the recording has nothing. */
	readonly loadedSeconds: ReadonlyMap<number, ReadonlyArray<AsyncView>>;
	/** The read that is out, from second `from`; the page reads once each time this is another object. */
	readonly reading: { readonly from: number } | undefined;
	/** Whether the last read failed, until Play or a seek tries again. */
	readonly hasFailedToLoad: boolean;
};

export type AsyncPlaybackInput =
	| { readonly kind: 'play' }
	| { readonly kind: 'pause' }
	| { readonly kind: 'seek'; readonly positionMilliseconds: number }
	/** The time the timer was set for (`nextLineDueAtOf`) has come. */
	| { readonly kind: 'due' }
	/** The seconds from `from` were read: as many as the server gives at once, none past the end. */
	| { readonly kind: 'secondsRead'; readonly from: number; readonly seconds: ReadonlyArray<RecordedSecond> }
	| { readonly kind: 'readFailed' };

/** The playback after an input, and the message to give now, if one is. */
export type AsyncPlaybackAfterInput = {
	readonly playback: AsyncPlayback;
	readonly message?: AsyncRoomMessage;
};

/** The playback of `finishedSession`, paused at its end, as the page shows it. */
export const makeAsyncPlayback = (finishedSession: AsyncSession): AsyncPlayback => ({
	finishedSession,
	positionMilliseconds: finishedSession.elapsedMilliseconds,
	isPlaying: false,
	playedFrom: undefined,
	isSeeking: false,
	givenMilliseconds: finishedSession.elapsedMilliseconds,
	loadedSeconds: new Map(),
	reading: undefined,
	hasFailedToLoad: false,
});

/** The session's time at its end, up to which it is played. */
const endOf = ({ finishedSession }: AsyncPlayback): number => finishedSession.elapsedMilliseconds;

const isAtEnd = (playback: AsyncPlayback): boolean => playback.positionMilliseconds >= endOf(playback);

/** The number of the second `milliseconds` of the session's time is in. */
const secondOf = (milliseconds: number): number => Math.floor(milliseconds / SECOND_MILLISECONDS);

/** The first second that is not loaded, from the position's own on. */
const firstUnloadedSecondOf = ({ positionMilliseconds, loadedSeconds }: AsyncPlayback): number => {
	let second = secondOf(positionMilliseconds);
	while (loadedSeconds.has(second)) {
		second += 1;
	}
	return second;
};

/** Whether the position is in a second that is not loaded, so that nothing can be shown of it yet. */
const isPositionUnloaded = (playback: AsyncPlayback): boolean => !isAtEnd(playback) && !playback.loadedSeconds.has(secondOf(playback.positionMilliseconds));

/** Where the position is at `now`: gone on with the clock, no further than what is loaded and the end. */
const positionAt = ({ playback, now }: { readonly playback: AsyncPlayback; readonly now: number }): number => {
	const { playedFrom, positionMilliseconds } = playback;
	return playedFrom === undefined
		? positionMilliseconds
		: Math.min(playedFrom.positionMilliseconds + Math.floor(now) - playedFrom.now, firstUnloadedSecondOf(playback) * SECOND_MILLISECONDS, endOf(playback));
};

/** The playback paused at the end, with the finished session's own message, which has its result or its failure. */
const endedOf = (playback: AsyncPlayback): AsyncPlaybackAfterInput => ({
	playback: { ...playback, positionMilliseconds: endOf(playback), isPlaying: false, playedFrom: undefined, isSeeking: false, givenMilliseconds: endOf(playback) },
	message: asyncSessionMessageOf(playback.finishedSession),
});

/** The playback with how the session stood at the position, where it was sought to: with the view of that time, and nothing of how it ended. */
const afterSought = (playback: AsyncPlayback): AsyncPlaybackAfterInput => {
	const { finishedSession, positionMilliseconds, loadedSeconds } = playback;
	const { actorIndex, sessionMilliseconds } = finishedSession;
	const line = viewAt({ lines: loadedSeconds.get(secondOf(positionMilliseconds)) ?? [], elapsedMilliseconds: positionMilliseconds });
	const { view } = line ?? finishedSession;
	return {
		playback: { ...playback, isSeeking: false, givenMilliseconds: line?.elapsedMilliseconds ?? positionMilliseconds },
		message: asyncSessionMessageOf({ actorIndex, sessionMilliseconds, elapsedMilliseconds: positionMilliseconds, millisecondsUntilStart: 0, view }),
	};
};

/** The last line at or before the position, in its second or the one before, whose last line stands until the first tick of the next. */
const lastLineOf = ({ positionMilliseconds, loadedSeconds }: AsyncPlayback): AsyncView | undefined => {
	const second = secondOf(positionMilliseconds);
	const lines = [...(loadedSeconds.get(second - 1) ?? []), ...(loadedSeconds.get(second) ?? [])];
	return lines.filter(({ elapsedMilliseconds }) => elapsedMilliseconds <= positionMilliseconds).at(-1);
};

/** The playback with the last line at or before the position, when it is a later one than was given. */
const afterLineReached = (playback: AsyncPlayback): AsyncPlaybackAfterInput => {
	const line = lastLineOf(playback);
	return line === undefined || line.elapsedMilliseconds <= playback.givenMilliseconds
		? { playback }
		: { playback: { ...playback, givenMilliseconds: line.elapsedMilliseconds }, message: asyncViewMessageOf(line) };
};

/** The playback at `now`, its clock going on while it plays in what is loaded, with what is to be given at the position it has reached. */
const afterTime = ({ playback, now }: { readonly playback: AsyncPlayback; readonly now: number }): AsyncPlaybackAfterInput => {
	if (!playback.isPlaying && !playback.isSeeking) {
		return { playback };
	}
	const reached: AsyncPlayback = { ...playback, positionMilliseconds: positionAt({ playback, now }) };
	if (isAtEnd(reached)) {
		return endedOf(reached);
	}
	if (isPositionUnloaded(reached)) {
		const held: AsyncPlayback = { ...reached, playedFrom: undefined };
		return held.isSeeking ? { playback: held } : afterLineReached(held);
	}
	const playedFrom = playback.isPlaying ? (playback.playedFrom ?? { now: Math.floor(now), positionMilliseconds: reached.positionMilliseconds }) : undefined;
	const going: AsyncPlayback = { ...reached, playedFrom };
	return going.isSeeking ? afterSought(going) : afterLineReached(going);
};

/** `playback` sought to `positionMilliseconds`, kept in the session, its view still to be given. */
const soughtTo = ({ playback, positionMilliseconds }: { readonly playback: AsyncPlayback; readonly positionMilliseconds: number }): AsyncPlayback => ({
	...playback,
	positionMilliseconds: Math.min(Math.max(0, Math.round(positionMilliseconds)), endOf(playback)),
	playedFrom: undefined,
	isSeeking: true,
	hasFailedToLoad: false,
});

/** `playback` playing: from the start when it is at the end, and otherwise on from the position. */
const playing = (playback: AsyncPlayback): AsyncPlayback => ({ ...(isAtEnd(playback) ? soughtTo({ playback, positionMilliseconds: 0 }) : playback), isPlaying: true, hasFailedToLoad: false });

/** What `afterInput` gives, stopped where it is. */
const stopped = ({ playback, message }: AsyncPlaybackAfterInput): AsyncPlaybackAfterInput => ({ playback: { ...playback, isPlaying: false, playedFrom: undefined }, message });

/** `playback` with the seconds read from `from`. Second `from` is taken as read even when none came, as past the end, so that it is not asked for again and again. */
const withSecondsRead = ({ playback, from, seconds }: { readonly playback: AsyncPlayback; readonly from: number; readonly seconds: ReadonlyArray<RecordedSecond> }): AsyncPlayback => ({
	...playback,
	loadedSeconds: new Map([...playback.loadedSeconds, [from, []], ...seconds.map(({ second, lines }) => [second, lines] as const)]),
	reading: undefined,
});

/** What `input` does to the playback at `now`, but for what is to be read after it. */
const afterInput = ({ playback, input, now }: { readonly playback: AsyncPlayback; readonly input: AsyncPlaybackInput; readonly now: number }): AsyncPlaybackAfterInput => {
	switch (input.kind) {
		case 'play':
			return playback.isPlaying ? { playback } : afterTime({ playback: playing(playback), now });
		case 'pause':
			return stopped(afterTime({ playback, now }));
		case 'seek':
			return afterTime({ playback: soughtTo({ playback, positionMilliseconds: input.positionMilliseconds }), now });
		case 'due':
			return afterTime({ playback, now });
		case 'secondsRead':
			return afterTime({ playback: withSecondsRead({ playback, from: input.from, seconds: input.seconds }), now });
		case 'readFailed':
			return stopped(afterTime({ playback: { ...playback, reading: undefined, hasFailedToLoad: true }, now }));
	}
};

/** The second to read from now: the first that is not loaded, once the position is in it or within `MILLISECONDS_LOADED_AHEAD` of it; none at the end, while a read is out, and after one that failed. */
const secondToReadFromOf = (playback: AsyncPlayback): number | undefined => {
	if (isAtEnd(playback) || playback.reading !== undefined || playback.hasFailedToLoad) {
		return undefined;
	}
	const second = firstUnloadedSecondOf(playback);
	const startsAt = second * SECOND_MILLISECONDS;
	return startsAt < endOf(playback) && startsAt - playback.positionMilliseconds <= MILLISECONDS_LOADED_AHEAD ? second : undefined;
};

/** `playback` with the read it needs now, if it needs one. */
const withReading = (playback: AsyncPlayback): AsyncPlayback => {
	const from = secondToReadFromOf(playback);
	return from === undefined ? playback : { ...playback, reading: { from } };
};

/** The playback after `input`, at `now` (milliseconds on the page's clock), and the message to give now, if one is. */
export const asyncPlaybackAfter = (given: { readonly playback: AsyncPlayback; readonly input: AsyncPlaybackInput; readonly now: number }): AsyncPlaybackAfterInput => {
	const { playback, message } = afterInput(given);
	return { playback: withReading(playback), message };
};

/** The session's time at which something is due next, after the position: the next line, the first second that is not loaded, or the end. */
const nextDueMillisecondsOf = (playback: AsyncPlayback): number => {
	const { positionMilliseconds, loadedSeconds } = playback;
	const unloadedSecond = firstUnloadedSecondOf(playback);
	for (let second = secondOf(positionMilliseconds); second < unloadedSecond; second += 1) {
		const line = loadedSeconds.get(second)?.find(({ elapsedMilliseconds }) => elapsedMilliseconds > positionMilliseconds);
		if (line !== undefined) {
			return Math.min(line.elapsedMilliseconds, endOf(playback));
		}
	}
	return Math.min(unloadedSecond * SECOND_MILLISECONDS, endOf(playback));
};

/** When the next line is due, in milliseconds on the page's clock; none while the position stands still. */
export const nextLineDueAtOf = (playback: AsyncPlayback): number | undefined =>
	playback.playedFrom === undefined ? undefined : playback.playedFrom.now + nextDueMillisecondsOf(playback) - playback.playedFrom.positionMilliseconds;

/** Whether the playback waits for a second that is being read, and so stands still or shows what it showed before. */
export const isAsyncPlaybackLoading = (playback: AsyncPlayback): boolean => playback.reading !== undefined && isPositionUnloaded(playback);
