/**
 * The session controller of an async room, with no look, as
 * `use_session_controller.ts` is a sync one's: the hook that shows the frame
 * each view as the room sends it, passes the person's actions on, and gives a
 * page what it draws the frame, the countdown and the session's time from. It
 * shows a session as it goes on, and one that is over as it ended.
 */
import { useEffect, useReducer, useRef, useState } from 'react';
import { heldActionDueAtOf } from './action_pace.ts';
import { type AsyncControllerInput, type AsyncControllerState, asyncControllerStateAfter, INITIAL_ASYNC_CONTROLLER_STATE } from './async_controller_state.ts';
import type { AsyncRoomConnection } from './async_room_connection.ts';
import type { AsyncSessionFrameProps } from './async_session_frame.tsx';
import { nextCountAtOf } from './countdown.ts';
import type { AsyncMessageToSite } from './messenger/async_messages.ts';
import { asyncShowMessageOf } from './messenger/async_show_message.ts';
import { configMessageOf } from './messenger/config_message.ts';
import { tellFrame, useAsyncFrameMessages } from './messenger/frame_messenger.ts';
import { READY_MESSAGE_TYPE } from './messenger/messages.ts';
import { timeNow, useDueTime, useFrameSilence, useKeptSettings, useLatest } from './shared_hooks.ts';
import type { SessionControllerProps } from './use_session_controller.ts';

/** What the hook is handed: a sync room's, but for the connection. The page is drawn again with each view, so it hands over the same `connection`, `words` and `actors` each time: another connection is subscribed to anew, and other words or actors are told to the frame. */
export type AsyncSessionControllerProps = Omit<SessionControllerProps, 'connection'> & {
	/** The connection to the room, for the actor whose views are shown. */
	readonly connection: AsyncRoomConnection;
};

/** What a page draws an async room from: everything `useAsyncSessionController` gives. It changes with each view, up to 33 times a second. */
export type AsyncSessionControllerValues = {
	/** What `AsyncSessionFrame` is drawn with. The page must draw it, once: the frame is the app. */
	readonly frame: AsyncSessionFrameProps;
	/** Whether the frame has not said it is ready in time, which the page says. */
	readonly isFrameSilent: boolean;
	/** The whole seconds until the first tick, down to 1; undefined before a session is known, once the ticks have begun, and when the session is over. */
	readonly countdownSeconds: number | undefined;
	/** The session's time at the latest view, in milliseconds; undefined before a session is known. */
	readonly elapsedMilliseconds: number | undefined;
	/** The session's length, in milliseconds; undefined before a session is known. */
	readonly sessionMilliseconds: number | undefined;
	/** One score for each actor, once the session is over; undefined for one that failed. */
	readonly result: ReadonlyArray<number> | undefined;
	/** Whether the session failed, which ended it. */
	readonly hasFailed: boolean;
	readonly isSoundOn: boolean;
	/** What the page's sound control calls. */
	readonly onSoundSwitch: () => void;
};

/** The state and what changes it: the reducer of `async_controller_state.ts`. */
const useAsyncControllerState = (): readonly [AsyncControllerState, (input: AsyncControllerInput) => void] =>
	useReducer((state: AsyncControllerState, input: AsyncControllerInput) => asyncControllerStateAfter({ state, input }), INITIAL_ASYNC_CONTROLLER_STATE);

/** Holds an async room on a page, with the messenger between the frame and the room, and gives what the page draws it from. */
export const useAsyncSessionController = ({ connection, words, actors, frameAddress, storage }: AsyncSessionControllerProps): AsyncSessionControllerValues => {
	const [{ isSoundOn }, changeSettings] = useKeptSettings(storage);
	const [state, dispatch] = useAsyncControllerState();
	const frameRef = useRef<HTMLIFrameElement>(null);
	const [readyCount, setReadyCount] = useState(0);
	const latestConnection = useLatest(connection);
	const { asyncSession, showNumber, countdown, actionPace, passedOn } = state;

	useEffect(() => connection.subscribe((message) => dispatch({ kind: 'messageReceived', message, now: timeNow() })), [connection, dispatch]);

	useAsyncFrameMessages({
		frameRef,
		react: (message: AsyncMessageToSite) => {
			if (message.type === READY_MESSAGE_TYPE) {
				setReadyCount((count) => count + 1);
				return;
			}
			dispatch({ kind: 'actionReceived', action: message.action, now: timeNow() });
		},
	});

	// The frame keeps nothing: it is told who takes part and the app's words each time it is ready, and when the words change.
	useEffect(() => {
		if (readyCount > 0) {
			tellFrame({ frame: frameRef.current, message: configMessageOf({ words, actors }) });
		}
	}, [readyCount, words, actors]);

	// Each view as it arrives, and the latest again when the frame says it is ready and when the sound setting changes. It is after the effect above, so that a frame is told `config` first.
	useEffect(() => {
		if (readyCount > 0 && asyncSession !== undefined) {
			tellFrame({ frame: frameRef.current, message: asyncShowMessageOf({ asyncSession, isSoundOn, showNumber }) });
		}
	}, [readyCount, asyncSession, showNumber, isSoundOn]);

	// Each action the state passes on, once.
	useEffect(() => {
		if (passedOn !== undefined) {
			latestConnection.current.sendAction(passedOn.action);
		}
	}, [passedOn, latestConnection]);

	useDueTime({ at: countdown === undefined ? undefined : nextCountAtOf(countdown), react: (now) => dispatch({ kind: 'countdownDue', now }) });
	useDueTime({ at: heldActionDueAtOf(actionPace), react: (now) => dispatch({ kind: 'heldActionDue', now }) });

	const isFrameSilent = useFrameSilence(readyCount);
	return {
		frame: {
			frameRef,
			address: frameAddress,
			title: words.displayStrings.app,
			elapsedMilliseconds: asyncSession?.elapsedMilliseconds,
			sessionMilliseconds: asyncSession?.sessionMilliseconds,
			showNumber,
		},
		isFrameSilent,
		countdownSeconds: countdown?.seconds,
		elapsedMilliseconds: asyncSession?.elapsedMilliseconds,
		sessionMilliseconds: asyncSession?.sessionMilliseconds,
		result: asyncSession?.result,
		hasFailed: asyncSession?.failed !== undefined,
		isSoundOn,
		onSoundSwitch: () => changeSettings({ isSoundOn: !isSoundOn }),
	};
};
