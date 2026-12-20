/** The config message: who takes part, and the app strings the page chose. */
import { describe, expect, it } from 'vitest';
import { JAPANESE_WORDS, AGENT_ICON, PERSON_ICON, ACTORS, WORDS } from '../../test/live_sessions.ts';
import { configMessageOf, toDistinctNames } from '../config_message.ts';

describe('configMessageOf', () => {
	it("names a person by their own name and an agent by the app's, tells two of one name apart, and gives each an icon", () => {
		expect(configMessageOf({ words: WORDS, actors: ACTORS })).toEqual({
			type: 'config',
			actors: [
				{ name: 'Ada', icon: PERSON_ICON, isAgent: false },
				{ name: 'Careful 2', icon: AGENT_ICON, isAgent: true },
				{ name: 'Careful 3', icon: AGENT_ICON, isAgent: true },
			],
			strings: { caption: { take: '{actor} takes {count}' } },
			locale: 'en-GB',
		});
	});

	it('gives the words it is handed, the agents\' names among them, and passes their locale on as it is', () => {
		const config = configMessageOf({ words: JAPANESE_WORDS, actors: ACTORS.slice(0, 2) });
		expect(config.strings).toEqual({ caption: { take: '{actor}が{count}枚取る' } });
		expect(config.actors.map(({ name }) => name)).toEqual(['Ada', '慎重']);
		expect(config.locale).toBe('ja-JP');
	});

	it('names an agent the app names nowhere by its number, from 1', () => {
		const config = configMessageOf({ words: WORDS, actors: [{ type: 'agent', agentNumber: 5, icon: AGENT_ICON }] });
		expect(config.actors[0]?.name).toBe('Agent 6');
	});
});

describe('toDistinctNames', () => {
	it('adds the actor number, from 1, to every name another actor has too', () => {
		expect(toDistinctNames(['Ada', 'Bo', 'Ada', 'Cy'])).toEqual(['Ada 1', 'Bo', 'Ada 3', 'Cy']);
	});
});
