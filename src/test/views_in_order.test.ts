/** A session's views laid out in order, each with its scene. */
import { describe, expect, it } from 'vitest';
import { viewsInOrderOf } from '../views_in_order.ts';
import { shownViewsOf } from './live_sessions.ts';

describe('viewsInOrderOf', () => {
	it('lays out the views of the start and of each action one after another, each with the scene of what showed it', () => {
		expect(viewsInOrderOf({ views: shownViewsOf([['a'], ['b', 'c'], ['d']]) })).toEqual([
			{ scene: 0, view: 'a' },
			{ scene: 1, view: 'b' },
			{ scene: 1, view: 'c' },
			{ scene: 2, view: 'd' },
		]);
	});

	it('gives nothing for an action that showed no view', () => {
		expect(viewsInOrderOf({ views: shownViewsOf([['a'], [], ['b']]) })).toEqual([
			{ scene: 0, view: 'a' },
			{ scene: 2, view: 'b' },
		]);
	});
});
