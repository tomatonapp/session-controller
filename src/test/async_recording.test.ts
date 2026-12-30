/** What was shown at a time of a finished session, among the lines of its second. */
import { describe, expect, it } from 'vitest';
import { viewAt } from '../async_recording.ts';

const LINES = [
	{ elapsedMilliseconds: 1020, view: 'first' },
	{ elapsedMilliseconds: 1050, view: 'second' },
	{ elapsedMilliseconds: 1500, view: 'third' },
];

describe('viewAt', () => {
	it.each([
		[1020, 'first'],
		[1049, 'first'],
		[1050, 'second'],
		[1999, 'third'],
	])('is at %i ms the last line at or before it', (elapsedMilliseconds, view) => {
		expect(viewAt({ lines: LINES, elapsedMilliseconds })?.view).toBe(view);
	});

	it('is the first line before any', () => {
		expect(viewAt({ lines: LINES, elapsedMilliseconds: 1000 })).toBe(LINES[0]);
	});

	it('is nothing in a second with no line', () => {
		expect(viewAt({ lines: [], elapsedMilliseconds: 1000 })).toBeUndefined();
	});
});
