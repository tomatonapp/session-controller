/** What the package gives to code outside it: its entries, each built for an installed package and read from its sources where it is linked. */
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import packageJson from '../../package.json' with { type: 'json' };
import * as sessionController from '../index.ts';

describe('@tomatonapp/session-controller', () => {
	it('exports the hook a page calls and the frame, the one element it draws, for a sync room and for an async one, and the hook that plays an async session back', () => {
		expect(Object.keys(sessionController)).toEqual(expect.arrayContaining(['useSessionController', 'SessionFrame', 'useAsyncSessionController', 'AsyncSessionFrame', 'useAsyncPlayback']));
	});

	it("has four entries, the session controller and its three files that hold nothing of the browser; each names its built files, and its sources under the condition `tomatonapp-sources`", () => {
		expect(packageJson.exports).toEqual({
			'.': { 'tomatonapp-sources': './src/index.ts', types: './dist/index.d.ts', default: './dist/index.js' },
			'./messages': { 'tomatonapp-sources': './src/messenger/messages.ts', types: './dist/messenger/messages.d.ts', default: './dist/messenger/messages.js' },
			'./live-session-message': {
				'tomatonapp-sources': './src/room_socket/live_session_message.ts',
				types: './dist/room_socket/live_session_message.d.ts',
				default: './dist/room_socket/live_session_message.js',
			},
			'./async-room-messages': {
				'tomatonapp-sources': './src/room_socket/async_room_messages.ts',
				types: './dist/room_socket/async_room_messages.d.ts',
				default: './dist/room_socket/async_room_messages.js',
			},
		});
		const sources = Object.values(packageJson.exports).map((targets) => fileURLToPath(new URL(`../.${targets['tomatonapp-sources']}`, import.meta.url)));
		expect(sources.filter((file) => !existsSync(file))).toEqual([]);
	});

	it('is installed as what its build writes, and nothing else', () => {
		expect(packageJson.files).toEqual(['dist']);
	});
});
