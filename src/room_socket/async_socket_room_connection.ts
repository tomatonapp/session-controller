/**
 * The connection to an async room over a WebSocket: the `AsyncRoomConnection`
 * the page that holds the session controller makes, for one actor of the room
 * or for the audience. The socket carries both ways: the room's messages, and
 * the person's actions, which nothing answers.
 */
import type { AsyncRoomConnection } from '../async_room_connection.ts';
import { isSessionOver } from '../room_connection.ts';
import { ASYNC_SESSION_MESSAGE_TYPE, asyncActionMessageOf, type AsyncRoomMessage, type AsyncSession, readAsyncRoomMessage } from './async_room_messages.ts';
import { followRoom, type OpenWebSocket, type SendText } from './room_following.ts';

/** The session last told of after the socket brought `text`: that of an `asyncSession`, or `held` as it was. The message is handed over; a text that is not one of the room's messages is passed over. */
const sessionAfterText = ({ held, text, handOver }: { readonly held: AsyncSession | undefined; readonly text: string; readonly handOver: (message: AsyncRoomMessage) => void }): AsyncSession | undefined => {
	const message = readAsyncRoomMessage(text);
	if (message === undefined) {
		return held;
	}
	handOver(message);
	return message.type === ASYNC_SESSION_MESSAGE_TYPE ? message : held;
};

export type AsyncSocketRoomConnectionOptions = {
	/** The address of the room's socket for the actor, or for the audience, which the page works out. */
	readonly address: string;
	/** Told whether the socket is open, each time that changes. */
	readonly onSocketOpen?: (isOpen: boolean) => void;
	/** Opens a WebSocket: a test gives a made-up one; the page gives none, and the browser's own is used. */
	readonly openWebSocket?: OpenWebSocket;
};

/** The connection to an async room for one actor, over a WebSocket it is subscribed to once at a time. An action sent while the socket is not open is dropped: by the time it is open again, it was chosen from a view long past. */
export const asyncSocketRoomConnectionOf = ({ address, onSocketOpen, openWebSocket }: AsyncSocketRoomConnectionOptions): AsyncRoomConnection => {
	let sendText: SendText | undefined;
	return {
		subscribe: (react) =>
			followRoom<AsyncSession>({
				address,
				heldAfterText: ({ held, text }) => sessionAfterText({ held, text, handOver: react }),
				isOver: isSessionOver,
				onSocketOpen,
				onSendingChange: (changed) => {
					sendText = changed;
				},
				openWebSocket,
			}),
		sendAction: (action) => sendText?.(JSON.stringify(asyncActionMessageOf(action))),
	};
};
