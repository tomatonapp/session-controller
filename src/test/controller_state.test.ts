/** What the room and the person do to the state, and which views are sent to the frame. */
import { describe, expect, it } from 'vitest';
import { type ControllerInput, type ControllerState, controllerStateAfter, makeControllerState } from '../controller_state.ts';
import { liveSessionOf, shownViewsOf } from './live_sessions.ts';

/** The state after each of `inputs`, and the views sent on the way. */
const run = ({ from = makeControllerState(1), inputs }: { readonly from?: ControllerState; readonly inputs: ReadonlyArray<ControllerInput> }) => {
	let state = from;
	const sent: Array<ControllerState['sending']['viewToSend']> = [];
	for (const input of inputs) {
		const after = controllerStateAfter({ state, input });
		if (after.sending.count !== state.sending.count) {
			sent.push(after.sending.viewToSend);
		}
		state = after;
	}
	return { state, sent };
};

describe('controllerStateAfter', () => {
	it('keeps the live session, and sends its latest view alone the first time', () => {
		const liveSession = liveSessionOf({ viewCount: 3 });
		const { state, sent } = run({ inputs: [{ kind: 'liveSessionReceived', liveSession, now: 0 }] });
		expect(state.liveSession).toBe(liveSession);
		expect(sent).toEqual([{ index: 2, isAnimated: false }]);
	});

	it('sends the latest view again, alone, when only what holds now changed', () => {
		const before = liveSessionOf({ viewCount: 3, isActive: true, awaitedActors: [0, 1] });
		const after = { ...before, submittedAction: { relic: 1 }, awaitedActors: [1] };
		const { sent } = run({
			inputs: [
				{ kind: 'liveSessionReceived', liveSession: before, now: 0 },
				{ kind: 'liveSessionReceived', liveSession: after, now: 10 },
			],
		});
		expect(sent).toEqual([
			{ index: 2, isAnimated: false },
			{ index: 2, isAnimated: false },
		]);
	});

	it('sends nothing again when nothing the frame is told changed', () => {
		const liveSession = liveSessionOf({ viewCount: 3 });
		const { sent } = run({
			inputs: [
				{ kind: 'liveSessionReceived', liveSession, now: 0 },
				{ kind: 'liveSessionReceived', liveSession: { ...liveSession, scene: 4 }, now: 10 },
			],
		});
		expect(sent).toHaveLength(1);
	});

	it('does not send the latest again while the person looks at an earlier view', () => {
		const before = liveSessionOf({ viewCount: 3, awaitedActors: [0] });
		const { sent } = run({
			inputs: [
				{ kind: 'liveSessionReceived', liveSession: before, now: 0 },
				{ kind: 'playbackChanged', change: { kind: 'command', command: 'first' }, now: 5 },
				{ kind: 'liveSessionReceived', liveSession: { ...before, awaitedActors: [] }, now: 10 },
			],
		});
		expect(sent).toEqual([
			{ index: 2, isAnimated: false },
			{ index: 0, isAnimated: false },
		]);
	});

	it('numbers each view sent with the count of those sent, and passes the shown of the last one to the playback', () => {
		const { state } = run({
			inputs: [
				{ kind: 'liveSessionReceived', liveSession: liveSessionOf({ viewCount: 3 }), now: 0 },
				{ kind: 'liveSessionReceived', liveSession: liveSessionOf({ viewCount: 5 }), now: 10_000 },
				{ kind: 'playbackChanged', change: { kind: 'due' }, now: 10_000 },
			],
		});
		expect(state.sending).toEqual({ count: 2, viewToSend: { index: 3, isAnimated: true } });
		expect(state.playback.shownAt).toBeUndefined();
		const shown = controllerStateAfter({ state, input: { kind: 'shownReceived', showNumber: 2, now: 10_900 } });
		expect(shown.playback.shownAt).toBe(10_900);
		expect(shown.sending).toBe(state.sending);
	});

	it('leaves alone the shown of a show sent before the last one, whose view change the last one ended, and of one not sent yet', () => {
		const { state } = run({
			inputs: [
				{ kind: 'liveSessionReceived', liveSession: liveSessionOf({ viewCount: 3 }), now: 0 },
				{ kind: 'liveSessionReceived', liveSession: liveSessionOf({ viewCount: 5 }), now: 10_000 },
				{ kind: 'playbackChanged', change: { kind: 'due' }, now: 10_000 },
			],
		});
		expect(controllerStateAfter({ state, input: { kind: 'shownReceived', showNumber: 1, now: 10_900 } })).toBe(state);
		expect(controllerStateAfter({ state, input: { kind: 'shownReceived', showNumber: 3, now: 10_900 } })).toBe(state);
	});

	it("follows the room's new views with their view changes", () => {
		const { state, sent } = run({
			inputs: [
				{ kind: 'liveSessionReceived', liveSession: liveSessionOf({ viewCount: 3, actorIndex: 0 }), now: 0 },
				{ kind: 'liveSessionReceived', liveSession: liveSessionOf({ viewCount: 5, actorIndex: 0 }), now: 10_000 },
				{ kind: 'playbackChanged', change: { kind: 'due' }, now: 20_000 },
				{ kind: 'playbackChanged', change: { kind: 'shown' }, now: 21_000 },
				{ kind: 'playbackChanged', change: { kind: 'due' }, now: 30_000 },
			],
		});
		expect(sent).toEqual([
			{ index: 2, isAnimated: false },
			{ index: 3, isAnimated: true },
			{ index: 4, isAnimated: true },
		]);
		expect(state.playback.mode).toBe('following');
	});

	it("shows another actor's session at its latest view, alone, and plays no view change to it", () => {
		// Actors are shown different numbers of views, so the view shown is not looked for among another actor's.
		const { sent } = run({
			inputs: [
				{ kind: 'liveSessionReceived', liveSession: liveSessionOf({ viewCount: 0, actorIndex: 0, views: shownViewsOf([[0], [1, 2], [3]]) }), now: 0 },
				{ kind: 'liveSessionReceived', liveSession: liveSessionOf({ viewCount: 0, actorIndex: 1, views: shownViewsOf([['a'], ['b', 'c'], ['d', 'e'], ['f']]) }), now: 10_000 },
				{ kind: 'playbackChanged', change: { kind: 'due' }, now: 20_000 },
			],
		});
		expect(sent).toEqual([
			{ index: 3, isAnimated: false },
			{ index: 5, isAnimated: false },
		]);
	});

	it("shows another actor's session as a page that has just opened shows it, also when the person was looking at an earlier view", () => {
		const { state, sent } = run({
			inputs: [
				{ kind: 'liveSessionReceived', liveSession: liveSessionOf({ viewCount: 4, actorIndex: 0 }), now: 0 },
				{ kind: 'playbackChanged', change: { kind: 'command', command: 'first' }, now: 100 },
				{ kind: 'liveSessionReceived', liveSession: liveSessionOf({ viewCount: 7, actorIndex: 1 }), now: 5000 },
			],
		});
		expect(sent.at(-1)).toEqual({ index: 6, isAnimated: false });
		expect(state.playback).toMatchObject({ shownIndex: 6, viewCount: 7, mode: 'following' });
	});

	it('counts the views in order, whatever action showed them', () => {
		const { state, sent } = run({ inputs: [{ kind: 'liveSessionReceived', liveSession: liveSessionOf({ viewCount: 0, views: shownViewsOf([[0], [1, 2, 3], []]) }), now: 0 }] });
		expect([state.playback.viewCount, sent]).toEqual([4, [{ index: 3, isAnimated: false }]]);
	});
});
