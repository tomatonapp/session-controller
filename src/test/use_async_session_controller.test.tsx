/**
 * What `useAsyncSessionController` gives a page and tells the frame: as it is
 * first drawn, rendered in Node with `react-dom/server`, and then on a
 * made-up page, with a room and a frame made up for the test. What the room
 * and the person do to its state is `async_controller_state.test.ts`'s.
 */
import { renderToString } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AsyncRoomConnection } from '../async_room_connection.ts';
import { AsyncSessionFrame } from '../async_session_frame.tsx';
import type { RoomWords } from '../room_app.ts';
import { type AsyncRoomMessage, asyncSessionMessageOf, asyncViewMessageOf } from '../room_socket/async_room_messages.ts';
import { DEFAULT_SETTINGS, type SettingsStorage, toSettingsText } from '../settings/settings.ts';
import { type AsyncSessionControllerValues, useAsyncSessionController } from '../use_async_session_controller.ts';
import { asyncSessionOf, waitingAsyncSessionOf } from './async_sessions.ts';
import { ACTORS, JAPANESE_WORDS, WORDS } from './live_sessions.ts';
import { drawHook } from './made_up_page.ts';

const FRAME_ADDRESS = 'http://localhost:5182/';

const storageHolding = (text: string | null): SettingsStorage => ({ getItem: () => text, setItem: () => undefined });

/** A room made up for a test: what it sends the page, and the actions it was sent. */
const makeRoom = () => {
	const listeners = new Set<(message: AsyncRoomMessage) => void>();
	const actions: Array<unknown> = [];
	const connection: AsyncRoomConnection = {
		subscribe: (react) => {
			listeners.add(react);
			return () => listeners.delete(react);
		},
		sendAction: (action) => actions.push(action),
	};
	const sends = (message: AsyncRoomMessage): void => listeners.forEach((react) => react(message));
	return { connection, actions, sends, listeners };
};

/** The hook on a made-up page, with a room and a frame: what the frame was told, and what sends from each. */
const drawnRoom = async () => {
	const room = makeRoom();
	const told: Array<Record<string, unknown>> = [];
	const frameWindow = { postMessage: (message: Record<string, unknown>) => told.push(message) };
	const storage = storageHolding(null);
	let words: RoomWords = WORDS;
	const page = await drawHook(() => {
		const values = useAsyncSessionController({ connection: room.connection, words, actors: ACTORS, frameAddress: FRAME_ADDRESS, storage });
		// The page draws no element, so the frame is put where React would.
		(values.frame.frameRef as { current: unknown }).current = { contentWindow: frameWindow };
		return values;
	});
	return {
		...page,
		room,
		told,
		roomSends: (message: AsyncRoomMessage) => page.doing(() => room.sends(message)),
		frameSends: (data: unknown) => page.bringMessage({ source: frameWindow, data }),
		changeWords: (changed: RoomWords) => {
			words = changed;
			return page.draw();
		},
	};
};

const READY = { type: 'ready', version: 1 };
const actionOf = (step: number) => ({ type: 'action', action: { step } });

/** What each message the frame was told is, in short: its type, and a show's number and view. */
const inShort = (told: ReadonlyArray<Record<string, unknown>>): ReadonlyArray<unknown> => told.map(({ type, showNumber, view }) => (type === 'show' ? [type, showNumber, view] : type));

describe('useAsyncSessionController, as it is first drawn', () => {
	/** What the hook gives a page first drawn with the settings `storage` keeps, and what that page drew. */
	const firstDrawnOf = (storage: SettingsStorage): { readonly values: AsyncSessionControllerValues; readonly html: string } => {
		const given: Array<AsyncSessionControllerValues> = [];
		const OwnPage = () => {
			const values = useAsyncSessionController({ connection: makeRoom().connection, words: WORDS, actors: ACTORS, frameAddress: FRAME_ADDRESS, storage });
			given.push(values);
			return (
				<main>
					<AsyncSessionFrame {...values.frame} />
				</main>
			);
		};
		const html = renderToString(<OwnPage />);
		return { values: given[0] as AsyncSessionControllerValues, html };
	};

	it('gives a page of its own what it draws a room from, and draws nothing itself', () => {
		expect(firstDrawnOf(storageHolding(null)).html).toBe(
			'<main><iframe class="session-frame" src="http://localhost:5182/" sandbox="allow-scripts" allow="autoplay" referrerPolicy="no-referrer" title="Pick Up" data-show-number="0"></iframe></main>',
		);
	});

	it('knows of no session, and has the sound setting kept', () => {
		const { frame: _frame, onSoundSwitch: _onSoundSwitch, ...values } = firstDrawnOf(storageHolding(toSettingsText({ ...DEFAULT_SETTINGS, isSoundOn: true }))).values;
		expect(values).toEqual({ isFrameSilent: false, countdownSeconds: undefined, elapsedMilliseconds: undefined, sessionMilliseconds: undefined, result: undefined, hasFailed: false, isSoundOn: true });
	});
});

describe('useAsyncSessionController, on a page', () => {
	beforeEach(() => {
		vi.useFakeTimers();
	});

	afterEach(() => {
		vi.useRealTimers();
		vi.unstubAllGlobals();
	});

	it('tells a frame that says ready the config and then the view, and each later view with the next number', async () => {
		const { told, roomSends, frameSends } = await drawnRoom();
		await roomSends(asyncSessionMessageOf(asyncSessionOf()));
		expect(told).toEqual([]);
		await frameSends(READY);
		await roomSends(asyncViewMessageOf({ elapsedMilliseconds: 120, view: 'next' }));
		expect(inShort(told)).toEqual(['config', ['show', 1, 'the view at 90 ms'], ['show', 2, 'next']]);
		expect(told[2]).toEqual({ type: 'show', showNumber: 2, view: 'next', isSoundOn: false, actorIndex: 1, elapsedMilliseconds: 120, sessionMilliseconds: 60_000 });
	});

	it('shows a frame that was ready before the room sent anything the view as it arrives', async () => {
		const { told, roomSends, frameSends } = await drawnRoom();
		await frameSends(READY);
		await roomSends(asyncSessionMessageOf(waitingAsyncSessionOf()));
		expect(inShort(told)).toEqual(['config', ['show', 1, 'the view at the start']]);
	});

	it('tells a frame loaded again the config and the latest view again', async () => {
		const { told, roomSends, frameSends } = await drawnRoom();
		await roomSends(asyncSessionMessageOf(asyncSessionOf()));
		await frameSends(READY);
		await roomSends(asyncViewMessageOf({ elapsedMilliseconds: 120, view: 'next' }));
		await frameSends(READY);
		expect(inShort(told).slice(3)).toEqual(['config', ['show', 2, 'next']]);
	});

	it('sends the view again when sound is switched, and the config again when the words change', async () => {
		const { told, roomSends, frameSends, valuesNow, doing, changeWords } = await drawnRoom();
		await roomSends(asyncSessionMessageOf(asyncSessionOf()));
		await frameSends(READY);
		await doing(() => valuesNow().onSoundSwitch());
		expect([valuesNow().isSoundOn, told.length, told[2]]).toMatchObject([true, 3, { type: 'show', showNumber: 1, isSoundOn: true }]);
		await changeWords(JAPANESE_WORDS);
		expect([told.length, told[3]]).toMatchObject([4, { type: 'config', locale: 'ja-JP' }]);
	});

	it('counts down on the page\'s clock, and stops when the ticks begin', async () => {
		const { roomSends, valuesNow, pass } = await drawnRoom();
		await roomSends(asyncSessionMessageOf(waitingAsyncSessionOf()));
		const shown = [valuesNow().countdownSeconds];
		for (let second = 0; second < 5; second += 1) {
			await pass(1000);
			shown.push(valuesNow().countdownSeconds);
		}
		expect(shown).toEqual([5, 4, 3, 2, 1, undefined]);
		await roomSends(asyncSessionMessageOf(asyncSessionOf({ elapsedMilliseconds: 0 })));
		expect([valuesNow().countdownSeconds, valuesNow().elapsedMilliseconds, valuesNow().sessionMilliseconds]).toEqual([undefined, 0, 60_000]);
	});

	it('passes the frame\'s actions to the room while the ticks go on, the later alone of two within 30 ms', async () => {
		const { room, roomSends, frameSends, pass } = await drawnRoom();
		await roomSends(asyncSessionMessageOf(waitingAsyncSessionOf()));
		await frameSends(actionOf(1));
		await roomSends(asyncSessionMessageOf(asyncSessionOf()));
		await frameSends(actionOf(2));
		await frameSends(actionOf(3));
		await frameSends(actionOf(4));
		expect(room.actions).toEqual([{ step: 2 }]);
		await pass(30);
		await pass(1000);
		expect(room.actions).toEqual([{ step: 2 }, { step: 4 }]);
	});

	it('shows the last view with the result once the session is over, and passes nothing more on', async () => {
		const { room, told, roomSends, frameSends, valuesNow, pass } = await drawnRoom();
		await roomSends(asyncSessionMessageOf(asyncSessionOf()));
		await frameSends(READY);
		await frameSends(actionOf(1));
		await frameSends(actionOf(2));
		await roomSends(asyncSessionMessageOf(asyncSessionOf({ elapsedMilliseconds: 60_000, view: 'last', result: [3, 5] })));
		await frameSends(actionOf(3));
		await pass(1000);
		expect(told.at(-1)).toMatchObject({ type: 'show', view: 'last', result: [3, 5] });
		expect([room.actions, valuesNow().result, valuesNow().hasFailed]).toEqual([[{ step: 1 }], [3, 5], false]);
	});

	it('says that a session failed', async () => {
		const { roomSends, valuesNow } = await drawnRoom();
		await roomSends(asyncSessionMessageOf(asyncSessionOf({ failed: { elapsedMilliseconds: 90 } })));
		expect([valuesNow().hasFailed, valuesNow().result]).toEqual([true, undefined]);
	});

	it('leaves the room when the page is gone', async () => {
		const { room, remove } = await drawnRoom();
		expect(room.listeners.size).toBe(1);
		await remove();
		expect(room.listeners.size).toBe(0);
	});
});
