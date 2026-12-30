/** Whether a session is over, a sync app's or an async one's. */
import { describe, expect, it } from 'vitest';
import { isSessionOver } from '../room_connection.ts';
import { asyncSessionOf } from './async_sessions.ts';
import { liveSessionOf } from './live_sessions.ts';

describe('isSessionOver', () => {
	it('is so once there is a result or it failed', () => {
		expect([liveSessionOf({ viewCount: 2, result: [1, 0] }), liveSessionOf({ viewCount: 2, failed: { scene: 1 } }), asyncSessionOf({ result: [1, 0] }), asyncSessionOf({ failed: { elapsedMilliseconds: 90 } })].map(isSessionOver)).toEqual([true, true, true, true]);
	});

	it('is not so while the session goes on', () => {
		expect([liveSessionOf({ viewCount: 2 }), asyncSessionOf()].map(isSessionOver)).toEqual([false, false]);
	});
});
