import '@/globals';

import { i18n } from '@/i18n';
import { Tile, VIEW_ACTION_TYPE } from '@/ps/games/azul/constants';
import { ansiToHtml } from '@/utils/ansiToHtml';
import { cachebustDir } from '@/utils/cachebust';
import { fsPath } from '@/utils/fsPath';
import { jsxToHTML } from '@/utils/jsxToHTML';

import type { PlayerBoard, RenderCtx } from '@/ps/games/azul/types';

function mockPlayer(id: string, name: string, partial: Partial<PlayerBoard> = {}): PlayerBoard {
	return {
		id,
		name,
		score: 0,
		pattern: [[null], [null, null], [null, null, null], [null, null, null, null], [null, null, null, null, null]],
		wall: Array.from({ length: 5 }, () => Array.from({ length: 5 }, () => null)),
		floor: [],
		...partial,
	};
}

export const test: () => Promise<string> = async () => {
	try {
		cachebustDir(fsPath('ps', 'games'));
		const { render } = await import('@/ps/games/azul/render');

		const $T = i18n();

		const partman = mockPlayer('partman', 'PartMan', {
			score: 12,
			pattern: [
				[null],
				[Tile.Water, null],
				[Tile.Electric, Tile.Electric, null],
				[Tile.Grass, Tile.Grass, Tile.Grass, Tile.Grass],
				[Tile.Dark, Tile.Dark, null, null, null],
			],
			wall: [
				[null, null, null, null, null],
				[Tile.Grass, null, null, null, null],
				[Tile.Dark, null, Tile.Water, null, null],
				[Tile.Fire, Tile.Dark, null, null, null],
				[null, null, null, null, Tile.Water],
			],
			floor: [Tile.Fire, Tile.Dark, Tile.Grass],
		});

		const partbot = mockPlayer('partbot', 'PartBot', {
			score: 8,
			pattern: [
				[Tile.Electric],
				[null, null],
				[Tile.Fire, null, null],
				[null, null, null, null],
				[Tile.Grass, Tile.Grass, Tile.Grass, null, null],
			],
			wall: [
				[Tile.Water, null, null, null, null],
				[null, null, null, null, null],
				[Tile.Dark, null, null, null, null],
				[Tile.Fire, Tile.Dark, null, null, null],
				[Tile.Electric, null, null, null, null],
			],
			floor: [Tile.Dark],
		});

		const partgal = mockPlayer('partgal', 'PartGal', {
			score: 13,
			pattern: [
				[null],
				[Tile.Dark, Tile.Dark],
				[null, null, null],
				[Tile.Water, Tile.Water, null, null],
				[null, null, null, null, null],
			],
			wall: [
				[null, null, Tile.Fire, null, null],
				[Tile.Grass, Tile.Water, Tile.Electric, Tile.Fire, null],
				[Tile.Dark, null, null, null, null],
				[null, null, null, null, Tile.Electric],
				[null, null, null, null, null],
			],
			floor: [Tile.Grass, Tile.Grass],
		});

		const partpal = mockPlayer('partpal', 'PartPal', {
			score: 6,
			pattern: [
				[Tile.Dark],
				[null, null],
				[Tile.Grass, Tile.Grass, null],
				[null, null, null, null],
				[Tile.Electric, null, null, null, null],
			],
			wall: [
				[Tile.Water, Tile.Electric, Tile.Fire, null, null],
				[null, null, null, null, null],
				[Tile.Dark, null, Tile.Water, null, null],
				[Tile.Fire, null, null, null, null],
				[null, null, null, null, Tile.Water],
			],
		});

		const MOCK_RENDER_CTX: RenderCtx = {
			id: '#TEMP',
			header: $T('GAME.AZUL.SELECT_ROW'),
			$T,
			freeGrid: false,
			round: 3,
			bag: [
				...Array.from({ length: 4 }, () => Tile.Water),
				...Array.from({ length: 6 }, () => Tile.Electric),
				...Array.from({ length: 5 }, () => Tile.Fire),
				...Array.from({ length: 7 }, () => Tile.Grass),
				...Array.from({ length: 6 }, () => Tile.Dark),
			],
			board: {
				factories: [
					[Tile.Water, Tile.Water, Tile.Fire, Tile.Electric],
					[Tile.Dark, Tile.Grass, Tile.Dark, Tile.Water],
					[Tile.Fire, Tile.Fire, Tile.Grass, Tile.Electric],
					[Tile.Water, Tile.Electric, Tile.Grass, Tile.Dark],
					[Tile.Grass, Tile.Grass, Tile.Fire, Tile.Dark],
					[Tile.Electric, Tile.Electric, Tile.Water, Tile.Fire],
					[Tile.Dark, Tile.Dark, Tile.Grass, Tile.Water],
					[Tile.Fire, Tile.Grass, Tile.Electric, Tile.Dark],
					[Tile.Water, Tile.Dark, Tile.Fire, Tile.Grass],
				],
				center: {
					first: true,
					[Tile.Water]: 3,
					[Tile.Electric]: 2,
					[Tile.Fire]: 2,
					[Tile.Dark]: 2,
					[Tile.Grass]: 1,
				},
			},
			view: {
				type: 'player',
				active: true,
				self: 'partman',
				action: VIEW_ACTION_TYPE.PLACE,
				source: 0,
				color: Tile.Water,
				count: 2,
				tookFirst: false,
			},
			turns: ['partman', 'partbot', 'partgal', 'partpal'],
			players: {
				partman,
				partbot,
				partgal,
				partpal,
			},
		};

		return jsxToHTML(render.bind({ msg: 'test' })(MOCK_RENDER_CTX));
	} catch (err) {
		return err instanceof Error ? ansiToHtml(err.message) : 'Something went wrong!';
	}
};
