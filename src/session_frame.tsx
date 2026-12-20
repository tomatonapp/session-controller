/**
 * The frame that holds an app's frontend on the site's page. Whatever page
 * draws a room draws it with this, so that what the frame may do is said in
 * one place: run scripts and play sound, and nothing else. It says where
 * the playback is in attributes of its own, so a browser check reads that
 * from the one element every room has, whatever draws the controls.
 */
import type { ReactNode, RefObject } from 'react';

/** What the frame is drawn with, which `useSessionController` gives. */
export type SessionFrameProps = {
	/** Where the messenger finds the frame, to send to it and to take what it sends from its window alone. */
	readonly frameRef: RefObject<HTMLIFrameElement | null>;
	/** The address of the frame's page: the app's frontend on the sandbox. */
	readonly address: string;
	/** The frame's title, the app's in the person's locale. */
	readonly title: string;
	/** The view shown, counted from 0; -1 before there is one (`data-view-index`). */
	readonly viewIndex: number;
	/** How many views there are so far (`data-view-count`). */
	readonly viewCount: number;
	/** Whether the playback moves on by itself, following or playing (`data-playing`). */
	readonly isPlaying: boolean;
	/** The interval between two views while playing, in seconds (`data-seconds-between-views`). */
	readonly secondsBetweenViews: number;
};

/** The class of the frame, by which the page's styles and a browser check find it. */
export const SESSION_FRAME_CLASS = 'session-frame';

/** The app's frontend at `address`, sandboxed, with where the playback is. */
export const SessionFrame = ({ frameRef, address, title, viewIndex, viewCount, isPlaying, secondsBetweenViews }: SessionFrameProps): ReactNode => (
	<iframe
		ref={frameRef}
		className={SESSION_FRAME_CLASS}
		src={address}
		sandbox="allow-scripts"
		allow="autoplay"
		referrerPolicy="no-referrer"
		title={title}
		data-view-index={viewIndex}
		data-view-count={viewCount}
		data-playing={isPlaying}
		data-seconds-between-views={secondsBetweenViews}
	/>
);
