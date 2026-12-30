/**
 * The pace at which a person's actions are passed on to an async room: at
 * most one in `MILLISECONDS_BETWEEN_ACTIONS`, and always the latest. Every
 * time here is in milliseconds on the page's clock.
 */
import type { TomatonAction } from './messenger/messages.ts';

/** The least time between two actions passed on: a tick's length, since a tick takes one action of an actor, and more would only cost. */
export const MILLISECONDS_BETWEEN_ACTIONS = 30;

export type ActionPace = {
	/** When an action was last passed on; undefined before the first. */
	readonly passedOnAt: number | undefined;
	/** The action held until the time has passed, if there is one. */
	readonly heldAction: TomatonAction | undefined;
};

/** The pace before any action. */
export const INITIAL_ACTION_PACE: ActionPace = { passedOnAt: undefined, heldAction: undefined };

/** The pace after something changed it, and the action to pass on now, when there is one. */
export type ActionPaceAfterChange = { readonly actionPace: ActionPace; readonly actionToPassOn: TomatonAction | undefined };

/** The first time an action may be passed on. */
const mayPassOnAtOf = ({ passedOnAt }: ActionPace): number => (passedOnAt === undefined ? Number.NEGATIVE_INFINITY : passedOnAt + MILLISECONDS_BETWEEN_ACTIONS);

/** When the action held is due to be passed on; undefined when none is held. */
export const heldActionDueAtOf = (actionPace: ActionPace): number | undefined => (actionPace.heldAction === undefined ? undefined : mayPassOnAtOf(actionPace));

/** What `action`, sent by the frame at `now`, does: it is passed on at once, or held in place of any held before it. */
export const paceAfterAction = ({ actionPace, action, now }: { readonly actionPace: ActionPace; readonly action: TomatonAction; readonly now: number }): ActionPaceAfterChange =>
	now >= mayPassOnAtOf(actionPace)
		? { actionPace: { passedOnAt: now, heldAction: undefined }, actionToPassOn: action }
		: { actionPace: { ...actionPace, heldAction: action }, actionToPassOn: undefined };

/** What `now` arriving does: the action held is passed on, if it is due. */
export const paceAfterTime = ({ actionPace, now }: { readonly actionPace: ActionPace; readonly now: number }): ActionPaceAfterChange =>
	actionPace.heldAction === undefined ? { actionPace, actionToPassOn: undefined } : paceAfterAction({ actionPace, action: actionPace.heldAction, now });
