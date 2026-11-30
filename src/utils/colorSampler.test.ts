import { describe, expect, it } from 'vitest';

import { psHSL } from '@/ps/datacenters';
import { HexToOklch, HslToHex, StringToHex } from '@/utils/color';
import { TypeColors, colorSampler, compatibleMaskKey, generateCompatMasks, oklchDiff, typeColorSampler } from '@/utils/colorSampler';

import type { Hex, Oklch } from '@/utils/color';

// Masks are passed in directly so tests never read or write the persisted cache.
function sample(users: { id: string; color: Hex }[], colors: Hex[], distance?: (a: Hex, b: Hex) => number) {
	const masks = { [compatibleMaskKey(colors)]: generateCompatMasks(colors, distance) };
	return colorSampler(users, colors, masks, distance);
}

describe('oklchDiff', () => {
	it('is zero for identical colours', () => {
		const fire = HexToOklch(StringToHex('#D8223B')!);
		expect(oklchDiff(fire, fire)).toBeCloseTo(0);
	});

	it('is symmetric', () => {
		const a = HexToOklch(StringToHex('#D8223B')!);
		const b = HexToOklch(StringToHex('#05A8D9')!);
		expect(oklchDiff(a, b)).toBe(oklchDiff(b, a));
	});

	it('combines chroma, hue, and lightness with hypot', () => {
		const a: Oklch = { L: 0.55, C: 0.18, H: 25, colorspace: 'oklch' };
		const b: Oklch = { L: 0.75, C: 0.18, H: 85, colorspace: 'oklch' };
		expect(oklchDiff(a, b)).toBeCloseTo(Math.hypot(0, 0.18, 0.2));
	});

	it('includes chroma delta when either chroma is zero', () => {
		const a: Oklch = { L: 0.4, C: 0, H: 0, colorspace: 'oklch' };
		const b: Oklch = { L: 0.8, C: 0.12, H: 200, colorspace: 'oklch' };
		expect(oklchDiff(a, b)).toBeCloseTo(Math.hypot(0.12, 0.4));
	});
});

describe('colorSampler', () => {
	it('throws when there are more users than colours', () => {
		const red = StringToHex('#ff0000')!;
		const blue = StringToHex('#0000ff')!;
		expect(() =>
			sample(
				[
					{ id: 'a', color: red },
					{ id: 'b', color: blue },
					{ id: 'c', color: red },
				],
				[red, blue]
			)
		).toThrow(/Insufficient colours/);
	});

	it('assigns each user a distinct colour', () => {
		const red = StringToHex('#ff0000')!;
		const blue = StringToHex('#0000ff')!;
		const green = StringToHex('#00ff00')!;
		const matches = sample(
			[
				{ id: 'a', color: red },
				{ id: 'b', color: blue },
			],
			[red, blue, green],
			(a, b) => (a === b ? 0 : 1)
		);
		const assigned = matches.map(m => m.assigned);
		expect(new Set(assigned).size).toBe(2);
	});
});

describe('colorSampler behaviour', () => {
	const colors = [StringToHex('#ff0000')!, StringToHex('#00ff00')!, StringToHex('#0000ff')!];

	it('assigns a single user their nearest colour', () => {
		const [match] = sample([{ id: 'a', color: StringToHex('#fe0101')! }], colors);
		expect(match.assigned).toBe(colors[0]);
	});

	it('gives each user their nearest colour when there are no conflicts', () => {
		const matches = sample(
			[
				{ id: 'a', color: StringToHex('#fe0101')! },
				{ id: 'b', color: StringToHex('#01fe01')! },
				{ id: 'c', color: StringToHex('#0101fe')! },
			],
			colors
		);
		expect(matches.map(m => m.assigned)).toEqual(colors);
	});

	it('resolves a contested colour to the closer user', () => {
		const matches = sample(
			[
				{ id: 'near', color: StringToHex('#fe0101')! },
				{ id: 'far', color: StringToHex('#ff4040')! },
			],
			[colors[0], colors[1]]
		);
		expect(matches.find(m => m.id === 'near')!.assigned).toBe(colors[0]);
		expect(matches.find(m => m.id === 'far')!.assigned).toBe(colors[1]);
	});
});

describe('typeColorSampler', () => {
	it('maps assigned type hex to metadata', () => {
		const fire = StringToHex('#D8223B')!;
		const [match] = typeColorSampler([{ id: 'p1', color: fire }]);
		expect(match.assigned.name).toBe('Psychic');
		expect(match.assigned.bgHex).toBe(StringToHex('#AB3654'));
		expect(match.assigned.imageUrl).toContain('psychic.png');
	});

	it('assigns different types to two users with distinct colours', () => {
		const matches = typeColorSampler([
			{ id: 'p1', color: StringToHex('#D8223B')! },
			{ id: 'p2', color: StringToHex('#05A8D9')! },
		]);
		const names = matches.map(m => m.assigned.name);
		expect(names[0]).not.toBe(names[1]);
	});

	it('assigns types computed from name colours', () => {
		const matches = typeColorSampler([
			{ id: 'thepokemonuploads', color: StringToHex('#9b54c4')! },
			{ id: 'Two of Roses', color: StringToHex('#3aa686')! },
		]);
		expect(matches.map(m => m.assigned.name)).toEqual(['Fairy', 'Bug']);
	});
});

describe('typeColorSampler performance (no cache writes)', () => {
	const users = ['thepokemonuploads', 'Two of Roses', 'Ash', 'Misty'].map(name => {
		const [H, S, L] = psHSL(name).hsl;
		return { id: name, color: HslToHex({ H, S, L, colorspace: 'hsla' }) };
	});
	const hexes = Object.values(TypeColors).map(type => type.hex);

	it('generates the 18-type compatible mask in < 100ms', () => {
		const start = performance.now();
		generateCompatMasks(hexes);
		const elapsed = performance.now() - start;
		expect(elapsed).toBeLessThan(100);
	});

	it('solves the 18-type assignment in < 25ms with a provided cache', () => {
		const masks = { [compatibleMaskKey(hexes)]: generateCompatMasks(hexes) };
		const start = performance.now();
		colorSampler(users, hexes, masks);
		const elapsed = performance.now() - start;
		expect(elapsed).toBeLessThan(25);
	});
});
