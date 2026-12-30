/**
 * The `show` message: one view of the session, for the actor the connection
 * is for, and with it what the frame needs to draw it and nothing it may
 * keep.
 */
import { AUDIENCE, isSessionOver, type LiveSession, REVEALED } from '../room_connection.ts';
import { viewsInOrderOf } from '../views_in_order.ts';
import { SHOW_MESSAGE_TYPE, type ShowMessage } from './messages.ts';

/** Which view of the session to send, counted from 0 in the order of `viewsInOrderOf`, and whether the view change to it is played (it goes with the view before it) or it is drawn at once. */
export type ViewToSend = {
	readonly index: number;
	readonly isAnimated: boolean;
};

/** Whose view the frame is told it is: the revealed views are shown to nobody who takes part, as the audience's are, and the frame needs to know no more. */
export const actorIndexForFrameOf = ({ actorIndex }: { readonly actorIndex: number }): number => (actorIndex === REVEALED ? AUDIENCE : actorIndex);

/** What holds now, for the latest view of `liveSession`; nothing for an earlier one, which the frame offers no UX for, and nobody is active once the session is over, nor where the revealed views are shown. */
const nowOf = ({ liveSession, isLatest }: { readonly liveSession: LiveSession; readonly isLatest: boolean }): Pick<ShowMessage, 'isActive' | 'info' | 'submittedAction' | 'awaitedActors' | 'result'> => {
	if (!isLatest) {
		return { isActive: false, awaitedActors: [] };
	}
	const { info, submittedAction, awaitedActors, result } = liveSession;
	return {
		isActive: !isSessionOver(liveSession) && liveSession.actorIndex !== REVEALED && liveSession.isActive,
		...(info === undefined ? {} : { info }),
		...(submittedAction === undefined ? {} : { submittedAction }),
		awaitedActors,
		...(result === undefined ? {} : { result }),
	};
};

/** The `show` numbered `showNumber` of the view `viewToSend` names of `liveSession`, with sound on or off; undefined for a view the session does not have. */
export const showMessageOf = ({
	liveSession,
	viewToSend,
	isSoundOn,
	showNumber,
}: {
	readonly liveSession: LiveSession;
	readonly viewToSend: ViewToSend;
	readonly isSoundOn: boolean;
	readonly showNumber: number;
}): ShowMessage | undefined => {
	const views = viewsInOrderOf(liveSession);
	const viewSent = views[viewToSend.index];
	if (viewSent === undefined) {
		return undefined;
	}
	const previous = viewToSend.isAnimated ? views[viewToSend.index - 1] : undefined;
	return {
		type: SHOW_MESSAGE_TYPE,
		showNumber,
		view: viewSent.view,
		...(previous === undefined ? {} : { previousView: previous.view }),
		isSoundOn,
		actorIndex: actorIndexForFrameOf(liveSession),
		...nowOf({ liveSession, isLatest: viewToSend.index === views.length - 1 }),
	};
};

/** Whether what the frame is told of the latest view differs between two live sessions of the same views: whether the person is active, their info, what they sent, whom the session waits for, or whether it is over. When it does, the latest view is sent again, alone, so that the frame draws what holds now. */
export const isNowChanged = ({ shown, received }: { readonly shown: LiveSession; readonly received: LiveSession }): boolean =>
	JSON.stringify(nowOf({ liveSession: shown, isLatest: true })) !== JSON.stringify(nowOf({ liveSession: received, isLatest: true }));
