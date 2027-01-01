import { BrowserWindow, dialog, screen, session, type Rectangle, type WebContents } from 'electron';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { LEAVE_QUESTION, allowAppPermission, decideAppNavigation } from './appRules';
import { isPress, mayOpenBrowser } from './guard';
import { Recoveries } from './recovery';

/**
 * The Zanaris window: zanaris.rs/play, the site's own app, in a window of the
 * kit's (`shared/app.ts` says why it is the live page). Every rule here is in
 * `appRules.ts` or `guard.ts`; this only builds the window and wires them.
 */

/** The app's own session: its sign-in and its storage, apart from every game and page view the kit's other windows hold. */
export const APP_PARTITION = 'persist:zanaris-app';

/** What the app opens at on a first launch: the game's 766×534 beside a column of places, on a laptop's screen. */
const FIRST_SIZE = { width: 1280, height: 820 };

export interface AppWindowDeps {
    url: string;
    /** Where the window was left, kept in the profile: `<userData>/zanaris-window.json`. */
    placeFile: string;
    log(msg: string): void;
    openExternal(url: string): void;
    /** The offline page's Open Home server. */
    openHomeServer(): void;
    /** The window is gone: main releases what it held for it, your home server included. */
    onClosed(): void;
}

export interface AppWindow {
    window: BrowserWindow;
    contents: WebContents;
}

interface Place {
    bounds: Rectangle;
    maximized: boolean;
}

function readPlace(file: string): Place | null {
    try {
        const raw = JSON.parse(readFileSync(file, 'utf8')) as Partial<Place>;
        const b = raw.bounds;
        if (!b || ![b.x, b.y, b.width, b.height].every(n => typeof n === 'number' && Number.isFinite(n))) return null;
        // A place on a display that has since gone is no place: the size is kept, the system places it.
        const shown = screen.getAllDisplays().some(d => {
            const a = d.workArea;
            return b.x < a.x + a.width && b.x + b.width > a.x && b.y < a.y + a.height && b.y + b.height > a.y;
        });
        return { bounds: shown ? b : { ...b, x: NaN, y: NaN }, maximized: raw.maximized === true };
    } catch {
        return null;
    }
}

let sessionReady = false;

/**
 * The app's session, set up once. It gets what the site would get in a
 * browser that said yes (`allowAppPermission`), and its downloads go through
 * the system's save dialog, as a browser's would: a theme exported from the
 * app is one.
 */
function appSession(): Electron.Session {
    const s = session.fromPartition(APP_PARTITION);
    if (sessionReady) return s;
    sessionReady = true;
    s.setPermissionRequestHandler((_contents, permission, callback) => callback(allowAppPermission(permission)));
    s.setPermissionCheckHandler((_contents, permission) => allowAppPermission(permission));
    return s;
}

export function createAppWindow(deps: AppWindowDeps): AppWindow {
    const place = readPlace(deps.placeFile);
    const bounds = place?.bounds ?? { ...FIRST_SIZE, x: NaN, y: NaN };
    const win = new BrowserWindow({
        width: bounds.width,
        height: bounds.height,
        ...(Number.isFinite(bounds.x) && Number.isFinite(bounds.y) ? { x: bounds.x, y: bounds.y } : {}),
        minWidth: 360,
        minHeight: 480,
        title: 'Zanaris',
        backgroundColor: '#000000',
        show: false,
        webPreferences: {
            session: appSession(),
            preload: join(__dirname, '../preload/app.js'),
            contextIsolation: true,
            sandbox: true,
            nodeIntegration: false,
            // The game is a frame in this page: a window behind another app, or
            // minimised, must keep the client ticking, as a game window does.
            backgroundThrottling: false,
            spellcheck: false
        }
    });
    const contents = win.webContents;
    win.once('ready-to-show', () => {
        if (place?.maximized) win.maximize();
        win.show();
    });

    // A link reaches the system browser only as the answer to a press in the window (`guard.mayOpenBrowser`).
    let pressedAt = -Infinity;
    contents.on('input-event', (_event, input) => {
        if (isPress(input.type)) pressedAt = Date.now();
    });
    const sendOut = (url: string, via: 'window-open' | 'navigate' | 'redirect', mainFrame: boolean): void => {
        if (!mayOpenBrowser({ via, mainFrame, sincePress: Date.now() - pressedAt })) {
            deps.log(`[app] not opening ${url}: nothing was pressed for it`);
            return;
        }
        pressedAt = -Infinity;
        deps.openExternal(url);
    };

    // A new window is the system browser's, whoever asks: the app's own
    // "opens in a new tab" links, and a link in a pane or in the game.
    contents.setWindowOpenHandler(({ url }) => {
        if (decideAppNavigation({ target: url, app: deps.url }) !== 'block') sendOut(url, 'window-open', true);
        return { action: 'deny' };
    });
    const guardTop = (event: Electron.Event, url: string, via: 'navigate' | 'redirect'): void => {
        const decision = decideAppNavigation({ target: url, app: deps.url });
        if (decision === 'allow') return;
        event.preventDefault();
        if (decision === 'open-external') sendOut(url, via, true);
        else if (decision === 'home-server') deps.openHomeServer();
    };
    contents.on('will-navigate', (event, url) => guardTop(event, url, 'navigate'));
    contents.on('will-redirect', (event, url, _inPlace, isMainFrame) => {
        if (isMainFrame) guardTop(event, url, 'redirect');
    });

    // Nothing answered: the kit's own page, which tries again, and offers Home server.
    contents.on('did-fail-load', (_event, code, description, url, isMainFrame) => {
        // -3 is an aborted load: our own preventDefault, or a reload overtaking this one.
        if (!isMainFrame || code === -3) return;
        deps.log(`[app] could not load ${url}: ${description} (${code})`);
        void contents.loadFile(join(__dirname, '../../static/app-offline.html'), { query: { url: deps.url, reason: description } });
    });

    // The app asks before leaving while the game runs. A browser asks in its
    // own words; Electron, asked nothing, would silently keep the window open.
    contents.on('will-prevent-unload', event => {
        const answer = dialog.showMessageBoxSync(win, { type: 'question', ...LEAVE_QUESTION, buttons: [...LEAVE_QUESTION.buttons] });
        if (answer === 0) event.preventDefault();
    });

    const recoveries = new Recoveries();
    contents.on('render-process-gone', (_event, details) => {
        if (details.reason === 'clean-exit' || contents.isDestroyed()) return;
        if (!recoveries.allow(Date.now())) {
            deps.log(`[app] page gone again (${details.reason}); not reloading it again this minute`);
            return;
        }
        deps.log(`[app] page gone (${details.reason}); reloading it`);
        contents.reload();
    });

    win.on('close', () => {
        try {
            writeFileSync(deps.placeFile, JSON.stringify({ bounds: win.getNormalBounds(), maximized: win.isMaximized() }));
        } catch (err) {
            deps.log(`[app] could not remember where the window was: ${(err as Error).message}`);
        }
    });
    win.on('closed', () => deps.onClosed());

    void contents.loadURL(deps.url);
    deps.log(`[app] opened ${deps.url}`);
    return { window: win, contents };
}
