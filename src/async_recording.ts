/** The recording of an async session that is over, as a server gives it to a page: what one viewer was shown of it, second by second. */
import type { AsyncView } from './room_socket/async_room_messages.ts';

/** What one viewer was shown in one second of a finished session, as a server gives it: the views in order, the first of the second's first tick. */
export type RecordedSecond = {
	/** From 0. */
	readonly second: number;
	readonly lines: ReadonlyArray<AsyncView>;
};

/** What was shown at `elapsedMilliseconds` of the session, among the `lines` of that second: the last line at or before it, or the first when none is, since a second's first tick may come after its beginning; undefined for a second with no line. */
export const viewAt = ({ lines, elapsedMilliseconds }: { readonly lines: ReadonlyArray<AsyncView>; readonly elapsedMilliseconds: number }): AsyncView | undefined =>
	lines.filter((line) => line.elapsedMilliseconds <= elapsedMilliseconds).at(-1) ?? lines[0];
