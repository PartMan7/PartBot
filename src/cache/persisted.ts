import { FlatCache } from 'flat-cache';

import { fsPath } from '@/utils/fsPath';

import type { UGOPoints } from '@/cache/ugo';
import type { GamesList } from '@/ps/games/types';
import type { UGOBoardGames } from '@/ps/specialEvents/constants';

type CacheTypes = {
	gameId: number;
	pasteId: number;
	openGames: { gameType: GamesList; id: string; roomid: string }[];
	ugoCap: Record<string, Partial<Record<UGOBoardGames, number>>>;
	ugoPoints: Record<string, { name: string; points: Partial<UGOPoints> }>;
	xkcdLastProcessedIndex: number;
	colorCompatibleMasks: Record<string, number[]>;
};

const defaults: CacheTypes = {
	gameId: 0,
	pasteId: 0,
	openGames: [],
	ugoCap: {},
	ugoPoints: {},
	xkcdLastProcessedIndex: -1,
	colorCompatibleMasks: {},
};

export type Cache<T> = {
	get(): T;
	set(arg: T): void;
};

export function usePersistedCache<T extends keyof CacheTypes>(cacheKey: T): Cache<CacheTypes[T]> {
	const cacheId = `cache-${cacheKey}.json`;
	const flatCache = new FlatCache({ cacheId, cacheDir: fsPath('cache', 'flat-cache') });
	flatCache.load(cacheId);

	const get = (): CacheTypes[T] => {
		const stored = flatCache.get<CacheTypes[T]>('value');
		if (typeof stored === 'undefined') {
			flatCache.set('value', defaults[cacheKey]);
			return defaults[cacheKey];
		} else return stored;
	};
	const set = (value: CacheTypes[T]): void => {
		flatCache.set('value', value);
		flatCache.save();
	};

	return { get, set };
}

export function useTempPersistedCache<T>(key: string, defaultValue?: T): Cache<T | undefined> {
	const cacheId = `temp-${key}.json`;
	const flatCache = new FlatCache({ cacheId, cacheDir: fsPath('cache', 'flat-cache') });
	flatCache.load(cacheId);

	const get = (): T | undefined => {
		const stored = flatCache.get<T | undefined>('value');
		if (typeof stored === 'undefined') {
			if (typeof defaultValue !== 'undefined') {
				flatCache.set('value', defaultValue);
				return defaultValue;
			}
			return undefined;
		}
		return stored;
	};
	const set = (value: T | undefined): void => {
		flatCache.set('value', value);
		flatCache.save();
	};

	return { get, set };
}
