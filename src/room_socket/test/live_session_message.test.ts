/** The message a room sends a page over its socket: written by the room, and read by the page for its type and shape. */
import { describe, expect, it } from 'vitest';
import { liveSessionOf } from '../../test/live_sessions.ts';
import { LIVE_SESSION_MESSAGE_TYPE, liveSessionMessageOf, readLiveSessionMessage } from '../live_session_message.ts';

const LIVE_SESSION = liveSessionOf({ viewCount: 2, isActive: true, info: { hand: [1, 2] }, submittedAction: { target: 1 }, awaitedActors: [0, 2] });

/** The text a socket's message holds: `message` as JSON. */
const sent = (message: unknown): string => JSON.stringify(message);

describe('liveSessionMessageOf', () => {
	it('is the live session with its type', () => {
		expect(liveSessionMessageOf(LIVE_SESSION)).toEqual({ type: 'liveSession', ...LIVE_SESSION });
		expect(LIVE_SESSION_MESSAGE_TYPE).toBe('liveSession');
	});
});

describe('readLiveSessionMessage', () => {
	it('reads the message the room writes, as JSON text', () => {
		expect(readLiveSessionMessage(sent(liveSessionMessageOf(LIVE_SESSION)))).toEqual(liveSessionMessageOf(LIVE_SESSION));
	});

	it('reads a message with no views, which an action makes when no scene is performed, and one of the audience', () => {
		const audienceMessage = liveSessionMessageOf(liveSessionOf({ viewCount: 0, actorIndex: -1, scene: 3 }));
		expect(readLiveSessionMessage(sent(audienceMessage))).toEqual(audienceMessage);
	});

	it('reads the result and the scene a session failed in', () => {
		expect(readLiveSessionMessage(sent(liveSessionMessageOf(liveSessionOf({ viewCount: 2, result: [3, 1] }))))?.result).toEqual([3, 1]);
		expect(readLiveSessionMessage(sent(liveSessionMessageOf(liveSessionOf({ viewCount: 2, failed: { scene: 2 } }))))?.failed).toEqual({ scene: 2 });
	});

	it('reads the revealed views of a session that is over, and whether it has them', () => {
		const revealedMessage = liveSessionMessageOf(liveSessionOf({ viewCount: 2, actorIndex: -2, result: [3, 1], hasRevealedViews: true }));
		expect(readLiveSessionMessage(sent(revealedMessage))).toEqual(revealedMessage);
	});

	it('keeps only the fields a live session declares, and passes the views and the info on as they were sent', () => {
		const info = { hand: [1, 2], secret: { nested: true } };
		const read = readLiveSessionMessage(sent({ ...liveSessionMessageOf({ ...LIVE_SESSION, info }), sentAt: 12 }));
		expect(read).toEqual(liveSessionMessageOf({ ...LIVE_SESSION, info }));
	});

	it.each([
		['data that is not text', new Uint8Array([1])],
		['text that is not JSON', '{"type":'],
		['another type', sent({ ...liveSessionMessageOf(LIVE_SESSION), type: 'show' })],
		['no type', sent(LIVE_SESSION)],
		['an actor index below -2', sent({ ...liveSessionMessageOf(LIVE_SESSION), actorIndex: -3 })],
		['views that are not a list', sent({ ...liveSessionMessageOf(LIVE_SESSION), views: { scene: 0, views: [] } })],
		['views that are not entries', sent({ ...liveSessionMessageOf(LIVE_SESSION), views: [{ scene: 0 }] })],
		['an entry whose views are not a list', sent({ ...liveSessionMessageOf(LIVE_SESSION), views: [{ scene: 0, views: 'a' }] })],
		['an entry of a scene below 0', sent({ ...liveSessionMessageOf(LIVE_SESSION), views: [{ scene: -1, views: [] }] })],
		['an entry of a scene that is not a whole number', sent({ ...liveSessionMessageOf(LIVE_SESSION), views: [{ scene: 0.5, views: [] }] })],
		['scene 0, which the session is never at', sent({ ...liveSessionMessageOf(LIVE_SESSION), scene: 0 })],
		['an isActive that is not a yes or no', sent({ ...liveSessionMessageOf(LIVE_SESSION), isActive: 'yes' })],
		['awaited actors that are not indices', sent({ ...liveSessionMessageOf(LIVE_SESSION), awaitedActors: ['Ann'] })],
		['a submitted action that is not an object', sent({ ...liveSessionMessageOf(LIVE_SESSION), submittedAction: 3 })],
		['a result that is not whole numbers', sent({ ...liveSessionMessageOf(LIVE_SESSION), result: [1.5] })],
		['a failed that names no scene', sent({ ...liveSessionMessageOf(LIVE_SESSION), failed: {} })],
		['a hasRevealedViews that is not a yes or no', sent({ ...liveSessionMessageOf(LIVE_SESSION), hasRevealedViews: 'yes' })],
		['a field it declares left out', sent({ type: LIVE_SESSION_MESSAGE_TYPE, actorIndex: 0, views: [], scene: 1, isActive: false })],
	])('passes over %s', (_, data) => {
		expect(readLiveSessionMessage(data)).toBeUndefined();
	});
});
