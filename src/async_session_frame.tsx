/**
 * The frame of an async app's room, which whatever page draws one draws it
 * with. It says where the session is in attributes of its own, as
 * `SessionFrame` says where the playback is.
 */
import type { ReactNode } from 'react';
import { SandboxedFrame, type SandboxedFrameProps } from './sandboxed_frame.tsx';

/** What the frame is drawn with, which `useAsyncSessionController` gives. */
export type AsyncSessionFrameProps = SandboxedFrameProps & {
	/** The session's time at the latest view, in milliseconds (`data-elapsed-milliseconds`); undefined before a session is known. */
	readonly elapsedMilliseconds: number | undefined;
	/** The session's length, in milliseconds (`data-session-milliseconds`); undefined before a session is known. */
	readonly sessionMilliseconds: number | undefined;
	/** The number of the latest view's `show`; 0 before there is one (`data-show-number`). */
	readonly showNumber: number;
};

/** The app's frontend at `address`, sandboxed, with where the session is. */
export const AsyncSessionFrame = ({ frameRef, address, title, elapsedMilliseconds, sessionMilliseconds, showNumber }: AsyncSessionFrameProps): ReactNode => (
	<SandboxedFrame
		frameRef={frameRef}
		address={address}
		title={title}
		dataAttributes={{
			'data-elapsed-milliseconds': elapsedMilliseconds,
			'data-session-milliseconds': sessionMilliseconds,
			'data-show-number': showNumber,
		}}
	/>
);
