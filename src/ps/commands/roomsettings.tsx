import { PSCommands, PSRoomConfigs } from '@/cache';
import { isGlobalBot, prefix } from '@/config/ps';
import { updateConfig } from '@/database/psrooms';
import { IS_ENABLED } from '@/enabled';
import { LB_STYLES } from '@/ps/other/leaderboardStyles';
import { LivePSStuff } from '@/sentinel/live';
import { ChatError } from '@/utils/chatError';
import { Button, Form } from '@/utils/components/ps';
import { toId } from '@/utils/toId';

import type { PSCommand, PSCommandChild } from '@/types/chat';
import type { Perms } from '@/types/perms';
import type { PSMessage, PSRoomConfig } from '@/types/ps';
import type { ReactElement } from 'react';

const ASSIGNABLE_RANKS = ['regular', 'whitelist', 'voice', 'driver', 'mod', 'owner'];

type PermRow = { key: string; base: Perms; override?: Perms | undefined };

function formatPerm(perm: Perms): string {
	if (typeof perm === 'string') return perm;
	if (typeof perm === 'symbol') return `group: ${Symbol.keyFor(perm)}`;
	if (typeof perm === 'object') return `${perm[0]} ${perm[1]}`;
	return 'custom';
}

function getCommandRows(command: PSCommandChild, path: string[], inherited: Perms): PermRow[] {
	const base = command.perms ?? inherited;
	return [
		{ key: path.join('.'), base },
		...Object.entries(command.children ?? {}).flatMap(([name, child]) => getCommandRows(child, [...path, name], base)),
	];
}

function findBasePerm(key: string): Perms | null {
	const groupSymbol = Symbol.for(key);
	if (groupSymbol in LivePSStuff.commands.GROUPED_PERMS) return groupSymbol;
	const [root, ...path] = key.split('.');
	let command: PSCommandChild | undefined = PSCommands[root];
	let perms = command?.perms ?? 'regular';
	for (const name of path) {
		command = command?.children?.[name];
		if (command?.perms) perms = command.perms;
	}
	return command ? perms : null;
}

// Users may only edit permissions for things they can currently access (with existing overrides applied)
function canEdit(key: string, base: Perms, message: PSMessage): boolean {
	if (base === 'admin' || typeof base === 'function') return false;
	return LivePSStuff.commands.permissions(base, key.split('.'), message);
}

function PermTable({ rows, ranks, send }: { rows: PermRow[]; ranks: string[]; send: string }): ReactElement {
	return (
		<table style={{ borderSpacing: 8 }}>
			<tr>
				<th>Command / group</th>
				<th>Default</th>
				<th>Override</th>
				<th>Set to</th>
				<th />
			</tr>
			{rows.map(({ key, base, override }) => (
				<tr>
					<td>
						<code>{key}</code>
					</td>
					<td>{formatPerm(base)}</td>
					<td>{override ? formatPerm(override) : '-'}</td>
					<td>
						<Form value={`${send} perm ${key}, {rank}`}>
							<select name="rank" defaultValue={typeof override === 'string' ? override : undefined}>
								{ranks.map(rank => (
									<option value={rank}>{rank}</option>
								))}
							</select>{' '}
							<input type="submit" value="Set" />
						</Form>
					</td>
					<td>{override ? <Button value={`${send} perm ${key}, default`}>Reset</Button> : null}</td>
				</tr>
			))}
		</table>
	);
}

function PermissionsSection({
	send,
	ranks,
	groups,
	overrides,
	commands,
	focus,
	focusRows,
}: {
	send: string;
	ranks: string[];
	groups: PermRow[];
	overrides: PermRow[];
	commands: string[];
	focus: string;
	focusRows: PermRow[];
}): ReactElement {
	return (
		<>
			<h3>Permissions</h3>
			<p>You can only change commands you can use, and only to ranks you hold.</p>
			<h4>Current overrides</h4>
			{overrides.length ? <PermTable rows={overrides} ranks={ranks} send={send} /> : <p>None.</p>}
			<h4>Groups</h4>
			<PermTable rows={groups} ranks={ranks} send={send} />
			<h4>Commands</h4>
			{commands
				.sortBy(command => command)
				.map(command => (
					<Button value={`${send} view ${command}`} style={command === focus ? { fontWeight: 'bold' } : undefined}>
						{command}
					</Button>
				))
				.space(' ')}
			{focus ? <PermTable rows={focusRows} ranks={ranks} send={send} /> : null}
		</>
	);
}

function TourSection({ send, tour }: { send: string; tour: PSRoomConfig['tour'] }): ReactElement {
	const timer = tour?.timer;
	return (
		<>
			<h3>Tours</h3>
			<Form value={`${send} tour {autostart}, {autodq}`}>
				Autostart: <input name="autostart" type="number" min={0} defaultValue={timer?.[0]} style={{ width: 50 }} /> min, Auto-DQ:{' '}
				<input name="autodq" type="number" min={0} defaultValue={timer?.[1]} style={{ width: 50 }} /> min{' '}
				<input type="submit" value="Save" /> {timer ? <Button value={`${send} tour off`}>Disable</Button> : null}
			</Form>
		</>
	);
}

function PointsSection({ send, points }: { send: string; points: PSRoomConfig['points'] }): ReactElement {
	return (
		<>
			<h3>Points</h3>
			{points?.priority.length ? (
				<table style={{ borderSpacing: 8 }}>
					<tr>
						<th>ID</th>
						<th>Singular</th>
						<th>Plural</th>
						<th>Symbol</th>
						<th />
					</tr>
					{points.priority.map((id, index) => (
						<tr>
							<td>
								<code>{id}</code>
							</td>
							<td>{points.types[id].singular}</td>
							<td>{points.types[id].plural}</td>
							<td>{points.types[id].symbol}</td>
							<td>
								{index === 0 ? <b>Primary</b> : <Button value={`${send} points primary ${id}`}>Make primary</Button>}{' '}
								<Button value={`${send} points remove ${id}`}>Remove</Button>
							</td>
						</tr>
					))}
				</table>
			) : (
				<p>No points types configured.</p>
			)}
			<Form value={`${send} points add {id}, {singular}, {plural}, {symbol}`}>
				<input name="id" placeholder="ID" style={{ width: 80 }} />{' '}
				<input name="singular" placeholder="Singular" style={{ width: 80 }} />{' '}
				<input name="plural" placeholder="Plural" style={{ width: 80 }} />{' '}
				<input name="symbol" placeholder="Symbol" style={{ width: 50 }} /> <input type="submit" value="Add / update" />
			</Form>
			{points ? (
				<Form value={`${send} points format {format}`}>
					Leaderboard style:{' '}
					<select name="format" defaultValue={points.format}>
						<option value="">default</option>
						{Object.keys(LB_STYLES).map(format => (
							<option value={format}>{format}</option>
						))}
					</select>{' '}
					<input type="submit" value="Save" />
				</Form>
			) : null}
		</>
	);
}

function showDashboard(message: PSMessage, focus: string): void {
	const room = message.target.id;
	const config = PSRoomConfigs[room];
	const overrides = config?.permissions ?? {};
	const send = `${isGlobalBot ? '' : `/msgroom ${room},`}/botmsg ${message.parent.status.userid},${prefix}@${room} roomsettings`;

	const groupRows = Object.getOwnPropertySymbols(LivePSStuff.commands.GROUPED_PERMS).map(symbol => ({
		key: Symbol.keyFor(symbol)!,
		base: symbol,
	}));
	const commandRows = Object.entries(PSCommands)
		.filter(([_name, command]) => !command.flags?.noDisplay && (!command.rooms || command.rooms.includes(room)))
		.flatMap(([name, command]) => getCommandRows(command, [name], 'regular'));
	const toRows = (rows: PermRow[]) =>
		rows.filter(row => canEdit(row.key, row.base, message)).map(row => ({ ...row, override: overrides[row.key] }));
	const groups = toRows(groupRows);
	const commands = toRows(commandRows);

	message.author.pageHTML(
		<div className="pad">
			<h2>Room settings: {message.target.title}</h2>
			<PermissionsSection
				send={send}
				ranks={ASSIGNABLE_RANKS.filter(rank => LivePSStuff.commands.permissions(rank as Perms, null, message))}
				groups={groups}
				overrides={[...groups, ...commands].filter(row => row.override)}
				commands={commands.map(row => row.key.split('.')[0]).unique()}
				focus={focus}
				focusRows={commands.filter(row => row.key === focus || row.key.startsWith(`${focus}.`))}
			/>
			<hr />
			<TourSection send={send} tour={config?.tour} />
			<hr />
			<PointsSection send={send} points={config?.points} />
		</div>,
		{ name: `roomsettings-${room}`, room }
	);
}

export const command: PSCommand[] = IS_ENABLED.DB
	? [
			{
				name: 'roomsettings',
				help: 'Opens the room settings dashboard.',
				syntax: 'CMD',
				aliases: ['roomconfig'],
				perms: ['room', 'owner'],
				flags: { routePMs: true },
				categories: ['utility'],
				children: {
					view: {
						name: 'view',
						help: 'Opens the room settings dashboard, optionally focused on a command.',
						syntax: 'CMD [command?]',
						async run({ message, arg }) {
							showDashboard(message, toId(arg));
						},
					},
					perm: {
						name: 'perm',
						help: 'Sets the required rank for a command or permission group. Use `default` to reset.',
						syntax: 'CMD [command.path], [rank | default]',
						async run({ message, arg, $T }) {
							const [key, rank] = arg.split(',').map(term => term.trim().toLowerCase());
							const base = findBasePerm(key);
							if (!base) throw new ChatError($T('CMD_NOT_FOUND'));
							if (!canEdit(key, base, message)) throw new ChatError($T('ACCESS_DENIED'));
							if (rank !== 'default') {
								if (!ASSIGNABLE_RANKS.includes(rank))
									throw new ChatError($T('COMMANDS.ROOMSETTINGS.INVALID_RANKS', { ranks: ASSIGNABLE_RANKS.join(', ') }));
								if (!LivePSStuff.commands.permissions(rank as Perms, null, message)) throw new ChatError($T('ACCESS_DENIED'));
							}
							await updateConfig(message.target.id, config => {
								const { [key]: _old, ...rest } = config.permissions ?? {};
								config.permissions = rank === 'default' ? rest : { ...rest, [key]: rank as Perms };
							});
							showDashboard(message, key.split('.')[0]);
						},
					},
					tour: {
						name: 'tour',
						help: 'Sets the tour autostart and autodq timers (in minutes), or `off` to disable.',
						syntax: 'CMD [autostart], [autodq] | off',
						async run({ message, arg, $T }) {
							const timer = arg.split(',').map(term => Number(term.trim()));
							if (toId(arg) !== 'off' && (timer.length !== 2 || timer.some(value => !Number.isInteger(value) || value < 0))) {
								throw new ChatError($T('COMMANDS.ROOMSETTINGS.INVALID_TIMERS'));
							}
							await updateConfig(message.target.id, config => {
								config.tour = { timer: toId(arg) === 'off' ? null : (timer as [number, number]) };
							});
							showDashboard(message, '');
						},
					},
					points: {
						name: 'points',
						help: 'Manages the points types of the room.',
						syntax: 'CMD [add | remove | primary | format] ...',
						async run({ run }) {
							return run('help roomsettings points');
						},
						children: {
							add: {
								name: 'add',
								help: 'Adds or updates a points type.',
								syntax: 'CMD [id], [singular], [plural], [symbol]',
								async run({ message, arg, $T }) {
									const [rawId, singular, plural, symbol] = arg.split(',').map(term => term.trim());
									const id = toId(rawId);
									if (!id || !singular || !plural || !symbol) throw new ChatError($T('COMMANDS.ROOMSETTINGS.POINTS_FIELDS_REQUIRED'));
									const points = PSRoomConfigs[message.target.id]?.points;
									await updateConfig(message.target.id, config => {
										config.points = {
											types: { ...points?.types, [id]: { id, singular, plural, symbol } },
											priority: points?.priority.includes(id) ? points.priority : [...(points?.priority ?? []), id],
											format: points?.format ?? '',
										};
									});
									showDashboard(message, '');
								},
							},
							remove: {
								name: 'remove',
								help: 'Removes a points type.',
								syntax: 'CMD [id]',
								async run({ message, arg, $T }) {
									const id = toId(arg);
									const points = PSRoomConfigs[message.target.id]?.points;
									if (!points?.types[id]) throw new ChatError($T('COMMANDS.ROOMSETTINGS.POINTS_TYPE_NOT_FOUND'));
									const { [id]: _removed, ...types } = points.types;
									await updateConfig(message.target.id, config => {
										config.points = { ...points, types, priority: points.priority.filter(type => type !== id) };
									});
									showDashboard(message, '');
								},
							},
							primary: {
								name: 'primary',
								help: 'Makes a points type the primary (default) one.',
								syntax: 'CMD [id]',
								async run({ message, arg, $T }) {
									const id = toId(arg);
									const points = PSRoomConfigs[message.target.id]?.points;
									if (!points?.types[id]) throw new ChatError($T('COMMANDS.ROOMSETTINGS.POINTS_TYPE_NOT_FOUND'));
									await updateConfig(message.target.id, config => {
										config.points = { ...points, priority: [id, ...points.priority.filter(type => type !== id)] };
									});
									showDashboard(message, '');
								},
							},
							format: {
								name: 'format',
								help: 'Sets the leaderboard style.',
								syntax: 'CMD [style]',
								async run({ message, arg, $T }) {
									const format = toId(arg);
									const points = PSRoomConfigs[message.target.id]?.points;
									if (!points) throw new ChatError($T('COMMANDS.ROOMSETTINGS.ADD_POINTS_FIRST'));
									if (format && !(format in LB_STYLES)) throw new ChatError($T('COMMANDS.ROOMSETTINGS.INVALID_STYLE'));
									await updateConfig(message.target.id, config => {
										config.points = { ...points, format };
									});
									showDashboard(message, '');
								},
							},
						},
					},
				},
				async run({ message }) {
					showDashboard(message, '');
				},
			},
		]
	: [];
