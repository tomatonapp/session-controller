/** The countdown before the first tick. */
import { describe, expect, it } from 'vitest';
import { countdownAt, countdownSecondsOf, makeCountdown, nextCountAtOf } from '../countdown.ts';

describe('countdownSecondsOf', () => {
	it.each([
		[5000, 5],
		[4001, 5],
		[4000, 4],
		[1, 1],
		[0, undefined],
		[-20, undefined],
	])('shows %s ms left as %s', (millisecondsLeft, seconds) => {
		expect(countdownSecondsOf(millisecondsLeft)).toBe(seconds);
	});
});

describe('makeCountdown', () => {
	it('counts from the moment it is told, on the page\'s clock', () => {
		expect(makeCountdown({ millisecondsUntilStart: 5000, now: 700 })).toEqual({ startsAt: 5700, seconds: 5 });
	});

	it('is none once the ticks have begun, wherever the clock stands', () => {
		expect(makeCountdown({ millisecondsUntilStart: 0, now: 700 })).toBeUndefined();
		expect(makeCountdown({ millisecondsUntilStart: 0, now: 700.9 })).toBeUndefined();
	});
});

describe('nextCountAtOf', () => {
	it.each([700, 700.1, 123_456.789])('takes the countdown made at %s down by one each time, to none', (now) => {
		const seconds: Array<number | undefined> = [];
		let countdown = makeCountdown({ millisecondsUntilStart: 5000, now });
		while (countdown !== undefined) {
			seconds.push(countdown.seconds);
			countdown = countdownAt({ startsAt: countdown.startsAt, now: nextCountAtOf(countdown) });
		}
		expect(seconds).toEqual([5, 4, 3, 2, 1]);
	});
});
