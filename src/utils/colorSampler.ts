import '@/globals';

import { usePersistedCache } from '@/cache/persisted';
import { HexToOklch, StringToHex, normalizeHue } from '@/utils/color';
import { Logger } from '@/utils/logger';

import type { Hex, Oklch } from '@/utils/color';

export const TypeColors = {
	Bug: { hex: StringToHex('#669136')!, image: 'bug.png', name: 'Bug' },
	Dark: { hex: StringToHex('#473E58')!, image: 'dark.png', name: 'Dark' },
	Dragon: { hex: StringToHex('#3342A7')!, image: 'dragon.png', name: 'Dragon' },
	Electric: { hex: StringToHex('#BF8A3B')!, image: 'electric.png', name: 'Electric' },
	Fairy: { hex: StringToHex('#AC629D')!, image: 'fairy.png', name: 'Fairy' },
	Fighting: { hex: StringToHex('#B85526')!, image: 'fighting.png', name: 'Fighting' },
	Fire: { hex: StringToHex('#AC311C')!, image: 'fire.png', name: 'Fire' },
	Flying: { hex: StringToHex('#4C70BD')!, image: 'flying.png', name: 'Flying' },
	Ghost: { hex: StringToHex('#4B2F77')!, image: 'ghost.png', name: 'Ghost' },
	Grass: { hex: StringToHex('#3C8728')!, image: 'grass.png', name: 'Grass' },
	Ground: { hex: StringToHex('#8B512D')!, image: 'ground.png', name: 'Ground' },
	Ice: { hex: StringToHex('#3E8798')!, image: 'ice.png', name: 'Ice' },
	Normal: { hex: StringToHex('#83867E')!, image: 'normal.png', name: 'Normal' },
	Poison: { hex: StringToHex('#663880')!, image: 'poison.png', name: 'Poison' },
	Psychic: { hex: StringToHex('#AB3654')!, image: 'psychic.png', name: 'Psychic' },
	Rock: { hex: StringToHex('#726632')!, image: 'rock.png', name: 'Rock' },
	Steel: { hex: StringToHex('#3A6480')!, image: 'steel.png', name: 'Steel' },
	Water: { hex: StringToHex('#285CA3')!, image: 'water.png', name: 'Water' },
} satisfies Record<string, { hex: Hex; image: string; name: string }>;

function imageUrl(imagePath: string): string {
	return `${process.env.WEB_URL}/static/types/${imagePath}`;
}

export function oklchDiff({ H: H1, C: C1, L: L1 }: Oklch, { H: H2, C: C2, L: L2 }: Oklch): number {
	const dL = Math.abs(L1 - L2);
	let dH = Math.abs(normalizeHue(H1) - normalizeHue(H2));
	if (dH > 180) dH = 360 - dH;
	const hueTerm = 2 * Math.sqrt(C1 * C2) * Math.sin((dH * Math.PI) / 360);
	return Math.hypot(C1 - C2, hueTerm, dL);
}

export type TypeTokenStyle = { imageUrl: string; name: string; bgHex: Hex };

type User = { id: string; color: Hex };

const MIN_SEPARATION = 0.12; // see: https://partman.dev/stories/a-colorful-stable-marriage#proactive-filtering

const compatibleMaskCache = usePersistedCache('colorCompatibleMasks');

/** A bitmask of compatible type hexes. Ordering is stable on {TypeColors} */
type Mask = number;
export type CompatMasks = Record<string, Mask[]>;

export function compatibleMaskKey(availableColors: Hex[]): string {
	return availableColors.join(',');
}

export function generateCompatMasks(
	availableColors: Hex[],
	distance: (color1: Hex, color2: Hex) => number = (hex1, hex2) => oklchDiff(HexToOklch(hex1), HexToOklch(hex2))
): number[] {
	const masks: Mask[] = [];
	for (let i = 0; i < availableColors.length; i++) {
		let mask: Mask = 0;
		for (let j = 0; j < availableColors.length; j++) {
			if (i === j) continue;
			if (distance(availableColors[i], availableColors[j]) >= MIN_SEPARATION) mask |= 1 << j;
		}
		masks.push(mask);
	}
	return masks;
}

// `masks` is the cached value (read by the caller); the caller persists the mask when it's missing.
export function colorSampler(
	users: User[],
	availableColors: Hex[],
	masks: CompatMasks,
	distance: (color1: Hex, color2: Hex) => number = (hex1, hex2) => oklchDiff(HexToOklch(hex1), HexToOklch(hex2))
): (User & { assigned: Hex })[] {
	const N = users.length;
	if (N > availableColors.length) throw new Error(`Insufficient colours (needed ${N} but had ${availableColors.length})!`);

	const totalMasks = 1 << availableColors.length;

	// The 'cost' is the distance between a user's color and their assigned type color.
	const cost: number[][] = users.map(user => availableColors.map(color => distance(user.color, color)));

	const compatMasks = new Int32Array(masks[compatibleMaskKey(availableColors)] ?? generateCompatMasks(availableColors, distance));

	const dp = new Float64Array(totalMasks).fill(Number.POSITIVE_INFINITY);
	const parentColor = new Int8Array(totalMasks).fill(-1);
	dp[0] = 0;

	const startStamp = performance.now();

	for (let mask: Mask = 0; mask < totalMasks; mask++) {
		const currentCost = dp[mask];
		if (currentCost === Number.POSITIVE_INFINITY) continue;

		const people = countBits(mask);
		if (people === N) continue;

		for (let color = 0; color < availableColors.length; color++) {
			const bit = 1 << color;
			if ((mask & bit) !== 0) continue; // already assigned this color
			if ((compatMasks[color] & mask) !== mask) continue; // too close to another type

			const newMask = mask | bit;
			const newCost = currentCost + cost[people][color];
			if (newCost < dp[newMask]) {
				dp[newMask] = newCost;
				parentColor[newMask] = color;
			}
		}
	}

	let bestMask: Mask = -1;
	let bestCost = Number.POSITIVE_INFINITY;
	for (let mask: Mask = 0; mask < totalMasks; mask++) {
		if (countBits(mask) !== N) continue;
		if (dp[mask] < bestCost) {
			bestCost = dp[mask];
			bestMask = mask;
		}
	}

	const endStamp = performance.now();
	Logger.log(`Color sampler took ${endStamp - startStamp}ms`); // donotpush

	if (bestMask === -1) {
		Logger.errorLog(new Error('No colour assignment satisfies the minimum separation; falling back to Gale-Shapley.'));
		return galeShapley(users, availableColors, cost);
	}

	const assigned: Hex[] = new Array(N);
	let mask = bestMask;
	for (let person = N - 1; person >= 0; person--) {
		const color = parentColor[mask];
		assigned[person] = availableColors[color];
		mask ^= 1 << color;
	}

	return users.map((user, i) => ({
		id: user.id,
		color: user.color,
		assigned: assigned[i],
	}));
}

function galeShapley(users: User[], availableColors: Hex[], cost: number[][]): (User & { assigned: Hex })[] {
	const freeUsers: number[] = users.map((_, i) => i);
	const nextProposal = new Array<number>(users.length).fill(0);
	const userPrefs = cost.map(row => row.map((_, color) => color).sortBy(color => row[color], 'asc'));
	const colorHolder = new Array<number>(availableColors.length).fill(-1);
	const assignedColor = new Array<number>(users.length).fill(-1);

	while (freeUsers.length > 0) {
		const user = freeUsers.pop()!;
		const color = userPrefs[user][nextProposal[user]++];
		const holder = colorHolder[color];
		if (holder === -1) {
			colorHolder[color] = user;
			assignedColor[user] = color;
		} else if (cost[user][color] < cost[holder][color]) {
			colorHolder[color] = user;
			assignedColor[user] = color;
			assignedColor[holder] = -1;
			freeUsers.push(holder);
		} else {
			freeUsers.push(user);
		}
	}

	return users.map((user, i) => ({
		id: user.id,
		color: user.color,
		assigned: availableColors[assignedColor[i]],
	}));
}

function countBits(mask: Mask): number {
	let count = 0;
	while (mask !== 0) {
		mask &= mask - 1;
		count++;
	}
	return count;
}

export function typeColorSampler(users: User[]): (User & { assigned: TypeTokenStyle })[] {
	const lookupTable = Object.fromEntries(Object.entries(TypeColors).map(([key, value]) => [value.hex, key])) as Record<
		Hex,
		keyof typeof TypeColors
	>;

	const hexes = Object.values(TypeColors).map(type => type.hex);
	const masks = compatibleMaskCache.get();
	const key = compatibleMaskKey(hexes);
	if (!masks[key]) {
		masks[key] = generateCompatMasks(hexes);
		compatibleMaskCache.set(masks);
	}
	const matches = colorSampler(users, hexes, masks);

	return matches.map(match => ({
		id: match.id,
		color: match.color,
		assigned: {
			imageUrl: imageUrl(TypeColors[lookupTable[match.assigned]].image),
			name: TypeColors[lookupTable[match.assigned]].name,
			bgHex: match.assigned,
		},
	}));
}
