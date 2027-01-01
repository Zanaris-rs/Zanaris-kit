import { test } from 'node:test';
import assert from 'node:assert/strict';
import { allowAppPermission, appUrl, decideAppNavigation, isAppCall } from './appRules.ts';
import { APP_URL, kitHomeWorld } from '../shared/app.ts';
import { DEFAULT_HOME_SERVER_SETTINGS, type HomeServerView } from '../shared/homeserver.ts';

const APP = 'https://zanaris.rs/play';

test('the window opens zanaris.rs/play unless a development run names a local copy', () => {
    assert.equal(appUrl({}), APP_URL);
    assert.equal(appUrl({ ZANARIS_APP_URL: '' }), APP_URL);
    assert.equal(appUrl({ ZANARIS_APP_URL: 'http://localhost:3000/play' }), 'http://localhost:3000/play');
    assert.equal(appUrl({ ZANARIS_APP_URL: 'http://127.0.0.1:3190/play' }), 'http://127.0.0.1:3190/play');
    assert.equal(appUrl({ ZANARIS_APP_URL: 'https://preview.zanaris.rs/play' }), 'https://preview.zanaris.rs/play');
});

test('the environment cannot hand the bridge to another site', () => {
    for (const asked of ['https://example.com/play', 'http://zanaris.rs/play', 'https://zanaris.rs.example.com/', 'file:///tmp/x.html', 'javascript:alert(1)', 'not a url']) {
        assert.equal(appUrl({ ZANARIS_APP_URL: asked }), APP_URL, asked);
    }
});

test('the app may go anywhere on its own site', () => {
    assert.equal(decideAppNavigation({ target: 'https://zanaris.rs/play?at=/hiscores', app: APP }), 'allow');
    assert.equal(decideAppNavigation({ target: 'https://zanaris.rs/', app: APP }), 'allow');
});

test('another site goes to the system browser, and what is not the web is dropped', () => {
    assert.equal(decideAppNavigation({ target: 'https://github.com/Zanaris-rs/Zanaris-kit/releases', app: APP }), 'open-external');
    assert.equal(decideAppNavigation({ target: 'https://w1.play.zanaris.rs/rs2.cgi', app: APP }), 'open-external');
    assert.equal(decideAppNavigation({ target: 'http://zanaris.rs/play', app: APP }), 'open-external');
    assert.equal(decideAppNavigation({ target: 'javascript:alert(1)', app: APP }), 'block');
    assert.equal(decideAppNavigation({ target: 'file:///etc/passwd', app: APP }), 'block');
    assert.equal(decideAppNavigation({ target: '::', app: APP }), 'block');
});

test('the offline page may ask for Home server, and nothing else of the file system', () => {
    assert.equal(decideAppNavigation({ target: 'file:///app/static/app-offline.html?home=1', app: APP }), 'home-server');
    assert.equal(decideAppNavigation({ target: 'file:///app/static/app-offline.html?home=0', app: APP }), 'block');
    assert.equal(decideAppNavigation({ target: 'file:///app/static/starting.html?home=1', app: APP }), 'block');
});

test('only the app, in its own top frame, is answered on the bridge', () => {
    assert.equal(isAppCall({ frameOrigin: 'https://zanaris.rs', mainFrame: true, app: APP }), true);
    assert.equal(isAppCall({ frameOrigin: 'https://zanaris.rs', mainFrame: false, app: APP }), false, 'a pane on the same site');
    assert.equal(isAppCall({ frameOrigin: 'file://', mainFrame: true, app: APP }), false, 'the offline page');
    assert.equal(isAppCall({ frameOrigin: 'https://example.com', mainFrame: true, app: APP }), false);
    assert.equal(isAppCall({ frameOrigin: null, mainFrame: true, app: APP }), false);
});

test('the app gets what a browser that said yes would give it, and no more', () => {
    for (const permission of ['notifications', 'fullscreen', 'clipboard-sanitized-write', 'local-network-access']) {
        assert.equal(allowAppPermission(permission), true, permission);
    }
    for (const permission of ['clipboard-read', 'openExternal', 'media', 'geolocation', 'pointerLock', 'hid', 'usb', 'unknown']) {
        assert.equal(allowAppPermission(permission), false, permission);
    }
});

function view(over: Partial<HomeServerView>): HomeServerView {
    return {
        status: 'stopped',
        port: null,
        url: null,
        reason: null,
        logTail: [],
        version: null,
        settings: { ...DEFAULT_HOME_SERVER_SETTINGS },
        characters: [],
        selected: 'lostcity-289',
        revision: 289,
        builds: [{ id: 'lostcity-289', name: '289', revision: 289, note: null, engine: 'e', content: 'c', size: 1, state: 'installed', progress: null, error: null }],
        ...over
    } as HomeServerView;
}

test('the app is told the world by its origin, and only while it is ready', () => {
    assert.deepEqual(kitHomeWorld(view({ status: 'ready', port: 4321, url: 'http://127.0.0.1:4321/rs2.cgi?lowmem=1' }), true), {
        status: 'ready',
        url: 'http://127.0.0.1:4321',
        reason: null,
        revision: 289,
        wanted: true,
        progress: null
    });
    assert.equal(kitHomeWorld(view({ status: 'starting', port: 4321, url: null }), true).url, null);
});

test("a download's progress reaches the app", () => {
    const downloading = view({ status: 'downloading', builds: [{ id: 'lostcity-289', name: '289', revision: 289, note: null, engine: 'e', content: 'c', size: 1, state: 'downloading', progress: 0.4, error: null }] });
    assert.equal(kitHomeWorld(downloading, false).progress, 0.4);
    assert.equal(kitHomeWorld(view({}), false).progress, null);
});
