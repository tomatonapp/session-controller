/** The frame whatever the app's type, rendered to HTML in Node with `react-dom/server`. */
import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { SandboxedFrame, SESSION_FRAME_CLASS } from '../sandboxed_frame.tsx';

describe('SandboxedFrame', () => {
	it('may run scripts and play sound and nothing else, sends no referrer, and has the data attributes that are defined', () => {
		expect(
			renderToString(<SandboxedFrame frameRef={{ current: null }} address="http://localhost:5182/" title="Lantern" dataAttributes={{ 'data-view-index': 0, 'data-playing': false, 'data-elapsed-milliseconds': undefined }} />),
		).toBe(
			`<iframe class="${SESSION_FRAME_CLASS}" src="http://localhost:5182/" sandbox="allow-scripts" allow="autoplay" referrerPolicy="no-referrer" title="Lantern" data-view-index="0" data-playing="false"></iframe>`,
		);
	});
});
