import { performance } from 'node:perf_hooks';

/** What `pingOrigin` needs from outside, so it runs under node --test with fakes. */
export interface PingIo {
    fetch(url: string, init: { signal: AbortSignal; cache: 'no-store' }): Promise<Response>;
    now(): number;
}

/**
 * The round trip to a Zanaris world, in whole milliseconds, or null when it
 * did not answer. Never throws.
 *
 * `probeLatency` times a TCP connect, which only reaches the nearest thing
 * that accepts one. Every Zanaris world sits behind the same proxy, and some
 * reach it over a tunnel from somewhere else, so a connect time reads the
 * same for every world. A request for the world's own `world.json` goes all
 * the way to the game server and back, the path the game itself takes.
 *
 * The first request opens the connection (name, TCP, TLS) and is not counted.
 * Then `samples` more ride that connection, and the fastest is kept, so one
 * sample a busy network slowed down does not set the figure.
 */
export async function pingOrigin(
    origin: string,
    timeoutMs: number,
    io: PingIo = { fetch: (url, init) => fetch(url, init), now: () => performance.now() },
    samples = 3
): Promise<number | null> {
    const url = `${origin.replace(/\/+$/, '')}/world.json`;
    const once = async (): Promise<number | null> => {
        const started = io.now();
        try {
            const response = await io.fetch(url, { signal: AbortSignal.timeout(timeoutMs), cache: 'no-store' });
            // The whole answer, not just its headers.
            await response.arrayBuffer();
            if (!response.ok) return null;
        } catch {
            return null;
        }
        return io.now() - started;
    };

    if ((await once()) === null) return null;
    let best: number | null = null;
    for (let i = 0; i < samples; i++) {
        const took = await once();
        if (took !== null && (best === null || took < best)) best = took;
    }
    return best === null ? null : Math.max(1, Math.round(best));
}
