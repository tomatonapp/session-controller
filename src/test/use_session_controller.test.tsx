/**
 * What `useSessionController` gives a page as it is first drawn, read by a
 * page of the test's own that draws no controls of the session controller's,
 * rendered in Node with `react-dom/server`. What it sends and when is
 * tested on its state (`controller_state.test.ts`) and its playback.
 */
import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { SessionFrame } from '../session_frame.tsx';
import type { RoomConnection } from '../room_connection.ts';
import type { RoomWords } from '../room_app.ts';
import { DEFAULT_SETTINGS, type SettingsStorage, toSettingsText } from '../settings/settings.ts';
import { type SessionControllerValues, useSessionController } from '../use_session_controller.ts';
import { JAPANESE_WORDS, ACTORS, WORDS } from './live_sessions.ts';

const CONNECTION: RoomConnection = { subscribe: () => () => undefined, sendAction: () => undefined };

const storageHolding = (text: string | null): SettingsStorage => ({ getItem: () => text, setItem: () => undefined });

/** What the hook gives a page first drawn in the app's `words`, with the settings `storage` keeps, and what that page drew. */
const firstDrawnOf = ({ words = WORDS, storage = storageHolding(null) }: { readonly words?: RoomWords; readonly storage?: SettingsStorage } = {}): { readonly values: SessionControllerValues; readonly html: string } => {
	const given: Array<SessionControllerValues> = [];
	const OwnPage = () => {
		const values = useSessionController({ connection: CONNECTION, words, actors: ACTORS, frameAddress: 'http://localhost:5182/', storage });
		given.push(values);
		return (
			<main>
				<SessionFrame {...values.frame} />
			</main>
		);
	};
	const html = renderToString(<OwnPage />);
	const values = given[0];
	if (values === undefined) {
		throw new Error('the page was not drawn');
	}
	return { values, html };
};

describe('useSessionController', () => {
	it('gives a page of its own what it draws a room from, and draws nothing itself', () => {
		const { values, html } = firstDrawnOf();
		expect(html).toBe(
			'<main><iframe class="session-frame" src="http://localhost:5182/" sandbox="allow-scripts" allow="autoplay" referrerPolicy="no-referrer" title="Pick Up" data-view-index="-1" data-view-count="0" data-playing="true" data-seconds-between-views="1"></iframe></main>',
		);
		expect(values.frame.address).toBe('http://localhost:5182/');
		expect(values.frame.title).toBe('Pick Up');
	});

	it('starts with no view, following, the settings kept and the frame not yet late', () => {
		const { values } = firstDrawnOf({ storage: storageHolding(toSettingsText({ ...DEFAULT_SETTINGS, isSoundOn: true, secondsBetweenViews: 2 })) });
		expect(values.playback.viewCount).toBe(0);
		expect(values.playback.secondsBetweenViews).toBe(2);
		expect(values.isSoundOn).toBe(true);
		expect(values.isFrameSilent).toBe(false);
		expect([values.frame.viewIndex, values.frame.viewCount, values.frame.isPlaying, values.frame.secondsBetweenViews]).toEqual([-1, 0, true, 2]);
	});

	it('gives the frame the title of the words it is handed, and nothing of a locale', () => {
		const { values } = firstDrawnOf({ words: JAPANESE_WORDS });
		expect(values.frame.title).toBe('ピックアップ');
		expect(Object.keys(values).sort()).toEqual(['controlHandlers', 'frame', 'isFrameSilent', 'isSoundOn', 'playback']);
	});

	it('gives the handlers the controls call', () => {
		const { controlHandlers } = firstDrawnOf().values;
		for (const handler of [controlHandlers.onCommand, controlHandlers.onSeek, controlHandlers.onInterval, controlHandlers.onSoundSwitch]) {
			expect(handler).toBeTypeOf('function');
		}
	});
});
