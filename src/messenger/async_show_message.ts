/** The `show` message of an async app: the view as it is now, with the session's time, and the result once it is over. */
import type { AsyncSession } from '../room_socket/async_room_messages.ts';
import type { AsyncShowMessage } from './async_messages.ts';
import { SHOW_MESSAGE_TYPE } from './messages.ts';
import { actorIndexForFrameOf } from './show_message.ts';

/** The `show` numbered `showNumber` of how `asyncSession` stands, with sound on or off. */
export const asyncShowMessageOf = ({
	asyncSession: { view, actorIndex, elapsedMilliseconds, sessionMilliseconds, result },
	isSoundOn,
	showNumber,
}: {
	readonly asyncSession: AsyncSession;
	readonly isSoundOn: boolean;
	readonly showNumber: number;
}): AsyncShowMessage => ({
	type: SHOW_MESSAGE_TYPE,
	showNumber,
	view,
	isSoundOn,
	actorIndex: actorIndexForFrameOf({ actorIndex }),
	elapsedMilliseconds,
	sessionMilliseconds,
	...(result === undefined ? {} : { result }),
});
