/**
 * The keys of the site's page: space plays and pauses, the left and right
 * arrows go to the view before and the next, and Home and End go to the
 * first and the latest view, unless what has the focus uses the key itself.
 * A key pressed while the frame has the focus does not reach the page: the
 * frame is another document, and passing its keys on would be a message of
 * its own, which there is not.
 */
import { useEffect, useRef } from 'react';
import type { PlaybackCommand } from './playback.ts';

/** What has the focus when a key is pressed: a control that uses the key itself, a button, something the page shows in a dialog (its description), which scrolls with the keys, or anything else. */
export type FocusKind = 'slider' | 'choice' | 'text' | 'button' | 'reading' | 'other';

/** What a key asks the playback to do; nothing for a key the focused control uses itself (space on a button, the arrows on the slider, every key in a choice, a text field or a dialog). */
export const commandOfKey = ({ key, focusKind }: { readonly key: string; readonly focusKind: FocusKind }): PlaybackCommand | undefined => {
	if (focusKind === 'choice' || focusKind === 'text' || focusKind === 'reading') {
		return undefined;
	}
	if (key === ' ') {
		return focusKind === 'button' ? undefined : 'togglePlaying';
	}
	if (focusKind === 'slider') {
		return undefined;
	}
	const commands: Readonly<Record<string, PlaybackCommand>> = { ArrowLeft: 'previous', ArrowRight: 'next', Home: 'first', End: 'last' };
	return commands[key];
};

/** What the keys read of the focused element: its tag in lowercase, an input's type, its role, whether its text can be edited, and whether it is in a dialog. */
export type FocusedElement = {
	readonly tag: string;
	readonly type: string;
	readonly role: string;
	readonly isEditable: boolean;
	readonly isInDialog: boolean;
};

/** The roles of a choice, whose keys move among its options: a selector's trigger and its list. */
const CHOICE_ROLES: ReadonlySet<string> = new Set(['combobox', 'listbox', 'option']);

/** The roles of a button, whose key is space: a toggle and a switch among them. */
const BUTTON_ROLES: ReadonlySet<string> = new Set(['button', 'switch', 'checkbox']);

/** What has the focus, as far as the keys are concerned, by the element's tag and role: a slider drawn as a `div` with a thumb is a slider, and a selector drawn as a button is a choice. Anything in a dialog is being read. */
export const focusKindOfElement = ({ tag, type, role, isEditable, isInDialog }: FocusedElement): FocusKind => {
	if (isInDialog) {
		return 'reading';
	}
	if (role === 'slider' || (tag === 'input' && type === 'range')) {
		return 'slider';
	}
	if (tag === 'select' || CHOICE_ROLES.has(role)) {
		return 'choice';
	}
	if (BUTTON_ROLES.has(role) || tag === 'button' || (tag === 'input' && (type === 'checkbox' || type === 'radio'))) {
		return 'button';
	}
	return tag === 'input' || tag === 'textarea' || isEditable ? 'text' : 'other';
};

/** What the keys read of `element`. */
const focusedElementOf = (element: HTMLElement): FocusedElement => ({
	tag: element.tagName.toLowerCase(),
	type: element instanceof HTMLInputElement ? element.type : '',
	role: element.getAttribute('role') ?? '',
	isEditable: element.isContentEditable,
	isInDialog: element.closest('dialog, [role="dialog"], [role="alertdialog"]') !== null,
});

/** What has the focus when a key is pressed on `target`. */
export const focusKindOf = (target: EventTarget | null): FocusKind => (target instanceof HTMLElement ? focusKindOfElement(focusedElementOf(target)) : 'other');

/** What the keys tell whoever listens: a command for the playback. */
export type KeyHandlers = {
	readonly onCommand: (command: PlaybackCommand) => void;
};

/** Listens to the keys of the page while the session controller is on it. */
export const useKeys = (handlers: KeyHandlers): void => {
	const latest = useRef(handlers);
	latest.current = handlers;
	useEffect(() => {
		const onKeyDown = (event: KeyboardEvent): void => {
			const command = event.altKey || event.ctrlKey || event.metaKey ? undefined : commandOfKey({ key: event.key, focusKind: focusKindOf(event.target) });
			if (command !== undefined) {
				event.preventDefault();
				latest.current.onCommand(command);
			}
		};
		document.addEventListener('keydown', onKeyDown);
		return () => document.removeEventListener('keydown', onKeyDown);
	}, []);
};
