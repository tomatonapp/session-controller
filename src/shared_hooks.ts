/** What the hooks of a sync room and of an async one are both made of. */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { readSettings, type Settings, type SettingsStorage, writeSettings } from './settings/settings.ts';

/** How long the frame has to say it is ready before the page says that it has not, in milliseconds. */
export const FRAME_READY_WAIT_MILLISECONDS = 10_000;

/** The page's local storage, or none where there is none or it may not be read. */
const pageStorageOf = (): SettingsStorage | undefined => {
	try {
		return typeof window === 'undefined' ? undefined : window.localStorage;
	} catch {
		return undefined;
	}
};

/** The time now on the page's clock, in milliseconds. */
export const timeNow = (): number => performance.now();

/** `value` as it is now, in a ref, for a listener that reads it when it runs. */
export const useLatest = <Value>(value: Value): { readonly current: Value } => {
	const latest = useRef(value);
	latest.current = value;
	return latest;
};

/** The settings kept in `storage`, the page's local storage when not given, and what changes them, which keeps them too. */
export const useKeptSettings = (storage: SettingsStorage | undefined): readonly [Settings, (change: Partial<Settings>) => void] => {
	const settingsStorage = useMemo(() => storage ?? pageStorageOf(), [storage]);
	const [settings, setSettings] = useState(() => readSettings(settingsStorage));
	const change = useCallback(
		(changed: Partial<Settings>) =>
			setSettings((before) => {
				const after = { ...before, ...changed };
				writeSettings({ storage: settingsStorage, settings: after });
				return after;
			}),
		[settingsStorage],
	);
	return [settings, change];
};

/** Whether the frame has not said it is ready within `FRAME_READY_WAIT_MILLISECONDS` of the page opening; it says so once it is late, and no longer once it is ready. */
export const useFrameSilence = (readyCount: number): boolean => {
	const [isLate, setLate] = useState(false);
	useEffect(() => {
		const timer = setTimeout(() => setLate(true), FRAME_READY_WAIT_MILLISECONDS);
		return () => clearTimeout(timer);
	}, []);
	return isLate && readyCount === 0;
};

/** Calls `react` when `at` comes, a time on the page's clock, with the time it is told as now; nothing while `at` is undefined. */
export const useDueTime = ({ at, react }: { readonly at: number | undefined; readonly react: (now: number) => void }): void => {
	const latest = useLatest(react);
	useEffect(() => {
		if (at === undefined) {
			return undefined;
		}
		// A timer counts whole milliseconds, and so may run a little before `at`, which is then told as now: nothing would call again.
		const timer = setTimeout(() => latest.current(Math.max(at, timeNow())), Math.max(0, at - timeNow()));
		return () => clearTimeout(timer);
	}, [at, latest]);
};
