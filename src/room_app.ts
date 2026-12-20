/**
 * What the session controller is handed of the app a room runs and of who
 * takes part, besides the connection: the app's words the page chose, which
 * the frame is given, and each actor.
 *
 * The words are what a checked app says in one locale directory
 * (`LocaleDirectory` of `@tomatonapp/tomaton-app`), declared here as far as
 * the session controller reads them. The devkit, which depends on both, checks
 * that an app's fit.
 */

/** What an app says in one locale directory. */
export type LocaleDirectory = {
	/** The app's title and each agent's name, by its number. */
	readonly displayStrings: {
		readonly app: string;
		readonly agents: ReadonlyArray<string>;
	};
	/** The app's own words, which the session controller hands the frame unread. */
	readonly appStrings: unknown;
};

/** The app's words a person is shown, which the page chose: what one locale directory says, and which of the app's locales that is, which the frame is told and the session controller does not read. */
export type RoomWords = LocaleDirectory & {
	readonly locale: string;
};

/** One actor of a room, in actor order: a person, who takes part under their own name, or one of the app's agents, by its number; with an icon, a PNG as a data: URL. */
export type RoomActor =
	| { readonly type: 'person'; readonly name: string; readonly icon: string }
	| { readonly type: 'agent'; readonly agentNumber: number; readonly icon: string };
