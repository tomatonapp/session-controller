/** What an async room and the person do to the state. */
import { describe, expect, it } from 'vitest';
import { heldActionDueAtOf } from '../action_pace.ts';
import { type AsyncControllerInput, type AsyncControllerState, asyncControllerStateAfter, INITIAL_ASYNC_CONTROLLER_STATE } from '../async_controller_state.ts';
import { type AsyncSession, asyncSessionMessageOf, asyncViewMessageOf } from '../room_socket/async_room_messages.ts';
import { asyncSessionOf, waitingAsyncSessionOf } from './async_sessions.ts';

const sessionReceived = ({ asyncSession, now = 0 }: { readonly asyncSession: AsyncSession; readonly now?: number }): AsyncControllerInput => ({ kind: 'messageReceived', message: asyncSessionMessageOf(asyncSession), now });

const viewReceived = ({ elapsedMilliseconds, view }: { readonly elapsedMilliseconds: number; readonly view: unknown }): AsyncControllerInput => ({
	kind: 'messageReceived',
	message: asyncViewMessageOf({ elapsedMilliseconds, view }),
	now: 0,
});

const actionReceived = ({ step, now }: { readonly step: number; readonly now: number }): AsyncControllerInput => ({ kind: 'actionReceived', action: { step }, now });

/** The state after each of `inputs`, and the actions passed on on the way. */
const run = (inputs: ReadonlyArray<AsyncControllerInput>) => {
	let state: AsyncControllerState = INITIAL_ASYNC_CONTROLLER_STATE;
	const actions: Array<unknown> = [];
	for (const input of inputs) {
		const after = asyncControllerStateAfter({ state, input });
		if (after.passedOn !== state.passedOn) {
			actions.push(after.passedOn?.action);
		}
		state = after;
	}
	return { state, actions };
};

describe('asyncControllerStateAfter, for what the room sends', () => {
	it('takes the view and the countdown of the first session it is told of', () => {
		const { state } = run([sessionReceived({ asyncSession: waitingAsyncSessionOf(), now: 700 })]);
		expect([state.asyncSession?.view, state.showNumber, state.countdown]).toEqual(['the view at the start', 1, { startsAt: 5700, seconds: 5 }]);
	});

	it('puts the view of a tick, and its time, in place of the one before', () => {
		const { state } = run([sessionReceived({ asyncSession: asyncSessionOf() }), viewReceived({ elapsedMilliseconds: 120, view: 'next' })]);
		expect(state.asyncSession).toMatchObject({ actorIndex: 1, sessionMilliseconds: 60_000, elapsedMilliseconds: 120, view: 'next' });
		expect(state.showNumber).toBe(2);
	});

	it('ends the countdown with the first view of a tick, wherever the page\'s clock stands', () => {
		const { state, actions } = run([sessionReceived({ asyncSession: waitingAsyncSessionOf() }), viewReceived({ elapsedMilliseconds: 30, view: 'next' }), actionReceived({ step: 1, now: 10 })]);
		expect([state.countdown, actions]).toEqual([undefined, [{ step: 1 }]]);
	});

	it('leaves alone a view that comes before any session', () => {
		expect(run([viewReceived({ elapsedMilliseconds: 30, view: 'next' })]).state).toBe(INITIAL_ASYNC_CONTROLLER_STATE);
	});

	it('replaces everything of the session with the one told after a reconnection', () => {
		const again = asyncSessionOf({ elapsedMilliseconds: 9000, view: 'later' });
		const { state } = run([sessionReceived({ asyncSession: waitingAsyncSessionOf() }), sessionReceived({ asyncSession: again, now: 9000 })]);
		expect(state.asyncSession).toMatchObject(again);
		expect([state.countdown, state.showNumber]).toEqual([undefined, 2]);
	});

	it('sets the countdown again with a session told again while it waits', () => {
		const { state } = run([sessionReceived({ asyncSession: waitingAsyncSessionOf() }), sessionReceived({ asyncSession: waitingAsyncSessionOf({ millisecondsUntilStart: 3000 }), now: 2100 })]);
		expect(state.countdown).toEqual({ startsAt: 5100, seconds: 3 });
	});

	it('holds the last view with the result once the session is over', () => {
		const over = asyncSessionOf({ elapsedMilliseconds: 60_000, view: 'last', result: [3, 5] });
		const { state } = run([sessionReceived({ asyncSession: asyncSessionOf() }), sessionReceived({ asyncSession: over })]);
		expect([state.asyncSession?.view, state.asyncSession?.result]).toEqual(['last', [3, 5]]);
	});

	it('counts down to nothing for a session that failed before its first tick', () => {
		expect(run([sessionReceived({ asyncSession: waitingAsyncSessionOf({ failed: { elapsedMilliseconds: 0 } }) })]).state.countdown).toBeUndefined();
	});
});

describe('asyncControllerStateAfter, for the countdown', () => {
	it('shows the seconds left when the number is due to change, and none once none are left', () => {
		const inputs = [sessionReceived({ asyncSession: waitingAsyncSessionOf() })];
		expect(run([...inputs, { kind: 'countdownDue', now: 1000 }]).state.countdown?.seconds).toBe(4);
		expect(run([...inputs, { kind: 'countdownDue', now: 5000 }]).state.countdown).toBeUndefined();
	});

	it('changes nothing when there is no countdown', () => {
		const { state } = run([sessionReceived({ asyncSession: asyncSessionOf() })]);
		expect(asyncControllerStateAfter({ state, input: { kind: 'countdownDue', now: 5000 } })).toBe(state);
	});
});

describe('asyncControllerStateAfter, for the person\'s actions', () => {
	it.each([
		['before a session is known', []],
		['before the first tick', [sessionReceived({ asyncSession: waitingAsyncSessionOf() })]],
		['when the page has counted down and the room has not said that the ticks have begun', [sessionReceived({ asyncSession: waitingAsyncSessionOf() }), { kind: 'countdownDue', now: 5000 } as const]],
		['once there is a result', [sessionReceived({ asyncSession: asyncSessionOf({ result: [1, 2] }) })]],
		['once the session failed', [sessionReceived({ asyncSession: asyncSessionOf({ failed: { elapsedMilliseconds: 90 } }) })]],
		['for the audience', [sessionReceived({ asyncSession: asyncSessionOf({ actorIndex: -1 }) })]],
		['where the revealed view is played back', [sessionReceived({ asyncSession: asyncSessionOf({ actorIndex: -2 }) })]],
	])('drops one %s', (_, inputs) => {
		const { state, actions } = run([...inputs, actionReceived({ step: 1, now: 6000 })]);
		expect([actions, heldActionDueAtOf(state.actionPace)]).toEqual([[], undefined]);
	});

	it('passes one alone on at once', () => {
		expect(run([sessionReceived({ asyncSession: asyncSessionOf() }), actionReceived({ step: 1, now: 100 })]).actions).toEqual([{ step: 1 }]);
	});

	it('passes on, of two that come too soon after another, the later alone, once', () => {
		const { actions } = run([
			sessionReceived({ asyncSession: asyncSessionOf() }),
			actionReceived({ step: 1, now: 100 }),
			actionReceived({ step: 2, now: 105 }),
			actionReceived({ step: 3, now: 110 }),
			{ kind: 'heldActionDue', now: 130 },
			{ kind: 'heldActionDue', now: 160 },
		]);
		expect(actions).toEqual([{ step: 1 }, { step: 3 }]);
	});

	it('passes on two equal actions as two', () => {
		expect(run([sessionReceived({ asyncSession: asyncSessionOf() }), actionReceived({ step: 1, now: 100 }), actionReceived({ step: 1, now: 200 })]).actions).toHaveLength(2);
	});

	it('goes on holding an action while views come, and drops it when the session is over', () => {
		const held = [sessionReceived({ asyncSession: asyncSessionOf() }), actionReceived({ step: 1, now: 100 }), actionReceived({ step: 2, now: 105 }), viewReceived({ elapsedMilliseconds: 120, view: 'next' })];
		expect(run([...held, { kind: 'heldActionDue', now: 130 }]).actions).toEqual([{ step: 1 }, { step: 2 }]);
		expect(run([...held, sessionReceived({ asyncSession: asyncSessionOf({ result: [1, 2] }) }), { kind: 'heldActionDue', now: 130 }]).actions).toEqual([{ step: 1 }]);
	});
});
