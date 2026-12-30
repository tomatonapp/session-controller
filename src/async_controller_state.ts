/**
 * What the session controller holds of an async room while it is on a page:
 * the session as it now stands, with the latest view alone, the countdown and
 * the pace of the person's actions. It is plain data with one pure function
 * from each input to the next state, so that what the room and the person do
 * to it is worked out without a page.
 */
import { type ActionPace, type ActionPaceAfterChange, INITIAL_ACTION_PACE, paceAfterAction, paceAfterTime } from './action_pace.ts';
import { type Countdown, countdownAt, makeCountdown } from './countdown.ts';
import type { TomatonAction } from './messenger/messages.ts';
import { isSessionOver } from './room_connection.ts';
import { ASYNC_SESSION_MESSAGE_TYPE, type AsyncRoomMessage, type AsyncSession, type AsyncView } from './room_socket/async_room_messages.ts';

export type AsyncControllerState = {
	/** The session as the room last told it, with the latest view and its time; undefined until the room tells of one. */
	readonly asyncSession: AsyncSession | undefined;
	/** The number of the latest view, the `showNumber` it is sent to the frame with: how many views the room has sent. */
	readonly showNumber: number;
	/** The countdown to the first tick, while there is one. */
	readonly countdown: Countdown | undefined;
	readonly actionPace: ActionPace;
	/** The last action to pass on to the room; the page sends one each time this is another object. */
	readonly passedOn: { readonly action: TomatonAction } | undefined;
};

/** What changes the state, at `now`, in milliseconds on the page's clock. */
export type AsyncControllerInput =
	| { readonly kind: 'messageReceived'; readonly message: AsyncRoomMessage; readonly now: number }
	/** The frame sent `action`. */
	| { readonly kind: 'actionReceived'; readonly action: TomatonAction; readonly now: number }
	/** The number of the countdown is to change. */
	| { readonly kind: 'countdownDue'; readonly now: number }
	/** The action held may be passed on. */
	| { readonly kind: 'heldActionDue'; readonly now: number };

/** The state before the room tells of its session. */
export const INITIAL_ASYNC_CONTROLLER_STATE: AsyncControllerState = { asyncSession: undefined, showNumber: 0, countdown: undefined, actionPace: INITIAL_ACTION_PACE, passedOn: undefined };

/** Whether the ticks of `asyncSession` go on: the first has begun, and the session is not over. */
const isGoingOn = (asyncSession: AsyncSession): boolean => asyncSession.millisecondsUntilStart === 0 && !isSessionOver(asyncSession);

/** Whether an action of the person is passed on now: while the ticks go on, and only for an actor, never for the audience or where the revealed view is shown. */
const isActionTaken = (asyncSession: AsyncSession | undefined): boolean => asyncSession !== undefined && isGoingOn(asyncSession) && asyncSession.actorIndex >= 0;

/** The countdown of a session told of at `now`; undefined once its ticks have begun, and when it is over. */
const countdownOf = ({ asyncSession, now }: { readonly asyncSession: AsyncSession; readonly now: number }): Countdown | undefined =>
	isSessionOver(asyncSession) ? undefined : makeCountdown({ millisecondsUntilStart: asyncSession.millisecondsUntilStart, now });

/** What the room telling how the session stands does: everything of the session is replaced, and an action held is dropped when none is taken any more. */
const afterSessionReceived = ({ state, asyncSession, now }: { readonly state: AsyncControllerState; readonly asyncSession: AsyncSession; readonly now: number }): AsyncControllerState => ({
	...state,
	asyncSession,
	showNumber: state.showNumber + 1,
	countdown: countdownOf({ asyncSession, now }),
	actionPace: isActionTaken(asyncSession) ? state.actionPace : INITIAL_ACTION_PACE,
});

/** What the view of a tick does: it takes the place of the one before, and the ticks have begun; nothing before the room has told of a session. */
const afterViewReceived = ({ state, asyncView: { view, elapsedMilliseconds } }: { readonly state: AsyncControllerState; readonly asyncView: AsyncView }): AsyncControllerState =>
	state.asyncSession === undefined
		? state
		: { ...state, asyncSession: { ...state.asyncSession, view, elapsedMilliseconds, millisecondsUntilStart: 0 }, showNumber: state.showNumber + 1, countdown: undefined };

/** The state with the pace of `afterChange`, and its action to pass on, when it has one. */
const withActionPaceAfterChange = ({ state, afterChange: { actionPace, actionToPassOn } }: { readonly state: AsyncControllerState; readonly afterChange: ActionPaceAfterChange }): AsyncControllerState => ({
	...state,
	actionPace,
	passedOn: actionToPassOn === undefined ? state.passedOn : { action: actionToPassOn },
});

export const asyncControllerStateAfter = ({ state, input }: { readonly state: AsyncControllerState; readonly input: AsyncControllerInput }): AsyncControllerState => {
	switch (input.kind) {
		case 'messageReceived':
			return input.message.type === ASYNC_SESSION_MESSAGE_TYPE
				? afterSessionReceived({ state, asyncSession: input.message, now: input.now })
				: afterViewReceived({ state, asyncView: input.message });
		case 'actionReceived':
			return isActionTaken(state.asyncSession) ? withActionPaceAfterChange({ state, afterChange: paceAfterAction({ actionPace: state.actionPace, action: input.action, now: input.now }) }) : state;
		case 'countdownDue':
			return state.countdown === undefined ? state : { ...state, countdown: countdownAt({ startsAt: state.countdown.startsAt, now: input.now }) };
		case 'heldActionDue':
			return withActionPaceAfterChange({ state, afterChange: paceAfterTime({ actionPace: state.actionPace, now: input.now }) });
	}
};
