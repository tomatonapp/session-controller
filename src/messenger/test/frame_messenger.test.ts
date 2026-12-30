/** Sending to the frame, and taking what it sends from it alone. */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { drawHook } from '../../test/made_up_page.ts';
import { asyncMessageFromFrameOf, messageFromFrameOf, tellFrame, useAsyncFrameMessages, useFrameMessages } from '../frame_messenger.ts';

afterEach(() => {
	vi.unstubAllGlobals();
});

describe('messageFromFrameOf', () => {
	const frameWindow = { name: 'the frame' };

	it("takes a message from the frame's window, read for its shape", () => {
		expect(messageFromFrameOf({ source: frameWindow, data: { type: 'ready', version: 1 }, frameWindow })).toEqual({ type: 'ready', version: 1 });
	});

	it('leaves alone a message from any other window, and one of no shape the site takes', () => {
		expect(messageFromFrameOf({ source: { name: 'another' }, data: { type: 'ready', version: 1 }, frameWindow })).toBeUndefined();
		expect(messageFromFrameOf({ source: frameWindow, data: { type: 'shown' }, frameWindow })).toBeUndefined();
	});

	it('leaves everything alone while the frame has no window', () => {
		expect(messageFromFrameOf({ source: null, data: { type: 'ready', version: 1 }, frameWindow: null })).toBeUndefined();
		expect(messageFromFrameOf({ source: undefined, data: { type: 'ready', version: 1 }, frameWindow: undefined })).toBeUndefined();
	});
});

describe('asyncMessageFromFrameOf', () => {
	const frameWindow = { name: 'the frame' };

	it("takes a message of an async app from the frame's window alone, and no shown", () => {
		const action = { type: 'action', action: { step: 1 } };
		expect(asyncMessageFromFrameOf({ source: frameWindow, data: action, frameWindow })).toEqual(action);
		expect(asyncMessageFromFrameOf({ source: { name: 'another' }, data: action, frameWindow })).toBeUndefined();
		expect(asyncMessageFromFrameOf({ source: frameWindow, data: { type: 'shown', showNumber: 1 }, frameWindow })).toBeUndefined();
	});
});

describe('the hooks that take what the frame sends', () => {
	const frameWindow = {};
	const frameRef = { current: { contentWindow: frameWindow } as unknown as HTMLIFrameElement };
	const SENT = [
		{ type: 'ready', version: 1 },
		{ type: 'shown', showNumber: 1 },
		{ type: 'action', action: { step: 1 } },
	];

	it.each([
		['useFrameMessages', useFrameMessages, SENT],
		['useAsyncFrameMessages', useAsyncFrameMessages, [SENT[0], SENT[2]]],
	])('%s calls with each message of the frame, until the page is gone', async (_, useMessages, taken) => {
		const received: Array<unknown> = [];
		const { bringMessage, remove } = await drawHook(() => useMessages({ frameRef, react: (message: unknown) => received.push(message) }));
		await bringMessage({ source: {}, data: SENT[0] });
		for (const data of SENT) {
			await bringMessage({ source: frameWindow, data });
		}
		await remove();
		await bringMessage({ source: frameWindow, data: SENT[0] });
		expect(received).toEqual(taken);
	});
});

describe('tellFrame', () => {
	it("posts the message to the frame's window, to any origin, since the frame has none", () => {
		const posted: Array<{ readonly message: unknown; readonly origin: string }> = [];
		const frame = { contentWindow: { postMessage: (message: unknown, origin: string) => posted.push({ message, origin }) } } as unknown as HTMLIFrameElement;
		tellFrame({ frame, message: { type: 'config', actors: [], strings: {}, locale: 'en-US' } });
		expect(posted).toEqual([{ message: { type: 'config', actors: [], strings: {}, locale: 'en-US' }, origin: '*' }]);
	});

	it('does nothing while there is no frame', () => {
		expect(() => tellFrame({ frame: null, message: { type: 'config', actors: [], strings: {}, locale: 'en-US' } })).not.toThrow();
	});
});
