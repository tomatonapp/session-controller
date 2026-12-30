/** The frame, rendered to HTML in Node with `react-dom/server`. */
import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { SESSION_FRAME_CLASS } from '../sandboxed_frame.tsx';
import { SessionFrame } from '../session_frame.tsx';

const htmlOf = (): string =>
	renderToString(<SessionFrame frameRef={{ current: null }} address="http://localhost:5182/" title="Pick Up" viewIndex={3} viewCount={12} isPlaying={false} secondsBetweenViews={0.5} />);

describe('SessionFrame', () => {
	it("holds the app's frontend in a frame that may run scripts and play sound, and sends no referrer", () => {
		expect(htmlOf()).toMatch(/^<iframe class="session-frame" src="http:\/\/localhost:5182\/" sandbox="allow-scripts" allow="autoplay" referrerPolicy="no-referrer" title="Pick Up" /u);
	});

	it('says where the playback is: the view shown, how many there are, whether it plays, and the interval between views', () => {
		expect(htmlOf()).toContain('data-view-index="3" data-view-count="12" data-playing="false" data-seconds-between-views="0.5"></iframe>');
	});

	it('is never given the same origin as the page, forms, pop-ups or the top window', () => {
		const html = htmlOf();
		for (const permission of ['allow-same-origin', 'allow-forms', 'allow-popups', 'allow-top-navigation']) {
			expect(html).not.toContain(permission);
		}
	});

	it('has the class the styles and a browser check find it by', () => {
		expect(SESSION_FRAME_CLASS).toBe('session-frame');
		expect(htmlOf()).toContain(`class="${SESSION_FRAME_CLASS}"`);
	});
});
