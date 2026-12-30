/**
 * The frame of a sync app's room, which whatever page draws one draws it with.
 * It says where the playback is in attributes of its own, so a browser check
 * reads that from the one element every room has, whatever draws the
 * controls.
 */
import type { ReactNode } from 'react';
import { SandboxedFrame, type SandboxedFrameProps } from './sandboxed_frame.tsx';

/** What the frame is drawn with, which `useSessionController` gives. */
export type SessionFrameProps = SandboxedFrameProps & {
	/** The view shown, counted from 0; -1 before there is one (`data-view-index`). */
	readonly viewIndex: number;
	/** How many views there are so far (`data-view-count`). */
	readonly viewCount: number;
	/** Whether the playback moves on by itself, following or playing (`data-playing`). */
	readonly isPlaying: boolean;
	/** The interval between two views while playing, in seconds (`data-seconds-between-views`). */
	readonly secondsBetweenViews: number;
};

/** The app's frontend at `address`, sandboxed, with where the playback is. */
export const SessionFrame = ({ frameRef, address, title, viewIndex, viewCount, isPlaying, secondsBetweenViews }: SessionFrameProps): ReactNode => (
	<SandboxedFrame
		frameRef={frameRef}
		address={address}
		title={title}
		dataAttributes={{
			'data-view-index': viewIndex,
			'data-view-count': viewCount,
			'data-playing': isPlaying,
			'data-seconds-between-views': secondsBetweenViews,
		}}
	/>
);
