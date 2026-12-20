/**
 * What the tests of `src/` share: live sessions made up for them, of views
 * that are plain numbers (a view is JSON the session controller passes on
 * unread), and the words of a small app in two locales, with its actors.
 */
import type { LiveSession, ShownViews } from '../room_connection.ts';
import type { RoomActor, RoomWords } from '../room_app.ts';

/** The views of a session by scene, as a live session gives them: `viewsByScene[t]` is what was shown in scene t (0 the start), one action's worth for each scene. */
export const shownViewsOf = (viewsByScene: ReadonlyArray<ReadonlyArray<unknown>>): ReadonlyArray<ShownViews> => viewsByScene.map((views, scene) => ({ scene, views }));

/**
 * A live session of `viewCount` views (view n is the number n), as actor
 * `actorIndex` sees it, with `changes` made to it: the view at the start,
 * then one action in each scene from 1 that showed one view, so view n is of
 * scene n, and the session is at scene `viewCount`. `views`, when given, are
 * the views in place of those.
 */
export const liveSessionOf = ({
	viewCount,
	actorIndex = 0,
	views = shownViewsOf(Array.from({ length: viewCount }, (_, index) => [index])),
	...changes
}: { readonly viewCount: number; readonly actorIndex?: number; readonly views?: ReadonlyArray<ShownViews> } & Partial<Omit<LiveSession, 'actorIndex' | 'views'>>): LiveSession => ({
	actorIndex,
	views,
	scene: viewCount,
	isActive: false,
	awaitedActors: [],
	...changes,
});

/** The words of an app with two agents, in English for en-GB. */
export const WORDS: RoomWords = {
	locale: 'en-GB',
	displayStrings: { app: 'Pick Up', agents: ['Takes the most', 'Careful'] },
	appStrings: { caption: { take: '{actor} takes {count}' } },
};

/** The same app's words in Japanese, for ja-JP. */
export const JAPANESE_WORDS: RoomWords = {
	locale: 'ja-JP',
	displayStrings: { app: 'ピックアップ', agents: ['多く取る', '慎重'] },
	appStrings: { caption: { take: '{actor}が{count}枚取る' } },
};

/** A person's icon and an agent's, as data: URLs. */
export const PERSON_ICON = 'data:image/png;base64,cGVyc29u';
export const AGENT_ICON = 'data:image/png;base64,bnBj';

/** A person, and the app's agent 1 twice. */
export const ACTORS: ReadonlyArray<RoomActor> = [
	{ type: 'person', name: 'Ada', icon: PERSON_ICON },
	{ type: 'agent', agentNumber: 1, icon: AGENT_ICON },
	{ type: 'agent', agentNumber: 1, icon: AGENT_ICON },
];
