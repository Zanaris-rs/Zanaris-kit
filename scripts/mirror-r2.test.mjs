// scripts/mirror-r2.mjs end to end, with a stand-in GitHub API on loopback and
// a stand-in AWS CLI that records what it was asked to do.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { chmodSync, existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const script = fileURLToPath(new URL('./mirror-r2.mjs', import.meta.url));
const scratch = () => mkdtempSync(join(tmpdir(), 'mirror-r2-'));

const FILES = {
    'Zanaris-Kit-1.2.3-universal.dmg': Buffer.alloc(4096, 7),
    'latest-mac.yml': Buffer.from('version: 1.2.3\n'),
    'latest.yml': Buffer.from('version: 1.2.3\npath: Zanaris-Kit-Setup-1.2.3.exe\n')
};
const sha512 = bytes => createHash('sha512').update(bytes).digest('base64');

let server;
let api;
let latestTag = 'v1.2.3';

before(async () => {
    const assets = Object.entries(FILES).map(([name, bytes], i) => ({
        id: 100 + i,
        name,
        size: bytes.length,
        digest: `sha256:${createHash('sha256').update(bytes).digest('hex')}`
    }));
    server = createServer((req, res) => {
        const send = (status, body) => {
            res.writeHead(status, { 'content-type': 'application/json' });
            res.end(JSON.stringify(body));
        };
        if (req.url === '/repos/o/r/releases/tags/v1.2.3') {
            return send(200, { tag_name: 'v1.2.3', draft: false, prerelease: false, published_at: '2027-01-02T10:00:00Z', assets });
        }
        if (req.url === '/repos/o/r/releases/latest') return send(200, { tag_name: latestTag });
        const asset = assets.find(a => req.url === `/repos/o/r/releases/assets/${a.id}`);
        if (asset && req.headers.accept === 'application/octet-stream') {
            res.writeHead(200, { 'content-type': 'application/octet-stream' });
            return res.end(FILES[asset.name]);
        }
        send(404, { message: 'Not Found' });
    });
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    api = `http://127.0.0.1:${server.address().port}`;
});

after(() => server.close());

/** A stand-in `aws`: head-object answers from FAKE_AWS_HEADS or 404; s3 cp records the call and the bytes. */
function fakeAws(dir) {
    const bin = join(dir, 'aws');
    writeFileSync(
        bin,
        `#!/usr/bin/env node
const fs = require('node:fs');
const args = process.argv.slice(2);
const log = process.env.FAKE_AWS_LOG;
const entry = { args, key: process.env.AWS_ACCESS_KEY_ID, region: process.env.AWS_DEFAULT_REGION };
if (args[0] === 's3api' && args[1] === 'head-object') {
    const key = args[args.indexOf('--key') + 1];
    const heads = JSON.parse(process.env.FAKE_AWS_HEADS || '{}');
    fs.appendFileSync(log, JSON.stringify({ ...entry, op: 'head', target: key }) + '\\n');
    if (heads[key]) { process.stdout.write(JSON.stringify(heads[key])); process.exit(0); }
    process.stderr.write('An error occurred (404) when calling the HeadObject operation: Not Found');
    process.exit(254);
}
if (args[0] === 's3' && args[1] === 'cp') {
    fs.appendFileSync(log, JSON.stringify({ ...entry, op: 'put', target: args[3], body: fs.readFileSync(args[2], 'utf8') }) + '\\n');
    process.exit(0);
}
process.exit(2);
`
    );
    chmodSync(bin, 0o755);
    return bin;
}

function run({ tag = 'v1.2.3', secrets = true, heads = {}, extra = [] } = {}) {
    const dir = scratch();
    const log = join(dir, 'aws.log');
    const summary = join(dir, 'summary.md');
    const env = {
        PATH: process.env.PATH,
        GITHUB_API_URL: api,
        GITHUB_REPOSITORY: 'o/r',
        GITHUB_STEP_SUMMARY: summary,
        AWS_CLI: fakeAws(dir),
        FAKE_AWS_LOG: log,
        FAKE_AWS_HEADS: JSON.stringify(heads),
        RUNNER_TEMP: dir,
        CDN_BASE: 'https://cdn.example'
    };
    if (secrets) Object.assign(env, { R2_ACCOUNT_ID: 'acct', R2_ACCESS_KEY_ID: 'kid', R2_SECRET_ACCESS_KEY: 'shh' });
    return new Promise(resolve => {
        execFile(process.execPath, [script, tag, ...extra], { env }, (error, stdout, stderr) => {
            const calls = existsSync(log) ? readFileSync(log, 'utf8').trim().split('\n').filter(Boolean).map(line => JSON.parse(line)) : [];
            resolve({ code: error ? error.code : 0, stdout, stderr, calls, summary: existsSync(summary) ? readFileSync(summary, 'utf8') : '' });
        });
    });
}

const puts = calls => calls.filter(c => c.op === 'put');
const flag = (call, name) => call.args[call.args.indexOf(name) + 1];

test('without the R2 secrets it says so and does nothing', async () => {
    const result = await run({ secrets: false });
    assert.equal(result.code, 0);
    assert.match(result.stdout, /::notice title=R2 mirror skipped::R2 secrets not set \(R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY\)/);
    assert.deepEqual(result.calls, []);
    assert.match(result.summary, /R2 mirror skipped/);
});

test('the latest release: every asset immutable, then the feeds, then kit/latest.json last', async () => {
    latestTag = 'v1.2.3';
    const result = await run();
    assert.equal(result.code, 0, result.stderr);
    const uploads = puts(result.calls);
    assert.deepEqual(
        uploads.map(c => c.target),
        [
            's3://zanaris-cdn/kit/1.2.3/Zanaris-Kit-1.2.3-universal.dmg',
            's3://zanaris-cdn/kit/1.2.3/latest-mac.yml',
            's3://zanaris-cdn/kit/1.2.3/latest.yml',
            's3://zanaris-cdn/kit/latest/latest-mac.yml',
            's3://zanaris-cdn/kit/latest/latest.yml',
            's3://zanaris-cdn/kit/latest.json'
        ]
    );
    for (const call of result.calls) {
        assert.equal(flag(call, '--endpoint-url'), 'https://acct.r2.cloudflarestorage.com');
        assert.equal(call.key, 'kid');
        assert.equal(call.region, 'auto');
    }
    for (const call of uploads.slice(0, 3)) {
        assert.equal(flag(call, '--cache-control'), 'public, max-age=31536000, immutable');
        const name = call.target.split('/').pop();
        assert.deepEqual(JSON.parse(flag(call, '--metadata')), { sha512: sha512(FILES[name]) });
    }
    for (const call of uploads.slice(3)) {
        assert.equal(flag(call, '--cache-control'), 'public, max-age=300');
        assert.equal(call.args.includes('--metadata'), false);
    }
    assert.equal(flag(uploads[0], '--content-type'), 'application/x-apple-diskimage');
    assert.equal(uploads[4].body, FILES['latest.yml'].toString());
    assert.deepEqual(JSON.parse(uploads[5].body), {
        version: '1.2.3',
        published: '2027-01-02T10:00:00Z',
        assets: Object.keys(FILES).map(name => ({
            name,
            url: `https://cdn.example/kit/1.2.3/${name}`,
            size: FILES[name].length,
            sha512: sha512(FILES[name])
        }))
    });
    assert.match(result.summary, /uploaded: `kit\/latest.json`/);
});

test('an older release goes to kit/<version>/ and leaves kit/latest alone', async () => {
    latestTag = 'v1.3.0';
    const result = await run();
    latestTag = 'v1.2.3';
    assert.equal(result.code, 0, result.stderr);
    const targets = puts(result.calls).map(c => c.target);
    assert.equal(targets.length, 3);
    assert.ok(targets.every(t => t.startsWith('s3://zanaris-cdn/kit/1.2.3/')), targets.join(', '));
    assert.match(result.stdout, /v1\.2\.3 is not the latest release \(v1\.3\.0\): kit\/latest left alone/);
});

test('a key already holding the same bytes is skipped', async () => {
    const dmg = 'kit/1.2.3/Zanaris-Kit-1.2.3-universal.dmg';
    const result = await run({ heads: { [dmg]: { ContentLength: 4096, Metadata: { sha512: sha512(FILES['Zanaris-Kit-1.2.3-universal.dmg']) } } } });
    assert.equal(result.code, 0, result.stderr);
    assert.equal(puts(result.calls).some(c => c.target.endsWith(dmg)), false);
    assert.match(result.stdout, /already there: kit\/1\.2\.3\/Zanaris-Kit-1\.2\.3-universal\.dmg/);
});

test('a key holding other bytes stops the run before kit/latest moves', async () => {
    const result = await run({ heads: { 'kit/1.2.3/latest-mac.yml': { ContentLength: 15, Metadata: { sha512: 'different' } } } });
    assert.equal(result.code, 1);
    assert.match(result.stderr, /kit\/1\.2\.3\/latest-mac\.yml already holds different bytes/);
    assert.equal(puts(result.calls).some(c => c.target.includes('kit/latest')), false);
});

test('a tag that is not a Kit release is refused', async () => {
    const result = await run({ tag: 'engine-lostcity-274-0123abcd-4567ef01-89ab' });
    assert.equal(result.code, 1);
    assert.match(result.stderr, /is not a Kit release tag/);
    assert.deepEqual(result.calls, []);
});

test('a tag with no published release is refused', async () => {
    const result = await run({ tag: 'v9.9.9' });
    assert.equal(result.code, 1);
    assert.match(result.stderr, /has no published release v9\.9\.9/);
});

test('--dry-run needs no secrets and uploads nothing', async () => {
    const result = await run({ secrets: false, extra: ['--dry-run'] });
    assert.equal(result.code, 0, result.stderr);
    assert.deepEqual(result.calls, []);
    assert.match(result.stdout, /kit\/1\.2\.3\/Zanaris-Kit-1\.2\.3-universal\.dmg {2}4096 bytes/);
    assert.match(result.stdout, /kit\/latest\.json {2}public, max-age=300/);
});
