/** The messages of an async room's socket: written by one end, and read by the other for their type and shape. */
import { describe, expect, it } from 'vitest';
import { asyncSessionOf, waitingAsyncSessionOf } from '../../test/async_sessions.ts';
import { asyncActionMessageOf, asyncSessionMessageOf, asyncViewMessageOf, readAsyncActionMessage, readAsyncRoomMessage } from '../async_room_messages.ts';

/** The text a socket's message holds: `message` as JSON. */
const sent = (message: unknown): string => JSON.stringify(message);

const SESSION = asyncSessionMessageOf(asyncSessionOf());
const VIEW = asyncViewMessageOf({ elapsedMilliseconds: 120, view: { places: [3, 4] } });

/** `message` without `field`. */
const without = ({ message, field }: { readonly message: object; readonly field: string }): object => Object.fromEntries(Object.entries(message).filter(([name]) => name !== field));

describe('the messages of the room', () => {
	it('are the session and the view, each with its type', () => {
		expect(SESSION).toEqual({ type: 'asyncSession', ...asyncSessionOf() });
		expect(VIEW).toEqual({ type: 'asyncView', elapsedMilliseconds: 120, view: { places: [3, 4] } });
	});
});

describe('readAsyncRoomMessage', () => {
	it.each([
		['a session that goes on', SESSION],
		['a session that waits for its first tick, for the audience', asyncSessionMessageOf(waitingAsyncSessionOf({ actorIndex: -1 }))],
		['a session with its result', asyncSessionMessageOf(asyncSessionOf({ result: [3, -5] }))],
		['the revealed view of a session that is over', asyncSessionMessageOf(asyncSessionOf({ actorIndex: -2, result: [3, -5] }))],
		['a session that failed', asyncSessionMessageOf(asyncSessionOf({ failed: { elapsedMilliseconds: 90 } }))],
		['a view', VIEW],
		['a view that is null', asyncViewMessageOf({ elapsedMilliseconds: 120, view: null })],
	])('reads %s as the room wrote it', (_, message) => {
		expect(readAsyncRoomMessage(sent(message))).toEqual(message);
	});

	it('keeps only the fields the messages declare', () => {
		expect(readAsyncRoomMessage(sent({ ...SESSION, sentAt: 12 }))).toEqual(SESSION);
		expect(readAsyncRoomMessage(sent({ ...VIEW, sentAt: 12 }))).toEqual(VIEW);
	});

	it.each(['type', 'actorIndex', 'sessionMilliseconds', 'elapsedMilliseconds', 'millisecondsUntilStart', 'view'])('passes over a session with no %s', (field) => {
		expect(readAsyncRoomMessage(sent(without({ message: SESSION, field })))).toBeUndefined();
	});

	it.each(['type', 'elapsedMilliseconds', 'view'])('passes over a view with no %s', (field) => {
		expect(readAsyncRoomMessage(sent(without({ message: VIEW, field })))).toBeUndefined();
	});

	it.each([
		['data that is not text', new Uint8Array([1])],
		['text that is not JSON', '{"type":'],
		['another type', sent({ ...SESSION, type: 'liveSession' })],
		['an actor index below -2', sent({ ...SESSION, actorIndex: -3 })],
		['a length that is not a number', sent({ ...SESSION, sessionMilliseconds: '60000' })],
		['a time below 0', sent({ ...SESSION, elapsedMilliseconds: -30 })],
		['a time until the start that is not a whole number', sent({ ...SESSION, millisecondsUntilStart: 0.5 })],
		['a result that is not whole numbers', sent({ ...SESSION, result: [1.5] })],
		['a failed that says no time', sent({ ...SESSION, failed: {} })],
		['a view whose time is not a number', sent({ ...VIEW, elapsedMilliseconds: null })],
	])('passes over %s', (_, data) => {
		expect(readAsyncRoomMessage(data)).toBeUndefined();
	});
});

describe('readAsyncActionMessage', () => {
	it('reads the action a page writes, and nothing else of what it says', () => {
		const message = asyncActionMessageOf({ step: 1 });
		expect(message).toEqual({ type: 'action', action: { step: 1 } });
		expect(readAsyncActionMessage(sent({ ...message, actorIndex: 2 }))).toEqual(message);
	});

	it.each([
		['data that is not text', new Uint8Array([1])],
		['text that is not JSON', 'action'],
		['another type', sent({ type: 'ready', version: 1 })],
		['no action', sent({ type: 'action' })],
		['an action that is not an object', sent({ type: 'action', action: [1] })],
	])('passes over %s', (_, data) => {
		expect(readAsyncActionMessage(data)).toBeUndefined();
	});
});
