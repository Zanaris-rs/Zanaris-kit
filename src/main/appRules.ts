import { APP_URL } from '../shared/app.ts';

/**
 * The Zanaris window's rules, pure so `node --test` reaches them. The window
 * itself is `appWindow.ts`; see `shared/app.ts` for what it is.
 */

/**
 * The app's address. `ZANARIS_APP_URL` points a development run at a local
 * copy of the site (`http://localhost:3000/play`); it is honoured only on
 * loopback or on zanaris.rs itself, so nothing can hand a packaged kit's
 * bridge to another site through the environment.
 */
export function appUrl(env: { ZANARIS_APP_URL?: string }): string {
    const asked = env.ZANARIS_APP_URL?.trim();
    if (!asked) return APP_URL;
    let url: URL;
    try {
        url = new URL(asked);
    } catch {
        return APP_URL;
    }
    const loopback = url.protocol === 'http:' && (url.hostname === 'localhost' || url.hostname === '127.0.0.1');
    const ours = url.protocol === 'https:' && (url.hostname === 'zanaris.rs' || url.hostname.endsWith('.zanaris.rs'));
    return loopback || ours ? url.href : APP_URL;
}

export type AppNavigation = 'allow' | 'open-external' | 'block' | 'home-server';

/** The offline page's one request to main: open the kit's Home server window, which needs no network. */
function isOfflineRequest(target: URL): boolean {
    return target.protocol === 'file:' && target.pathname.endsWith('/app-offline.html') && target.searchParams.get('home') === '1';
}

/**
 * What to do with a navigation of the window's page.
 *
 * The page is the app, and it may go anywhere on its own site: signing out
 * reloads it, and a site page opened on its own is still zanaris.rs. It may
 * never become another site, since the page carries the bridge: other web
 * links go to the system browser, and anything that is not the web is
 * dropped. The offline page is ours, and may go back to the app or ask for
 * Home server.
 */
export function decideAppNavigation(nav: { target: string; app: string }): AppNavigation {
    let target: URL;
    let app: URL;
    try {
        target = new URL(nav.target);
        app = new URL(nav.app);
    } catch {
        return 'block';
    }
    if (isOfflineRequest(target)) return 'home-server';
    if (target.protocol !== 'http:' && target.protocol !== 'https:') return 'block';
    return target.origin === app.origin ? 'allow' : 'open-external';
}

/**
 * Whether a call on the app's bridge is the app's: from the window's own page,
 * in its top frame, on the app's origin. A pane's frame is the same site but
 * never gets the preload; a frame that did would still be refused here.
 */
export function isAppCall(call: { frameOrigin: string | null; mainFrame: boolean; app: string }): boolean {
    if (!call.mainFrame || call.frameOrigin === null) return false;
    try {
        return new URL(call.app).origin === call.frameOrigin;
    } catch {
        return false;
    }
}

/**
 * Whether the app, or a frame inside it, may have a web permission.
 *
 * The app is the kit's own site, so it gets what it would get in a browser
 * that said yes: notifications, for its timers; full screen, the game's own
 * button and the app's; writing to the clipboard, which Copy link uses; and
 * reaching this computer, which your home server's world is, and which a
 * Chromium that guards its local network asks about. Reading the clipboard,
 * where players paste passwords, the camera, the microphone, the location and
 * `openExternal` stay refused, as in every other view.
 */
export function allowAppPermission(permission: string): boolean {
    return APP_PERMISSIONS.has(permission);
}

const APP_PERMISSIONS = new Set(['notifications', 'fullscreen', 'clipboard-sanitized-write', 'local-network-access', 'local-network', 'loopback-network']);

/** What the window asks when the page would keep a close from logging the game out. */
export const LEAVE_QUESTION = {
    message: 'Close Zanaris?',
    detail: "The game closes with the window. If you're logged in, you'll be logged out.",
    buttons: ['Close', 'Stay'] as const,
    defaultId: 1,
    cancelId: 1
};
