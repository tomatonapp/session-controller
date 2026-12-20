/**
 * The `config` message: who takes part, each with a name and an icon, and the
 * app strings the page chose. The frame keeps nothing, so it is sent again
 * after every `ready`, and whenever the words change.
 */
import type { RoomActor, RoomWords } from '../room_app.ts';
import { CONFIG_MESSAGE_TYPE, type ConfigMessage, type ConfigActor } from './messages.ts';

/** The name an actor has before two of one name are told apart: a person's own, or the agent's in `agentNames`, or "Agent <number from 1>" when the app names it nowhere. */
const nameOfActor = ({ actor, agentNames }: { readonly actor: RoomActor; readonly agentNames: ReadonlyArray<string> }): string => {
	if (actor.type === 'person') {
		return actor.name;
	}
	const name = agentNames[actor.agentNumber] ?? '';
	return name.trim() === '' ? `Agent ${actor.agentNumber + 1}` : name;
};

/** Each name of `names`, with the number of its actor (from 1) after it when another actor has the same (the same agent twice, or two people who chose one): "Ada 1", "Ada 3". */
export const toDistinctNames = (names: ReadonlyArray<string>): ReadonlyArray<string> =>
	names.map((name, actorIndex) => (names.filter((other) => other === name).length > 1 ? `${name} ${actorIndex + 1}` : name));

/** Each actor of the room as `config` tells the frame, with the agents named in `agentNames`. */
const configActorsOf = ({ actors, agentNames }: { readonly actors: ReadonlyArray<RoomActor>; readonly agentNames: ReadonlyArray<string> }): ReadonlyArray<ConfigActor> => {
	const names = toDistinctNames(actors.map((actor) => nameOfActor({ actor, agentNames })));
	return actors.map((actor, actorIndex) => ({ name: names[actorIndex] ?? '', icon: actor.icon, isAgent: actor.type === 'agent' }));
};

/** The `config` of a room whose actors are `actors`, in the app's `words`: the agents named by its display strings, its app strings, and the locale they are of, passed on as it was given. */
export const configMessageOf = ({ words, actors }: { readonly words: RoomWords; readonly actors: ReadonlyArray<RoomActor> }): ConfigMessage => ({
	type: CONFIG_MESSAGE_TYPE,
	actors: configActorsOf({ actors, agentNames: words.displayStrings.agents }),
	strings: words.appStrings,
	locale: words.locale,
});
