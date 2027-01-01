import type { HomeServerStatus, HomeServerView } from './homeserver.ts';

/**
 * The Zanaris window: zanaris.rs's own app, `/play`, shown by the kit.
 *
 * The browser and the kit show one app, not two that are kept alike: the
 * window loads the live page, so a change to the site is a change to the kit
 * the moment it deploys. The kit adds only what a browser cannot do, through
 * a narrow bridge the page finds as `window.zanarisKit` (`src/preload/app.ts`):
 * its own version, your home server as a world beside the site's, and its
 * own update. Links
 * off the app go to the system browser, and the window asks before a close
 * would log the game out.
 *
 * Nothing here is Electron: main's rules for the window (`main/appRules.ts`)
 * and the page's view of the bridge are pure and tested. The Website keeps a
 * copy of these types in `lib/play/kit.ts`; the two agree field for field.
 */

/** The app the window opens. `ZANARIS_APP_URL` swaps it for a local copy of the site in development. */
export const APP_URL = 'https://zanaris.rs/play';

/** Each channel the app's preload uses. None is shared with the shell's bridge. */
export const APP_IPC = {
    /** Sync: the preload asks whether its page is the app, and gets the kit's facts or null. */
    hello: 'zanaris-app:hello',
    homeWorldGet: 'zanaris-app:home-world-get',
    homeWorldStart: 'zanaris-app:home-world-start',
    homeWorldStop: 'zanaris-app:home-world-stop',
    homeWorldDownload: 'zanaris-app:home-world-download',
    /** Push: your home server changed. */
    homeWorldChanged: 'zanaris-app:home-world-changed',
    /** Opens the kit's own window for your home server: its characters, commands, builds and sharing. */
    openHomeServer: 'zanaris-app:open-home-server',
    updateGet: 'zanaris-app:update-get',
    /** The kit's update dialog, as the game windows' tab-bar button opens it. */
    updatePress: 'zanaris-app:update-press',
    /** Push: what the update button says changed, or it went away. */
    updateChanged: 'zanaris-app:update-changed'
} as const;

/**
 * The kit's own update, as the button the game windows show in their tab bar:
 * "Update 0.9.6", "Updating 40%", "Restart to Update", "Update failed". Null
 * while there is nothing to say. The Zanaris window has no tab bar, so the
 * app draws the button and the kit's dialog does the rest.
 */
export interface KitUpdate {
    label: string;
    /** Its tooltip, absent where the label says it all. */
    title?: string;
}

/** What the preload learns when its page is the app. */
export interface KitHello {
    version: string;
    platform: string;
}

/**
 * Your home server as the app sees it: a world on this computer.
 *
 * `wanted` is whether this window asked for it. The world is shared with the
 * kit's own Home server windows, so it can be running while the app has not
 * asked, and then it stops when they close; the app's own ask keeps it up.
 */
export interface KitHomeWorld {
    status: HomeServerStatus;
    /** The world's address, its origin only, while it is ready: the app adds `/rs2.cgi` as it does for any world. */
    url: string | null;
    /** Why it failed, or why the last download of its build did. */
    reason: string | null;
    revision: number;
    wanted: boolean;
    /** The build's download, 0–1, while one runs. */
    progress: number | null;
}

/** The bridge the app's page sees, exactly as `src/preload/app.ts` builds it. */
export interface ZanarisKitBridge {
    version: string;
    platform: string;
    homeWorld: {
        get(): Promise<KitHomeWorld>;
        /** Asks for the world. Returns at once; what happens arrives through `onChange`. */
        start(): Promise<void>;
        /** This window no longer wants it. It stops unless a Home server window still does. */
        stop(): Promise<void>;
        /** Downloads the build the world needs, when it is missing. */
        download(): Promise<void>;
        onChange(cb: (world: KitHomeWorld) => void): () => void;
    };
    openHomeServer(): Promise<void>;
    update: {
        get(): Promise<KitUpdate | null>;
        press(): Promise<void>;
        onChange(cb: (update: KitUpdate | null) => void): () => void;
    };
}

/** The origin of a world's game URL, which is how the app names a world; null for none. */
function originOf(url: string | null): string | null {
    if (url === null) return null;
    try {
        return new URL(url).origin;
    } catch {
        return null;
    }
}

/** The home server's view, as the app is told it. */
export function kitHomeWorld(view: HomeServerView, wanted: boolean): KitHomeWorld {
    const line = view.builds.find(l => l.id === view.selected);
    const progress = line?.state === 'downloading' ? line.progress : null;
    return {
        status: view.status,
        url: view.status === 'ready' ? originOf(view.url) : null,
        reason: view.reason,
        revision: view.revision,
        wanted,
        progress
    };
}
