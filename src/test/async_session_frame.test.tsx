/** The frame of an async room, rendered to HTML in Node with `react-dom/server`. */
import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { AsyncSessionFrame, type AsyncSessionFrameProps } from '../async_session_frame.tsx';

const htmlOf = (session: Pick<AsyncSessionFrameProps, 'elapsedMilliseconds' | 'sessionMilliseconds' | 'showNumber'>): string =>
	renderToString(<AsyncSessionFrame frameRef={{ current: null }} address="http://localhost:5182/" title="Lantern" {...session} />);

describe('AsyncSessionFrame', () => {
	it('is the sandboxed frame, and says where the session is: its time, its length and the number of the last show', () => {
		expect(htmlOf({ elapsedMilliseconds: 90, sessionMilliseconds: 60_000, showNumber: 4 })).toBe(
			'<iframe class="session-frame" src="http://localhost:5182/" sandbox="allow-scripts" allow="autoplay" referrerPolicy="no-referrer" title="Lantern" data-elapsed-milliseconds="90" data-session-milliseconds="60000" data-show-number="4"></iframe>',
		);
	});

	it('says no time before a session is known', () => {
		expect(htmlOf({ elapsedMilliseconds: undefined, sessionMilliseconds: undefined, showNumber: 0 })).toContain('title="Lantern" data-show-number="0"></iframe>');
	});
});
