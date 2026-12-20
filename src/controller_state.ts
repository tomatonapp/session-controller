/**
 * What the session controller holds while it is on a page: the last live
 * session the connection gave, the playback, and the view to send to the frame.
 * It is plain data with one pure function from each input to the next state, so
 * that what the room and the person do to it is worked out without a page.
 */
import { isNowChanged, type ViewToSend } from './messenger/show_message.ts';
import { isAtLatest, makePlayback, type Playback, type PlaybackChange, type PlaybackAfterChange, playbackAfter } from './playback/playback.ts';
import { isSessionOver, type LiveSession } from './room_connection.ts';
import { viewsInOrderOf } from './views_in_order.ts';

export type ControllerState = {
	/** The session as the connection last gave it; undefined until it gives one. */
	readonly liveSession: LiveSession | undefined;
	readonly playback: Playback;
	/** How many views have been sent to the frame, and the last one: the page sends a view each time the count goes up, numbered with the count (its `showNumber`). */
	readonly sending: { readonly count: number; readonly viewToSend: ViewToSend | undefined };
};

/** What changes the state, at `now`, in milliseconds on the page's clock. */
export type ControllerInput =
	| { readonly kind: 'liveSessionReceived'; readonly liveSession: LiveSession; readonly now: number }
	| { readonly kind: 'shownReceived'; readonly showNumber: number; readonly now: number }
	/** The person, or the timer, changed the playback. */
	| { readonly kind: 'playbackChanged'; readonly change: PlaybackChange; readonly now: number };

/** The state before the connection gives anything. */
export const makeControllerState = (secondsBetweenViews: number): ControllerState => ({ liveSession: undefined, playback: makePlayback(secondsBetweenViews), sending: { count: 0, viewToSend: undefined } });

/** The state with the playback of `afterChange`, and its view to send, when it has one, counted. */
const withPlaybackAfterChange = ({ state, afterChange, liveSession }: { readonly state: ControllerState; readonly afterChange: PlaybackAfterChange; readonly liveSession: LiveSession | undefined }): ControllerState => ({
	liveSession,
	playback: afterChange.playback,
	sending: afterChange.viewToSend === undefined ? state.sending : { count: state.sending.count + 1, viewToSend: afterChange.viewToSend },
});

/** Whether `received` is the session of another actor than `shown`: whose views are shown was changed, which only a page for development does. */
const isAnotherActors = ({ shown, received }: { readonly shown: LiveSession | undefined; readonly received: LiveSession }): boolean =>
	shown !== undefined && shown.actorIndex !== received.actorIndex;

/** The playback the room giving `received` changes: the one there is, or, for another actor's session, one started again, so that it is shown at its latest view, as on a page that has just opened. Actors are shown different numbers of views, so the view shown is not looked for among another actor's. */
const playbackToReceive = ({ state, received }: { readonly state: ControllerState; readonly received: LiveSession }): Playback =>
	isAnotherActors({ shown: state.liveSession, received }) ? makePlayback(state.playback.secondsBetweenViews) : state.playback;

/** What the room giving `liveSession` does: the playback follows, and the latest view is sent again, alone, when the views are the same and only what holds now changed, so that the frame draws it (after a person's action that the scene still waits on, that it was sent). */
const afterLiveSessionReceived = ({ state, liveSession, now }: { readonly state: ControllerState; readonly liveSession: LiveSession; readonly now: number }): ControllerState => {
	const shown = state.liveSession;
	const viewCount = viewsInOrderOf(liveSession).length;
	const afterChange = playbackAfter({ playback: playbackToReceive({ state, received: liveSession }), change: { kind: 'sessionReceived', viewCount, isOver: isSessionOver(liveSession) }, now });
	const isSameActorsViews = shown !== undefined && !isAnotherActors({ shown, received: liveSession }) && viewCount === state.playback.viewCount;
	const isResent = afterChange.viewToSend === undefined && isSameActorsViews && isAtLatest(afterChange.playback) && isNowChanged({ shown, received: liveSession });
	return withPlaybackAfterChange({ state, afterChange: isResent ? { ...afterChange, viewToSend: { index: afterChange.playback.shownIndex, isAnimated: false } } : afterChange, liveSession });
};

/** What the frame saying the `show` numbered `showNumber` is shown does: the playback counts its interval from now, when that is the last one sent; nothing for one sent before it, whose view change the last one ended. */
const afterShownReceived = ({ state, showNumber, now }: { readonly state: ControllerState; readonly showNumber: number; readonly now: number }): ControllerState =>
	showNumber === state.sending.count ? withPlaybackAfterChange({ state, afterChange: playbackAfter({ playback: state.playback, change: { kind: 'shown' }, now }), liveSession: state.liveSession }) : state;

export const controllerStateAfter = ({ state, input }: { readonly state: ControllerState; readonly input: ControllerInput }): ControllerState => {
	switch (input.kind) {
		case 'liveSessionReceived':
			return afterLiveSessionReceived({ state, liveSession: input.liveSession, now: input.now });
		case 'shownReceived':
			return afterShownReceived({ state, showNumber: input.showNumber, now: input.now });
		case 'playbackChanged':
			return withPlaybackAfterChange({ state, afterChange: playbackAfter({ playback: state.playback, change: input.change, now: input.now }), liveSession: state.liveSession });
	}
};
