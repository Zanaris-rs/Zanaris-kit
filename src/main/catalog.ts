import { existsSync, mkdirSync, readFileSync, renameSync } from 'node:fs';
import { dirname } from 'node:path';
import type { NewServerInput, ServerDef, WikiDef } from '../shared/catalog.ts';
import type { HiscoresDef } from '../shared/hiscores.ts';
import { CUSTOM_ID_PREFIX, isTimerDef, type TimerDef } from '../shared/timers.ts';
import type { Bookmark } from '../shared/worlds.ts';
import { DEFAULT_BUILD } from '../shared/engines.ts';
import { isWorldsDef } from './worlds/sources.ts';
import { newServerTimers } from './timers/defs.ts';
import { recipeRevision } from './homeserver/recipes.ts';
import { writeWhole } from './wholeFile.ts';

/** LostHQ has no discoverable search endpoint (its index.php?search= returns the homepage). */
const LOSTHQ: WikiDef = { home: 'https://2004.losthq.rs/', search: null };

/**
 * The reference links the Guides list offers, in the order it draws them.
 *
 * These are the community's own tools, not ours, and two of the slugs do not
 * match their names — the bestiary is served at `?p=droptables`, the skills
 * calculator at `?p=calculators` — so they are written out rather than
 * derived. `icon` names a sprite the renderer knows; see `iconFor` there.
 *
 * Which servers get which of them is the whole of the per-server gating, and
 * it lives here as data rather than as a condition anywhere else: a window
 * offers the Guides tool exactly when its entry has bookmarks.
 */
const GUIDE_LINKS: Bookmark[] = [
    { name: 'Coordinates', url: 'https://tools.losthq.rs/cluecoordinator/', icon: 'coordinates' },
    { name: 'Clue Help', url: 'https://2004.losthq.rs/?p=clueguides', icon: 'cluehelp' },
    { name: 'Puzzle Solver', url: 'https://razgals.github.io/Clue-Puzzle-Solver-Standalone/', icon: 'puzzle' },
    { name: 'World Map', url: 'https://tools.losthq.rs/map', icon: 'worldmap' },
    { name: 'Quest Guides', url: 'https://2004.losthq.rs/?p=questguides', icon: 'questguides' },
    { name: 'Skill Guides', url: 'https://2004.losthq.rs/?p=skillguides', icon: 'skillguides' },
    { name: 'Skills Calculator', url: 'https://2004.losthq.rs/?p=calculators', icon: 'calculator' },
    { name: 'Bestiary', url: 'https://2004.losthq.rs/?p=droptables', icon: 'bestiary' },
    { name: 'Item Database', url: 'https://2004.losthq.rs/?p=itemdb', icon: 'itemdb' }
];

/** Lost City's own two, which mean nothing on another server: its forums and its prices. */
const LOSTCITY_FORUMS: Bookmark = { name: 'Forums', url: 'https://lostcity.rs', icon: 'forums' };
const LOSTCITY_MARKETS: Bookmark = { name: 'Markets', url: 'https://markets.lostcity.rs', icon: 'markets' };

/** Lost City's list, in the order the nav has always shown it: forums first, markets among the tools. */
const LOSTCITY_LINKS: Bookmark[] = [LOSTCITY_FORUMS, ...GUIDE_LINKS.slice(0, 4), LOSTCITY_MARKETS, ...GUIDE_LINKS.slice(4)];

/**
 * Lost City's lookup, hoisted because the version 3 → 4 migration matches the
 * bare template a version 3 file holds against this exact URL. The string on
 * disk is the one that shipped from here, so the two must not drift apart.
 */
const LOSTCITY_HISCORES: HiscoresDef = {
    source: { kind: 'lostcity', url: 'https://2004.lostcity.rs/api/hiscores/player/{name}' },
    site: 'https://2004.lostcity.rs/hiscores'
};

/**
 * Zanaris's world hosts. The label carries no revision, so a revision bump
 * renames nothing; the `.04` names the 274 line used now redirect here.
 */
const zanarisWorldHost = (world: number): string => `w${world}.play.zanaris.rs`;

/** Where Zanaris's built-in entry opens: World 1. */
const ZANARIS_URL = `https://${zanarisWorldHost(1)}/rs2.cgi?lowmem=1`;

/**
 * Every address the kit has shipped as Zanaris's `url` before the current
 * one, matched exactly by `refreshZanaris`. A stored url found here was the
 * kit's, never the player's, so it is moved to the current one; anything else
 * the entry holds was typed by hand and is left alone. Append-only: an older
 * install may still hold any of them.
 */
const ZANARIS_SHIPPED_URLS: readonly string[] = ['https://w1.04.zanaris.rs/rs2.cgi?lowmem=1'];

export const DEFAULT_SERVERS: readonly ServerDef[] = [
    {
        id: 'lostcity',
        kind: 'remote',
        name: 'Lost City',
        url: 'https://w5-2004.lostcity.rs/rs2.cgi?plugin=0&world=5&lowmem=1',
        revision: 274,
        wiki: LOSTHQ,
        map: 'https://tools.losthq.rs/map',
        // `lostcity.rs` is the forums and `razgals.github.io` the puzzle solver;
        // both are here because a page tab may not visit a host this list does not
        // name. Widening it also widens what `refreshHiscores` below will accept as
        // being this built-in — see the note there.
        hosts: ['w5-2004.lostcity.rs', '2004.lostcity.rs', 'lostcity.rs', '2004.losthq.rs', 'tools.losthq.rs', 'markets.lostcity.rs', 'razgals.github.io'],
        notes: null,
        worlds: {
            source: { kind: 'losthq', url: 'https://2004.losthq.rs/pages/api/worlds.php' },
            template: 'https://w{world}-2004.lostcity.rs/rs2.cgi?plugin=0&world={world}&lowmem={lowmem}',
            detail: true,
            defaultWorld: 5
        },
        bookmarks: LOSTCITY_LINKS.map(copyBookmark),
        hiscores: LOSTCITY_HISCORES,
        // Written out in each entry rather than shared: the two clocks are the
        // same on every server today, and listing them per server is what lets
        // one server's change without the others'. AFK matches the client,
        // which sends its idle packet after 90 seconds without input.
        timers: [
            { id: 'afk', name: 'AFK', kind: 'countdown', durationMs: 90_000, thresholdMs: 15_000, volume: 0.8, afk: true },
            { id: 'thieving', name: 'Thieving', kind: 'countdown', durationMs: 300_000, thresholdMs: 30_000, volume: 0.8, afk: false }
        ]
    },
    {
        id: 'zanaris',
        kind: 'remote',
        name: 'Zanaris',
        url: ZANARIS_URL,
        revision: 289,
        wiki: LOSTHQ,
        map: 'https://tools.losthq.rs/map',
        // `w1.04.zanaris.rs` is the 274 line's host and stays: an entry stored
        // before the move still points there, and the refreshes below only
        // touch an entry whose host is in this list. Dropping it would leave
        // those installs on the old address with no way back to the new one.
        hosts: [zanarisWorldHost(1), zanarisWorldHost(2), 'w1.04.zanaris.rs', 'zanaris.rs', '2004.losthq.rs', 'tools.losthq.rs', 'razgals.github.io'],
        notes: null,
        worlds: {
            source: { kind: 'zanaris', url: 'https://zanaris.rs/worlds.json' },
            template: '{url}/rs2.cgi?lowmem={lowmem}',
            detail: true,
            defaultWorld: 1
        },
        // Everything but Lost City's own forums and prices.
        bookmarks: GUIDE_LINKS.map(copyBookmark),
        hiscores: {
            source: { kind: 'zanaris', url: 'https://zanaris.rs/api/hiscores/player/{name}' },
            site: 'https://zanaris.rs/hiscores'
        },
        timers: [
            { id: 'afk', name: 'AFK', kind: 'countdown', durationMs: 90_000, thresholdMs: 15_000, volume: 0.8, afk: true },
            { id: 'thieving', name: 'Thieving', kind: 'countdown', durationMs: 300_000, thresholdMs: 30_000, volume: 0.8, afk: false }
        ]
    },
    {
        id: 'lostcitylabs',
        kind: 'remote',
        name: 'Lost City Labs',
        url: 'https://www.lostcitylabs.com/play/world-1/',
        revision: null,
        wiki: null,
        map: null,
        hosts: ['www.lostcitylabs.com'],
        notes: 'May 2005 per Lost City Labs',
        worlds: {
            source: { kind: 'static', worlds: [1, 2, 3, 4].map(id => ({ id, name: `World ${id}`, region: 'Germany', members: true })) },
            template: 'https://www.lostcitylabs.com/play/world-{world}/',
            detail: false,
            defaultWorld: 1
        },
        bookmarks: [],
        hiscores: {
            source: { kind: 'labs', url: 'https://www.lostcitylabs.com/hiscores/player?name={name}' },
            site: 'https://www.lostcitylabs.com/hiscores'
        },
        timers: [
            { id: 'afk', name: 'AFK', kind: 'countdown', durationMs: 90_000, thresholdMs: 15_000, volume: 0.8, afk: true },
            { id: 'thieving', name: 'Thieving', kind: 'countdown', durationMs: 300_000, thresholdMs: 30_000, volume: 0.8, afk: false }
        ]
    },
    {
        id: 'singleplayer',
        kind: 'singleplayer',
        name: 'Home server',
        // The port is applied at runtime: the world is started on a free one.
        url: 'http://127.0.0.1/rs2.cgi?lowmem=1',
        // The default line's; a stored entry follows whichever line the world runs.
        revision: recipeRevision(DEFAULT_BUILD),
        wiki: LOSTHQ,
        map: 'https://tools.losthq.rs/map',
        hosts: ['127.0.0.1', '2004.losthq.rs', 'tools.losthq.rs'],
        notes: 'Runs on this computer.',
        worlds: null,
        // The reference links are offered on the two live servers people play
        // on and nowhere else. A development world is not one of them, and a
        // window with no bookmarks lists no links in its menus or launcher.
        bookmarks: [],
        // A one-player world has nobody to rank, so your home server offers no lookup.
        hiscores: null,
        timers: [
            { id: 'afk', name: 'AFK', kind: 'countdown', durationMs: 90_000, thresholdMs: 15_000, volume: 0.8, afk: true },
            { id: 'thieving', name: 'Thieving', kind: 'countdown', durationMs: 300_000, thresholdMs: 30_000, volume: 0.8, afk: false }
        ]
    }
];

export type ParsedUrl = { ok: true; url: string } | { ok: false; error: string };

/**
 * Normalises a typed address into an absolute http(s) URL. A missing scheme is
 * read as https; anything that is not a web URL is rejected so a view can never
 * be pointed at file: or javascript: content.
 */
export function parseServerUrl(input: string): ParsedUrl {
    const text = input.trim();
    if (!text) return { ok: false, error: 'Enter an address.' };

    const hasScheme = /^[a-z][a-z0-9+.-]*:/i.test(text);
    let url: URL;
    try {
        url = new URL(hasScheme ? text : `https://${text}`);
    } catch {
        return { ok: false, error: `Not a valid address: ${text}` };
    }

    if (url.protocol !== 'http:' && url.protocol !== 'https:') {
        return { ok: false, error: `Only http and https are supported, not ${url.protocol.slice(0, -1)}.` };
    }
    if (!url.hostname) return { ok: false, error: 'The address needs a host name.' };
    return { ok: true, url: url.href };
}

export function originOf(url: string): string {
    return new URL(url).origin;
}

export function hostOf(url: string): string {
    return new URL(url).host;
}

export function slugify(name: string): string {
    const slug = name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '');
    return slug || 'server';
}

export function uniqueId(base: string, taken: ReadonlySet<string>): string {
    if (!taken.has(base)) return base;
    for (let n = 2; ; n++) {
        const id = `${base}-${n}`;
        if (!taken.has(id)) return id;
    }
}

/** How a server reads in a menu: the name, plus its revision when known. */
export function serverMenuLabel(server: Pick<ServerDef, 'name' | 'revision'>): string {
    return server.revision === null ? server.name : `${server.name} (rev ${server.revision})`;
}

export type CreateResult = { ok: true; server: ServerDef } | { ok: false; error: string };

/** Turns the add form into a catalog entry, or says what is wrong with it. */
export function createServer(input: NewServerInput, existing: readonly ServerDef[]): CreateResult {
    const name = input.name.trim();
    if (!name) return { ok: false, error: 'Enter a name.' };

    const url = parseServerUrl(input.url);
    if (!url.ok) return url;

    if (input.revision !== null && (!Number.isInteger(input.revision) || input.revision <= 0)) {
        return { ok: false, error: 'Revision must be a whole number, or left blank.' };
    }

    let wiki: WikiDef | null = null;
    if (input.wikiHome !== null && input.wikiHome.trim() !== '') {
        const home = parseServerUrl(input.wikiHome);
        if (!home.ok) return { ok: false, error: `Wiki address: ${home.error}` };
        wiki = { home: home.url, search: null };
    }

    const hosts = [...new Set([hostOf(url.url), ...(wiki ? [hostOf(wiki.home)] : [])])];
    const id = uniqueId(slugify(name), new Set(existing.map(s => s.id)));
    const notes = input.notes && input.notes.trim() ? input.notes.trim() : null;

    return {
        ok: true,
        server: { id, kind: 'remote', name, url: url.url, revision: input.revision, wiki, map: null, hosts, notes, worlds: null, bookmarks: [], hiscores: null, timers: newServerTimers() }
    };
}

const isString = (x: unknown): x is string => typeof x === 'string';
const isNullableString = (x: unknown): x is string | null => x === null || typeof x === 'string';

export function isServerDef(x: unknown): x is ServerDef {
    if (typeof x !== 'object' || x === null) return false;
    const s = x as Record<string, unknown>;
    if (!isString(s.id) || s.id === '' || !isString(s.name) || !isString(s.url)) return false;
    if (s.kind !== 'remote' && s.kind !== 'singleplayer') return false;
    if (!parseServerUrl(s.url).ok) return false;
    if (s.revision !== null && !(typeof s.revision === 'number' && Number.isInteger(s.revision) && s.revision > 0)) return false;
    if (s.wiki !== null) {
        if (typeof s.wiki !== 'object' || s.wiki === null) return false;
        const w = s.wiki as Record<string, unknown>;
        if (!isString(w.home) || !isNullableString(w.search)) return false;
    }
    if (!isNullableString(s.map) || !isNullableString(s.notes)) return false;
    if (!Array.isArray(s.hosts) || !s.hosts.every(isString)) return false;
    if (s.worlds !== null && !isWorldsDef(s.worlds)) return false;
    if (!Array.isArray(s.bookmarks) || !s.bookmarks.every(isBookmark)) return false;
    if (s.hiscores !== null && !isHiscoresDef(s.hiscores)) return false;
    if (!Array.isArray(s.timers) || !s.timers.every(isBuiltInTimer) || new Set(s.timers.map(t => (t as TimerDef).id)).size !== s.timers.length) return false;
    return true;
}

/**
 * A hiscores block that can actually be used: a source this kit knows how to
 * read, a lookup URL the name can be substituted into, and either a page to
 * link to or nothing. An unknown kind is rejected rather than tolerated —
 * `sources.ts` has no branch for it, so keeping it would only fail later, in
 * front of the player.
 */
function isHiscoresDef(x: unknown): x is HiscoresDef {
    if (typeof x !== 'object' || x === null) return false;
    const h = x as Record<string, unknown>;
    if (!isNullableString(h.site)) return false;
    if (typeof h.source !== 'object' || h.source === null) return false;
    const source = h.source as Record<string, unknown>;
    if (source.kind !== 'lostcity' && source.kind !== 'zanaris' && source.kind !== 'labs') return false;
    return isString(source.url) && source.url.includes('{name}') && parseServerUrl(source.url).ok;
}

function isBookmark(x: unknown): x is Bookmark {
    if (typeof x !== 'object' || x === null) return false;
    const b = x as Record<string, unknown>;
    if (b.icon !== undefined && !isString(b.icon)) return false;
    return isString(b.name) && b.name.trim() !== '' && isString(b.url) && parseServerUrl(b.url).ok;
}

/** A catalog entry's clocks are all the kit's, so none may carry a custom id. */
function isBuiltInTimer(x: unknown): x is TimerDef {
    return isTimerDef(x) && !x.id.startsWith(CUSTOM_ID_PREFIX);
}

interface CatalogFile {
    version: 5;
    servers: ServerDef[];
}

/** The ids the launcher-era catalog used, one per world. Each maps to the per-server entry that replaces it. */
const LEGACY_IDS: Record<string, string> = {
    'zanaris-w1': 'zanaris',
    'lostcity-w5': 'lostcity',
    'lostcitylabs-w1': 'lostcitylabs'
};

function uniqueIds(servers: readonly ServerDef[]): boolean {
    return new Set(servers.map(s => s.id)).size === servers.length;
}

/** Where the built-in local server pointed, kept only so the migration can recognise the entry it drops. */
const LOCAL_URL = 'http://127.0.0.1:8888/rs2.cgi?lowmem=1';

/**
 * The built-in local server as an older file stored it. The id alone does not
 * say so: with the built-in gone, `slugify('Local')` is free, so an entry that
 * merely took the id back is the user's own. Matching the address too makes
 * the check fail towards keeping an entry rather than dropping one — a hand
 * edited local entry survives as a leftover, which is the cheaper mistake.
 */
function isBuiltInLocal(entry: unknown): boolean {
    if (typeof entry !== 'object' || entry === null) return false;
    const e = entry as Record<string, unknown>;
    // Version 1 predates `kind`; a missing one is the remote it was about to become.
    return e.id === 'local' && (e.kind === 'remote' || e.kind === undefined) && e.url === LOCAL_URL;
}

/**
 * Turns whatever was on disk into a usable list, or null when it cannot be
 * used. A version 1 file (per-world entries, no worlds block) has its
 * built-in entries replaced by the current built-ins, in default order, and
 * keeps any custom entries with the new fields empty, timers excepted: those
 * start with the pair every new server gets. A missing version is 1. An older
 * file's entries are remote unless they say otherwise, and gain the built-in
 * entry for your home server. A version 3 file's `hiscores` template becomes the
 * block the Hiscores tool reads. A version 4 file's entries gain timers: a
 * built-in's own, or the pair every new server gets.
 */
export function migrateCatalog(parsed: unknown): ServerDef[] | null {
    if (typeof parsed !== 'object' || parsed === null) return null;
    const file = parsed as Record<string, unknown>;
    const version = file.version === undefined ? 1 : file.version;
    if (!Array.isArray(file.servers)) return null;

    if (version === 5) {
        return file.servers.every(isServerDef) && uniqueIds(file.servers) ? file.servers.map(copy) : null;
    }
    if (version === 4) {
        const upgraded = file.servers.map(entry => (typeof entry === 'object' && entry !== null ? { ...(entry as object), timers: upgradeTimers(entry as Record<string, unknown>) } : entry));
        return upgraded.every(isServerDef) && uniqueIds(upgraded) ? upgraded.map(copy) : null;
    }

    // Home server superseded the built-in local server, so version 4 has no
    // entry for it. Every older version shipped one, which is why the drop sits
    // above their three steps rather than inside one of them — but strictly
    // below the version 4 branch: version 4 never held the built-in, so an entry
    // with that id in one of those files is the user's own, and deleting it
    // would be the very thing this migration must not do. Dropping before
    // anything is validated also keeps a stale local entry from condemning the
    // whole file, and with it the user's other entries.
    const servers: unknown[] = file.servers.filter((entry: unknown) => !isBuiltInLocal(entry));

    if (version === 3) {
        return fromV3(servers);
    }
    if (version === 2) {
        // A version 2 entry is a version 3 entry without `kind`; the rest of it
        // the version 3 step already knows how to read, so it finishes there.
        const withKind = servers.map(entry => (typeof entry === 'object' && entry !== null ? { kind: 'remote', ...(entry as object) } : entry));
        const upgraded = fromV3(withKind);
        return upgraded ? withHomeServer(upgraded) : null;
    }
    if (version !== 1) return null;

    const builtIn = new Set<string>();
    const custom: ServerDef[] = [];
    for (const entry of servers) {
        if (typeof entry !== 'object' || entry === null) return null;
        const e = entry as Record<string, unknown>;
        const replacement = typeof e.id === 'string' ? LEGACY_IDS[e.id] : undefined;
        if (replacement) {
            builtIn.add(replacement);
            continue;
        }
        const upgraded = { kind: 'remote', ...e, worlds: null, bookmarks: [], hiscores: null, timers: newServerTimers() };
        if (!isServerDef(upgraded)) return null;
        custom.push(copy(upgraded));
    }
    // Version 1 predates `hiscores` entirely, so its entries go to the built-ins
    // for theirs and to null for everyone else's, with no template to rewrite.
    const upgraded = [...DEFAULT_SERVERS.filter(s => builtIn.has(s.id)).map(copy), ...custom];
    return uniqueIds(upgraded) ? withHomeServer(upgraded) : null;
}

/**
 * The version 3 → 4 step. Version 3 kept `hiscores` as a bare URL template and
 * Lost City's is the only one that ever shipped in one, so this is a lookup
 * rather than a parser: anything else a hand-edited file holds becomes null
 * rather than a def the panel would only fail on later.
 */
function fromV3(servers: readonly unknown[]): ServerDef[] | null {
    const upgraded: ServerDef[] = [];
    for (const entry of servers) {
        if (typeof entry !== 'object' || entry === null) return null;
        const e = entry as Record<string, unknown>;
        const hiscores = e.hiscores === LOSTCITY_HISCORES.source.url ? structuredClone(LOSTCITY_HISCORES) : null;
        const withHiscores = { ...e, hiscores, timers: upgradeTimers(e) };
        if (!isServerDef(withHiscores)) return null;
        upgraded.push(copy(withHiscores));
    }
    return uniqueIds(upgraded) ? upgraded : null;
}

/** The clocks an older entry gains on its way to version 5: its built-in's when it is one, or the pair every new server gets. */
function upgradeTimers(entry: Record<string, unknown>): TimerDef[] {
    const builtIn = DEFAULT_SERVERS.find(s => s.id === entry.id && s.kind === (entry.kind ?? 'remote'));
    return builtIn ? structuredClone(builtIn.timers) : newServerTimers();
}

/** Adds the built-in entry for your home server to a list that lacks it, after the last built-in, where the menu has always shown it. */
function withHomeServer(servers: ServerDef[]): ServerDef[] {
    if (servers.some(s => s.id === 'singleplayer')) return servers;
    const entry = copy(DEFAULT_SERVERS.find(s => s.id === 'singleplayer')!);
    const builtInIds = new Set(DEFAULT_SERVERS.map(s => s.id));
    let after = -1;
    for (let i = servers.length - 1; i >= 0 && after < 0; i--) {
        if (builtInIds.has(servers[i]!.id)) after = i;
    }
    return after < 0 ? [...servers, entry] : [...servers.slice(0, after + 1), entry, ...servers.slice(after + 1)];
}

/** The version of servers.json this kit writes. A file of a later one is a newer kit's (`Catalog.newer`). */
export const CATALOG_VERSION = 5;

/**
 * The server list on disk. Loading never fails: a missing file gets the
 * defaults, and a file that cannot be used is renamed aside (kept, not lost)
 * and replaced with the defaults, with `recovered` set so the launcher can say
 * so. A file a newer kit wrote is neither: it is read as far as this kit can
 * and never written, with `newer` set.
 */
export interface CatalogOptions {
    /** The revision of the build line your home server runs. Without it, the default line's. */
    homeServerRevision?: () => number;
}

export class Catalog {
    readonly file: string;
    /** True when the file on disk could not be used and the defaults were written in its place. */
    recovered = false;
    /**
     * The version of a servers.json a newer kit wrote, or null. While it is
     * set nothing is saved — an added or removed server lasts for this run —
     * so going back to this kit for a day cannot cost the newer one its list,
     * which setting the file aside as unreadable once did.
     */
    newer: number | null = null;
    private servers: ServerDef[] = [];
    private readonly options: CatalogOptions;

    constructor(file: string, options: CatalogOptions = {}) {
        this.file = file;
        this.options = options;
    }

    load(): void {
        this.recovered = false;
        this.newer = null;
        if (!existsSync(this.file)) {
            this.servers = DEFAULT_SERVERS.map(copy);
            this.save();
            return;
        }
        try {
            const parsed: unknown = JSON.parse(readFileSync(this.file, 'utf8'));
            const version = (parsed as { version?: unknown } | null)?.version;
            if (typeof version === 'number' && version > CATALOG_VERSION) {
                // Every entry this kit can read as its own, or the defaults
                // for this run when there is none; the file is left alone.
                const listed = (parsed as { servers?: unknown }).servers;
                const readable = Array.isArray(listed) ? listed.filter(isServerDef) : [];
                this.servers = readable.length > 0 && uniqueIds(readable) ? readable.map(copy) : DEFAULT_SERVERS.map(copy);
                this.newer = version;
                // The kit's own knowledge of its built-ins, re-adopted as on
                // every launch — your home server's url, above all, which must be
                // this kit's loopback page and not whatever a newer kit wrote.
                // In memory only: nothing is saved while `newer` is set.
                this.refreshHomeServer();
                this.refreshZanaris();
                this.refreshHiscores();
                this.refreshBookmarks();
                this.refreshTimers();
                return;
            }
            const migrated = migrateCatalog(parsed);
            if (!migrated) throw new Error('not a catalog');
            this.servers = migrated;
            const refreshed = this.refreshHomeServer();
            const moved = this.refreshZanaris();
            const adopted = this.refreshHiscores();
            const relinked = this.refreshBookmarks();
            const retimed = this.refreshTimers();
            // An older file is rewritten in the current shape; that is an upgrade, not a recovery.
            if (refreshed || moved || adopted || relinked || retimed || (parsed as { version?: unknown }).version !== 5) this.save();
        } catch {
            renameSync(this.file, `${this.file}.broken-${Date.now()}`);
            this.servers = DEFAULT_SERVERS.map(copy);
            this.recovered = true;
            this.save();
        }
    }

    /**
     * Where a built-in server's hiscores live is the kit's own knowledge, not a
     * choice the user made — the add form has never offered the field — so a
     * stored entry must not freeze it, for the same reason the entry for
     * your home server must not freeze its revision. Version 3 knew only Lost City's
     * lookup, and left Zanaris and Labs with the null they were written with;
     * without this, every install that already exists would keep that null
     * forever, since a file already at version 4 or later never passes through
     * the 3 → 4 step again.
     * It also means an endpoint that moves is picked up on the next launch
     * rather than at the next migration, of which there may not be one.
     *
     * The id alone cannot say an entry is that built-in: with the local server
     * gone, a user can add a server whose name slugifies onto a built-in's id.
     * The entry must also be the same kind and already point at one of the
     * built-in's own hosts — a private world called Zanaris keeps its null and
     * never learns to look players up on someone else's server.
     *
     * That last test borrows a list kept for something else. `hosts` is "hosts
     * page tabs may visit", and it is already wider than "this server's own":
     * `2004.losthq.rs` and `tools.losthq.rs` sit on three built-ins at once,
     * because all three offer LostHQ's guides. So the two are coupled now —
     * every domain a bookmark adds to `hosts` in the page-tabs milestone also
     * widens what this guard will accept as being that built-in, silently and
     * with nothing here to notice it. Widen `hosts`, and you widen the guard.
     *
     * A built-in entry hand-edited onto another world's host is skipped and
     * simply never gains a lookup: there is nothing to tell the user here, and
     * a wrong endpoint would be worse than none. An entry whose lookup is
     * hand-edited or deleted, on the other hand, has it put back on the next
     * launch — the block belongs to the kit, so there is no way to turn a
     * built-in's Hiscores tool off by editing the file.
     */
    private refreshHiscores(): boolean {
        let changed = false;
        for (const stored of this.servers) {
            const builtIn = DEFAULT_SERVERS.find(s => s.id === stored.id && s.kind === stored.kind);
            if (!builtIn) continue;
            // The stored url is only known to satisfy parseServerUrl, which reads
            // a scheme-less address as https rather than rewriting it, so the
            // string on disk may have no scheme at all — and hostOf, which parses
            // it raw, would throw. A throw here escapes into load's catch, which
            // renames the file aside and hands the user the defaults: the whole
            // catalog lost to a refresh that was only ever an improvement.
            const url = parseServerUrl(stored.url);
            if (!url.ok || !builtIn.hosts.includes(hostOf(url.url))) continue;
            if (sameHiscores(stored.hiscores, builtIn.hiscores)) continue;
            stored.hiscores = builtIn.hiscores === null ? null : structuredClone(builtIn.hiscores);
            changed = true;
        }
        return changed;
    }

    /**
     * The reference links a built-in server offers, and the hosts its pages may
     * visit, are the kit's knowledge rather than a choice the user made: the add
     * form has never offered either, and the two move together — a link the kit
     * adds is useless unless its host is allowed, and a stored entry that froze
     * the old pair would offer the old list forever, since nothing re-runs a
     * migration on a file already at the current version.
     *
     * What the user *can* do is add a bookmark by hand, and that survives: a
     * stored bookmark whose URL the kit has never shipped is kept and appended
     * after the kit's own. The test is against every link this kit ships
     * anywhere rather than just this server's, so a link that moves between
     * servers — as Markets did, from everyone to Lost City alone — is retired
     * rather than mistaken for the user's, and a link one server has and
     * another does not is not appended to its own list a second time on every
     * launch.
     *
     * Hosts are unioned rather than replaced, so a host added by hand is never
     * taken away; the guard below is the same one `refreshHiscores` uses, and
     * for the same reason.
     */
    private refreshBookmarks(): boolean {
        const shipped = new Set(DEFAULT_SERVERS.flatMap(s => s.bookmarks).map(b => b.url));
        let changed = false;
        for (const stored of this.servers) {
            const builtIn = DEFAULT_SERVERS.find(s => s.id === stored.id && s.kind === stored.kind);
            if (!builtIn) continue;
            const url = parseServerUrl(stored.url);
            if (!url.ok || !builtIn.hosts.includes(hostOf(url.url))) continue;

            const mine = stored.bookmarks.filter(b => !shipped.has(b.url));
            const wanted = [...builtIn.bookmarks, ...mine].map(copyBookmark);
            if (!sameBookmarks(stored.bookmarks, wanted)) {
                stored.bookmarks = wanted;
                changed = true;
            }
            const hosts = [...new Set([...stored.hosts, ...builtIn.hosts])];
            if (hosts.length !== stored.hosts.length) {
                stored.hosts = hosts;
                changed = true;
            }
        }
        return changed;
    }

    /**
     * A built-in server's clocks are the kit's knowledge, like its hiscores:
     * the add form has never offered them, and the player's changes live in
     * state.json as edits on top, so re-adopting the list here loses nothing
     * the player chose. The guard is `refreshHiscores`'s, for the same reason —
     * an entry that only borrowed a built-in's id keeps what it has.
     */
    private refreshTimers(): boolean {
        let changed = false;
        for (const stored of this.servers) {
            const builtIn = DEFAULT_SERVERS.find(s => s.id === stored.id && s.kind === stored.kind);
            if (!builtIn) continue;
            const url = parseServerUrl(stored.url);
            if (!url.ok || !builtIn.hosts.includes(hostOf(url.url))) continue;
            if (sameTimers(stored.timers, builtIn.timers)) continue;
            stored.timers = structuredClone(builtIn.timers);
            changed = true;
        }
        return changed;
    }

    /**
     * Home server runs whichever build line the player picked, so the stored
     * entry must not freeze the revision the file was written under: the File
     * menu would keep naming the old one while the window and the panel name
     * the new. The revision comes from the line the world runs, and the url
     * back from the built-in; everything else the entry carries, the user's own
     * bookmarks included, is left as they left it. Answers whether anything
     * changed, so the file is only rewritten when it did.
     */
    private refreshHomeServer(): boolean {
        const builtIn = DEFAULT_SERVERS.find(s => s.id === 'singleplayer');
        const stored = this.servers.find(s => s.id === 'singleplayer' && s.kind === 'singleplayer');
        if (!builtIn || !stored) return false;
        const revision = this.options.homeServerRevision?.() ?? builtIn.revision;
        let changed = false;
        if (stored.revision !== revision) {
            stored.revision = revision;
            changed = true;
        }
        if (stored.url !== builtIn.url) {
            stored.url = builtIn.url;
            changed = true;
        }
        return changed;
    }

    /**
     * Zanaris moved from revision 274 on the `.04` hosts to 289 on the `.play`
     * ones, and a stored entry keeps the url and revision it was written with,
     * so without this an existing install would go on naming rev 274 and
     * opening the old host. Both are the kit's knowledge rather than the
     * player's — for the revision always, for the url only while it is one the
     * kit shipped (`ZANARIS_SHIPPED_URLS`). A url the player changed is theirs
     * and stays, though its revision still follows the server's while it is
     * on one of Zanaris's hosts.
     *
     * The guard is `refreshHiscores`'s: the same id, the same kind, and a url
     * on one of the built-in's hosts, so a server of the player's own that took
     * the id is never touched. Answers whether anything changed, so the file is
     * only rewritten when it did.
     */
    private refreshZanaris(): boolean {
        const builtIn = DEFAULT_SERVERS.find(s => s.id === 'zanaris');
        if (!builtIn) return false;
        let changed = false;
        for (const stored of this.servers) {
            if (stored.id !== builtIn.id || stored.kind !== builtIn.kind) continue;
            // parseServerUrl first, as in refreshHiscores: a scheme-less url on
            // disk would make hostOf throw and cost the player their catalog.
            const url = parseServerUrl(stored.url);
            if (!url.ok || !builtIn.hosts.includes(hostOf(url.url))) continue;
            if (ZANARIS_SHIPPED_URLS.includes(stored.url)) {
                stored.url = builtIn.url;
                changed = true;
            }
            if (stored.revision !== builtIn.revision) {
                stored.revision = builtIn.revision;
                changed = true;
            }
        }
        return changed;
    }

    /** After a switch of build line: takes the new revision, and writes the file when it changed. */
    followHomeServer(): boolean {
        const changed = this.refreshHomeServer();
        if (changed) this.save();
        return changed;
    }

    list(): ServerDef[] {
        return this.servers.map(copy);
    }

    get(id: string): ServerDef | undefined {
        const found = this.servers.find(s => s.id === id);
        return found ? copy(found) : undefined;
    }

    add(input: NewServerInput): CreateResult {
        const result = createServer(input, this.servers);
        if (result.ok) {
            this.servers.push(result.server);
            this.save();
        }
        return result;
    }

    remove(id: string): boolean {
        const index = this.servers.findIndex(s => s.id === id);
        if (index < 0) return false;
        this.servers.splice(index, 1);
        this.save();
        return true;
    }

    private save(): void {
        // A newer kit's file is left exactly as that kit wrote it (`newer`).
        if (this.newer !== null) return;
        mkdirSync(dirname(this.file), { recursive: true });
        const data: CatalogFile = { version: CATALOG_VERSION, servers: this.servers };
        writeWhole(this.file, `${JSON.stringify(data, null, 2)}\n`);
    }
}

function copy(s: ServerDef): ServerDef {
    return structuredClone(s);
}

/** DEFAULT_SERVERS shares its link lists between entries, so each entry takes its own copy of each. */
function copyBookmark(b: Bookmark): Bookmark {
    return { ...b };
}

/** Whether two lists say the same thing, in the same order, so a refresh only rewrites the file when it must. */
function sameBookmarks(a: readonly Bookmark[], b: readonly Bookmark[]): boolean {
    return a.length === b.length && a.every((x, i) => x.name === b[i]!.name && x.url === b[i]!.url && x.icon === b[i]!.icon);
}

/** Whether two hiscores blocks say the same thing, field by field, so a refresh only rewrites the file when it must. */
function sameHiscores(a: HiscoresDef | null, b: HiscoresDef | null): boolean {
    if (a === null || b === null) return a === b;
    return a.source.kind === b.source.kind && a.source.url === b.source.url && a.site === b.site;
}

/** Whether two clock lists say the same thing, in the same order, so a refresh only rewrites the file when it must. */
function sameTimers(a: readonly TimerDef[], b: readonly TimerDef[]): boolean {
    const fields = ['id', 'name', 'kind', 'durationMs', 'thresholdMs', 'volume', 'afk'] as const;
    return a.length === b.length && a.every((x, i) => fields.every(field => x[field] === b[i]![field]));
}
