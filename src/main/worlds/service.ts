import type { Detail, WorldRow, WorldsDef } from '../../shared/worlds.ts';
import { listWorlds, worldEndpoint, worldUrl } from './sources.ts';

/** Everything the service needs from the outside, so it runs under node --test with fakes. */
export interface WorldsIo {
    fetchJson(url: string): Promise<unknown>;
    /** TCP connect time to a world's host. */
    probe(host: string, port: number, timeoutMs: number): Promise<number | null>;
    /** Round trip to a Zanaris world's own `world.json`; see `pingOrigin`. */
    ping(origin: string, timeoutMs: number): Promise<number | null>;
    now(): number;
}

/**
 * What `WorldsIo.fetchJson` throws for an answer that arrived with a status
 * other than 2xx, so a server turning the request away reads differently from
 * a network that never reached it.
 */
export class HttpStatusError extends Error {
    readonly status: number;
    constructor(status: number) {
        super(`HTTP ${status}`);
        this.name = 'HttpStatusError';
        this.status = status;
    }
}

/** A failure inside the fetch, as opposed to one reading what it fetched. */
class FetchFailure extends Error {
    readonly reason: unknown;
    constructor(reason: unknown) {
        super(reason instanceof Error ? reason.message : String(reason));
        this.reason = reason;
    }
}

export const WORLDS_UNREACHABLE = "Couldn't reach the world list. Check your connection, then press Refresh.";
export const WORLDS_RATE_LIMITED = 'The server is turning requests away for now. Try Refresh in a minute.';
export const WORLDS_SERVER_PROBLEM = "The world list's server is having a problem. Try Refresh shortly.";
export const WORLDS_UNREADABLE = "The world list came back in a form the kit can't read.";

/**
 * Why a refresh failed, in the pane's words. The raw error — `HTTP 503`,
 * `net::ERR_NAME_NOT_RESOLVED`, a parser's "expected a list" — is the kit's
 * business, not the player's; what the player can do about it is the only
 * part worth saying. Hiscores says its own failures the same way.
 */
export function worldsError(err: unknown): string {
    if (!(err instanceof FetchFailure)) return WORLDS_UNREADABLE;
    const reason = err.reason;
    if (reason instanceof HttpStatusError) {
        if (reason.status === 429) return WORLDS_RATE_LIMITED;
        return reason.status >= 500 ? WORLDS_SERVER_PROBLEM : WORLDS_UNREADABLE;
    }
    // Reached, and answered with something that is not JSON.
    if (reason instanceof SyntaxError) return WORLDS_UNREADABLE;
    return WORLDS_UNREACHABLE;
}

export interface ServiceView {
    status: 'idle' | 'loading' | 'ready' | 'error';
    worlds: WorldRow[];
    fetchedAt: number | null;
    error: string | null;
}

/**
 * One per server, shared by every window of that server: the world list,
 * cached for a while, and the latency of each world's host. A failed refresh
 * keeps the last good list so the panel is never empty; an error is reported
 * beside it. Intervals belong to the caller.
 */
export class WorldsService {
    private readonly def: WorldsDef;
    private readonly io: WorldsIo;
    private readonly cacheMs: number;
    private readonly probeTimeoutMs: number;
    private status: ServiceView['status'] = 'idle';
    private rows: WorldRow[] = [];
    private fetchedAt: number | null = null;
    private error: string | null = null;
    private inFlight: Promise<ServiceView> | null = null;
    private probing: Promise<void> | null = null;
    private readonly subscribers = new Set<(view: ServiceView) => void>();

    constructor(def: WorldsDef, io: WorldsIo, opts: { cacheMs?: number; probeTimeoutMs?: number } = {}) {
        this.def = def;
        this.io = io;
        this.cacheMs = opts.cacheMs ?? 30_000;
        this.probeTimeoutMs = opts.probeTimeoutMs ?? 3_000;
    }

    view(): ServiceView {
        return { status: this.status, worlds: this.rows.map(r => ({ ...r })), fetchedAt: this.fetchedAt, error: this.error };
    }

    /** Fetches the list unless a fresh one is cached. Concurrent callers share the fetch. */
    list(force = false): Promise<ServiceView> {
        if (this.inFlight) return this.inFlight;
        const fresh = this.fetchedAt !== null && this.io.now() - this.fetchedAt < this.cacheMs;
        if (!force && fresh && this.status === 'ready') return Promise.resolve(this.view());

        this.status = 'loading';
        this.emit();
        this.inFlight = (async () => {
            try {
                // Each fetch wrapped, so `worldsError` can tell a failure to
                // reach the list from a list that came back unreadable.
                const worlds = await listWorlds(this.def, async url => {
                    try {
                        return await this.io.fetchJson(url);
                    } catch (err) {
                        throw new FetchFailure(err);
                    }
                });
                const latency = new Map(this.rows.map(r => [r.id, r.latencyMs]));
                this.rows = worlds.map(w => ({ ...w, latencyMs: latency.get(w.id) ?? null }));
                this.fetchedAt = this.io.now();
                this.status = 'ready';
                this.error = null;
            } catch (err) {
                this.status = 'error';
                this.error = worldsError(err);
            } finally {
                this.inFlight = null;
            }
            this.emit();
            return this.view();
        })();
        return this.inFlight;
    }

    /**
     * How a world is measured, and the key that lets worlds sharing a target
     * share one measurement. A Zanaris world is pinged at its own origin,
     * because all of them share a proxy a connect would stop at; any other
     * world is a TCP connect to its game page's host, the only thing every
     * server has. Null when the world has no address to measure.
     */
    private target(row: WorldRow, detail: Detail): { key: string; measure: () => Promise<number | null> } | null {
        if (this.def.source.kind === 'zanaris' && row.origin !== null) {
            const origin = row.origin;
            return { key: `ping ${origin}`, measure: () => this.io.ping(origin, this.probeTimeoutMs) };
        }
        let url: string;
        try {
            url = worldUrl(this.def, row, detail);
        } catch {
            return null;
        }
        const { host, port } = worldEndpoint(url);
        return { key: `tcp ${host}:${port}`, measure: () => this.io.probe(host, port, this.probeTimeoutMs) };
    }

    /** Measures one listed world, the way `probeAll` would; null when it is not listed or did not answer. */
    async latencyOf(id: number, detail: Detail): Promise<number | null> {
        const row = this.rows.find(r => r.id === id);
        const target = row ? this.target(row, detail) : null;
        return target ? target.measure() : null;
    }

    /** Measures every distinct target once and lands the figures on the rows. A pass already running is shared. */
    probeAll(detail: Detail): Promise<void> {
        if (this.probing) return this.probing;
        this.probing = (async () => {
            const targets = new Map<string, { measure: () => Promise<number | null>; ids: number[] }>();
            for (const row of this.rows) {
                const found = this.target(row, detail);
                if (!found) continue;
                const target = targets.get(found.key) ?? { measure: found.measure, ids: [] };
                target.ids.push(row.id);
                targets.set(found.key, target);
            }
            const results = await Promise.allSettled([...targets.values()].map(async target => ({ target, ms: await target.measure() })));
            const byId = new Map<number, number | null>();
            for (const result of results) {
                if (result.status !== 'fulfilled') continue;
                for (const id of result.value.target.ids) byId.set(id, result.value.ms);
            }
            this.rows = this.rows.map(r => (byId.has(r.id) ? { ...r, latencyMs: byId.get(r.id) ?? null } : r));
            this.probing = null;
            this.emit();
        })();
        return this.probing;
    }

    subscribe(cb: (view: ServiceView) => void): () => void {
        this.subscribers.add(cb);
        return () => {
            this.subscribers.delete(cb);
        };
    }

    private emit(): void {
        const view = this.view();
        for (const cb of this.subscribers) cb(view);
    }
}
