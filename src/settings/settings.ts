/**
 * The settings of whoever takes part and watches, kept for the next time in
 * the local storage of the site's page: whether sound is on, and the interval
 * between two views while playing. The frame
 * keeps nothing (it may store nothing, being sandboxed), and nothing is
 * kept for each app.
 */
import { DEFAULT_SECONDS_BETWEEN_VIEWS, isSecondsBetweenViews } from '../playback/playback.ts';

/** The key the settings are kept under in the page's local storage. */
export const SETTINGS_STORAGE_KEY = 'tomaton.session-controller.settings';

export type Settings = {
	readonly isSoundOn: boolean;
	/** The interval between two views while playing, in seconds. */
	readonly secondsBetweenViews: number;
};

/** Sound off, and the default interval. Sound is off until someone turns it on: a browser lets a page make sound only after a click. */
export const DEFAULT_SETTINGS: Settings = { isSoundOn: false, secondsBetweenViews: DEFAULT_SECONDS_BETWEEN_VIEWS };

/** The settings `text` holds, as this page wrote it. A person may change what is kept by hand, so each setting is read on its own, and each that is missing or is not what it may be is the default's. */
export const settingsOfText = (text: string | null | undefined): Settings => {
	let kept: unknown;
	try {
		kept = JSON.parse(text ?? '{}');
	} catch {
		return DEFAULT_SETTINGS;
	}
	if (typeof kept !== 'object' || kept === null) {
		return DEFAULT_SETTINGS;
	}
	const { isSoundOn, secondsBetweenViews } = kept as Readonly<Record<string, unknown>>;
	return {
		isSoundOn: isSoundOn === true,
		secondsBetweenViews: isSecondsBetweenViews(secondsBetweenViews) ? secondsBetweenViews : DEFAULT_SECONDS_BETWEEN_VIEWS,
	};
};

/** The settings as they are kept. */
export const toSettingsText = (settings: Settings): string => JSON.stringify(settings);

/** The part of a page's storage the settings use. */
export type SettingsStorage = Pick<Storage, 'getItem' | 'setItem'>;

/** The settings kept in `storage`; the defaults when there is none, or it refuses to be read. */
export const readSettings = (storage: SettingsStorage | undefined): Settings => {
	try {
		return settingsOfText(storage?.getItem(SETTINGS_STORAGE_KEY));
	} catch {
		return DEFAULT_SETTINGS;
	}
};

/** Writes `settings` in `storage`; nothing when there is none, or it refuses: the playback goes on all the same. */
export const writeSettings = ({ storage, settings }: { readonly storage: SettingsStorage | undefined; readonly settings: Settings }): void => {
	try {
		storage?.setItem(SETTINGS_STORAGE_KEY, toSettingsText(settings));
	} catch {
		// A browser that refuses storage keeps nothing.
	}
};
