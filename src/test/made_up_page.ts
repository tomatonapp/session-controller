/**
 * A page made up for the tests of the hooks, where Node has no browser: it
 * has a window that listens for messages, and React draws a component on it
 * that draws no element, so that its effects run as on a page. The clock and
 * the timers are vitest's fake ones.
 */
import { act, createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { vi } from 'vitest';

type Listener = (event: unknown) => void;

/** What React asks of the element it draws into: to be one, and to be listened on. */
const makeContainer = () => {
	const ownerDocument = { nodeType: 9, addEventListener: () => undefined, removeEventListener: () => undefined };
	return { nodeType: 1, nodeName: 'DIV', tagName: 'DIV', namespaceURI: 'http://www.w3.org/1999/xhtml', ownerDocument, addEventListener: () => undefined, removeEventListener: () => undefined };
};

/** Puts a window on the page, which vitest's `unstubAllGlobals` takes away; gives what brings it an event. */
const putWindow = () => {
	const listeners = new Map<string, Set<Listener>>();
	vi.stubGlobal('window', {
		addEventListener: (type: string, listener: Listener) => listeners.set(type, (listeners.get(type) ?? new Set()).add(listener)),
		removeEventListener: (type: string, listener: Listener) => listeners.get(type)?.delete(listener),
		// React looks for frames around what has the focus.
		HTMLIFrameElement: class {},
	});
	return ({ type, event }: { readonly type: string; readonly event: unknown }): void => {
		for (const listener of [...(listeners.get(type) ?? [])]) {
			listener(event);
		}
	};
};

/** Draws a component that calls `useHook`, on a page of its own: what the hook last gave, what draws it again, brings the page a `message` event, lets `milliseconds` pass and takes the component away. */
export const drawHook = async <Values>(useHook: () => Values) => {
	vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
	const bring = putWindow();
	const given: { current: Values | undefined } = { current: undefined };
	const Page = () => {
		given.current = useHook();
		return null;
	};
	const root = createRoot(makeContainer() as unknown as HTMLElement);
	const draw = (): Promise<void> => act(async () => root.render(createElement(Page)));
	await draw();
	return {
		valuesNow: (): Values => given.current as Values,
		draw,
		/** Does `change`, and lets React draw what it changed. */
		doing: (change: () => void): Promise<void> => act(async () => change()),
		bringMessage: (event: { readonly source: unknown; readonly data: unknown }): Promise<void> => act(async () => bring({ type: 'message', event })),
		pass: (milliseconds: number): Promise<void> => act(async () => void (await vi.advanceTimersByTimeAsync(milliseconds))),
		remove: (): Promise<void> => act(async () => root.unmount()),
	};
};
