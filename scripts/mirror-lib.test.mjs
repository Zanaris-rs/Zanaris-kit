import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
    assetKey,
    buildManifest,
    cdnUrl,
    contentType,
    immutableVerdict,
    kitVersion,
    latestFeedKeys,
    r2Config,
    shouldPointLatest
} from './mirror-lib.mjs';

test('kitVersion takes the v off a Kit tag and refuses every other tag', () => {
    assert.equal(kitVersion('v0.9.7'), '0.9.7');
    assert.equal(kitVersion('v1.0.0-beta.1'), '1.0.0-beta.1');
    assert.equal(kitVersion('0.9.7'), null);
    assert.equal(kitVersion('v0.9'), null);
    assert.equal(kitVersion('engine-lostcity-274-0123abcd-4567ef01-89ab'), null);
    assert.equal(kitVersion('v0.9.7/../x'), null);
    assert.equal(kitVersion(undefined), null);
});

test('assetKey is kit/<version>/<name> and refuses a name that is not one segment', () => {
    assert.equal(assetKey('0.9.7', 'Zanaris-Kit-0.9.7-universal.dmg'), 'kit/0.9.7/Zanaris-Kit-0.9.7-universal.dmg');
    assert.equal(assetKey('0.9.7', 'latest-mac.yml'), 'kit/0.9.7/latest-mac.yml');
    for (const bad of ['', '.', '..', 'a/b', 'a\\b']) assert.throws(() => assetKey('0.9.7', bad), /cannot be a key segment/);
    assert.throws(() => assetKey('', 'x'), /bad version/);
    assert.throws(() => assetKey('0.9/7', 'x'), /bad version/);
});

test('latestFeedKeys picks electron-builder feeds only, into kit/latest/', () => {
    const names = ['Zanaris-Kit-0.9.7.AppImage', 'latest-mac.yml', 'latest.yml', 'latest-linux.yml', 'latest.yml.blockmap', 'notes.yml'];
    assert.deepEqual(latestFeedKeys(names), [
        { name: 'latest-linux.yml', key: 'kit/latest/latest-linux.yml' },
        { name: 'latest-mac.yml', key: 'kit/latest/latest-mac.yml' },
        { name: 'latest.yml', key: 'kit/latest/latest.yml' }
    ]);
    assert.deepEqual(latestFeedKeys(['Zanaris-Kit-Setup-0.9.7.exe']), []);
});

test('cdnUrl joins base and key with one slash and encodes each segment', () => {
    assert.equal(cdnUrl('https://cdn.zanaris.rs', 'kit/latest.json'), 'https://cdn.zanaris.rs/kit/latest.json');
    assert.equal(cdnUrl('https://cdn.zanaris.rs/', 'kit/0.9.7/a b+c.dmg'), 'https://cdn.zanaris.rs/kit/0.9.7/a%20b%2Bc.dmg');
});

test('buildManifest lists every asset in name order with its CDN URL, size and sha512', () => {
    const manifest = buildManifest({
        version: '0.9.7',
        published: '2027-01-02T10:00:00Z',
        cdnBase: 'https://cdn.example/',
        assets: [
            { name: 'latest.yml', size: 351, sha512: 'bbb', path: '/ignored' },
            { name: 'Zanaris-Kit-0.9.7-universal.dmg', size: 1000, sha512: 'aaa', key: 'ignored' }
        ]
    });
    assert.deepEqual(manifest, {
        version: '0.9.7',
        published: '2027-01-02T10:00:00Z',
        assets: [
            { name: 'Zanaris-Kit-0.9.7-universal.dmg', url: 'https://cdn.example/kit/0.9.7/Zanaris-Kit-0.9.7-universal.dmg', size: 1000, sha512: 'aaa' },
            { name: 'latest.yml', url: 'https://cdn.example/kit/0.9.7/latest.yml', size: 351, sha512: 'bbb' }
        ]
    });
});

test('contentType by extension, octet-stream for the rest', () => {
    assert.equal(contentType('Zanaris-Kit-0.9.7-universal.dmg'), 'application/x-apple-diskimage');
    assert.equal(contentType('Zanaris-Kit-0.9.7-universal.zip'), 'application/zip');
    assert.equal(contentType('Zanaris-Kit-Setup-0.9.7.exe'), 'application/vnd.microsoft.portable-executable');
    assert.equal(contentType('latest-mac.yml'), 'text/yaml; charset=utf-8');
    assert.equal(contentType('kit/latest.json'), 'application/json; charset=utf-8');
    assert.equal(contentType('Zanaris-Kit-0.9.7.AppImage'), 'application/octet-stream');
    assert.equal(contentType('Zanaris-Kit-0.9.7-universal.dmg.blockmap'), 'application/octet-stream');
});

test('r2Config: defaults, endpoint from the account, empty strings count as unset', () => {
    const none = r2Config({ R2_ACCOUNT_ID: '', R2_BUCKET: '', CDN_BASE: '  ' });
    assert.deepEqual(none.missing, ['R2_ACCOUNT_ID', 'R2_ACCESS_KEY_ID', 'R2_SECRET_ACCESS_KEY']);
    assert.equal(none.bucket, 'zanaris-cdn');
    assert.equal(none.cdnBase, 'https://cdn.zanaris.rs');
    assert.equal(none.endpoint, null);

    const all = r2Config({ R2_ACCOUNT_ID: 'abc123', R2_ACCESS_KEY_ID: 'id', R2_SECRET_ACCESS_KEY: 'secret', R2_BUCKET: 'other', CDN_BASE: 'https://cdn.example' });
    assert.deepEqual(all.missing, []);
    assert.equal(all.endpoint, 'https://abc123.r2.cloudflarestorage.com');
    assert.equal(all.bucket, 'other');
    assert.equal(all.cdnBase, 'https://cdn.example');

    assert.deepEqual(r2Config({ R2_ACCOUNT_ID: 'abc', R2_ACCESS_KEY_ID: 'id' }).missing, ['R2_SECRET_ACCESS_KEY']);
});

test('shouldPointLatest only for the published full release that is the latest', () => {
    const release = { tag_name: 'v0.9.7', draft: false, prerelease: false };
    assert.equal(shouldPointLatest(release, 'v0.9.7'), true);
    assert.equal(shouldPointLatest(release, 'v0.9.8'), false);
    assert.equal(shouldPointLatest(release, null), false);
    assert.equal(shouldPointLatest({ ...release, prerelease: true }, 'v0.9.7'), false);
    assert.equal(shouldPointLatest({ ...release, draft: true }, 'v0.9.7'), false);
});

test('immutableVerdict uploads what is absent, skips the same bytes, refuses other bytes', () => {
    const local = { size: 10, sha512: 'abc' };
    assert.equal(immutableVerdict(null, local), 'upload');
    assert.equal(immutableVerdict({ ContentLength: 10, Metadata: { sha512: 'abc' } }, local), 'skip');
    assert.equal(immutableVerdict({ ContentLength: 10, Metadata: { sha512: 'xyz' } }, local), 'conflict');
    assert.equal(immutableVerdict({ ContentLength: 10, Metadata: {} }, local), 'skip');
    assert.equal(immutableVerdict({ ContentLength: 11 }, local), 'conflict');
});
