/** Sending to the frame, and taking what it sends from it alone. */
import { describe, expect, it } from 'vitest';
import { messageFromFrameOf, tellFrame } from '../frame_messenger.ts';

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
