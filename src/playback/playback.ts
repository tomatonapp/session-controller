/**
 * The playback: which view of the session the frame was last sent, whether
 * the views move on by themselves, and when the next is sent. It is plain
 * data, and every change gives a new one with the view to send, if any, so
 * that what the buttons, the keys, the slider, the timer, the frame and the
 * room do is worked out here without a page.
 *
 * The pace is the interval between two views: the next view is sent a time
 * after the last one was shown, and not a time after it was sent, so a long
 * view change is not cut short and a short one leaves no wait. A view sent
 * while a view change plays ends that view change, in the frame.
 */
import type { ViewToSend } from '../messenger/show_message.ts';

/** The interval between two views while following, in seconds: the site's to choose, since no app holds it, and short, since a person who follows a session is waiting for it. With it, several views that arrive at once (as agents keep sending) are sent one at a time, each view change played to its end. */
export const SECONDS_BETWEEN_VIEWS_WHILE_FOLLOWING = 0.5;

/** The interval between two views while playing, when the person has not chosen. */
export const DEFAULT_SECONDS_BETWEEN_VIEWS = 1;

/** The longest a view change may take, in seconds: a view sent with its view change that the frame has not said is shown by then is taken as shown, so that a frame that never says so cannot hold the playback up. */
export const LONGEST_SECONDS_FOR_A_VIEW_CHANGE = 10;

/** The longest interval there can be, in seconds: a browser's timer waits at most 2^31 - 1 milliseconds, and fires at once when asked to wait longer. */
export const MAX_SECONDS_BETWEEN_VIEWS = 2_147_483;

/** Whether `value` is an interval there can be between two views: a number of seconds from 0, which is no wait at all, to `MAX_SECONDS_BETWEEN_VIEWS`. */
export const isSecondsBetweenViews = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= MAX_SECONDS_BETWEEN_VIEWS;

/**
 * How the views move on: `following` (at the latest view, or catching up
 * with it: each view the room gives is sent with its view change, in order),
 * `playing` (Play was pressed at an earlier view: each next view is sent the
 * person's interval after the view before was shown, and at the latest it
 * follows) or `paused` (nothing moves, and a view the room gives is kept).
 */
export type PlaybackMode = 'following' | 'playing' | 'paused';

export type Playback = {
	/** How many views the session has for the actor shown. */
	readonly viewCount: number;
	/** The view last sent to the frame, counted from 0; -1 before any. */
	readonly shownIndex: number;
	readonly mode: PlaybackMode;
	/** The interval between two views while playing, in seconds: from when a view was shown to when the next view is sent. */
	readonly secondsBetweenViews: number;
	/** When the last view was sent, in milliseconds on the page's clock. */
	readonly sentAt: number;
	/** When the view last sent was shown, on the same clock: when the frame said so, for a view sent with its view change, and when it was sent, for a view sent alone, which is drawn at once; undefined while its view change is played. */
	readonly shownAt: number | undefined;
	/** Whether the session is over: nothing more will come. */
	readonly isOver: boolean;
};

/** What the buttons and the keys ask the playback to do. */
export type PlaybackCommand = 'first' | 'previous' | 'togglePlaying' | 'next' | 'last';

export type PlaybackChange =
	/** A button or a key. */
	| { readonly kind: 'command'; readonly command: PlaybackCommand }
	/** The slider, moved to view `index`. */
	| { readonly kind: 'seek'; readonly index: number }
	| { readonly kind: 'interval'; readonly secondsBetweenViews: number }
	/** The frame said the view last sent is shown: its view change has been played to its end. */
	| { readonly kind: 'shown' }
	/** The time the timer was set for (`dueAtOf`) has come. */
	| { readonly kind: 'due' }
	/** The room gave the session again: `viewCount` views now, over or not. */
	| { readonly kind: 'sessionReceived'; readonly viewCount: number; readonly isOver: boolean };

/** The playback after a change, and the view to send now, if one is. */
export type PlaybackAfterChange = {
	readonly playback: Playback;
	readonly viewToSend?: ViewToSend;
};

/** The playback before the room gives anything: no view, following, as a page opens. */
export const makePlayback = (secondsBetweenViews: number): Playback => ({
	viewCount: 0,
	shownIndex: -1,
	mode: 'following',
	secondsBetweenViews,
	sentAt: Number.NEGATIVE_INFINITY,
	shownAt: Number.NEGATIVE_INFINITY,
	isOver: false,
});

const latestIndexOf = (playback: Playback): number => playback.viewCount - 1;

/** Whether the playback is at the first view, or has none yet: First and Previous would do nothing. */
export const isAtFirst = (playback: Playback): boolean => playback.shownIndex <= 0;

/** Whether the playback has sent the latest view. */
export const isAtLatest = (playback: Playback): boolean => playback.shownIndex >= latestIndexOf(playback);

/** Whether the Play button reads Pause: the views move on, or will as they come. */
export const isMoving = (playback: Playback): boolean => playback.mode !== 'paused';

/** The mode at the latest view: following, unless the session is over, when nothing more will come. */
const modeAtLatest = (playback: Pick<Playback, 'isOver'>): PlaybackMode => (playback.isOver ? 'paused' : 'following');

/** The playback that has sent view `index`, at `now`, in `mode`, and that view, sent with its view change or alone: a view sent alone is shown at once, and one sent with its view change when the frame says so. */
const sending = ({ playback, index, isAnimated, mode, now }: { readonly playback: Playback; readonly index: number; readonly isAnimated: boolean; readonly mode: PlaybackMode; readonly now: number }): PlaybackAfterChange => ({
	playback: { ...playback, shownIndex: index, mode, sentAt: now, shownAt: isAnimated ? undefined : now },
	viewToSend: { index, isAnimated },
});

/** `index` kept among the views there are. */
const clampedIndexOf = ({ playback, index }: { readonly playback: Playback; readonly index: number }): number =>
	Math.min(Math.max(0, Math.trunc(Number.isFinite(index) ? index : 0)), Math.max(0, latestIndexOf(playback)));

/**
 * A jump to view `index`, sent alone: playing goes on playing from an
 * earlier view; the latest follows (or pauses at the end of a session that is
 * over); any other earlier view pauses. Nothing for the view already sent.
 */
const jumpingTo = ({ playback, index, now }: { readonly playback: Playback; readonly index: number; readonly now: number }): PlaybackAfterChange => {
	const target = clampedIndexOf({ playback, index });
	if (playback.viewCount === 0 || target === playback.shownIndex) {
		return { playback };
	}
	const isLatest = target === latestIndexOf(playback);
	const mode = isLatest ? modeAtLatest(playback) : playback.mode === 'playing' ? 'playing' : 'paused';
	return sending({ playback, index: target, isAnimated: false, mode, now });
};

/** The next view, sent with its view change: playing goes on playing, the latest follows, and otherwise the mode stays. Nothing at the latest. */
const goingToNextView = ({ playback, now }: { readonly playback: Playback; readonly now: number }): PlaybackAfterChange => {
	if (isAtLatest(playback)) {
		return { playback };
	}
	const index = playback.shownIndex + 1;
	const mode = index === latestIndexOf(playback) ? modeAtLatest(playback) : playback.mode;
	return sending({ playback, index, isAnimated: true, mode, now });
};

/** Play or Pause: what moves stops; at the latest view, Play follows, or at the end of a session that is over goes back to the first and plays; at an earlier view it plays, the next view sent at once. */
const togglingPlaying = ({ playback, now }: { readonly playback: Playback; readonly now: number }): PlaybackAfterChange => {
	if (isMoving(playback)) {
		return { playback: { ...playback, mode: 'paused' } };
	}
	if (!isAtLatest(playback)) {
		return goingToNextView({ playback: { ...playback, mode: 'playing' }, now });
	}
	if (!playback.isOver) {
		return { playback: { ...playback, mode: 'following' } };
	}
	return playback.viewCount > 1 ? sending({ playback, index: 0, isAnimated: false, mode: 'playing', now }) : { playback };
};

/** The playback after a button or a key asked for `command`. */
const afterCommand = ({ playback, command, now }: { readonly playback: Playback; readonly command: PlaybackCommand; readonly now: number }): PlaybackAfterChange => {
	switch (command) {
		case 'first':
			return jumpingTo({ playback, index: 0, now });
		case 'previous':
			return jumpingTo({ playback, index: playback.shownIndex - 1, now });
		case 'last':
			return jumpingTo({ playback, index: latestIndexOf(playback), now });
		case 'next':
			return goingToNextView({ playback, now });
		case 'togglePlaying':
			return togglingPlaying({ playback, now });
	}
};

/**
 * The room gave the session again: the first time, or with fewer views than
 * before, it is a session shown afresh, its latest view alone; with more
 * views, following sends them as the timer comes due, and any other mode
 * keeps them. The playback knows nothing of whose views they are: for
 * another actor's, whoever holds it starts a playback again.
 */
const afterSessionReceived = ({ playback, change, now }: { readonly playback: Playback; readonly change: Extract<PlaybackChange, { readonly kind: 'sessionReceived' }>; readonly now: number }): PlaybackAfterChange => {
	const received: Playback = { ...playback, viewCount: change.viewCount, isOver: change.isOver };
	if (change.viewCount === 0) {
		return { playback: { ...received, shownIndex: -1 } };
	}
	const isAfresh = playback.shownIndex < 0 || change.viewCount < playback.viewCount;
	if (!isAfresh) {
		return { playback: isAtLatest(received) && received.mode === 'following' ? { ...received, mode: modeAtLatest(received) } : received };
	}
	return sending({ playback: received, index: change.viewCount - 1, isAnimated: false, mode: modeAtLatest(received), now });
};

/** The frame said the view last sent is shown, at `now`: the interval to the next view is counted from now. Nothing for a view that was shown already, as one sent alone is. */
const afterShown = ({ playback, now }: { readonly playback: Playback; readonly now: number }): PlaybackAfterChange => (playback.shownAt === undefined ? { playback: { ...playback, shownAt: now } } : { playback });

/** The time has come: the next view, with its view change, while playing or following and there is one; nothing otherwise. */
const afterDue = ({ playback, now }: { readonly playback: Playback; readonly now: number }): PlaybackAfterChange =>
	playback.mode === 'paused' || isAtLatest(playback) ? { playback } : goingToNextView({ playback, now });

/** The playback after `change`, at `now` (milliseconds on the page's clock), and the view to send now, if one is. */
export const playbackAfter = ({ playback, change, now }: { readonly playback: Playback; readonly change: PlaybackChange; readonly now: number }): PlaybackAfterChange => {
	switch (change.kind) {
		case 'command':
			return afterCommand({ playback, command: change.command, now });
		case 'seek':
			return jumpingTo({ playback, index: change.index, now });
		case 'interval':
			return isSecondsBetweenViews(change.secondsBetweenViews) ? { playback: { ...playback, secondsBetweenViews: change.secondsBetweenViews } } : { playback };
		case 'shown':
			return afterShown({ playback, now });
		case 'due':
			return afterDue({ playback, now });
		case 'sessionReceived':
			return afterSessionReceived({ playback, change, now });
	}
};

/**
 * When the next view is due, in milliseconds on the page's clock: the
 * interval after the view last sent was shown (the person's while playing,
 * `SECONDS_BETWEEN_VIEWS_WHILE_FOLLOWING` while following); while its view
 * change is played, `LONGEST_SECONDS_FOR_A_VIEW_CHANGE` after it was sent,
 * which a `shown` brings forward; none when paused or at the latest.
 */
export const dueAtOf = (playback: Playback): number | undefined => {
	if (playback.mode === 'paused' || isAtLatest(playback)) {
		return undefined;
	}
	if (playback.shownAt === undefined) {
		return playback.sentAt + LONGEST_SECONDS_FOR_A_VIEW_CHANGE * 1000;
	}
	const seconds = playback.mode === 'playing' ? playback.secondsBetweenViews : SECONDS_BETWEEN_VIEWS_WHILE_FOLLOWING;
	return playback.shownAt + seconds * 1000;
};

/** The intervals there can be between two views, in seconds, from the shortest: a few, and `secondsBetweenViews` among them. */
export const intervalChoicesOf = (secondsBetweenViews: number): ReadonlyArray<number> => [...new Set([0, 0.5, 1, 2, 3, 5, secondsBetweenViews])].sort((left, right) => left - right);

/** "View 12 of 116", or "No view yet". */
export const counterInWords = (playback: Playback): string => (playback.shownIndex < 0 ? 'No view yet' : `View ${playback.shownIndex + 1} of ${playback.viewCount}`);
