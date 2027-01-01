// Pure helpers for scripts/mirror-r2.mjs, kept apart so they can be tested
// without GitHub, R2 or the AWS CLI.
//
// Bucket layout:
//   kit/<version>/<asset>     every asset of a release; never overwritten
//   kit/latest/<latest*.yml>  electron-builder's feeds of the newest release
//   kit/latest.json           the newest release's manifest (buildManifest)
// <version> is the tag without its leading v: tag v0.9.7 is kit/0.9.7/.

export const DEFAULT_BUCKET = 'zanaris-cdn';
export const DEFAULT_CDN_BASE = 'https://cdn.zanaris.rs';
export const DEFAULT_REPO = 'Zanaris-rs/Zanaris-kit';

export const CACHE_IMMUTABLE = 'public, max-age=31536000, immutable';
export const CACHE_SHORT = 'public, max-age=300';

export const SECRET_NAMES = ['R2_ACCOUNT_ID', 'R2_ACCESS_KEY_ID', 'R2_SECRET_ACCESS_KEY'];

/**
 * The version a Kit release tag names: `v0.9.7` is `0.9.7`, `v1.0.0-beta.1`
 * is `1.0.0-beta.1`. Anything else, such as the Engines workflow's
 * `engine-…` tags, is not a Kit release and answers null.
 */
export function kitVersion(tag) {
    const match = /^v(\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?)$/.exec(String(tag ?? ''));
    return match ? match[1] : null;
}

/** An asset name that is safe as one key segment: no slash, no dot-only name. */
export function assertAssetName(name) {
    if (typeof name !== 'string' || name === '' || name.includes('/') || name.includes('\\') || /^\.+$/.test(name)) {
        throw new Error(`asset name ${JSON.stringify(name)} cannot be a key segment`);
    }
    return name;
}

/** `kit/<version>/<name>`, immutable. */
export function assetKey(version, name) {
    if (!version || version.includes('/')) throw new Error(`bad version ${JSON.stringify(version)}`);
    return `kit/${version}/${assertAssetName(name)}`;
}

/** electron-builder's update feeds: latest.yml, latest-mac.yml, latest-linux.yml and the like. */
export function isLatestFeed(name) {
    return /^latest(?:-[a-z0-9]+)?\.yml$/.test(name);
}

/** `kit/latest/<name>` for each feed among the names, in name order. */
export function latestFeedKeys(names) {
    return names.filter(isLatestFeed).sort().map(name => ({ name, key: `kit/latest/${name}` }));
}

export const MANIFEST_KEY = 'kit/latest.json';

/** The public URL of a key: CDN base, no trailing slash, each segment encoded. */
export function cdnUrl(base, key) {
    return `${base.replace(/\/+$/, '')}/${key.split('/').map(encodeURIComponent).join('/')}`;
}

/**
 * kit/latest.json. `sha512` is base64, as electron-builder writes it in the
 * latest*.yml feeds. Assets are in name order so the same release always
 * gives the same file.
 */
export function buildManifest({ version, published, cdnBase, assets }) {
    return {
        version,
        published,
        assets: [...assets]
            .sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))
            .map(asset => ({
                name: asset.name,
                url: cdnUrl(cdnBase, assetKey(version, asset.name)),
                size: asset.size,
                sha512: asset.sha512
            }))
    };
}

const TYPES = [
    [/\.dmg$/i, 'application/x-apple-diskimage'],
    [/\.zip$/i, 'application/zip'],
    [/\.exe$/i, 'application/vnd.microsoft.portable-executable'],
    [/\.ya?ml$/i, 'text/yaml; charset=utf-8'],
    [/\.json$/i, 'application/json; charset=utf-8']
];

/** The Content-Type to store a file under; octet-stream when nothing fits (AppImage, blockmap). */
export function contentType(name) {
    return TYPES.find(([pattern]) => pattern.test(name))?.[1] ?? 'application/octet-stream';
}

/**
 * Bucket, public base, endpoint and credentials from the environment. An empty
 * variable counts as unset, since a workflow passes an unset secret or
 * variable as the empty string. `missing` names the secrets not set.
 */
export function r2Config(env) {
    const value = name => (typeof env[name] === 'string' && env[name].trim() !== '' ? env[name].trim() : null);
    const missing = SECRET_NAMES.filter(name => !value(name));
    const accountId = value('R2_ACCOUNT_ID');
    return {
        missing,
        bucket: value('R2_BUCKET') ?? DEFAULT_BUCKET,
        cdnBase: value('CDN_BASE') ?? DEFAULT_CDN_BASE,
        endpoint: accountId ? `https://${accountId}.r2.cloudflarestorage.com` : null,
        accessKeyId: value('R2_ACCESS_KEY_ID'),
        secretAccessKey: value('R2_SECRET_ACCESS_KEY')
    };
}

/**
 * Whether a release moves kit/latest: only a published full release that is
 * the repository's latest, so mirroring an older tag or a prerelease leaves
 * the pointer where it is.
 */
export function shouldPointLatest(release, latestTag) {
    return Boolean(release && !release.draft && !release.prerelease && latestTag && release.tag_name === latestTag);
}

/**
 * What to do with an immutable key, given the bucket's head-object answer
 * (null when the key is absent) and the local file's size and sha512:
 * 'upload' when absent, 'skip' when it already holds these bytes, 'conflict'
 * when it holds other bytes. An object with no sha512 metadata is judged by
 * its size alone.
 */
export function immutableVerdict(head, local) {
    if (!head) return 'upload';
    const stored = head.Metadata?.sha512;
    if (stored) return stored === local.sha512 ? 'skip' : 'conflict';
    return head.ContentLength === local.size ? 'skip' : 'conflict';
}
