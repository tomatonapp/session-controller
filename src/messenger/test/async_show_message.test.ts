/** The show message of an async app. */
import { describe, expect, it } from 'vitest';
import { asyncSessionOf } from '../../test/async_sessions.ts';
import { asyncShowMessageOf } from '../async_show_message.ts';

describe('asyncShowMessageOf', () => {
	it('gives the view as it is now, with whose it is and the session\'s time, and nothing else', () => {
		expect(asyncShowMessageOf({ asyncSession: asyncSessionOf(), isSoundOn: true, showNumber: 7 })).toEqual({
			type: 'show',
			showNumber: 7,
			view: 'the view at 90 ms',
			isSoundOn: true,
			actorIndex: 1,
			elapsedMilliseconds: 90,
			sessionMilliseconds: 60_000,
		});
	});

	it('tells the frame that the revealed view is shown to nobody who takes part, as the audience', () => {
		expect([0, -1, -2].map((actorIndex) => asyncShowMessageOf({ asyncSession: asyncSessionOf({ actorIndex }), isSoundOn: true, showNumber: 7 }).actorIndex)).toEqual([0, -1, -1]);
	});

	it('gives the result once the session is over, and none for one that failed', () => {
		expect(asyncShowMessageOf({ asyncSession: asyncSessionOf({ result: [3, 5] }), isSoundOn: false, showNumber: 8 }).result).toEqual([3, 5]);
		expect(asyncShowMessageOf({ asyncSession: asyncSessionOf({ failed: { elapsedMilliseconds: 90 } }), isSoundOn: false, showNumber: 8 })).not.toHaveProperty('result');
	});
});
