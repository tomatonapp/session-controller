/** How often a person's actions are passed on. */
import { describe, expect, it } from 'vitest';
import { type ActionPace, heldActionDueAtOf, INITIAL_ACTION_PACE, MILLISECONDS_BETWEEN_ACTIONS, paceAfterAction, paceAfterTime } from '../action_pace.ts';

const FIRST = { step: 1 };
const SECOND = { step: 2 };
const THIRD = { step: 3 };

/** The pace just after an action was passed on at 100. */
const PASSED_ON: ActionPace = { passedOnAt: 100, heldAction: undefined };
const DUE_AT = 100 + MILLISECONDS_BETWEEN_ACTIONS;

describe('paceAfterAction', () => {
	it('passes one alone on at once', () => {
		expect(paceAfterAction({ actionPace: INITIAL_ACTION_PACE, action: FIRST, now: 100 })).toEqual({ actionPace: PASSED_ON, actionToPassOn: FIRST });
	});

	it('holds one that comes too soon, and then a later one in its place', () => {
		const held = paceAfterAction({ actionPace: PASSED_ON, action: SECOND, now: 105 });
		expect(held).toEqual({ actionPace: { passedOnAt: 100, heldAction: SECOND }, actionToPassOn: undefined });
		expect(paceAfterAction({ actionPace: held.actionPace, action: THIRD, now: 110 })).toEqual({ actionPace: { passedOnAt: 100, heldAction: THIRD }, actionToPassOn: undefined });
	});

	it('passes on one that comes once the time has passed, and drops the one held before it', () => {
		expect(paceAfterAction({ actionPace: { passedOnAt: 100, heldAction: SECOND }, action: THIRD, now: DUE_AT })).toEqual({ actionPace: { passedOnAt: DUE_AT, heldAction: undefined }, actionToPassOn: THIRD });
	});
});

describe('paceAfterTime', () => {
	it('passes the one held on when it is due, once', () => {
		const { actionPace, actionToPassOn } = paceAfterTime({ actionPace: { passedOnAt: 100, heldAction: SECOND }, now: DUE_AT });
		expect(actionToPassOn).toBe(SECOND);
		expect(paceAfterTime({ actionPace, now: DUE_AT + 1000 }).actionToPassOn).toBeUndefined();
	});

	it('goes on holding one that is not due', () => {
		const actionPace: ActionPace = { passedOnAt: 100, heldAction: SECOND };
		expect(paceAfterTime({ actionPace, now: DUE_AT - 1 })).toEqual({ actionPace, actionToPassOn: undefined });
	});
});

describe('heldActionDueAtOf', () => {
	it('is when the time since the last one has passed, and never while none is held', () => {
		expect(heldActionDueAtOf({ passedOnAt: 100, heldAction: SECOND })).toBe(DUE_AT);
		expect(heldActionDueAtOf(PASSED_ON)).toBeUndefined();
	});
});
