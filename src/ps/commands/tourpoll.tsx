import { Temporal } from '@js-temporal/polyfill';

import { PSRoomConfigs } from '@/cache';
import { usePersistedCache } from '@/cache/persisted';
import { prefix } from '@/config/ps';
import { TimeZone } from '@/ps/handlers/cron/constants';
import { ChatError } from '@/utils/chatError';
import { Button } from '@/utils/components/ps';
import { fromHumanTime, toHumanTime } from '@/utils/humanTime';
import { sample } from '@/utils/random';
import { toId } from '@/utils/toId';

import type { NoTranslate } from '@/i18n/types';
import type { PSCommand } from '@/types/chat';
import type { Room } from 'ps-client';

type TourPoll = {
	votes: Record<string, string>;
	options: string[];
	endsAt: number;
	timer: NodeJS.Timeout;
};

const TOUR_POLLS: Partial<Record<string, TourPoll>> = {};
const tourWeights = usePersistedCache('tourWeights');

const TOUR_CODES: Record<string, { code: string; note?: string }> = {
	'[Gen 9] Mayhem Random Battle': {
		code: '[Gen 9] Random Battle @@@ Mayhem, Picked Team Size = 6, Max Team Size = 24',
		note: 'Iss tour mei bahut saare effects active honge - Scalemons, Inverse, Shared Power, aur Camomons - 24 mei se 6 chunke khelo!',
	},
	'[Gen 8] Shared Power Random Battle': {
		code: '[Gen 8] Random Battle @@@ Team Preview, Max Teamsize=24, Picked Teamsize=6, [Gen 8] Shared Power',
		note: 'Iss tour mei Shared Power active hoga, aur aapko 24 Pokemon mei se 6 chunne honge!',
	},
	'[Gen 8] Mayhem Random Battle': {
		code: '[Gen 8] Random Battle @@@ Team Preview, Max Teamsize=24, Picked Teamsize=6, [Gen 8] Camomons, Scalemons Mod, Inverse Mod',
		note: 'Iss tour mei bahut saare effects active honge - Scalemons, Inverse, Shared Power, aur Camomons - 24 mei se 6 chunke khelo!',
	},
};

// Tier pool from PBU's hindi tour data. Weight grows each poll a tier is skipped, capped at 7.
const DEFAULT_WEIGHTS: Record<string, [weight: number, growth: number]> = {
	'[Gen 9 Champions] Random Battle': [7, 1],
	'[Gen 9] Random Battle': [4, 1],
	'[Gen 9] Monotype Random Battle': [0, 1],
	'[Gen 9] Challenge Cup 1v1': [7, 0.5],
	'[Gen 9] Hackmons Cup': [2, 1],
	'[Gen 9] Battle Factory': [3, 1],
	'[Gen 8] Random Battle': [7, 1],
	'[Gen 8 BDSP] Random Battle': [7, 1],
	'[Gen 8] CAP 1v1': [7, 0.5],
	'[Gen 7] Random Battle': [7, 1],
	'[Gen 7] Battle Factory': [7, 1],
	'[Gen 7] Hackmons Cup': [7, 1],
	"[Gen 7] Let's Go Random Battle": [7, 1],
	'[Gen 6] Random Battle': [1, 1],
	'[Gen 5] Random Battle': [7, 1],
	'[Gen 4] Random Battle': [7, 1],
	'[Gen 3] Random Battle': [7, 1],
	'[Gen 2] Random Battle': [7, 1],
	'[Gen 1] Random Battle': [3, 1],
};

function getWeights(): Record<string, number> {
	const stored = tourWeights.get();
	return Object.fromEntries(Object.entries(DEFAULT_WEIGHTS).map(([tier, [base]]) => [tier, stored[tier] ?? base]));
}

function pickOptions(): string[] {
	const weights = getWeights();
	const opts = new Set<string>();
	while (opts.size < 4) opts.add(sample(weights));
	return [...opts];
}

function closePoll(room: Room, poll: TourPoll): void {
	const counts: Record<string, number> = Object.fromEntries(poll.options.map(opt => [opt, 0]));
	Object.values(poll.votes).forEach(vote => counts[vote]++);
	const max = Math.max(...Object.values(counts));
	const result = Object.keys(counts)
		.filter(opt => counts[opt] === max)
		.random()!;

	const weights = getWeights();
	poll.options.forEach(tier => {
		if (tier !== result) weights[tier] = Math.min(weights[tier] + DEFAULT_WEIGHTS[tier][1], 7);
	});
	weights[result] = DEFAULT_WEIGHTS[result][0];
	tourWeights.set(weights);

	const total = Object.values(counts).reduce((a, b) => a + b, 0);
	room.sendHTML(
		<div className="infobox">
			<strong>Poll khatm!</strong>
			{poll.options.map(tier => (
				<div key={tier}>
					<strong>{tier}</strong> ({total ? Math.round((counts[tier] * 100) / total) : 0}%)
				</div>
			))}
		</div>,
		{ name: 'TOURPOLL' }
	);

	const picked = TOUR_CODES[result];
	const [format, rules] = (picked?.code ?? result).split('@@@').map(t => t.trim());
	room.send(`/tour create ${format}, elim`);
	room.send('/tour forcetimer on');
	if (rules) room.send(`/tour rules ${rules}`);
	if (picked?.note) room.send(`/wall ${picked.note}`);
	delete TOUR_POLLS[room.id];
}

export function hourUntilNext(timeZone: TimeZone): number {
	const now = Temporal.Now.zonedDateTimeISO(timeZone);
	let next = now.with({ minute: 0, second: 0, millisecond: 0, microsecond: 0, nanosecond: 0 });
	if (Temporal.ZonedDateTime.compare(next, now) <= 0) next = next.add({ hours: 1 });
	return next.epochMilliseconds - now.epochMilliseconds;
}

function renderPoll(options: string[]): JSX.Element {
	return (
		<div className="infobox">
			<strong>Aap kaunsa format khelna chahoge?</strong>
			{options.map(tier => (
				<div key={tier} style={{ marginTop: 5 }}>
					<Button name="send" value={`${prefix}tourpoll vote ${tier}`}>
						<strong>{tier}</strong>
					</Button>
				</div>
			))}
		</div>
	);
}

export function startTourPoll(room: Room, time: number): void {
	const options = pickOptions();
	const poll: TourPoll = {
		votes: {},
		options,
		endsAt: Date.now() + time,
		timer: setTimeout(() => closePoll(room, poll), time),
	};
	room.sendHTML(renderPoll(options), { name: 'TOURPOLL' });
	TOUR_POLLS[room.id] = poll;
}

export const command: PSCommand = {
	name: 'tourpoll',
	help: 'Starts a poll for the next room tour format.',
	syntax: 'CMD (time / hour / start / cancel / status)',
	flags: { allowPMs: false },
	categories: ['game'],
	async run({ message, arg }) {
		const room = message.target as Room;
		const param = toId(arg);
		const poll = TOUR_POLLS[room.id];

		if (['end', 'stop', 'start'].includes(param)) {
			if (!poll) throw new ChatError('Koi tour poll chalu nahi hai!' as NoTranslate);
			clearTimeout(poll.timer);
			closePoll(room, poll);
			return;
		}
		if (['cancel', 'delete'].includes(param)) {
			if (!poll) throw new ChatError('Koi tour poll chalu nahi hai!' as NoTranslate);
			clearTimeout(poll.timer);
			delete TOUR_POLLS[room.id];
			return message.reply('Tour poll cancel hua hai!' as NoTranslate);
		}
		if (['status', 'view', 'current'].includes(param)) {
			if (!poll) throw new ChatError('Koi tour poll chalu nahi hai!' as NoTranslate);
			room.sendHTML(renderPoll(poll.options), { name: 'TOURPOLL' });
			const timeLeft = toHumanTime(poll.endsAt - Date.now());
			return message.reply(`Tour poll mei ${timeLeft.replace(' and ', ' aur ')} bache hai.` as NoTranslate);
		}
		if (poll) throw new ChatError('A poll is already in progress!' as NoTranslate);

		let time: number;
		const timeZone = PSRoomConfigs[room.id]?.timeZone ?? TimeZone.GMT;
		if (['hour', 'onthehour', 'atthehour', 'oth', 'ath'].includes(param)) time = hourUntilNext(timeZone);
		else time = fromHumanTime(param);
		if (!time) throw new ChatError('Invalid time specified!' as NoTranslate);

		startTourPoll(room, time);
	},
	children: {
		vote: {
			name: 'vote',
			help: 'Votes for a tour format in the ongoing tour poll.',
			syntax: 'CMD (format)',
			flags: { noDisplay: true, allowPMs: true },
			async run({ message, arg }) {
				const room = message.target as Room;
				const poll = TOUR_POLLS[room.id];
				if (!poll) throw new ChatError('Koi tour poll chalu nahi hai!' as NoTranslate);
				const tier = poll.options.find(opt => opt === arg.trim());
				if (!tier) throw new ChatError('Invalid option!' as NoTranslate);
				poll.votes[message.author.id] = tier;
				return message.privateReply(`Aapka vote ${tier} ke liye record hua!` as NoTranslate);
			},
		},
	},
};
