/**
 * The four messages between the session controller and the frontend of an
 * async app: the site's end of them. `config`, `ready` and `action` are a
 * sync app's (`messages.ts`), of the same version, and `show` is its own.
 *
 *   frame -> site   ready    as a sync app's
 *   site -> frame   config   as a sync app's
 *   site -> frame   show     the view as it is now, numbered, with the session's time
 *   frame -> site   action   the action the person chose, at any time while the session goes on
 *
 * Nothing waits for a view to be drawn, so there is no `shown`. The types say
 * what the types generated for an async app say, generic in the app's own.
 * This file holds nothing of the browser.
 */
import { Option, Schema } from 'effect';
import type { IsSameType } from '../same_type.ts';
import { type ActionMessage, ActionMessageShape, type ConfigMessage, type ReadyMessage, ReadyMessageShape, type SHOW_MESSAGE_TYPE, type TomatonAction } from './messages.ts';

/** What the viewer is shown now (`View`, the tomaton's own), which the frame draws at once in place of the one before. */
export type AsyncShowMessage<View = unknown> = {
	readonly type: typeof SHOW_MESSAGE_TYPE;
	/** Which `show` it is, counted by the site from 1. A view sent again (to a frame loaded again, or for the sound setting) has the number it had. */
	readonly showNumber: number;
	readonly view: View;
	/** With every view, so that the frame keeps nothing. */
	readonly isSoundOn: boolean;
	/** Whose view it is: an actor's index, or -1 for the audience. */
	readonly actorIndex: number;
	/** How much of the session has passed at the view's tick, in milliseconds; 0 for the view shown before the first tick. */
	readonly elapsedMilliseconds: number;
	/** How long the session lasts, in milliseconds, unless its rules end it before. */
	readonly sessionMilliseconds: number;
	/** How the session ended, once it is over. */
	readonly result?: ReadonlyArray<number>;
};

export type AsyncMessageToFrame<View = unknown, Strings = unknown> = ConfigMessage<Strings> | AsyncShowMessage<View>;

export type AsyncMessageToSite<Action = TomatonAction> = ReadyMessage | ActionMessage<Action>;

/** What the frame of an async app may send, as `AsyncMessageToSite` declares it. */
const AsyncMessageToSiteShape = Schema.Union([ReadyMessageShape, ActionMessageShape]);

/** Compiles only while `AsyncMessageToSiteShape` says exactly what `AsyncMessageToSite` declares. */
const ASYNC_MESSAGE_TO_SITE_SHAPE_IS_DECLARED: IsSameType<typeof AsyncMessageToSiteShape.Type, AsyncMessageToSite> = true;

/** What the frame of an async app sent, which is untrusted, read for its shape before anything is done with it, keeping only the fields each message declares; undefined for anything else, a `shown` too. */
export const readAsyncMessageToSite = (data: unknown): AsyncMessageToSite | undefined => Option.getOrUndefined(Schema.decodeUnknownOption(AsyncMessageToSiteShape)(data));
