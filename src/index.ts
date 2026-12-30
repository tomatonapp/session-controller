/**
 * The session controller: the site's side of a room. A room on the screen is
 * two parties: the session controller, on the site's page, and the author's
 * script, in a sandboxed frame. The session controller talks to the room and to
 * the frame: it holds the session so far and decides which view the frame is
 * shown and when, with the playback and the settings; it passes the action
 * the frame sends to the room; and it talks to the frame by five messages
 * and nothing else. The frame shows the view change between two views and
 * offers the UX, and keeps nothing.
 *
 * That is a sync app's room. An async app's session goes on by the clock, so
 * its room has a hook of its own, `useAsyncSessionController`: the frame,
 * `AsyncSessionFrame`, is shown each view as it arrives, by four messages, and
 * the page is given the countdown and the session's time. Once such a session
 * is over it is played back by `useAsyncPlayback`, which speaks to that hook
 * as a room does.
 *
 * It is headless: a hook holds all of that and draws nothing, and the frame
 * is the one element it draws, so that what the frame may do is said in one
 * place. Each page that holds a room draws its
 * own controls from the hook's values, and its own choice of locale and
 * description, handing the hook the app's words it chose.
 *
 * It is the same code in the devkit and on the site, which is what makes an
 * app that works on someone's computer work on the site. Nothing of a tomaton
 * is in it: a view is JSON it passes on, and the shapes it reads of a session
 * and of an app are declared here. It runs in the browser, as React, with
 * Effect where it makes a file plainer; `messenger/messages.ts`,
 * `room_socket/live_session_message.ts` and
 * `room_socket/async_room_messages.ts` hold nothing of the browser, so Node
 * runs them as they are (`@tomatonapp/session-controller/messages`,
 * `@tomatonapp/session-controller/live-session-message`,
 * `@tomatonapp/session-controller/async-room-messages`). It has no look.
 *
 * Reading order:
 *
 *   same_type.ts                   whether two types are the same: what keeps a schema saying what its type declares
 *   messenger/messages.ts          the five messages, their types generic in the app's, and reading what the frame sends with a schema
 *   room_connection.ts             the connection it is handed, and what it reads of a session (LiveSession)
 *   room_socket/live_session_message.ts   the one message a room sends over its socket, and reading it with a schema
 *   room_socket/room_following.ts   a fiber that reads a room's WebSocket, whatever its messages, and opens it again when it closes
 *   room_socket/socket_room_connection.ts   the connection over a WebSocket that is only read
 *   views_in_order.ts              a session's views laid out in order, each with its scene: what the playback counts
 *   room_app.ts                    the app's words the page chose, and the room's actors
 *   messenger/config_message.ts    config: who takes part, and the app strings the page chose
 *   messenger/show_message.ts      show: a view, the view before it when its view change is played, and what holds now with the latest
 *   playback/playback.ts           which view is sent and when: following, playing or paused, the interval between views, and the timer
 *   controller_state.ts            the live session, the playback and the view to send, as one state and its inputs
 *   settings/settings.ts           sound and the interval between views, kept in the page's local storage
 *   playback/keys.ts               the keys of the page, by what has the focus
 *   messenger/frame_messenger.ts   sending to the frame, and taking what it sends from it alone
 *   sandboxed_frame.tsx            the frame that holds an app's frontend, and all it may do
 *   session_frame.tsx              that frame, saying where the playback is
 *   shared_hooks.ts                what both hooks are made of: the settings kept, whether the frame is late, the page's clock
 *   use_session_controller.ts      the hook that holds a room and gives a page what it draws
 *
 * And an async app's room:
 *
 *   messenger/async_messages.ts    the four messages, and reading what the frame sends with a schema
 *   room_socket/async_room_messages.ts   the two messages a room sends over its socket and the action a page sends, each read with a schema
 *   async_room_connection.ts       the connection the hook is handed
 *   room_socket/async_socket_room_connection.ts   that connection over a WebSocket, which carries both ways
 *   messenger/async_show_message.ts   show: the view as it is now, with the session's time
 *   countdown.ts                   the countdown before the first tick, on the page's clock
 *   action_pace.ts                 how often an action is passed on: the latest, at most one in a tick's length
 *   async_controller_state.ts      the session as it stands, the countdown and the pace, as one state and its inputs
 *   async_session_frame.tsx        the frame, saying where the session is
 *   use_async_session_controller.ts   the hook that holds an async room and gives a page what it draws
 *   async_recording.ts             a second of a finished session as a server gives it, and what was shown at a time of it
 *   async_playback.ts              where the playback of a finished session is, the seconds it has and needs, and the message to give now, as one state and its inputs
 *   use_async_playback.ts          the hook that plays a finished session back as a connection, and gives a page what it draws the controls from
 */
export { type ActionPace, type ActionPaceAfterChange, heldActionDueAtOf, INITIAL_ACTION_PACE, MILLISECONDS_BETWEEN_ACTIONS, paceAfterAction, paceAfterTime } from './action_pace.ts';
export { type AsyncControllerInput, type AsyncControllerState, asyncControllerStateAfter, INITIAL_ASYNC_CONTROLLER_STATE } from './async_controller_state.ts';
export {
	type AsyncPlayback,
	asyncPlaybackAfter,
	type AsyncPlaybackAfterInput,
	type AsyncPlaybackInput,
	isAsyncPlaybackLoading,
	makeAsyncPlayback,
	MILLISECONDS_LOADED_AHEAD,
	nextLineDueAtOf,
} from './async_playback.ts';
export { type RecordedSecond, viewAt } from './async_recording.ts';
export type { AsyncRoomConnection } from './async_room_connection.ts';
export { AsyncSessionFrame, type AsyncSessionFrameProps } from './async_session_frame.tsx';
export { type ControllerInput, type ControllerState, controllerStateAfter, makeControllerState } from './controller_state.ts';
export { type Countdown, countdownAt, countdownSecondsOf, makeCountdown, nextCountAtOf } from './countdown.ts';
export { type SandboxedFrameProps, SESSION_FRAME_CLASS } from './sandboxed_frame.tsx';
export { SessionFrame, type SessionFrameProps } from './session_frame.tsx';
export { type AsyncMessageToFrame, type AsyncMessageToSite, type AsyncShowMessage, readAsyncMessageToSite } from './messenger/async_messages.ts';
export { asyncShowMessageOf } from './messenger/async_show_message.ts';
export { configMessageOf, toDistinctNames } from './messenger/config_message.ts';
export { asyncMessageFromFrameOf, messageFromFrameOf, tellFrame, useAsyncFrameMessages, useFrameMessages } from './messenger/frame_messenger.ts';
export {
	CONFIG_MESSAGE_TYPE,
	type ConfigMessage,
	type ConfigActor,
	ACTION_MESSAGE_TYPE,
	type ActionMessage,
	type TomatonAction,
	MESSAGES_VERSION,
	type MessageToFrame,
	type MessageToSite,
	READY_MESSAGE_TYPE,
	type ReadyMessage,
	readMessageToSite,
	SHOW_MESSAGE_TYPE,
	SHOWN_MESSAGE_TYPE,
	type ShowMessage,
	type ShownMessage,
} from './messenger/messages.ts';
export { isNowChanged, showMessageOf, type ViewToSend } from './messenger/show_message.ts';
export { commandOfKey, type FocusedElement, type FocusKind, focusKindOf, focusKindOfElement, type KeyHandlers, useKeys } from './playback/keys.ts';
export {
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
	type PlaybackCommand,
	type PlaybackMode,
	type PlaybackAfterChange,
	playbackAfter,
	SECONDS_BETWEEN_VIEWS_WHILE_FOLLOWING,
} from './playback/playback.ts';
export { isSessionOver, type LiveSession, type RoomConnection, type ShownViews } from './room_connection.ts';
export { LIVE_SESSION_MESSAGE_TYPE, type LiveSessionMessage, liveSessionMessageOf, readLiveSessionMessage } from './room_socket/live_session_message.ts';
export {
	ASYNC_SESSION_MESSAGE_TYPE,
	ASYNC_VIEW_MESSAGE_TYPE,
	asyncActionMessageOf,
	type AsyncRoomMessage,
	type AsyncSession,
	type AsyncSessionMessage,
	asyncSessionMessageOf,
	type AsyncView,
	type AsyncViewMessage,
	asyncViewMessageOf,
	readAsyncActionMessage,
	readAsyncRoomMessage,
} from './room_socket/async_room_messages.ts';
export { type AsyncSocketRoomConnectionOptions, asyncSocketRoomConnectionOf } from './room_socket/async_socket_room_connection.ts';
export { FIRST_WAIT_BEFORE_REOPENING_MILLISECONDS, LONGEST_WAIT_BEFORE_REOPENING_MILLISECONDS, waitBeforeReopeningOf } from './room_socket/room_following.ts';
export { liveSessionWithMessage, type SocketRoomConnectionOptions, socketRoomConnectionOf } from './room_socket/socket_room_connection.ts';
export type { IsSameType } from './same_type.ts';
export { FRAME_READY_WAIT_MILLISECONDS } from './shared_hooks.ts';
export { type AsyncPlaybackHandlers, type AsyncPlaybackProps, type AsyncPlaybackShown, type AsyncPlaybackValues, useAsyncPlayback } from './use_async_playback.ts';
export { type AsyncSessionControllerProps, type AsyncSessionControllerValues, useAsyncSessionController } from './use_async_session_controller.ts';
export { type ControlHandlers, type SessionControllerProps, type SessionControllerValues, useSessionController } from './use_session_controller.ts';
export { viewsInOrderOf, type ShownView } from './views_in_order.ts';
export type { LocaleDirectory, RoomActor, RoomWords } from './room_app.ts';
export { DEFAULT_SETTINGS, readSettings, SETTINGS_STORAGE_KEY, type Settings, type SettingsStorage, settingsOfText, toSettingsText, writeSettings } from './settings/settings.ts';
