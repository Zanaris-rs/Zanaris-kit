import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isRemovable, nextStartup, readNewServerInput, removeQuestion, serversMenu, serversView, startupServers, type ServersMenuEntry } from './servers.ts';
import { DEFAULT_SERVERS, serverMenuLabel } from './catalog.ts';
import type { ServerDef } from '../shared/catalog.ts';

const catalog = DEFAULT_SERVERS.map(s => ({ ...s }) as ServerDef);
const ids = (list: readonly ServerDef[]): string[] => list.map(s => s.id);

test('an empty startup list opens Zanaris, which a launch shows as the Zanaris window', () => {
    assert.deepEqual(ids(startupServers([], catalog)), ['zanaris']);
});

test('with Zanaris removed, an empty list opens the first catalog entry', () => {
    assert.deepEqual(ids(startupServers([], catalog.filter(s => s.id !== 'zanaris'))), ['lostcity']);
});

test('ids the catalog no longer holds are dropped, and what is left still opens', () => {
    assert.deepEqual(ids(startupServers(['zanaris', 'gone'], catalog)), ['zanaris']);
});

test('a list of only stale ids falls back rather than opening no windows at all', () => {
    assert.deepEqual(ids(startupServers(['gone', 'also-gone'], catalog)), ['zanaris']);
});

test('the set is de-duplicated and ordered by the catalog, not by the stored list', () => {
    assert.deepEqual(ids(startupServers(['zanaris', 'lostcity', 'zanaris'], catalog)), ['lostcity', 'zanaris']);
});

test('an empty catalog opens nothing rather than throwing', () => {
    assert.deepEqual(startupServers(['lostcity'], []), []);
});

test('built-ins are not removable, because load never puts one back', () => {
    assert.equal(isRemovable('lostcity'), false);
    assert.equal(isRemovable('singleplayer'), false);
    assert.equal(isRemovable('my-server'), true);
});

test('a row carries what Settings draws, and marks the ones a launch opens', () => {
    const view = serversView({ catalog, startup: ['zanaris'], openCounts: new Map([['lostcity', 2]]) });
    const lostcity = view.rows.find(r => r.id === 'lostcity')!;
    const zanaris = view.rows.find(r => r.id === 'zanaris')!;
    assert.equal(lostcity.open, 2);
    assert.equal(lostcity.atStartup, false);
    assert.equal(lostcity.removable, false);
    assert.equal(zanaris.atStartup, true);
    assert.equal(zanaris.onlyStartup, true, 'the one server a launch opens');
    assert.equal(view.rows.length, catalog.length, 'every catalog entry gets a row, gated or not');
});

test('with nothing ticked, the row a launch falls back to shows ticked, and held', () => {
    const view = serversView({ catalog, startup: [], openCounts: new Map() });
    const ticked = view.rows.filter(r => r.atStartup);
    assert.deepEqual(ticked.map(r => r.id), ['zanaris']);
    assert.equal(ticked[0]!.onlyStartup, true);
    const two = serversView({ catalog, startup: ['lostcity', 'zanaris'], openCounts: new Map() });
    assert.equal(two.rows.some(r => r.onlyStartup), false, 'with two ticked, either may go');
});

test('ticking another keeps the fallback that was shown ticked', () => {
    assert.deepEqual(nextStartup([], catalog, 'lostcity', true), ['zanaris', 'lostcity']);
    assert.deepEqual(nextStartup(['zanaris'], catalog, 'zanaris', true), ['zanaris'], 'already ticked');
});

test('the last server a launch opens cannot be unticked, and any other can', () => {
    assert.deepEqual(nextStartup([], catalog, 'zanaris', false), ['zanaris']);
    assert.deepEqual(nextStartup(['zanaris'], catalog, 'zanaris', false), ['zanaris']);
    assert.deepEqual(nextStartup(['lostcity', 'zanaris'], catalog, 'lostcity', false), ['zanaris']);
});

test('nextStartup drops stale ids and never adds one the catalog lacks', () => {
    assert.deepEqual(nextStartup(['gone', 'zanaris'], catalog, 'lostcity', true), ['zanaris', 'lostcity']);
    assert.deepEqual(nextStartup(['zanaris'], catalog, 'gone', true), ['zanaris']);
});

test('Remove asks by name, and says it would have to be added again by hand', () => {
    assert.deepEqual(removeQuestion({ name: 'My Server' }), { message: 'Remove My Server?', detail: "You'd have to add it again by hand." });
});

test('readNewServerInput refuses anything that is not the five fields', () => {
    assert.equal(readNewServerInput(null), null);
    assert.equal(readNewServerInput({ name: 'X' }), null);
    assert.equal(readNewServerInput({ name: 'X', url: 'x.test', revision: '274', wikiHome: null, notes: null }), null);
    assert.deepEqual(readNewServerInput({ name: 'X', url: 'x.test', revision: 274, wikiHome: null, notes: null }), {
        name: 'X',
        url: 'x.test',
        revision: 274,
        wikiHome: null,
        notes: null
    });
});

// ── a game window's Servers menu ──────────────────────────────────────────

const menuItems = (entries: ServersMenuEntry[]): Extract<ServersMenuEntry, { kind: 'item' }>[] => entries.filter((e): e is Extract<ServersMenuEntry, { kind: 'item' }> => e.kind === 'item');

test('the Servers menu lists every server as File > New Window For names it, counts the open ones, and ends with Manage Servers', () => {
    const entries = serversMenu({ catalog, openCounts: new Map([['lostcity', 2]]), isMac: true });
    assert.deepEqual(
        menuItems(entries).map(e => e.label),
        [...catalog.map(s => (s.id === 'lostcity' ? `${serverMenuLabel(s)} · 2 open` : serverMenuLabel(s))), 'Manage Servers…']
    );
    assert.deepEqual(entries.map(e => e.kind), [...catalog.map(() => 'item'), 'separator', 'item']);
    assert.deepEqual(menuItems(entries)[0]?.action, { kind: 'open', server: catalog[0]!.id });
    assert.deepEqual(menuItems(entries).at(-1)?.action, { kind: 'manage' });
    assert.ok(menuItems(entries).every(e => e.enabled));
});

test('an empty server list says so, greyed, and still offers Manage Servers', () => {
    const entries = serversMenu({ catalog: [], openCounts: new Map(), isMac: true });
    assert.deepEqual(
        menuItems(entries).map(e => [e.label, e.enabled, e.action]),
        [
            ['No servers in the list', false, null],
            ['Manage Servers…', true, { kind: 'manage' }]
        ]
    );
});

test("a server's name as typed shows its & off macOS, where a menu reads one as a shortcut's mark", () => {
    const rock = { ...catalog[0]!, id: 'rock', name: 'Rock & Roll', revision: null } as ServerDef;
    assert.equal(menuItems(serversMenu({ catalog: [rock], openCounts: new Map(), isMac: false }))[0]?.label, 'Rock && Roll');
    assert.equal(menuItems(serversMenu({ catalog: [rock], openCounts: new Map(), isMac: true }))[0]?.label, 'Rock & Roll');
});
