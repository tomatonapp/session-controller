/**
 * The session controller with no look: the hook that holds a room on a page
 * (the session so far, the playback, the settings, the messenger between the
 * frame and the room, and the keys) and gives a page what it draws the frame
 * and the controls from. It draws nothing itself, and whatever else the page
 * shows of the app (its description, the choice of locale) is the page's.
 */
import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { type ControllerInput, type ControllerState, controllerStateAfter, makeControllerState } from './controller_state.ts';
import type { SessionFrameProps } from './session_frame.tsx';
import { configMessageOf } from './messenger/config_message.ts';
import { tellFrame, useFrameMessages } from './messenger/frame_messenger.ts';
import { type MessageToSite, READY_MESSAGE_TYPE, SHOWN_MESSAGE_TYPE, type ShowMessage } from './messenger/messages.ts';
import { showMessageOf, type ViewToSend } from './messenger/show_message.ts';
import { useKeys } from './playback/keys.ts';
import { dueAtOf, isMoving, type Playback, type PlaybackChange, type PlaybackCommand } from './playback/playback.ts';
import type { LiveSession, RoomConnection } from './room_connection.ts';
import type { RoomActor, RoomWords } from './room_app.ts';
import { readSettings, type Settings, type SettingsStorage, writeSettings } from './settings/settings.ts';

/** How long the frame has to say it is ready before the page says that it has not, in milliseconds. */
export const FRAME_READY_WAIT_MILLISECONDS = 10_000;

export type SessionControllerProps = {
	/** The connection to the room, for the actor whose views are shown. */
	readonly connection: RoomConnection;
	/** The app's words the page chose for the person; the frame is told them again whenever another is given. */
	readonly words: RoomWords;
	/** The room's actors, in actor order. */
	readonly actors: ReadonlyArray<RoomActor>;
	/** The address of the frame's page: the app's frontend on the sandbox. */
	readonly frameAddress: string;
	/** Where the settings are kept: the page's local storage when not given. */
	readonly storage?: SettingsStorage;
};

/** What the page's controls tell the session controller. */
export type ControlHandlers = {
	readonly onCommand: (command: PlaybackCommand) => void;
	/** Goes to the view of `index`, counted from 0. */
	readonly onSeek: (index: number) => void;
	readonly onInterval: (secondsBetweenViews: number) => void;
	readonly onSoundSwitch: () => void;
};

/** What a page draws a room from, and what it tells the session controller: everything `useSessionController` gives. */
export type SessionControllerValues = {
	/** What `SessionFrame` is drawn with. The page must draw it, once: the frame is the app. */
	readonly frame: SessionFrameProps;
	/** Whether the frame has not said it is ready in time, which the page says. */
	readonly isFrameSilent: boolean;
	readonly playback: Playback;
	readonly isSoundOn: boolean;
	/** What the page's controls call. */
	readonly controlHandlers: ControlHandlers;
};

/** The page's local storage, or none where there is none or it may not be read. */
const pageStorageOf = (): SettingsStorage | undefined => {
	try {
		return typeof window === 'undefined' ? undefined : window.localStorage;
	} catch {
		return undefined;
	}
};

/** The time now on the page's clock, in milliseconds, which the playback counts in. */
const timeNow = (): number => performance.now();

/** `value` as it is now, in a ref, for a listener that reads it when it runs. */
const useLatest = <Value>(value: Value): { readonly current: Value } => {
	const latest = useRef(value);
	latest.current = value;
	return latest;
};

/** The state and what changes it: the reducer of `controller_state.ts`, starting with the interval kept. */
const useControllerState = (secondsBetweenViews: number): readonly [ControllerState, (input: ControllerInput) => void] =>
	useReducer((state: ControllerState, input: ControllerInput) => controllerStateAfter({ state, input }), secondsBetweenViews, makeControllerState);

/** The settings kept, and what changes them, which keeps them too. */
const useKeptSettings = (storage: SettingsStorage | undefined): readonly [Settings, (change: Partial<Settings>) => void] => {
	const [settings, setSettings] = useState(() => readSettings(storage));
	const change = useCallback(
		(changed: Partial<Settings>) =>
			setSettings((before) => {
				const after = { ...before, ...changed };
				writeSettings({ storage, settings: after });
				return after;
			}),
		[storage],
	);
	return [settings, change];
};

/** Whether the frame has not said it is ready within `FRAME_READY_WAIT_MILLISECONDS` of the page opening; it says so once it is late, and no longer once it is ready. */
const useFrameSilence = (readyCount: number): boolean => {
	const [isLate, setLate] = useState(false);
	useEffect(() => {
		const timer = setTimeout(() => setLate(true), FRAME_READY_WAIT_MILLISECONDS);
		return () => clearTimeout(timer);
	}, []);
	return isLate && readyCount === 0;
};

/** The `show` of `viewToSend`, numbered `showNumber`, sent to the frame, and kept as the last one sent; nothing when there is no session yet. */
const sendView = ({
	frame,
	liveSession,
	viewToSend,
	isSoundOn,
	showNumber,
	lastShow,
}: {
	readonly frame: HTMLIFrameElement | null;
	readonly liveSession: LiveSession | undefined;
	readonly viewToSend: ViewToSend;
	readonly isSoundOn: boolean;
	readonly showNumber: number;
	readonly lastShow: { current: ShowMessage | undefined };
}): void => {
	const message = liveSession === undefined ? undefined : showMessageOf({ liveSession, viewToSend, isSoundOn, showNumber });
	if (message !== undefined) {
		lastShow.current = message;
		tellFrame({ frame, message });
	}
};

/** Whether the action the frame sends is passed to the room now: only while the view last sent said the person is active. */
const isActionOffered = (lastShow: ShowMessage | undefined): boolean => lastShow?.isActive ?? false;

/** Holds a room on a page, with the messenger between the frame and the room, and gives what the page draws it from. */
export const useSessionController = ({ connection, words, actors, frameAddress, storage }: SessionControllerProps): SessionControllerValues => {
	const settingsStorage = useMemo(() => storage ?? pageStorageOf(), [storage]);
	const [settings, changeSettings] = useKeptSettings(settingsStorage);
	const [state, dispatch] = useControllerState(settings.secondsBetweenViews);
	const frameRef = useRef<HTMLIFrameElement>(null);
	const lastShow = useRef<ShowMessage | undefined>(undefined);
	const [readyCount, setReadyCount] = useState(0);
	const latest = useLatest({ state, settings, connection, readyCount });

	const changePlayback = useCallback((change: PlaybackChange) => dispatch({ kind: 'playbackChanged', change, now: timeNow() }), []);

	useEffect(() => connection.subscribe((liveSession) => dispatch({ kind: 'liveSessionReceived', liveSession, now: timeNow() })), [connection]);

	useFrameMessages({
		frameRef,
		react: (message: MessageToSite) => {
			if (message.type === READY_MESSAGE_TYPE) {
				setReadyCount((count) => count + 1);
				return;
			}
			if (message.type === SHOWN_MESSAGE_TYPE) {
				dispatch({ kind: 'shownReceived', showNumber: message.showNumber, now: timeNow() });
				return;
			}
			const { liveSession } = latest.current.state;
			if (liveSession !== undefined && isActionOffered(lastShow.current)) {
				latest.current.connection.sendAction({ scene: liveSession.scene, action: message.action });
			}
		},
	});

	// The frame keeps nothing: it is told who takes part and the app's words each time it is ready, and when the words change.
	useEffect(() => {
		if (readyCount > 0) {
			tellFrame({ frame: frameRef.current, message: configMessageOf({ words, actors }) });
		}
	}, [readyCount, words, actors]);

	// A frame that says it is ready may have been loaded again: it is sent the view shown, alone, with the number it had.
	useEffect(() => {
		const { state: now, settings: kept } = latest.current;
		if (readyCount > 0 && now.playback.shownIndex >= 0) {
			sendView({ frame: frameRef.current, liveSession: now.liveSession, viewToSend: { index: now.playback.shownIndex, isAnimated: false }, isSoundOn: kept.isSoundOn, showNumber: now.sending.count, lastShow });
		}
	}, [readyCount, latest]);

	// Each view the playback sends, once the frame is ready.
	useEffect(() => {
		const { state: now, settings: kept, readyCount: readies } = latest.current;
		if (readies > 0 && now.sending.viewToSend !== undefined) {
			sendView({ frame: frameRef.current, liveSession: now.liveSession, viewToSend: now.sending.viewToSend, isSoundOn: kept.isSoundOn, showNumber: now.sending.count, lastShow });
		}
	}, [state.sending.count, latest]);

	// The timer of the playback: the next view, when it is due.
	const dueAt = dueAtOf(state.playback);
	useEffect(() => {
		if (dueAt === undefined) {
			return undefined;
		}
		const timer = setTimeout(() => changePlayback({ kind: 'due' }), Math.max(0, dueAt - timeNow()));
		return () => clearTimeout(timer);
	}, [dueAt, changePlayback]);

	useKeys({ onCommand: (command: PlaybackCommand) => changePlayback({ kind: 'command', command }) });

	const isFrameSilent = useFrameSilence(readyCount);
	return {
		frame: {
			frameRef,
			address: frameAddress,
			title: words.displayStrings.app,
			viewIndex: state.playback.shownIndex,
			viewCount: state.playback.viewCount,
			isPlaying: isMoving(state.playback),
			secondsBetweenViews: state.playback.secondsBetweenViews,
		},
		isFrameSilent,
		playback: state.playback,
		isSoundOn: settings.isSoundOn,
		controlHandlers: {
			onCommand: (command) => changePlayback({ kind: 'command', command }),
			onSeek: (index) => changePlayback({ kind: 'seek', index }),
			onInterval: (secondsBetweenViews) => {
				changePlayback({ kind: 'interval', secondsBetweenViews });
				changeSettings({ secondsBetweenViews });
			},
			onSoundSwitch: () => changeSettings({ isSoundOn: !settings.isSoundOn }),
		},
	};
};
