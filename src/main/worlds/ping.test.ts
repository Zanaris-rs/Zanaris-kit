import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pingOrigin, type PingIo } from './ping.ts';

/** Answers from a script of outcomes, on a clock that reads out the given times. */
function io(outcomes: (number | 'fail')[], times: number[]): PingIo & { urls: string[] } {
    const urls: string[] = [];
    return {
        urls,
        fetch: async url => {
            urls.push(url);
            const next = outcomes.shift() ?? 200;
            if (next === 'fail') throw new Error('reset');
            return new Response('{}', { status: next });
        },
        now: () => times.shift() ?? 0
    };
}

test('the first request opens the connection and is not counted; the fastest sample is kept', async () => {
    // warm-up 0→900, then 1000→1080, 1100→1142.4, 1200→1260
    const fake = io([], [0, 900, 1000, 1080, 1100, 1142.4, 1200, 1260]);
    assert.equal(await pingOrigin('https://w2.play.zanaris.rs/', 3000, fake), 42);
    assert.equal(fake.urls.length, 4);
    assert.equal(fake.urls[0], 'https://w2.play.zanaris.rs/world.json');
});

test('a failed or non-2xx sample is skipped and the rest still count', async () => {
    // Failed samples read the clock once, at their start.
    const fake = io([200, 'fail', 502, 200], [0, 500, 1000, 1100, 1200, 1270]);
    assert.equal(await pingOrigin('https://w1.play.zanaris.rs', 3000, fake), 70);
});

test('a world that does not answer the first request is null, with no more tries', async () => {
    const fake = io(['fail'], [0]);
    assert.equal(await pingOrigin('https://w1.play.zanaris.rs', 3000, fake), null);
    assert.equal(fake.urls.length, 1);
});

test('a world that answers only the first request is null', async () => {
    const fake = io([200, 'fail', 'fail', 'fail'], [0, 100, 200, 300, 400]);
    assert.equal(await pingOrigin('https://w1.play.zanaris.rs', 3000, fake), null);
});

test('never reports zero', async () => {
    const fake = io([], [0, 100, 200, 200.2]);
    assert.equal(await pingOrigin('https://w1.play.zanaris.rs', 3000, fake, 1), 1);
});
