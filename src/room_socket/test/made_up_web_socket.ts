/** What the tests of the connections over a WebSocket share: a WebSocket made up for them, and letting a connection do its work on vitest's fake timers. */
import type * as Socket from 'effect/socket/Socket';
import { vi } from 'vitest';

/** The `readyState` of a WebSocket, as the browser numbers them. */
const CONNECTING = 0;
const OPEN = 1;
const CLOSED = 3;

/** A WebSocket made up for a test: the test opens it, has it bring a message and closes it, and reads what was sent on it and whether the connection closed it. */
export class MadeUpWebSocket implements Socket.WebSocketLike {
	readyState = CONNECTING;
	isClosedByConnection = false;
	readonly sent: Array<unknown> = [];
	readonly address: string;
	readonly #listeners = new Map<string, Set<(event: Socket.WebSocketEvent) => void>>();

	constructor(address: string) {
		this.address = address;
	}

	addEventListener(type: string, listener: (event: Socket.WebSocketEvent) => void): void {
		this.#listeners.set(type, (this.#listeners.get(type) ?? new Set()).add(listener));
	}

	removeEventListener(type: string, listener: (event: Socket.WebSocketEvent) => void): void {
		this.#listeners.get(type)?.delete(listener);
	}

	send(data: unknown): void {
		this.sent.push(data);
	}

	close(): void {
		this.isClosedByConnection = true;
		this.readyState = CLOSED;
	}

	/** Tells each listener of `type` that `event` happened. */
	#tell({ type, event }: { readonly type: string; readonly event: Socket.WebSocketEvent }): void {
		for (const listener of [...(this.#listeners.get(type) ?? [])]) {
			listener(event);
		}
	}

	/** The room took the socket. */
	opens(): void {
		this.readyState = OPEN;
		this.#tell({ type: 'open', event: { type: 'open' } });
	}

	/** The room sent `text`. */
	brings(text: string): void {
		this.#tell({ type: 'message', event: { type: 'message', data: text } });
	}

	/** The room closed the socket, or it was lost. */
	closes(): void {
		this.readyState = CLOSED;
		this.#tell({ type: 'close', event: { type: 'close', code: 1006 } });
	}
}

/** Lets the connection do what woke it, and `milliseconds` pass. */
export const settled = async (milliseconds = 0): Promise<void> => {
	await vi.advanceTimersByTimeAsync(milliseconds);
};
