/**
 * The countdown before an async session's first tick, counted on the page's
 * own clock, so that the page's clock and the room's need not agree. Every
 * time here is in milliseconds on it.
 */

const SECOND_MILLISECONDS = 1000;

export type Countdown = {
	/** When the first tick is to begin: a whole number, so that the time left at each change of the number is no fraction more than its seconds. */
	readonly startsAt: number;
	/** The number shown: the whole seconds left, from 1. */
	readonly seconds: number;
};

/** The seconds shown with `millisecondsLeft` until the first tick: rounded up, so that the last second is shown as 1; undefined once none are left. */
export const countdownSecondsOf = (millisecondsLeft: number): number | undefined => (millisecondsLeft <= 0 ? undefined : Math.ceil(millisecondsLeft / SECOND_MILLISECONDS));

/** The countdown to `startsAt` as it stands at `now`; undefined once it is over. */
export const countdownAt = ({ startsAt, now }: { readonly startsAt: number; readonly now: number }): Countdown | undefined => {
	const seconds = countdownSecondsOf(startsAt - now);
	return seconds === undefined ? undefined : { startsAt, seconds };
};

/** The countdown of a session told at `now` to start in `millisecondsUntilStart`; undefined for one whose ticks have begun. */
export const makeCountdown = ({ millisecondsUntilStart, now }: { readonly millisecondsUntilStart: number; readonly now: number }): Countdown | undefined =>
	countdownAt({ startsAt: Math.floor(now + millisecondsUntilStart), now });

/** When the number shown changes next: to the one below, or from 1 to none. */
export const nextCountAtOf = ({ startsAt, seconds }: Countdown): number => startsAt - (seconds - 1) * SECOND_MILLISECONDS;
