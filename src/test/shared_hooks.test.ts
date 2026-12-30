/** What both hooks are made of, each drawn on a made-up page. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_SETTINGS, type SettingsStorage, settingsOfText, toSettingsText } from '../settings/settings.ts';
import { FRAME_READY_WAIT_MILLISECONDS, timeNow, useDueTime, useFrameSilence, useKeptSettings, useLatest } from '../shared_hooks.ts';
import { drawHook } from './made_up_page.ts';

beforeEach(() => {
	vi.useFakeTimers();
});

afterEach(() => {
	vi.useRealTimers();
	vi.unstubAllGlobals();
});

describe('useLatest', () => {
	it('holds the value of the last time it was drawn, in one ref', async () => {
		let value = 1;
		const { valuesNow, draw } = await drawHook(() => useLatest(value));
		const first = valuesNow();
		value = 2;
		await draw();
		expect(valuesNow()).toBe(first);
		expect(first.current).toBe(2);
	});
});

describe('useKeptSettings', () => {
	it('gives the settings kept, and keeps a change beside the others', async () => {
		let text = toSettingsText({ ...DEFAULT_SETTINGS, secondsBetweenViews: 2 });
		const storage: SettingsStorage = {
			getItem: () => text,
			setItem: (_, changed) => {
				text = changed;
			},
		};
		const { valuesNow, doing } = await drawHook(() => useKeptSettings(storage));
		expect(valuesNow()[0]).toEqual({ isSoundOn: false, secondsBetweenViews: 2 });
		await doing(() => valuesNow()[1]({ isSoundOn: true }));
		expect(valuesNow()[0]).toEqual({ isSoundOn: true, secondsBetweenViews: 2 });
		expect(settingsOfText(text)).toEqual({ isSoundOn: true, secondsBetweenViews: 2 });
	});

	it('gives the defaults on a page with no storage', async () => {
		const { valuesNow } = await drawHook(() => useKeptSettings(undefined));
		expect(valuesNow()[0]).toEqual(DEFAULT_SETTINGS);
	});
});

describe('useFrameSilence', () => {
	it('says that the frame is silent once its time has passed, and no longer once it is ready', async () => {
		let readyCount = 0;
		const { valuesNow, draw, pass } = await drawHook(() => useFrameSilence(readyCount));
		await pass(FRAME_READY_WAIT_MILLISECONDS - 1);
		expect(valuesNow()).toBe(false);
		await pass(1);
		expect(valuesNow()).toBe(true);
		readyCount = 1;
		await draw();
		expect(valuesNow()).toBe(false);
	});
});

describe('useDueTime', () => {
	it('calls once when the time comes, and again for another time', async () => {
		const calledAt: Array<number> = [];
		const start = timeNow();
		let at: number | undefined = start + 40;
		const { draw, pass } = await drawHook(() => useDueTime({ at, react: (now) => calledAt.push(now - start) }));
		await pass(39);
		expect(calledAt).toEqual([]);
		await pass(100);
		expect(calledAt).toEqual([40]);
		at = start + 200;
		await draw();
		await pass(100);
		expect(calledAt).toEqual([40, 200]);
	});

	it('is never told a time before the one it waited for, though a timer counts whole milliseconds', async () => {
		const calledAt: Array<number> = [];
		const at = timeNow() + 40.6;
		const { pass } = await drawHook(() => useDueTime({ at, react: (now) => calledAt.push(now) }));
		await pass(41);
		expect(calledAt).toEqual([at]);
	});

	it('does not call when the time is taken back, nor once the page is gone', async () => {
		let callCount = 0;
		let at: number | undefined = timeNow() + 40;
		const { draw, pass, remove } = await drawHook(() => useDueTime({ at, react: () => (callCount += 1) }));
		at = undefined;
		await draw();
		await pass(100);
		at = timeNow() + 40;
		await draw();
		await remove();
		await pass(100);
		expect(callCount).toBe(0);
	});
});
