#!/usr/bin/env node
// npm run mirror:r2 -- <tag> [--dry-run]: copies a published Kit release from
// GitHub into the R2 bucket behind CDN_BASE. The Mirror workflow runs it when
// a release is published, and by hand for an older tag.
//
//   1. Every asset of the release is downloaded, checked against GitHub's size
//      and sha-256, and uploaded to kit/<version>/<name> (<version> is the tag
//      without its v) with a year-long immutable Cache-Control and its sha512
//      as object metadata. A key already holding the same bytes is skipped; a
//      key holding other bytes stops the run, since those keys never change.
//   2. Only when the release is the repository's latest (releases/latest,
//      which skips prereleases): its latest*.yml to kit/latest/, then
//      kit/latest.json, both with a five-minute Cache-Control. The manifest
//      goes last, so it never names a file that is not there yet.
//
// Environment:
//   R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY  without all three,
//     the run prints a notice and exits 0 having done nothing
//   R2_BUCKET   default zanaris-cdn
//   CDN_BASE    default https://cdn.zanaris.rs
//   GITHUB_TOKEN or GH_TOKEN  optional for a public repository
//   GITHUB_REPOSITORY  default Zanaris-rs/Zanaris-kit
//   GITHUB_API_URL     default https://api.github.com
//   AWS_CLI            the AWS CLI to run, default aws
//
// --dry-run downloads and hashes everything and prints what it would upload,
// without credentials and without contacting R2.
import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { appendFileSync, createWriteStream, mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Readable, Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { fileURLToPath } from 'node:url';
import {
    assetKey,
    buildManifest,
    CACHE_IMMUTABLE,
    CACHE_SHORT,
    cdnUrl,
    contentType,
    DEFAULT_REPO,
    immutableVerdict,
    kitVersion,
    latestFeedKeys,
    MANIFEST_KEY,
    r2Config,
    shouldPointLatest
} from './mirror-lib.mjs';

function summary(env, lines) {
    if (env.GITHUB_STEP_SUMMARY) appendFileSync(env.GITHUB_STEP_SUMMARY, `${lines.join('\n')}\n`);
}

function github(env) {
    const api = (env.GITHUB_API_URL || 'https://api.github.com').replace(/\/+$/, '');
    const repo = env.GITHUB_REPOSITORY || DEFAULT_REPO;
    const token = env.GITHUB_TOKEN || env.GH_TOKEN;
    const headers = { 'x-github-api-version': '2022-11-28', 'user-agent': 'zanaris-kit-mirror' };
    if (token) headers.authorization = `Bearer ${token}`;
    const json = async path => {
        const response = await fetch(`${api}/repos/${repo}${path}`, { headers: { ...headers, accept: 'application/vnd.github+json' } });
        if (response.status === 404) return null;
        if (!response.ok) throw new Error(`GitHub answered ${response.status} for ${path}`);
        return response.json();
    };
    const download = async (asset, path) => {
        const response = await fetch(`${api}/repos/${repo}/releases/assets/${asset.id}`, {
            headers: { ...headers, accept: 'application/octet-stream' }
        });
        if (!response.ok || !response.body) throw new Error(`GitHub answered ${response.status} for ${asset.name}`);
        const sha512 = createHash('sha512');
        const sha256 = createHash('sha256');
        let size = 0;
        const tap = new Transform({
            transform(chunk, _encoding, done) {
                sha512.update(chunk);
                sha256.update(chunk);
                size += chunk.length;
                done(null, chunk);
            }
        });
        await pipeline(Readable.fromWeb(response.body), tap, createWriteStream(path));
        if (size !== asset.size) throw new Error(`${asset.name}: downloaded ${size} bytes, GitHub says ${asset.size}`);
        const digest = typeof asset.digest === 'string' && asset.digest.startsWith('sha256:') ? asset.digest.slice(7) : null;
        if (digest && digest !== sha256.digest('hex')) throw new Error(`${asset.name}: sha-256 differs from GitHub's`);
        return { name: asset.name, path, size, sha512: sha512.digest('base64') };
    };
    return { repo, json, download };
}

function awsCli(env, config) {
    const bin = env.AWS_CLI || 'aws';
    const childEnv = { ...process.env, ...env };
    for (const name of ['AWS_PROFILE', 'AWS_DEFAULT_PROFILE', 'AWS_SESSION_TOKEN']) delete childEnv[name];
    Object.assign(childEnv, {
        AWS_ACCESS_KEY_ID: config.accessKeyId,
        AWS_SECRET_ACCESS_KEY: config.secretAccessKey,
        AWS_DEFAULT_REGION: 'auto',
        AWS_REGION: 'auto',
        AWS_EC2_METADATA_DISABLED: 'true',
        AWS_REQUEST_CHECKSUM_CALCULATION: 'when_required',
        AWS_RESPONSE_CHECKSUM_VALIDATION: 'when_required'
    });
    const run = args =>
        new Promise(resolve => {
            execFile(bin, [...args, '--endpoint-url', config.endpoint], { env: childEnv, maxBuffer: 16 * 1024 * 1024 }, (error, stdout, stderr) => {
                resolve({ code: error ? (typeof error.code === 'number' ? error.code : 1) : 0, stdout, stderr, error });
            });
        });
    return {
        async head(key) {
            const result = await run(['s3api', 'head-object', '--bucket', config.bucket, '--key', key, '--output', 'json']);
            if (result.code === 0) return JSON.parse(result.stdout);
            if (/\b404\b|Not Found|NoSuchKey/.test(result.stderr)) return null;
            throw new Error(`head-object ${key} failed: ${result.stderr.trim() || result.error?.message}`);
        },
        async put(path, key, { cacheControl, type, sha512 }) {
            const args = ['s3', 'cp', path, `s3://${config.bucket}/${key}`, '--cache-control', cacheControl, '--content-type', type, '--no-progress', '--only-show-errors'];
            if (sha512) args.push('--metadata', JSON.stringify({ sha512 }));
            const result = await run(args);
            if (result.code !== 0) throw new Error(`upload of ${key} failed: ${result.stderr.trim() || result.error?.message}`);
        }
    };
}

export async function main(argv, env) {
    const dryRun = argv.includes('--dry-run');
    const tag = argv.find(arg => !arg.startsWith('--')) || env.TAG;
    const config = r2Config(env);

    if (!dryRun && config.missing.length > 0) {
        const message = `R2 secrets not set (${config.missing.join(', ')}): nothing mirrored. Add them in the repository's Actions secrets to mirror releases to ${config.cdnBase}.`;
        console.log(`::notice title=R2 mirror skipped::${message}`);
        summary(env, ['### R2 mirror skipped', '', message]);
        return 0;
    }
    if (!tag) throw new Error('usage: npm run mirror:r2 -- <tag> [--dry-run]');
    const version = kitVersion(tag);
    if (!version) throw new Error(`${tag} is not a Kit release tag (v<major>.<minor>.<patch>)`);

    const gh = github(env);
    const release = await gh.json(`/releases/tags/${encodeURIComponent(tag)}`);
    if (!release || release.draft) throw new Error(`${gh.repo} has no published release ${tag}`);
    const latest = await gh.json('/releases/latest');
    const pointLatest = shouldPointLatest(release, latest?.tag_name ?? null);
    const assets = release.assets ?? [];
    if (assets.length === 0) throw new Error(`release ${tag} has no assets`);

    const dir = mkdtempSync(join(env.RUNNER_TEMP || tmpdir(), 'mirror-r2-'));
    try {
        const assetDir = join(dir, 'assets');
        mkdirSync(assetDir);
        const files = [];
        for (const asset of assets) {
            const key = assetKey(version, asset.name);
            const file = await gh.download(asset, join(assetDir, asset.name));
            files.push({ ...file, key });
            console.log(`downloaded ${asset.name} (${file.size} bytes)`);
        }

        const feeds = latestFeedKeys(files.map(file => file.name));
        const manifest = buildManifest({ version, published: release.published_at, cdnBase: config.cdnBase, assets: files });
        const manifestPath = join(dir, 'latest.json');
        writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);

        if (dryRun) {
            console.log(`\ndry run: bucket ${config.bucket}, nothing uploaded`);
            for (const file of files) console.log(`  ${file.key}  ${file.size} bytes  ${CACHE_IMMUTABLE}`);
            if (pointLatest) {
                for (const feed of feeds) console.log(`  ${feed.key}  ${CACHE_SHORT}`);
                console.log(`  ${MANIFEST_KEY}  ${CACHE_SHORT}\n${JSON.stringify(manifest, null, 2)}`);
            } else {
                console.log(`  kit/latest left alone: ${tag} is not the latest release (${latest?.tag_name ?? 'none'})`);
            }
            return 0;
        }

        const aws = awsCli(env, config);
        const lines = [`### R2 mirror of ${tag}`, ''];
        for (const file of files) {
            const verdict = immutableVerdict(await aws.head(file.key), file);
            if (verdict === 'conflict') {
                throw new Error(`${file.key} already holds different bytes; a published version's files are never replaced`);
            }
            if (verdict === 'skip') {
                console.log(`already there: ${file.key}`);
                lines.push(`- already there: \`${file.key}\``);
                continue;
            }
            await aws.put(file.path, file.key, { cacheControl: CACHE_IMMUTABLE, type: contentType(file.name), sha512: file.sha512 });
            console.log(`uploaded ${file.key}`);
            lines.push(`- uploaded: \`${file.key}\``);
        }

        if (pointLatest) {
            for (const feed of feeds) {
                const file = files.find(f => f.name === feed.name);
                await aws.put(file.path, feed.key, { cacheControl: CACHE_SHORT, type: contentType(feed.name) });
                console.log(`uploaded ${feed.key}`);
                lines.push(`- uploaded: \`${feed.key}\``);
            }
            await aws.put(manifestPath, MANIFEST_KEY, { cacheControl: CACHE_SHORT, type: contentType(MANIFEST_KEY) });
            console.log(`uploaded ${MANIFEST_KEY}: ${cdnUrl(config.cdnBase, MANIFEST_KEY)}`);
            lines.push(`- uploaded: \`${MANIFEST_KEY}\``);
        } else {
            const message = `${tag} is not the latest release (${latest?.tag_name ?? 'none'}): kit/latest left alone.`;
            console.log(`::notice title=R2 mirror::${message}`);
            lines.push('', message);
        }
        summary(env, lines);
        return 0;
    } finally {
        rmSync(dir, { recursive: true, force: true });
    }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === realpathSync(process.argv[1])) {
    main(process.argv.slice(2), process.env).then(
        code => process.exit(code),
        error => {
            console.error(`::error title=R2 mirror failed::${error.message}`);
            process.exit(1);
        }
    );
}
