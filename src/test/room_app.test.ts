/** What the session controller is handed of a room's app and actors. */
import { describe, expect, it } from 'vitest';
import type { LocaleDirectory, RoomWords } from '../room_app.ts';
import { ACTORS, WORDS } from './live_sessions.ts';

/** The words a page hands in are what one locale directory says, with the locale they are of. */
const WORDS_ARE_A_DIRECTORYS: RoomWords extends LocaleDirectory & { readonly locale: string } ? true : false = true;

describe('the words and the actors of a room', () => {
	it("are a locale directory's words with their locale, and a person or an agent by its number, each with an icon", () => {
		expect(WORDS_ARE_A_DIRECTORYS).toBe(true);
		expect(Object.keys(WORDS).sort()).toEqual(['appStrings', 'displayStrings', 'locale']);
		expect(ACTORS.map((actor) => (actor.type === 'person' ? actor.name : actor.agentNumber))).toEqual(['Ada', 1, 1]);
		expect(ACTORS.every((actor) => actor.icon.startsWith('data:image/png;base64,'))).toBe(true);
	});
});
