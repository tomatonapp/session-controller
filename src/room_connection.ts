/**
 * The connection to a room that the session controller is handed, and what it
 * gives of a session: all the session controller knows of a server.
 */
import type { TomatonAction } from './messenger/messages.ts';

/** What one entry of a session gave an actor: the start, or one action the tomaton applied. */
export type ShownViews = {
	/** 0 for the start, and for an action the scene it was applied in, from 1. */
	readonly scene: number;
	/** The views it showed them, in order, the tomaton's own, which the session controller passes on unread: one for the start, none to twenty for an action. */
	readonly views: ReadonlyArray<unknown>;
};

/** Whose views someone who does not take part is shown: no actor's. */
export const AUDIENCE = -1;

/** The `actorIndex` of the revealed views of a session that is over, the session with everything in it: no actor's. */
export const REVEALED = -2;

/**
 * A session as one actor, or the audience, is shown it while it goes
 * on: `LiveSession` of `@tomatonapp/session-service`, declared here as far as
 * the session controller reads it, so that nothing of the tomaton or its storage
 * is in a page. The devkit, which depends on both, checks that the session
 * storage's fits this.
 */
export type LiveSession = {
	/** Whose views these are: an actor's index, -1 for the audience, or -2 for the revealed views of a session that is over. */
	readonly actorIndex: number;
	/** Every view they may see, from the start of the session, by the start and each action that showed them some. */
	readonly views: ReadonlyArray<ShownViews>;
	/** The scene the session is at: an action sent now is sent for it. */
	readonly scene: number;
	readonly isActive: boolean;
	/** What that actor chooses the action from, the tomaton's own: none for the audience, and none once the session failed. */
	readonly info?: unknown;
	/** The action that actor submitted for this scene, if they have. */
	readonly submittedAction?: TomatonAction;
	/** Each actor the scene still waits for, by index, in actor order: a person's or an agent's. */
	readonly awaitedActors: ReadonlyArray<number>;
	/** How the session ended, one whole number for each actor, once it is over. */
	readonly result?: ReadonlyArray<number>;
	/** The scene the session stopped in, when it failed, which ended it. */
	readonly failed?: { readonly scene: number };
	/** Whether the session has revealed views, which a page may then offer. Said only of a session read once it is over. */
	readonly hasRevealedViews?: boolean;
};

/** Whether a session, a sync app's or an async one's, is over: it has its result, or it failed. Nothing is sent for it then, and no view comes after. */
export const isSessionOver = ({ result, failed }: { readonly result?: ReadonlyArray<number>; readonly failed?: object }): boolean => result !== undefined || failed !== undefined;

/** The connection to one room, for one actor (or the audience), made by whoever puts the session controller on a page. Who it is for is fixed when it is made, so an action sent on it names no actor. */
export type RoomConnection = {
	/** Calls `react` with how the session stands for this actor, now and after every change; gives what stops it. */
	readonly subscribe: (react: (liveSession: LiveSession) => void) => () => void;
	/** Sends the action the person chose, for the scene they were shown. */
	readonly sendAction: (sent: { readonly scene: number; readonly action: TomatonAction }) => void;
};
