/** Whether two types are the same: checked by the compiler, as `npm run typecheck` runs it over the tests. */
import { describe, expect, it } from 'vitest';
import type { IsSameType } from '../same_type.ts';

type Declared = { readonly scene: number; readonly result?: ReadonlyArray<number> };

describe('IsSameType', () => {
	it('is true for the same type, written out again', () => {
		const same: IsSameType<Declared, { readonly scene: number; readonly result?: ReadonlyArray<number> }> = true;
		expect(same).toBe(true);
	});

	it('is false for a field left out, a field optional in one and required in the other, a field of another type, and a field more', () => {
		const differences: ReadonlyArray<false> = [
			false satisfies IsSameType<Declared, { readonly scene: number }>,
			false satisfies IsSameType<Declared, { readonly scene: number; readonly result: ReadonlyArray<number> }>,
			false satisfies IsSameType<Declared, { readonly scene: string; readonly result?: ReadonlyArray<number> }>,
			false satisfies IsSameType<Declared, { readonly scene: number; readonly result?: ReadonlyArray<number>; readonly more: boolean }>,
		];
		expect(differences).toEqual([false, false, false, false]);
	});
});
