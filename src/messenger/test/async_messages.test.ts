/**
 * The messages of an async app: what the site takes of what the frame sends,
 * and that the types say what a frontend is written against. That is
 * `lantern_messages.ts`, the file generated for a small async app
 * (`tomaton-app-types`), copied as it is, so that this package needs no
 * other: `npm run typecheck` compares the two.
 */
import { describe, expect, it } from 'vitest';
import type { IsSameType } from '../../same_type.ts';
import { type AsyncMessageToFrame, type AsyncMessageToSite, type AsyncShowMessage, readAsyncMessageToSite } from '../async_messages.ts';
import type * as Lantern from './lantern_messages.ts';

describe('readAsyncMessageToSite', () => {
	it('takes ready of the version it speaks, and an action, with nothing else of the message', () => {
		expect(readAsyncMessageToSite({ type: 'ready', version: 1 })).toEqual({ type: 'ready', version: 1 });
		expect(readAsyncMessageToSite({ type: 'action', action: { step: 1 }, actorIndex: 1 })).toEqual({ type: 'action', action: { step: 1 } });
	});

	it('leaves alone a shown, which an async app has none of', () => {
		expect(readAsyncMessageToSite({ type: 'shown', showNumber: 1 })).toBeUndefined();
	});

	it.each([[undefined], ['ready'], [{ type: 'ready' }], [{ type: 'ready', version: 2 }], [{ type: 'action' }], [{ type: 'action', action: 3 }], [{ type: 'show', view: 1 }]])('leaves %j alone', (data) => {
		expect(readAsyncMessageToSite(data)).toBeUndefined();
	});
});

describe('the two ends of the messages', () => {
	it('say the same, with the app\'s own types in the site\'s', () => {
		const agreements: ReadonlyArray<true> = [
			true satisfies IsSameType<AsyncMessageToFrame<Lantern.View, Lantern.Strings>, Lantern.MessageToFrame>,
			true satisfies IsSameType<AsyncMessageToSite<Lantern.TomatonAction>, Lantern.MessageToSite>,
		];
		expect(agreements).toEqual([true, true]);
	});

	it('would not, were a field the site sends not in the generated types', () => {
		const isSame: IsSameType<AsyncShowMessage<Lantern.View>, Omit<Lantern.ShowMessage, 'isSoundOn'>> = false;
		expect(isSame).toBe(false);
	});
});
