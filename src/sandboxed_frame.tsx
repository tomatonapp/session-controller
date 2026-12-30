/**
 * The frame that holds an app's frontend on the site's page, whatever the
 * app's type: what the frame may do is said here and nowhere else, which is
 * to run scripts and play sound, and nothing more.
 */
import type { ReactNode, RefObject } from 'react';

export type SandboxedFrameProps = {
	/** Where the messenger finds the frame, to send to it and to take what it sends from its window alone. */
	readonly frameRef: RefObject<HTMLIFrameElement | null>;
	/** The address of the frame's page: the app's frontend on the sandbox. */
	readonly address: string;
	/** The frame's title, the app's in the person's locale. */
	readonly title: string;
};

/** The class of the frame, by which the page's styles and a browser check find it. */
export const SESSION_FRAME_CLASS = 'session-frame';

/** Attributes of an element that say something to whoever reads the page, and do nothing: one that is undefined is left out. */
type DataAttributes = { readonly [name: `data-${string}`]: string | number | boolean | undefined };

/** The app's frontend at `address`, sandboxed, with `dataAttributes` saying where its session is. */
export const SandboxedFrame = ({ frameRef, address, title, dataAttributes }: SandboxedFrameProps & { readonly dataAttributes: DataAttributes }): ReactNode => (
	<iframe
		ref={frameRef}
		className={SESSION_FRAME_CLASS}
		src={address}
		sandbox="allow-scripts"
		allow="autoplay"
		referrerPolicy="no-referrer"
		title={title}
		{...dataAttributes}
	/>
);
