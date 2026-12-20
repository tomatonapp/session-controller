/** The five messages: what the site takes of what the frame sends. */
import { describe, expect, it } from 'vitest';
import { ACTION_MESSAGE_TYPE, MESSAGES_VERSION, READY_MESSAGE_TYPE, readMessageToSite, SHOWN_MESSAGE_TYPE } from '../messages.ts';

describe('readMessageToSite', () => {
	it(`takes ready of version ${MESSAGES_VERSION}`, () => {
		expect(readMessageToSite({ type: READY_MESSAGE_TYPE, version: MESSAGES_VERSION })).toEqual({ type: 'ready', version: 1 });
	});

	it('leaves alone ready of a version it does not speak, or of none', () => {
		expect(readMessageToSite({ type: READY_MESSAGE_TYPE, version: 2 })).toBeUndefined();
		expect(readMessageToSite({ type: READY_MESSAGE_TYPE })).toBeUndefined();
	});

	it('takes shown with the number of a show, and nothing else of it', () => {
		expect(readMessageToSite({ type: SHOWN_MESSAGE_TYPE, showNumber: 12, view: { secret: 1 } })).toEqual({ type: 'shown', showNumber: 12 });
	});

	it('leaves alone shown with no number, or one that is not the number of a show', () => {
		for (const showNumber of [undefined, null, '3', 0, -1, 1.5, Number.NaN, Number.MAX_SAFE_INTEGER + 1]) {
			expect(readMessageToSite({ type: SHOWN_MESSAGE_TYPE, showNumber }), String(showNumber)).toBeUndefined();
		}
	});

	it('takes an action that is a plain object, and nothing else of the message', () => {
		expect(readMessageToSite({ type: ACTION_MESSAGE_TYPE, action: { count: 2, pile: 1 }, actorIndex: 1, scene: 9 })).toEqual({ type: 'action', action: { count: 2, pile: 1 } });
	});

	it('leaves alone an action that is not a plain object', () => {
		for (const action of [undefined, null, 'THROW', 3, ['THROW']]) {
			expect(readMessageToSite({ type: ACTION_MESSAGE_TYPE, action }), JSON.stringify(action)).toBeUndefined();
		}
	});

	it('leaves alone anything else: another type, and what is not an object', () => {
		for (const data of [undefined, null, 'ready', [READY_MESSAGE_TYPE], { type: 'show', view: 1 }, { type: 'tomaton-viewer-ready' }]) {
			expect(readMessageToSite(data), JSON.stringify(data)).toBeUndefined();
		}
	});
});
