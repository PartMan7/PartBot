import { describe, expect, it, vi } from 'vitest';

vi.mock('@/cache/games', () => ({
	gameCache: { set: vi.fn(), delete: vi.fn(), get: vi.fn(), getByGame: vi.fn(), clearOldBackups: vi.fn() },
}));

import { runGamePlayCommand } from '@/ps/__tests__/helpers/commands';
import { createGame } from '@/ps/__tests__/helpers/games';
import { client } from '@/ps/__tests__/mocks/client';
import { mockRoom } from '@/ps/__tests__/mocks/room';
import { mockUser } from '@/ps/__tests__/mocks/user';
import { Splendor } from '@/ps/games/splendor';
import { TOKEN_TYPE } from '@/ps/games/splendor/constants';
import { meta } from '@/ps/games/splendor/meta';

function setupGame() {
	const room = mockRoom('boardgames', client);
	const game = createGame(Splendor, meta, room, mockUser('Alice'));
	const users = [mockUser('Player One'), mockUser('Player Two')];
	users.forEach(user => game.addPlayer(user, null));
	game.start();
	game.state.board.trainers = [];

	const [first, last] = game.turns.map(turn => users.find(user => user.id === turn)!);
	return { game, room, first, last };
}

function giveWinningCard(game: Splendor, turn: string) {
	const card = game.state.board.cards[3].deck[0];
	game.state.playerData[turn].cards.push({ ...card, points: game.state.pointsToWin });
}

describe('Splendor game end', () => {
	it('lets the last player finish the round after an earlier player reaches the cap', async () => {
		const { game, room, first, last } = setupGame();
		giveWinningCard(game, first.id);

		await runGamePlayCommand(game, first, room, 'pass');
		expect(game.winCtx).toBeUndefined();
		expect(game.turn).toBe(last.id);

		await runGamePlayCommand(game, last, room, 'pass');
		expect(game.winCtx).toMatchObject({ type: 'win', winner: { id: first.id } });
	});

	it('waits for the last player to discard excess tokens before ending', async () => {
		const { game, room, first, last } = setupGame();
		await runGamePlayCommand(game, first, room, 'pass');

		giveWinningCard(game, last.id);
		game.state.playerData[last.id].tokens[TOKEN_TYPE.NORMAL] = 11;

		await runGamePlayCommand(game, last, room, 'pass');
		expect(game.winCtx).toBeUndefined();
		expect(game.turn).toBe(last.id);

		await runGamePlayCommand(game, last, room, `discard ${TOKEN_TYPE.NORMAL}1`);
		expect(game.winCtx).toMatchObject({ type: 'win', winner: { id: last.id } });
	});
});
