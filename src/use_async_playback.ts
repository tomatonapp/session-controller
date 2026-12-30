/**
 * The playback of an async room once its session is over: the hook that
 * stands between the room's connection and `useAsyncSessionController`. It
 * passes the room on while its session goes on, and gives the recording as a
 * room gives a session after that, so that neither the controller nor the
 * frame knows that it is one.
 */
import { useEffect, useMemo, useSyncExternalStore } from 'react';
import { type AsyncPlayback, asyncPlaybackAfter, type AsyncPlaybackInput, isAsyncPlaybackLoading, makeAsyncPlayback, nextLineDueAtOf } from './async_playback.ts';
import type { RecordedSecond } from './async_recording.ts';
import type { AsyncRoomConnection } from './async_room_connection.ts';
import { isSessionOver } from './room_connection.ts';
import { ASYNC_SESSION_MESSAGE_TYPE, type AsyncRoomMessage, type AsyncSessionMessage } from './room_socket/async_room_messages.ts';
import { timeNow, useDueTime, useLatest } from './shared_hooks.ts';

/** What the hook is handed. */
export type AsyncPlaybackProps = {
	/** The room's own connection, for the viewer shown: the same object at each drawing, since another is another playback. */
	readonly connection: AsyncRoomConnection;
	/** Reads what that viewer was shown in the seconds from second `from`, as many as the server gives at once, and none past the end. It is asked only once the session is over. */
	readonly readSeconds: (from: number) => Promise<ReadonlyArray<RecordedSecond>>;
};

/** What a page draws the controls of the playback from. */
export type AsyncPlaybackShown = {
	/** Where the playback is in the session's time. */
	readonly positionMilliseconds: number;
	/** The session's time at its end. */
	readonly endMilliseconds: number;
	readonly isPlaying: boolean;
	/** Whether it waits for a second that is being read. */
	readonly isLoading: boolean;
	/** Whether a read failed, which stopped it: Play or a seek tries again. */
	readonly hasFailedToLoad: boolean;
};

/** What the page's controls call, the same functions at each drawing. */
export type AsyncPlaybackHandlers = {
	/** Goes on from the position, or from the start when it is at the end. */
	readonly onPlay: () => void;
	readonly onPause: () => void;
	/** Goes to a time of the session, in milliseconds. */
	readonly onSeek: (positionMilliseconds: number) => void;
};

export type AsyncPlaybackValues = {
	/** The connection for `useAsyncSessionController`, the same object while the one handed in is. */
	readonly connection: AsyncRoomConnection;
	/** The playback, once the session is over; undefined before. */
	readonly playback: AsyncPlaybackShown | undefined;
	readonly handlers: AsyncPlaybackHandlers;
};

/** Holds the playback of the session of one room, and gives the room's messages, and once the session is over its own, to whoever subscribes to its `connection`. */
class AsyncPlaybackHolder {
	readonly #roomConnection: AsyncRoomConnection;
	#playback: AsyncPlayback | undefined;
	#react: ((message: AsyncRoomMessage) => void) | undefined;
	readonly #changeListeners = new Set<() => void>();

	constructor(roomConnection: AsyncRoomConnection) {
		this.#roomConnection = roomConnection;
	}

	/** The room's connection as the controller is handed it. An action is passed on while the session goes on, and dropped after, since a recording takes none. */
	readonly connection: AsyncRoomConnection = {
		subscribe: (react) => {
			this.#react = react;
			const unsubscribe = this.#roomConnection.subscribe((message) => this.#takeRoomMessage(message));
			return () => {
				unsubscribe();
				this.#react = undefined;
			};
		},
		sendAction: (action) => {
			if (this.#playback === undefined) {
				this.#roomConnection.sendAction(action);
			}
		},
	};

	readonly handlers: AsyncPlaybackHandlers = {
		onPlay: () => this.take({ input: { kind: 'play' } }),
		onPause: () => this.take({ input: { kind: 'pause' } }),
		onSeek: (positionMilliseconds) => this.take({ input: { kind: 'seek', positionMilliseconds } }),
	};

	/** The playback as it stands, for `useSyncExternalStore`. */
	readonly playbackNow = (): AsyncPlayback | undefined => this.#playback;

	/** Calls `listener` after each change of the playback; gives what stops it. */
	readonly listenToChanges = (listener: () => void): (() => void) => {
		this.#changeListeners.add(listener);
		return () => this.#changeListeners.delete(listener);
	};

	/** Does what `input` does to the playback, at `now`; nothing while the session goes on. */
	take({ input, now = timeNow() }: { readonly input: AsyncPlaybackInput; readonly now?: number }): void {
		if (this.#playback === undefined) {
			return;
		}
		const { playback, message } = asyncPlaybackAfter({ playback: this.#playback, input, now });
		if (message !== undefined) {
			this.#react?.(message);
		}
		this.#change(playback);
	}

	/** Passes on what the room says, until it has said that the session is over, which begins the playback. */
	#takeRoomMessage(message: AsyncRoomMessage): void {
		if (message.type === ASYNC_SESSION_MESSAGE_TYPE && isSessionOver(message)) {
			this.#beginPlayback(message);
			return;
		}
		if (this.#playback === undefined) {
			this.#react?.(message);
		}
	}

	/** Begins the playback of the session `message` says is over, at its end, which is passed on as the room said it. */
	#beginPlayback(message: AsyncSessionMessage): void {
		const { type: _type, ...finishedSession } = message;
		this.#react?.(message);
		this.#change(makeAsyncPlayback(finishedSession));
	}

	#change(playback: AsyncPlayback): void {
		this.#playback = playback;
		for (const listener of this.#changeListeners) {
			listener();
		}
	}
}

/** What a page draws of `playback`. */
const shownOf = (playback: AsyncPlayback): AsyncPlaybackShown => ({
	positionMilliseconds: playback.positionMilliseconds,
	endMilliseconds: playback.finishedSession.elapsedMilliseconds,
	isPlaying: playback.isPlaying,
	isLoading: isAsyncPlaybackLoading(playback),
	hasFailedToLoad: playback.hasFailedToLoad,
});

/** Reads the seconds the playback of `holder` asks for, once for each time it asks. */
const useSecondsRead = ({ holder, reading, readSeconds }: { readonly holder: AsyncPlaybackHolder; readonly reading: AsyncPlayback['reading']; readonly readSeconds: AsyncPlaybackProps['readSeconds'] }): void => {
	const latestReadSeconds = useLatest(readSeconds);
	useEffect(() => {
		if (reading === undefined) {
			return;
		}
		const { from } = reading;
		latestReadSeconds.current(from).then(
			(seconds) => holder.take({ input: { kind: 'secondsRead', from, seconds } }),
			() => holder.take({ input: { kind: 'readFailed' } }),
		);
	}, [holder, reading, latestReadSeconds]);
};

/** Plays the session of `connection` back once it is over, from what `readSeconds` reads, as a connection of its own; until then it is the room's. */
export const useAsyncPlayback = ({ connection, readSeconds }: AsyncPlaybackProps): AsyncPlaybackValues => {
	const holder = useMemo(() => new AsyncPlaybackHolder(connection), [connection]);
	const playback = useSyncExternalStore(holder.listenToChanges, holder.playbackNow, holder.playbackNow);
	useSecondsRead({ holder, reading: playback?.reading, readSeconds });
	useDueTime({ at: playback === undefined ? undefined : nextLineDueAtOf(playback), react: (now) => holder.take({ input: { kind: 'due' }, now }) });
	return { connection: holder.connection, playback: playback === undefined ? undefined : shownOf(playback), handlers: holder.handlers };
};
