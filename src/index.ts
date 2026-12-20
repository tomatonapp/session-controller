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
 * It is headless: `useSessionController` holds all of that and draws nothing,
 * and `SessionFrame` is the frame, the one element it draws, so that what the
 * frame may do is said in one place. Each page that holds a room draws its
 * own controls from the hook's values, and its own choice of locale and
 * description, handing the hook the app's words it chose.
 *
 * It is the same code in the devkit and on the site, which is what makes an
 * app that works on someone's computer work on the site. Nothing of a tomaton
 * is in it: a view is JSON it passes on, and the shapes it reads of a session
 * and of an app are declared here. It runs in the browser, as React, with
 * Effect where it makes a file plainer; `messenger/messages.ts` and
 * `room_socket/live_session_message.ts` hold nothing of the browser, so Node
 * runs them as they are (`@tomatonapp/session-controller/messages`,
 * `@tomatonapp/session-controller/live-session-message`). It has no look.
 *
 * Reading order:
 *
 *   same_type.ts                   whether two types are the same: what keeps a schema saying what its type declares
 *   messenger/messages.ts          the five messages, their types generic in the app's, and reading what the frame sends with a schema
 *   room_connection.ts             the connection it is handed, and what it reads of a session (LiveSession)
 *   room_socket/live_session_message.ts   the one message a room sends over its socket, and reading it with a schema
 *   room_socket/socket_room_connection.ts   the connection over a WebSocket that is only read, a fiber that opens it again when it closes
 *   views_in_order.ts              a session's views laid out in order, each with its scene: what the playback counts
 *   room_app.ts                    the app's words the page chose, and the room's actors
 *   messenger/config_message.ts    config: who takes part, and the app strings the page chose
 *   messenger/show_message.ts      show: a view, the view before it when its view change is played, and what holds now with the latest
 *   playback/playback.ts           which view is sent and when: following, playing or paused, the interval between views, and the timer
 *   controller_state.ts            the live session, the playback and the view to send, as one state and its inputs
 *   settings/settings.ts           sound and the interval between views, kept in the page's local storage
 *   playback/keys.ts               the keys of the page, by what has the focus
 *   messenger/frame_messenger.ts   sending to the frame, and taking what it sends from it alone
 *   session_frame.tsx              the frame that holds the app's frontend, sandboxed, saying where the playback is
 *   use_session_controller.ts      the hook that holds a room and gives a page what it draws
 */
export { type ControllerInput, type ControllerState, controllerStateAfter, makeControllerState } from './controller_state.ts';
export { SESSION_FRAME_CLASS, SessionFrame, type SessionFrameProps } from './session_frame.tsx';
export { configMessageOf, toDistinctNames } from './messenger/config_message.ts';
export { messageFromFrameOf, tellFrame, useFrameMessages } from './messenger/frame_messenger.ts';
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
	FIRST_WAIT_BEFORE_REOPENING_MILLISECONDS,
	LONGEST_WAIT_BEFORE_REOPENING_MILLISECONDS,
	liveSessionWithMessage,
	type SocketRoomConnectionOptions,
	socketRoomConnectionOf,
	waitBeforeReopeningOf,
} from './room_socket/socket_room_connection.ts';
export type { IsSameType } from './same_type.ts';
export { type ControlHandlers, FRAME_READY_WAIT_MILLISECONDS, type SessionControllerProps, type SessionControllerValues, useSessionController } from './use_session_controller.ts';
export { viewsInOrderOf, type ShownView } from './views_in_order.ts';
export type { LocaleDirectory, RoomActor, RoomWords } from './room_app.ts';
export { DEFAULT_SETTINGS, readSettings, SETTINGS_STORAGE_KEY, type Settings, type SettingsStorage, settingsOfText, toSettingsText, writeSettings } from './settings/settings.ts';
