/**
 * The site's end of the messenger on the page: sending a message to the
 * frame, and taking what the frame sends.
 */
import { type RefObject, useEffect, useRef } from 'react';
import { type AsyncMessageToFrame, type AsyncMessageToSite, readAsyncMessageToSite } from './async_messages.ts';
import { type MessageToFrame, type MessageToSite, readMessageToSite } from './messages.ts';

/**
 * Sends `message` to the document the frame holds; nothing while there is
 * none. It is posted to `'*'`, since the frame has no origin to name (it is
 * sandboxed without `allow-same-origin`), and so reaches whatever document
 * the frame holds: that is why the page's policy lets the frame hold the
 * sandbox's documents and nothing else (`frame-src`), and why nothing is
 * sent that the actor it is for may not see.
 */
export const tellFrame = ({ frame, message }: { readonly frame: HTMLIFrameElement | null; readonly message: MessageToFrame | AsyncMessageToFrame }): void => {
	frame?.contentWindow?.postMessage(message, '*');
};

/** A `message` event of the page, and the window of the frame a message is taken from. */
type PageMessage = { readonly source: unknown; readonly data: unknown; readonly frameWindow: unknown };

/** Whether a `message` event of the page comes from the frame's window: not from anywhere else, nor while the frame has none. */
const isFromFrame = ({ source, frameWindow }: Pick<PageMessage, 'source' | 'frameWindow'>): boolean => frameWindow !== undefined && frameWindow !== null && source === frameWindow;

/** The message a `message` event of the page brings from the frame whose window is `frameWindow`, read for its shape before anything is done with it, since the frame runs code nobody reviewed; undefined for one from anywhere else, and for anything that is not one of the frame's messages. */
export const messageFromFrameOf = ({ source, data, frameWindow }: PageMessage): MessageToSite | undefined => (isFromFrame({ source, frameWindow }) ? readMessageToSite(data) : undefined);

/** `messageFromFrameOf` for the frame of an async app. */
export const asyncMessageFromFrameOf = ({ source, data, frameWindow }: PageMessage): AsyncMessageToSite | undefined => (isFromFrame({ source, frameWindow }) ? readAsyncMessageToSite(data) : undefined);

type FrameRef = RefObject<HTMLIFrameElement | null>;

/** Calls `react` with each message `messageOf` finds in a `message` event of the page, given the window of the frame in `frameRef`. */
const useMessagesOfFrame = <Message>({
	frameRef,
	messageOf,
	react,
}: {
	readonly frameRef: FrameRef;
	readonly messageOf: (pageMessage: PageMessage) => Message | undefined;
	readonly react: (message: Message) => void;
}): void => {
	const latest = useRef(react);
	latest.current = react;
	useEffect(() => {
		const onMessage = (event: MessageEvent): void => {
			const message = messageOf({ source: event.source, data: event.data, frameWindow: frameRef.current?.contentWindow });
			if (message !== undefined) {
				latest.current(message);
			}
		};
		window.addEventListener('message', onMessage);
		return () => window.removeEventListener('message', onMessage);
	}, [frameRef, messageOf]);
};

/** Calls `react` with each message the frame in `frameRef` sends (`messageFromFrameOf`); any other message of the page is left alone. */
export const useFrameMessages = ({ frameRef, react }: { readonly frameRef: FrameRef; readonly react: (message: MessageToSite) => void }): void =>
	useMessagesOfFrame({ frameRef, messageOf: messageFromFrameOf, react });

/** `useFrameMessages` for the frame of an async app. */
export const useAsyncFrameMessages = ({ frameRef, react }: { readonly frameRef: FrameRef; readonly react: (message: AsyncMessageToSite) => void }): void =>
	useMessagesOfFrame({ frameRef, messageOf: asyncMessageFromFrameOf, react });
