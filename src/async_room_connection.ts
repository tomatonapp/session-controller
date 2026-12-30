/** The connection to an async room that the session controller is handed: all it knows of a server. */
import type { TomatonAction } from './messenger/messages.ts';
import type { AsyncRoomMessage } from './room_socket/async_room_messages.ts';

/** The connection to one async room, for one actor (or the audience), made by whoever puts the session controller on a page. Who it is for is fixed when it is made, so an action sent on it names no actor. */
export type AsyncRoomConnection = {
	/** Calls `react` with each message of the room as it arrives, how the session stands first; gives what stops it. */
	readonly subscribe: (react: (message: AsyncRoomMessage) => void) => () => void;
	/** Sends the action the person chose. What it did is seen in the views that follow, and nothing answers it. */
	readonly sendAction: (action: TomatonAction) => void;
};
