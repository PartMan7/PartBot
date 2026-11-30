import { readFileSync } from 'node:fs';

import { abilities, items, moves, pokedex } from '@/ps/datacenters';
import { type DICTIONARY, ScrabbleMods } from '@/ps/games/scrabble/constants';
import { CRAZYMONS_SCORING, POKEMON_SCORING, ScrabbleModData } from '@/ps/games/scrabble/mods';
import { fsPath } from '@/utils/fsPath';

import type { WordScore } from '@/ps/games/scrabble/types';

// The word lists are huge; load each only when first needed
const dictionaries: Partial<Record<DICTIONARY, Set<string>>> = {};

function getDictionary(dict: DICTIONARY): Set<string> {
	return (dictionaries[dict] ??= new Set(
		readFileSync(fsPath('static', 'words', `${dict}.txt`), 'utf8')
			.trimEnd()
			.split('\n')
	));
}

function isPokeWord(word: string): boolean {
	if (word in abilities) return true;
	if (word in items) return true;
	if (word in moves) return true;
	if (word in pokedex) return true;
	return false;
}

export function checkWord(word: string, appliedMod: ScrabbleMods | null): WordScore | null {
	const mod = appliedMod ?? ScrabbleMods.CSW24;
	const modData = ScrabbleModData[mod];
	const dictionary = getDictionary(modData.dict);
	let query = word.toLowerCase();
	switch (mod) {
		case ScrabbleMods.POKEMON:
		case ScrabbleMods.CRAZYMONS: {
			if (isPokeWord(query)) {
				if (mod === ScrabbleMods.POKEMON) return POKEMON_SCORING;
				if (mod === ScrabbleMods.CRAZYMONS) return CRAZYMONS_SCORING;
			}
			break;
		}
		case ScrabbleMods.CLABBERS: {
			query = query.split('').sort().join('');
			break;
		}
	}
	if (dictionary.has(query)) return [1, 0];
	return null;
}
