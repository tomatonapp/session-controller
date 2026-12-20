/** The settings kept in the page's local storage. */
import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS, readSettings, SETTINGS_STORAGE_KEY, type SettingsStorage, settingsOfText, toSettingsText, writeSettings } from '../settings.ts';

/** A storage in memory. */
const memoryStorage = (): SettingsStorage & { readonly items: Map<string, string> } => {
	const items = new Map<string, string>();
	return { items, getItem: (key) => items.get(key) ?? null, setItem: (key, value) => void items.set(key, value) };
};

describe('settingsOfText', () => {
	it('reads what was kept', () => {
		expect(settingsOfText(toSettingsText({ isSoundOn: true, secondsBetweenViews: 3 }))).toEqual({ isSoundOn: true, secondsBetweenViews: 3 });
	});

	it('no longer reads a locale kept beside them', () => {
		expect(settingsOfText('{"isSoundOn":true,"secondsBetweenViews":3,"locale":"ja-JP"}')).toEqual({ isSoundOn: true, secondsBetweenViews: 3 });
	});

	it('gives the default for each setting that is not what it may be, and for what is not JSON', () => {
		expect(settingsOfText('{"isSoundOn":"yes","secondsBetweenViews":-1}')).toEqual(DEFAULT_SETTINGS);
		expect(settingsOfText('not JSON')).toEqual(DEFAULT_SETTINGS);
		expect(settingsOfText(null)).toEqual(DEFAULT_SETTINGS);
		expect(settingsOfText('{"secondsBetweenViews":0}')).toEqual({ ...DEFAULT_SETTINGS, secondsBetweenViews: 0 });
	});
});

describe('readSettings and writeSettings', () => {
	it('keep the settings under their key, and read them back', () => {
		const storage = memoryStorage();
		writeSettings({ storage, settings: { isSoundOn: true, secondsBetweenViews: 2 } });
		expect([...storage.items.keys()]).toEqual([SETTINGS_STORAGE_KEY]);
		expect(readSettings(storage)).toEqual({ isSoundOn: true, secondsBetweenViews: 2 });
	});

	it('give the defaults, and keep nothing, with no storage or one that refuses', () => {
		const refusing: SettingsStorage = {
			getItem: () => {
				throw new Error('refused');
			},
			setItem: () => {
				throw new Error('refused');
			},
		};
		expect(readSettings(undefined)).toEqual(DEFAULT_SETTINGS);
		expect(readSettings(refusing)).toEqual(DEFAULT_SETTINGS);
		expect(() => writeSettings({ storage: refusing, settings: DEFAULT_SETTINGS })).not.toThrow();
	});
});
