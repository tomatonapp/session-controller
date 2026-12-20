/**
 * The views of a session laid out in order, one after another: what the
 * playback counts, the slider moves over and a `show` sends one of. A live
 * session gives them by the start and each action the tomaton applied, since an
 * action may say several, or none, and the playback goes from one view to
 * the next whatever action showed them.
 */
import type { LiveSession } from './room_connection.ts';

/** One view of a session as an actor saw it: the scene it is of (0 for the start, and for a view an action showed the scene the action was applied in, from 1), and the view, the tomaton's own. */
export type ShownView = {
	readonly scene: number;
	readonly view: unknown;
};

/** Every view of `liveSession`, in the order they were shown, each with its scene. */
export const viewsInOrderOf = (liveSession: Pick<LiveSession, 'views'>): ReadonlyArray<ShownView> => liveSession.views.flatMap(({ scene, views }) => views.map((view) => ({ scene, view })));
