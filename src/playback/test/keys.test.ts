/** The keys: what each asks the playback to do, unless the focused control uses it itself, and what that control is, by its tag and role. */
import { describe, expect, it } from 'vitest';
import { commandOfKey, type FocusedElement, focusKindOfElement } from '../keys.ts';

/** An element of `tag`, with nothing else said of it unless `changes` says it. */
const elementOf = (tag: string, changes: Partial<FocusedElement> = {}): FocusedElement => ({ tag, type: '', role: '', isEditable: false, isInDialog: false, ...changes });

describe('commandOfKey', () => {
	it('plays and pauses with space, goes from view to view with the arrows, and goes to the ends with Home and End', () => {
		expect(commandOfKey({ key: ' ', focusKind: 'other' })).toBe('togglePlaying');
		expect(commandOfKey({ key: 'ArrowLeft', focusKind: 'other' })).toBe('previous');
		expect(commandOfKey({ key: 'ArrowRight', focusKind: 'button' })).toBe('next');
		expect(commandOfKey({ key: 'Home', focusKind: 'other' })).toBe('first');
		expect(commandOfKey({ key: 'End', focusKind: 'other' })).toBe('last');
		expect(commandOfKey({ key: 'a', focusKind: 'other' })).toBeUndefined();
	});

	it('leaves a key to the control that uses it: space to a button, the arrows to the slider, all to a choice, a text and a dialog', () => {
		expect(commandOfKey({ key: ' ', focusKind: 'button' })).toBeUndefined();
		expect(commandOfKey({ key: 'ArrowLeft', focusKind: 'slider' })).toBeUndefined();
		expect(commandOfKey({ key: ' ', focusKind: 'slider' })).toBe('togglePlaying');
		for (const focusKind of ['choice', 'text', 'reading'] as const) {
			expect(commandOfKey({ key: ' ', focusKind })).toBeUndefined();
			expect(commandOfKey({ key: 'End', focusKind })).toBeUndefined();
		}
	});
});

describe('focusKindOfElement', () => {
	it('knows a slider by its role, as a div with a thumb is drawn, or as a range input', () => {
		expect(focusKindOfElement(elementOf('div', { role: 'slider' }))).toBe('slider');
		expect(focusKindOfElement(elementOf('input', { type: 'range' }))).toBe('slider');
	});

	it('knows a choice by its role, as a selector drawn as a button and its list are, or as a select', () => {
		for (const role of ['combobox', 'listbox', 'option']) {
			expect(focusKindOfElement(elementOf('button', { role })), role).toBe('choice');
		}
		expect(focusKindOfElement(elementOf('select'))).toBe('choice');
	});

	it('takes a toggle, a switch and a checkbox for a button, whose key is space', () => {
		expect(focusKindOfElement(elementOf('button'))).toBe('button');
		expect(focusKindOfElement(elementOf('input', { type: 'checkbox', role: 'switch' }))).toBe('button');
		expect(focusKindOfElement(elementOf('a', { role: 'button' }))).toBe('button');
	});

	it('takes a field and editable text for text, and anything else for nothing in particular', () => {
		expect(focusKindOfElement(elementOf('input', { type: 'text' }))).toBe('text');
		expect(focusKindOfElement(elementOf('textarea'))).toBe('text');
		expect(focusKindOfElement(elementOf('div', { isEditable: true }))).toBe('text');
		expect(focusKindOfElement(elementOf('body'))).toBe('other');
		expect(focusKindOfElement(elementOf('a'))).toBe('other');
	});

	it('leaves every key to anything in a dialog the page opened, its buttons included', () => {
		expect(focusKindOfElement(elementOf('h2', { isInDialog: true }))).toBe('reading');
		expect(focusKindOfElement(elementOf('button', { isInDialog: true }))).toBe('reading');
	});
});
