/** The show message: a view, numbered, the view before it when its view change is played, and what holds now with the latest. */
import { describe, expect, it } from 'vitest';
import { liveSessionOf, shownViewsOf } from '../../test/live_sessions.ts';
import { isNowChanged, showMessageOf } from '../show_message.ts';

const waiting = liveSessionOf({ viewCount: 4, actorIndex: 1, isActive: true, info: { hand: [3] }, submittedAction: { relic: 3 }, awaitedActors: [1, 2] });

describe('showMessageOf', () => {
	it('gives the latest view, with its view change, and what holds now', () => {
		expect(showMessageOf({ liveSession: waiting, viewToSend: { index: 3, isAnimated: true }, isSoundOn: true, showNumber: 7 })).toEqual({
			type: 'show',
			showNumber: 7,
			view: 3,
			previousView: 2,
			isSoundOn: true,
			actorIndex: 1,
			isActive: true,
			info: { hand: [3] },
			submittedAction: { relic: 3 },
			awaitedActors: [1, 2],
		});
	});

	it('counts the views in order, whatever action showed them, and gives the one before as the view before it', () => {
		// The start showed one view, and the action of scene 1 three.
		const severalAnAction = liveSessionOf({ viewCount: 0, views: shownViewsOf([['a'], ['b', 'c', 'd']]) });
		const show = showMessageOf({ liveSession: severalAnAction, viewToSend: { index: 2, isAnimated: true }, isSoundOn: false, showNumber: 7 });
		expect([show?.view, show?.previousView]).toEqual(['c', 'b']);
	});

	it('gives a view alone, with no view before it, when it is not animated', () => {
		expect(showMessageOf({ liveSession: waiting, viewToSend: { index: 3, isAnimated: false }, isSoundOn: false, showNumber: 7 })).not.toHaveProperty('previousView');
	});

	it("gives the session's first view alone even when it is animated, since nothing is before it", () => {
		expect(showMessageOf({ liveSession: waiting, viewToSend: { index: 0, isAnimated: true }, isSoundOn: false, showNumber: 7 })).not.toHaveProperty('previousView');
	});

	it('gives an earlier view with nothing that holds now: nothing to send, no info, nothing sent, nobody awaited', () => {
		expect(showMessageOf({ liveSession: waiting, viewToSend: { index: 2, isAnimated: true }, isSoundOn: false, showNumber: 7 })).toEqual({
			type: 'show',
			showNumber: 7,
			view: 2,
			previousView: 1,
			isSoundOn: false,
			actorIndex: 1,
			isActive: false,
			awaitedActors: [],
		});
	});

	it('gives the info with the latest view to a person who is not active now', () => {
		const show = showMessageOf({ liveSession: { ...waiting, isActive: false }, viewToSend: { index: 3, isAnimated: false }, isSoundOn: false, showNumber: 7 });
		expect([show?.isActive, show?.info]).toEqual([false, { hand: [3] }]);
	});

	it('gives no info when the live session has none, as for the audience', () => {
		const audienceLiveSession = liveSessionOf({ viewCount: 2, actorIndex: -1 });
		expect(showMessageOf({ liveSession: audienceLiveSession, viewToSend: { index: 1, isAnimated: false }, isSoundOn: false, showNumber: 7 })).not.toHaveProperty('info');
	});

	it('tells the frame that the revealed views are shown to nobody who takes part, as the audience, with nothing to send', () => {
		const revealed = liveSessionOf({ viewCount: 2, actorIndex: -2, isActive: true });
		const show = showMessageOf({ liveSession: revealed, viewToSend: { index: 1, isAnimated: false }, isSoundOn: false, showNumber: 7 });
		expect([show?.actorIndex, show?.isActive, show && 'info' in show]).toEqual([-1, false, false]);
	});

	it('gives the result with the latest view of a session that is over, and nothing to send', () => {
		const over = liveSessionOf({ viewCount: 3, isActive: true, result: [4, 7] });
		const show = showMessageOf({ liveSession: over, viewToSend: { index: 2, isAnimated: true }, isSoundOn: false, showNumber: 7 });
		expect(show?.result).toEqual([4, 7]);
		expect(show?.isActive).toBe(false);
		expect(showMessageOf({ liveSession: over, viewToSend: { index: 1, isAnimated: false }, isSoundOn: false, showNumber: 7 })).not.toHaveProperty('result');
	});

	it('gives nothing to send with the latest view of a session that failed, and no result', () => {
		const failed = liveSessionOf({ viewCount: 3, isActive: true, failed: { scene: 2 } });
		const show = showMessageOf({ liveSession: failed, viewToSend: { index: 2, isAnimated: false }, isSoundOn: false, showNumber: 7 });
		expect([show?.isActive, show && 'result' in show]).toEqual([false, false]);
	});

	it('gives nothing for a view the session does not have', () => {
		expect(showMessageOf({ liveSession: waiting, viewToSend: { index: 4, isAnimated: false }, isSoundOn: false, showNumber: 7 })).toBeUndefined();
	});
});

describe('isNowChanged', () => {
	it('says when what holds now differs', () => {
		expect(isNowChanged({ shown: waiting, received: { ...waiting } })).toBe(false);
		expect(isNowChanged({ shown: waiting, received: { ...waiting, awaitedActors: [2] } })).toBe(true);
		expect(isNowChanged({ shown: waiting, received: { ...waiting, submittedAction: { relic: 4 } } })).toBe(true);
		expect(isNowChanged({ shown: waiting, received: { ...waiting, result: [1, 0] } })).toBe(true);
		expect(isNowChanged({ shown: waiting, received: { ...waiting, failed: { scene: 3 } } })).toBe(true);
		expect(isNowChanged({ shown: waiting, received: { ...waiting, isActive: false } })).toBe(true);
		expect(isNowChanged({ shown: waiting, received: { ...waiting, info: { hand: [4] } } })).toBe(true);
	});

	it('does not count the scene, which the frame is not told', () => {
		expect(isNowChanged({ shown: waiting, received: { ...waiting, scene: 99 } })).toBe(false);
	});
});
