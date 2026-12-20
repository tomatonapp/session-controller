/**
 * The site's end of the messenger on the page: sending a message to the
 * frame, and taking what the frame sends.
 */
import { type RefObject, useEffect, useRef } from 'react';
import { type MessageToFrame, type MessageToSite, readMessageToSite } from './messages.ts';

/**
 * Sends `message` to the document the frame holds; nothing while there is
 * none. It is posted to `'*'`, since the frame has no origin to name (it is
 * sandboxed without `allow-same-origin`), and so reaches whatever document
 * the frame holds: that is why the page's policy lets the frame hold the
 * sandbox's documents and nothing else (`frame-src`), and why nothing is
 * sent that the actor it is for may not see.
 */
export const tellFrame = ({ frame, message }: { readonly frame: HTMLIFrameElement | null; readonly message: MessageToFrame }): void => {
	frame?.contentWindow?.postMessage(message, '*');
};

/** The message a `message` event of the page brings from the frame whose window is `frameWindow`, read for its shape before anything is done with it, since the frame runs code nobody reviewed; undefined for one from anywhere else, and for anything that is not one of the frame's messages. */
export const messageFromFrameOf = ({ source, data, frameWindow }: { readonly source: unknown; readonly data: unknown; readonly frameWindow: unknown }): MessageToSite | undefined =>
	frameWindow !== undefined && frameWindow !== null && source === frameWindow ? readMessageToSite(data) : undefined;

/** Calls `react` with each message the frame in `frameRef` sends (`messageFromFrameOf`); any other message of the page is left alone. */
export const useFrameMessages = ({ frameRef, react }: { readonly frameRef: RefObject<HTMLIFrameElement | null>; readonly react: (message: MessageToSite) => void }): void => {
	const latest = useRef(react);
	latest.current = react;
	useEffect(() => {
		const onMessage = (event: MessageEvent): void => {
			const message = messageFromFrameOf({ source: event.source, data: event.data, frameWindow: frameRef.current?.contentWindow });
			if (message !== undefined) {
				latest.current(message);
			}
		};
		window.addEventListener('message', onMessage);
		return () => window.removeEventListener('message', onMessage);
	}, [frameRef]);
};
