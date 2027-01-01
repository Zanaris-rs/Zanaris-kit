import { app, BrowserWindow, clipboard, dialog, ipcMain, Menu, nativeImage, net, Notification, powerMonitor, protocol, safeStorage, screen, session, shell, webContents, type MenuItemConstructorOptions, type MessageBoxOptions, type NativeImage, type WebContents } from 'electron';
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { randomBytes } from 'node:crypto';
import type { ServerDef } from '../shared/catalog';
import { SERVER_LOG, type ChatLine, type ChatSight, type ChatView } from '../shared/chat';
import { userActions, type UserAction } from '../shared/chatInput';
import { isNick, passwordProblem, readIgnore, readSettingsDraft, type SettingsSave } from '../shared/chatSettings';
import { linkTarget } from '../shared/chatText';
import { sameName } from '../shared/ircNames';
import { normaliseName } from '../shared/hiscores';
import { IPC, type SettingsShow, type SettingsState, type ShellState, type ToolId } from '../shared/ipc';
import { NAME_INPUT_MAX } from '../shared/names';
import { CUSTOM_TIMERS_MAX } from '../shared/timers';
import {
    CUSTOM_MAX,
    DEFAULT_THEME,
    PICTURE_SCHEME,
    THEMES,
    isThemeId,
    newCustomId as newThemeId,
    readThemeDraft,
    serverOverride,
    themeById,
    themeFor,
    uniqueName,
    type Background,
    type Theme
} from '../shared/themes';
import { leaf, split as splitOf, type PaneContent } from './paneTree';
import { readContent, writeLayout } from './layoutFile';
import { maySend, renameSight, renamedRoom, unionSight } from './chatPanes';
import type { NewWindowSetup } from './setups';
import type { Place } from './windowPlace';
import { DROP_ZONES, type DropTargets, type DropZone } from './paneDrop';
import { roomFor } from './windowRoom';
import { allowPermission } from './guard';
import { readNoticeAction } from '../shared/paneNotice';
import { COLUMN_PREFERRED_WIDTH, GAME_PREFERRED_HEIGHT, GAME_PREFERRED_WIDTH, LOSTCITY_GAME_PREFERRED_HEIGHT, SEAM, TAB_BAR_HEIGHT } from '../shared/layout';
import { Catalog, slugify } from './catalog';
import { AppState } from './appState';
import { ServerWindows, type WindowSpec } from './windows';
import { createServerWindow, type ServerWindow } from './serverWindow';
import { SettingsWindowSlot } from './settingsWindow';
import { createSettingsWindow, type SettingsWindow } from './settingsView';
import { windowFrame } from './windowFrame';
import { installMenu, type MenuActions, type MenuWindowState } from './menu';
import { HttpStatusError, WorldsService } from './worlds/service';
import { HiscoresService } from './hiscores/service';
import { ChatService, offlineChat, tlsConnect, type SettingsChange } from './chat/service';
import { scriptedChat, type ScriptedRoom } from './chat/scripted';
import { canSeal, open as openSecret, seal } from './chat/secret';
import { pingOrigin } from './worlds/ping';
import { probeLatency } from './worlds/probe';
import { switchWarning, type SwitchIntent } from './worlds/warning';
import { migrationPlan } from './migrate';
import { LIVE_PROFILE, profileFor } from './profile';
import { ShotLedger } from './shotLedger';
import { UPDATE_CHECK_MS, updateCheckDue, updateQuestion, type UpdateAction } from './update';
import { UpdateService } from './updater/service';
import { updateIo } from './updater/electron';
import { HomeServerService } from './homeserver/service';
import { BuildStore } from './homeserver/buildStore';
import { buildStoreDeps, electronDeps, readCommands, homeServerDir } from './homeserver/electron';
import { recipeRevision } from './homeserver/recipes';
import { characterMenu, isSection, sectionsOffered, worldRunning, type CharacterAction, type CharacterOutcome, type ImportPick, type HomeServerSection } from '../shared/homeserver';
import type { CommandRef } from '../shared/commands';
import type { Confirm, Confirmation } from './homeserver/confirm';
import { changesSettings, readSettingChange, removeBuildConfirmation, restartConfirmation, switchConfirmation } from './homeserver/settings';
import { ShareService, shareDialogs } from './share/service';
import { cloudflaredInstalled, shareAsset, shareDeps } from './share/electron';
import { deleteTimer, newCustomId, readSaveInput, restoreTimer, saveTimer, timersFor, type TimersChange } from './timers/defs';
import { readAlertSound } from './timers/electron';
import { ZANARIS_ID, isRemovable, nextStartup, readNewServerInput, removeQuestion, serversView, startupServers } from './servers';
import { appearanceView, closeQuestion, deleteQuestion, editFromWindow, lookFor, readEditing, savesTo, themeChoice, themeMenu, type Editing, type ThemeMenuAction, type ThemeMenuEntry } from './appearance';
import { swatchPng } from './swatch';
import { serversMenu, type ServersMenuAction, type ServersMenuEntry } from './servers';
import { APP_ID, APP_NAME, aboutOptions, devBranding } from './branding';
import { reportUrl } from './report';
import { MIME, PICTURE_MAX, PictureStore } from './pictures';
import { presetCards, presetFile, readPreset, type PresetCard } from './presets';
import { THEME_FILE_EXTENSION, THEME_FILE_MAX, readThemeFile, themeFileName, writeThemeFile } from './themeFile';
import { createAppWindow, type AppWindow } from './appWindow';
import { appUrl, isAppCall } from './appRules';
import { APP_IPC, kitHomeWorld, type KitHello } from '../shared/app';

const log = (msg: string): void => console.log(msg);

// ── one instance ──────────────────────────────────────────────────────────
//
// Two instances of one profile would share one world. Both resolve the same
// <userData>/homeserver, both write data/config/world.json over each other,
// both spawn an engine with that working directory, and both save the same
// character into data/players/main — two worlds, one set of saves, last
// logout wins, and nothing tells the player. The userData move below and
// servers.json have the same problem in miniature. macOS refuses the second
// launch itself; Windows and Linux happily run two.
//
// app.exit rather than quit-and-return: a module body cannot return, and
// app.quit() is a request — it comes back, and everything below would run in
// an instance that is on its way out, moving the profile's files and touching
// the world directory before it goes. exit(0) leaves immediately, which is
// what an instance owning nothing should do.
/*
 * Each run keeps its profile where `profile.ts` says, set before either the
 * lock below or the userData move underneath it can read the default one: the
 * installed kit the live one, a development run and a capture one each of
 * their own. The lock is the profile's, so the installed kit and a
 * development run are open together, and a capture beside either.
 *
 * A capture's came first, and shows why a run needs its own. A capture is
 * meant to photograph the app as a new user finds it, and running it against a
 * real profile shows whatever that user happens to have — their servers.json,
 * their remembered worlds, their nick. And an ordinary instance already holding
 * the single-instance lock makes every capture launch exit(0) immediately,
 * writing no frames and — because electron-vite does not forward the child's
 * stdout — saying nothing about why. That is a silent no-op with a green exit
 * code, which is exactly the failure the capture hazard in README.md warns
 * about wearing a different face. A development run on the live profile could
 * not start while the installed kit was open, for the same reason, and
 * whatever it did to that profile it did to the player's.
 *
 * The live profile's path is kept first: builds are the one thing every run
 * reads from it. See LIVE_USER_DATA below.
 */
const LIVE_USER_DATA = app.getPath('userData');
const PROFILE = profileFor({ packaged: app.isPackaged, capture: Boolean(process.env.ZANARIS_CAPTURE) });
if (PROFILE !== LIVE_PROFILE) app.setPath('userData', join(app.getPath('appData'), PROFILE));

if (!app.requestSingleInstanceLock()) app.exit(0);

/**
 * Theme pictures reach the kit's own pages through a private scheme, and
 * nowhere else. The shell and Settings are on the default session, where it
 * is handled (at ready, below); the game and page views are in partitions of
 * their own, where it does not exist. A privileged scheme has to be
 * registered before ready, so it is registered here.
 */
protocol.registerSchemesAsPrivileged([{ scheme: PICTURE_SCHEME, privileges: { standard: true, secure: true } }]);

// ── the userData move, from the old name to this one ──────────────────────
//
// Electron derives app.getPath('userData') from the package name, so calling
// the app zanaris-kit instead of swiftkit points it at a directory with
// nothing of the user's in it. Everything they have is in the old one:
// servers.json, the worlds and the warning preference in state.json, and —
// under Partitions/ — the game session cookies that keep them logged in and
// the client each server downloaded. Left alone they would find a fresh app:
// empty server list, logged out of every world, every asset re-fetched.
//
// This moves entry by entry rather than renaming the whole directory across,
// because the new directory cannot be assumed absent. Electron and Chromium
// build it during their own startup, before this module runs: a launch on the
// renamed package left a zanaris-kit holding a defaults servers.json and five
// partition entries. There is no moment at which the new directory is
// reliably missing, so a whole-directory rename would simply never fire — and
// renameSync onto a directory with anything in it fails anyway.
//
// Per entry holds whatever Chromium has already scaffolded, and degrades the
// way you would want: a user who has built up a new profile keeps it, while
// anything they have not got yet comes across. renameSync moves Partitions
// exactly as it moves the two files, and each entry gets its own try/catch so
// one failure does not abandon the rest. A partly fresh profile is
// survivable; refusing to launch over it would not be.
//
// It still runs at module load, above the constants below, because those name
// servers.json and state.json — the entries have to be in place before
// anything reads them.
//
// Into the live profile only. The old name's profile was the installed kit's,
// and a development run or a capture, in a profile of its own, must never
// take the player's things into it.
const userData = app.getPath('userData');
const legacyUserData = join(dirname(userData), 'swiftkit');
const migrated: string[] = [];
for (const entry of userData === LIVE_USER_DATA ? migrationPlan(legacyUserData, userData, existsSync) : []) {
    try {
        // Normally Chromium has already made it; recursive, so a no-op when it has.
        mkdirSync(userData, { recursive: true });
        renameSync(join(legacyUserData, entry), join(userData, entry));
        migrated.push(entry);
    } catch (err) {
        log(`[main] could not move ${entry} from ${legacyUserData}: ${(err as Error).message}`);
    }
}
if (migrated.length > 0) log(`[main] moved ${migrated.join(', ')} from ${legacyUserData} into ${userData}`);

// ── the name, and the icon for a run inside Electron's own bundle ─────────
//
// The name in every run, packaged too: a packaged build's package.json has no
// productName (`branding.APP_NAME`), so the app menu's About, Hide and Quit
// would otherwise name the package. After the userData move on purpose: the
// name it moves to is the package name, and setName leaves
// getPath('userData') where Electron fixed it at startup (probed on
// 2026-09-25), so the profile stays at zanaris-kit whatever the app is
// called. What is set here has to be set before the menu is built, which
// reads app.name. The Dock icon waits for ready, below.
app.setName(APP_NAME);
// Windows drops a banner whose app id no shortcut carries, and a packaged
// run's default is not the one the installer gave the Start menu's.
if (app.isPackaged && process.platform === 'win32') app.setAppUserModelId(APP_ID);
const branding = devBranding({ packaged: app.isPackaged, root: join(__dirname, '../..'), version: app.getVersion() });
app.setAboutPanelOptions(branding?.about ?? aboutOptions(app.getVersion()));

/** Dev-only: open every server, screenshot every view, and exit. See captureAndExit(). */
const CAPTURE_DIR = process.env.ZANARIS_CAPTURE;
/**
 * A capture runs out of sight, so the owner can go on using the machine: the
 * kit shows none of its windows (`headless`), and this switch, which Chromium keeps
 * for its own tests, has a page in a window that is not on screen, or is
 * covered, paint as if it were in front. Without it such a page paints
 * nothing, and capturePage hands back its last frame. A window hidden or
 * minimised after it was shown stops painting even with the switch, which is
 * why a capture's are never shown rather than shown and hidden. Set before
 * `ready`, as a command-line switch must be.
 */
if (CAPTURE_DIR) app.commandLine.appendSwitch('disable-backgrounding-occluded-windows');
/**
 * The place a capture hands the next window it opens, through the same deps a
 * remembered one comes by, so a run can check a window opens at its place
 * without reading or writing the profile's own.
 */
let capturePlace: Place | null = null;

/** The nick capture's chat steps give chat, which only capture's scripted server ever hears. */
const CAPTURE_NICK = 'capture';
/**
 * What capture's scripted chat server answers a join with: the rooms of the
 * default auto-join list, so the shots are chat as a player first finds it.
 * Everyone in them and everything said is made up, and each topic says so.
 */
const CAPTURE_ROOMS: ScriptedRoom[] = [
    {
        name: '#2004scape',
        topic: 'Scripted for capture: talk about 2004scape',
        users: ['@Bronze_Hal', '+Lumby_Lad', 'Iron_Fen', 'Rune_Ada'],
        lines: [
            { nick: 'Lumby_Lad', text: 'anyone up for a Barbarian Village run?' },
            { nick: 'Iron_Fen', text: 'give me five, banking my fish' },
            { nick: 'Bronze_Hal', text: 'the world list is on the site if yours is full' }
        ]
    },
    {
        name: '#LostHQ',
        topic: 'Scripted for capture: Lost City news and help',
        users: ['@Wizard_Mira', 'Pie_Dish', 'Goblin_Tam'],
        lines: [
            { nick: 'Wizard_Mira', text: 'world 2 is back up' },
            { nick: 'Pie_Dish', text: 'thanks, I was stuck on the login screen' },
            { nick: 'Goblin_Tam', text: 'is the fishing guild open on this revision?' },
            { nick: 'Wizard_Mira', text: 'it is, members only though' }
        ]
    },
    {
        name: '#Zanaris',
        topic: 'Scripted for capture: Zanaris Kit',
        users: ['+Fairy_Ring', 'Shed_Door'],
        lines: [
            { nick: 'Fairy_Ring', text: 'a room can have a pane of its own now' },
            { nick: 'Shed_Door', text: 'nice, I wanted chat beside the game' }
        ]
    }
];
/**
 * Capture's chat server: a script in this process (`chat/scripted.ts`),
 * never a network. In capture mode chat is built with its `connect` in place
 * of `tlsConnect`, so a capture opens no socket to an IRC server whatever
 * nick its steps give chat, and no stranger's channel hears a test.
 */
const captureChat = CAPTURE_DIR ? scriptedChat({ rooms: CAPTURE_ROOMS, defer: fn => setImmediate(fn) }) : null;

let quitting = false;
// The entry for your home server names the revision of the line the world runs. Before
// the service exists, that is the line the player last chose.
const catalog = new Catalog(join(userData, 'servers.json'), { homeServerRevision: () => homeServer?.view().revision ?? recipeRevision(appState.homeServerBuild()) });
/** Capture mode keeps its state beside its screenshots, so a test switch never changes what the next real launch opens. */
// Not `CAPTURE_DIR` any more. Capture mode used to redirect this one file into
// the screenshots folder so a run could not touch the real profile; it now
// takes a whole profile of its own, above, which covers servers.json, the
// single-instance lock and Chromium's own data as well. Keeping both split a
// capture's state across two places for no remaining reason.
const appState = new AppState(join(userData, 'state.json'));
/** The pictures custom themes carry, by content. See `pictures.ts`. */
const pictures = new PictureStore(join(userData, 'backgrounds'));
/** The kit's own pictures, found from the bundle the way the rest of `static/` is. See `presets.ts`. */
const PRESET_DIR = join(__dirname, '../../static/pictures');
/** What Settings is sent for them, read and hashed once: the files are the app's own, and do not change while it runs. */
let presetView: PresetCard[] | undefined;

/**
 * The theme open in Settings' editor, worn by every window until the editor
 * closes (`appearance.lookFor`). Held here only and never written: a draft is
 * kept by Save, and ends with Save, Cancel, Delete, Settings closing,
 * Settings' page loading again, or its renderer going away.
 */
let editing: Editing | null = null;

/**
 * Every picture a theme names — a theme of the state's, or of a state.json
 * set aside because it would not read, this launch or any before
 * (`AppState.picturesSetAside`): what pruning keeps.
 */
function keptPictures(): Set<string> {
    const named = appState.appearance().custom.flatMap(theme => (theme.background ? [theme.background.picture] : []));
    return new Set([...named, ...appState.picturesSetAside()]);
}

/**
 * Deletes the stored pictures no theme names, set-aside ones included. Never
 * while state.json is a newer kit's: that file is not written, so a theme
 * saved or deleted this run is not in it, and the newer kit may name
 * pictures this one cannot read out of it.
 */
function prunePictures(): void {
    if (appState.newerVersion() !== null) return;
    pictures.prune(keptPictures());
}
/** One world list per server, shared by every window of that server. Built lazily: net.fetch needs the app ready. */
const worldsServices = new Map<string, WorldsService>();
/** One hiscores lookup per server, shared the same way, so a name looked up in one window is on the table in the others. */
const hiscoresServices = new Map<string, HiscoresService>();
/** One chat connection for the whole app, built at ready because its nick comes out of the profile. */
let chat: ChatService | null = null;

/** The kit's own update. What the last run left is read at ready (`start`), and GitHub is asked after it. */
const updates = new UpdateService(updateIo(log));
/** Restart to Update: the quit it starts opens the new version afterwards. */
let restartForUpdate = false;
/** When the kit last asked GitHub on its own, for `updateCheckDue`; null until the automatic checks start. */
let lastUpdateCheck: number | null = null;
/** Whether the automatic checks run at all: not in a capture, nor with ZANARIS_NO_UPDATE_CHECK. */
let autoUpdateChecks = false;

/** The one world this computer runs; built at ready, when the paths and the catalog exist. */
let homeServer: HomeServerService | null = null;
/** Home server's builds on this computer, which the world runs one of. */
let builds: BuildStore | null = null;
let share: ShareService | null = null;

/**
 * Always on Top belongs to the focused window rather than to the app: whether
 * it is pinned is asked of the window itself, for the reason `alwaysOnTop`
 * gives there. Server Theme belongs to the focused window's server.
 *
 * `focusedServerWindow()` is undefined with nothing focused and with Settings
 * focused alike — Settings is not a game window, so there is nothing there for
 * Always on Top or Server Theme to act on — and `canPin` and a null
 * `serverTheme` are what the menu items' `enabled` read instead of working
 * that out a second time.
 */
function menuWindowState(): MenuWindowState {
    const focused = focusedServerWindow();
    const serverId = focused?.state().server.id;
    return {
        alwaysOnTop: focused?.alwaysOnTop() ?? false,
        canPin: focused !== undefined,
        // Null as well for a window whose server Settings has removed: it
        // keeps its copy of the server, but a theme saved for an id the
        // catalog no longer lists is one Settings could neither show nor
        // clear, and a later add reusing the id would inherit it.
        serverTheme:
            serverId === undefined || !catalog.get(serverId) ? null : { override: serverOverride(appState.appearance(), serverId) }
    };
}

/** What the menu was last built with, so the rebuild below only runs when an item would actually change. */
let menuWindow: MenuWindowState = { alwaysOnTop: false, canPin: false, serverTheme: null };

/** The one way the menu is (re)built, so every rebuild carries the same inputs. */
function installAppMenu(): void {
    menuWindow = menuWindowState();
    const appearance = appState.appearance();
    installMenu(catalog.list(), actions, appState.warnOnSwitch(), menuWindow, { app: themeFor(appearance, null), custom: appearance.custom });
}

/**
 * One menu, many windows: Always on Top and Server Theme, and whether they
 * can be reached at all, belong to whichever window has focus, so they are
 * re-examined when focus moves — including to or from Settings, which is not
 * a game window — and when a window closes out from under them. Two windows
 * of different servers wear different themes, so a move between them alone
 * can change which radio is checked.
 */
function syncMenuWindowItems(): void {
    const now = menuWindowState();
    const themeMoved = (now.serverTheme === null) !== (menuWindow.serverTheme === null) || now.serverTheme?.override !== menuWindow.serverTheme?.override;
    if (now.alwaysOnTop !== menuWindow.alwaysOnTop || now.canPin !== menuWindow.canPin || themeMoved) installAppMenu();
}

/**
 * The automatic checks: once as the app starts and every six hours after,
 * and when a window comes to the front, the kit is opened again or the
 * machine wakes, if the last was half an hour ago (`updateCheckDue`).
 * Every failure is logged and otherwise ignored. Not in a capture, and not
 * with ZANARIS_NO_UPDATE_CHECK, which leaves Check for Updates… working.
 */
function startUpdateChecks(): void {
    if (CAPTURE_DIR || process.env.ZANARIS_NO_UPDATE_CHECK) return;
    autoUpdateChecks = true;
    autoCheckForUpdates(true);
    setInterval(() => autoCheckForUpdates(true), UPDATE_CHECK_MS);
}

/** One automatic check; `timed` for the launch's and the six-hourly ones, which ask whatever the last did. */
function autoCheckForUpdates(timed = false): void {
    if (!autoUpdateChecks) return;
    const now = Date.now();
    if (!timed && !updateCheckDue(lastUpdateCheck, now)) return;
    lastUpdateCheck = now;
    void updates.check();
}

/** The update's dialog, on `win` as a sheet when there is one, and what its answer does. */
async function askAboutUpdate(win: BrowserWindow | null): Promise<void> {
    const question = updateQuestion(updates.view(), homeServer ? worldRunning(homeServer.view().status) : false);
    if (!question) return;
    const options: MessageBoxOptions = {
        type: 'question',
        buttons: question.buttons.map(b => b.label),
        defaultId: 0,
        cancelId: Math.max(0, question.buttons.findIndex(b => b.action === question.escape)),
        message: question.message,
        detail: question.detail
    };
    const { response } = win ? await dialog.showMessageBox(win, options) : await dialog.showMessageBox(options);
    const action: UpdateAction | undefined = question.buttons[response]?.action;
    switch (action) {
        case 'download':
            void updates.download();
            return;
        case 'page':
            actions.openExternal(question.page);
            return;
        case 'not-now':
            updates.dismiss();
            return;
        case 'cancel-download':
            updates.cancel();
            return;
        case 'restart':
            restartForUpdate = true;
            app.quit();
            return;
        case 'retry': {
            const outcome = await updates.retry();
            if (outcome?.kind === 'error') await showUpdateCheckFailed(win, outcome.reason);
            return;
        }
        default:
            // Keep Going and Later: the dialog was the answer.
            return;
    }
}

async function showUpdateCheckFailed(win: BrowserWindow | null, reason: string): Promise<void> {
    const options: MessageBoxOptions = { type: 'warning', message: "Couldn't check for updates.", detail: reason };
    await (win ? dialog.showMessageBox(win, options) : dialog.showMessageBox(options));
}

/** Check for Updates…: asks now, and says what it found, on the window in front. */
async function checkForUpdatesNow(): Promise<void> {
    const outcome = await updates.check(true);
    const win = focusedServerWindow()?.window ?? null;
    if (outcome.kind === 'newer') return askAboutUpdate(win);
    if (outcome.kind === 'error') return showUpdateCheckFailed(win, outcome.reason);
    const options: MessageBoxOptions = { type: 'info', message: `Zanaris Kit ${app.getVersion()} is the newest version.` };
    await (win ? dialog.showMessageBox(win, options) : dialog.showMessageBox(options));
}

/** The conversation as it stands. Nothing opens a window before the service exists, but state() always needs a view. */
function chatView(): ChatView {
    return chat?.view() ?? offlineChat(null);
}

/**
 * What each window's front tab last showed of chat, as its state went out
 * (`ServerWindowDeps.chatSight`). Kept from what each window says rather
 * than asked of `serverWindows`: a window's first state goes out from inside
 * `createServerWindow`, before it is in that map, and a new window can open
 * with chat in front: Game and Chat, and any setup holding chat, do. Asked of
 * the map, the windows pushed by that window's sight would find nothing of it
 * on screen, and leave the rooms it had just read.
 */
const chatSights = new Map<number, ChatSight>();

/**
 * The room last picked in a chat pane in any window, which a new chat pane
 * starts on when its row lists it (`chatPanes.freshRoom`). Null until a
 * room is picked, when a new pane starts on the first room it lists.
 */
let lastRoom: string | null = null;

/**
 * Tells chat what every window shows of it together (`chatPanes.unionSight`),
 * and when that changed anything a window draws — an unread count, a New
 * divider, the ping — pushes every window but `from`, whose own state is on
 * its way or which is closing. That push ends: each window it reaches reports
 * the sight it already had, and chat, told the same again, changes nothing.
 * Nothing here calls a window's `state()`.
 */
function applySight(from: number): void {
    if (!chat?.see(unionSight(chatSights.values()))) return;
    for (const [id, sw] of serverWindows) if (id !== from) sw.pushState();
}

/** A window's state is going out, and this is what its front tab shows of chat. */
function chatSight(from: number, sight: ChatSight): void {
    chatSights.set(from, sight);
    applySight(from);
}

async function fetchJson(url: string): Promise<unknown> {
    const response = await net.fetch(url, { signal: AbortSignal.timeout(8_000) });
    if (!response.ok) throw new HttpStatusError(response.status);
    return response.json();
}

/**
 * The same request, with the status kept rather than thrown. `fetchJson` above
 * treats any non-2xx as a failure, which is right for a world list — there is
 * no such thing as a useful 404 there — and wrong for a hiscores lookup, where
 * a 404 *is* the answer: two of the three servers say "no such player" with
 * one, and only the body tells that apart from a proxy having a bad day. So
 * both halves come back together and the parser, which knows each server's
 * quirks, decides what they mean.
 *
 * A body that is not JSON resolves as undefined rather than throwing, for the
 * same reason: an HTML error page from something in front of the server
 * arrives with its own status, and the service has words for that status. A
 * throw here would replace them with a parser message no player can act on.
 * Only a transport failure — no route, no name, no answer inside the same 8s
 * `fetchJson` allows — rejects.
 */
async function fetchStatus(url: string): Promise<{ status: number; json: unknown }> {
    const response = await net.fetch(url, { signal: AbortSignal.timeout(8_000) });
    const json = await response.json().catch(() => undefined);
    return { status: response.status, json };
}

/**
 * A Zanaris world's round trip, through Chromium's network stack like
 * `fetchJson`, so it keeps the connection the game would use and goes through
 * the same proxy settings.
 */
function pingWorld(origin: string, timeoutMs: number): Promise<number | null> {
    return pingOrigin(origin, timeoutMs, { fetch: (url, init) => net.fetch(url, init), now: () => performance.now() });
}

function worldsServiceFor(server: ServerDef): WorldsService | null {
    if (!server.worlds) return null;
    let service = worldsServices.get(server.id);
    if (!service) {
        service = new WorldsService(server.worlds, { fetchJson, probe: probeLatency, ping: pingWorld, now: Date.now });
        worldsServices.set(server.id, service);
    }
    return service;
}

/**
 * One lookup per server, built on the first window that server opens and kept
 * for the app's life, exactly as the world list above is. The subscription
 * fans out to that server's windows and no others: a name looked up in one
 * Lost City window fills the table in the second one, while a Zanaris window
 * beside them is not showing this server's hiscores at all. A lookup moves no
 * chrome, so this is pushState rather than relayout — nothing to lay out
 * again, only new rows to draw.
 */
function hiscoresServiceFor(server: ServerDef): HiscoresService | null {
    if (!server.hiscores) return null;
    let service = hiscoresServices.get(server.id);
    if (!service) {
        // Seeded with the name last looked up on this server, so the box opens
        // on it rather than empty — the service holds the name the panel
        // prefills from, and this is the only moment it can be handed one.
        service = new HiscoresService(server.hiscores, { fetch: fetchStatus }, appState.hiscoresName(server.id) ?? '');
        hiscoresServices.set(server.id, service);
        service.subscribe(() => {
            for (const sw of serverWindows.values()) if (sw.state().server.id === server.id) sw.pushState();
        });
    }
    return service;
}
/** Modification time of servers.json at the last load, so a focus change only re-reads it when it changed. */
let catalogSeen = 0;
const serverWindows = new Map<number, ServerWindow>();
const byShell = new Map<number, ServerWindow>();

// ── windows ───────────────────────────────────────────────────────────────

function focusedServerWindow(): ServerWindow | undefined {
    const focused = BrowserWindow.getFocusedWindow();
    return [...serverWindows.values()].find(sw => sw.window === focused);
}

/** The window last in front, for a notification to bring back when the kit itself is not. */
let lastFocusedWindow: BrowserWindow | null = null;
app.on('browser-window-focus', (_event, win) => {
    lastFocusedWindow = win;
});

/**
 * Raises a system notification for a mention or a private message, but only
 * while no window of the kit's is in front: someone looking at the kit sees
 * the gold edge and the badge already, or, with the room off screen and the
 * game on screen, the ping in the game's header. Clicking it brings the last
 * window back and does there what clicking the ping does: the room's panel,
 * or chat's pane put on the room. Says whether it raised one, so chat's rate
 * limit counts only the banners that were shown.
 *
 * Never in a capture. Its windows are never focused, so a scripted mention
 * would put a banner on whatever the owner is doing.
 */
function notifyMention(line: ChatLine): boolean {
    if (CAPTURE_DIR || BrowserWindow.getFocusedWindow() !== null || !Notification.isSupported()) return false;
    const where = line.channel === SERVER_LOG ? 'Status' : line.channel;
    // A private message past the most conversations lands in Status, marked
    // `private`, and is still somebody writing to you rather than a mention.
    const title = line.nick === null ? where : line.nick === line.channel || line.kind === 'private' ? `${line.nick} (private)` : `${line.nick} in ${where}`;
    const note = new Notification({ title, body: line.kind === 'action' ? `* ${line.nick} ${line.text}` : line.text });
    note.on('click', () => {
        const sw = [...serverWindows.values()].find(w => w.window === lastFocusedWindow) ?? [...serverWindows.values()][0];
        if (sw === undefined) return;
        sw.focus();
        sw.showChat(line.channel, 'chat');
    });
    note.show();
    return true;
}

/**
 * How many windows each server has open, for Settings' rows.
 *
 * Counted from `windows.list()`, which reads each window's spec. That is
 * cheap and asks nothing of a window itself, which is the reason to keep
 * reading it from there even though no `ServerWindow`'s own state carries
 * this count any more.
 */
function windowCounts(): Map<string, number> {
    const counts = new Map<string, number>();
    for (const open of windows.list()) counts.set(open.serverId, (counts.get(open.serverId) ?? 0) + 1);
    return counts;
}

/**
 * Where a new window cascades to when it has no place of its own to go back
 * to (`windowPlace.openingFrame`): 32px from the focused one, so several can
 * open without stacking exactly.
 */
function nextPosition(): { x: number; y: number } | null {
    const anchor = focusedServerWindow() ?? [...serverWindows.values()].at(-1);
    if (!anchor || anchor.window.isDestroyed()) return null;
    const { x, y } = anchor.window.getBounds();
    return { x: x + 32, y: y + 32 };
}

function confirmClose(title: string): boolean {
    if (quitting) return true;
    const choice = dialog.showMessageBoxSync({
        type: 'question',
        buttons: ['Close', 'Cancel'],
        defaultId: 1,
        cancelId: 1,
        message: `Close ${title}?`,
        detail: "You'll be logged out."
    });
    return choice === 0;
}

const windows = new ServerWindows(
    (spec, onClosed) => {
        const sw = createServerWindow(
            spec,
            () => {
                // A window closing may have been the last to show a room.
                // First, since it needs nothing of `sw`: a window that threw
                // after its first layout may have said what it showed, and is
                // closed with no `sw` for the lines below to read. Out of the
                // map before chat is told, so no push that follows reaches it
                // and puts its sight back.
                chatSights.delete(spec.id);
                serverWindows.delete(spec.id);
                applySight(spec.id);
                byShell.delete(sw.shellContentsId);
                log(`[main] closed ${spec.title}`);
                onClosed();
                // Focus lands somewhere else, or nowhere, and the menu's Always on
                // Top item belongs to whoever has it now. Closing the last window on
                // macOS fires no focus event at all, so it is done here as well.
                syncMenuWindowItems();
            },
            {
                log,
                confirmClose,
                place: CAPTURE_DIR ? capturePlace : appState.place(spec.server.id, spec.slot),
                cascade: nextPosition(),
                newWindowSetup: () => appState.newWindowSetup(spec.server.id),
                setNewWindowSetup: choice => appState.setNewWindowSetup(spec.server.id, choice),
                // A capture records nowhere: no run depends on where the
                // last one left its windows. A failed write is logged, and
                // the window still closes.
                rememberPlace: place => {
                    if (CAPTURE_DIR) return;
                    try {
                        appState.setPlace(spec.server.id, spec.slot, place);
                    } catch (err) {
                        log(`[main] could not remember where ${spec.title} was: ${(err as Error).message}`);
                    }
                },
                worlds: worldsServiceFor(spec.server),
                hiscores: hiscoresServiceFor(spec.server),
                chat: chatView,
                chatSight: sight => chatSight(spec.id, sight),
                chatLog: room => chat?.log(room) ?? { lines: [], newFrom: null },
                chatLast: () => lastRoom,
                chatPicked: room => {
                    lastRoom = room;
                },
                alwaysOnTop: () => appState.alwaysOnTop(),
                confirmCloseGame: via => confirmCloseGame(spec, via),
                setupsDir: join(userData, 'setups', slugify(spec.server.id)),
                remembered: appState.world(spec.server.id),
                remember: remembered => appState.setWorld(spec.server.id, remembered),
                probe: probeLatency,
                homeServer,
                share,
                timers: () => {
                    const state = appState.timers();
                    return { listed: timersFor(spec.server.timers, state), customsFull: state.custom.length >= CUSTOM_TIMERS_MAX };
                },
                theme: () => lookFor(appState.appearance(), spec.server.id, editing),
                update: () => updates.button(),
                headless: Boolean(CAPTURE_DIR)
            }
        );
        serverWindows.set(spec.id, sw);
        byShell.set(sw.shellContentsId, sw);
        log(`[main] opened ${spec.title} — ${spec.server.url} (${spec.partition})`);
        return sw;
    },
    /**
     * Settings' rows carry each server's open-window count. That count only
     * agrees with reality if Settings, when it is open, is pushed whenever ANY
     * window opens or closes anywhere — so `ServerWindows` calls this after
     * both: from `open()` once the new window is registered, and from a
     * closed window's own `onClosed` chain once it has already deleted that
     * window from every map above, so the count here never still includes
     * the window that just went away.
     */
    () => {
        pushSettings();
    }
);

function openServer(server: ServerDef): ServerWindow {
    return serverWindows.get(windows.open(server).id)!;
}

// ── settings ──────────────────────────────────────────────────────────────

/**
 * The one Settings window, or none. Its rules are `settingsWindow.ts`'s; this
 * only builds it. `onClosed()` runs first so the slot is empty, and
 * `endEditing`'s push goes nowhere.
 */
const settings = new SettingsWindowSlot<SettingsWindow>((anchor, onClosed) =>
    createSettingsWindow({
        anchor,
        onClosed: () => {
            onClosed();
            settingsShow = null;
            endEditing();
        },
        onFrameChanged: pushSettings,
        look: lookFor(appState.appearance(), null, editing),
        closeQuestion: () => closeQuestion(editing, quitting),
        onDiscard: endEditing,
        onPageReset: endEditing,
        headless: Boolean(CAPTURE_DIR)
    })
);

/** What Settings draws, built when asked for, like a shell's state. */
function settingsState(): SettingsState {
    const win = settings.current()?.window;
    return {
        servers: serversView({ catalog: catalog.list(), startup: appState.startupIds(), openCounts: windowCounts() }),
        appearance: appearanceView({ appearance: appState.appearance(), catalog: catalog.list(), presets: (presetView ??= presetCards(PRESET_DIR)), editing }),
        frame: windowFrame(process.platform, win !== undefined && !win.isDestroyed() && win.isFullScreen())
    };
}

/** Sends Settings its state when it is open. Every change to the catalog, the startup set or which windows are open comes through here. */
function pushSettings(): void {
    settings.current()?.push(settingsState());
}

/**
 * Every game window restyled to what it now wears, and Settings' own ground
 * and window buttons with it; Settings' page follows when it is next pushed
 * its state. All of them, since working out which ones moved would only save
 * repainting a few in the colours they already wear.
 */
function restyle(): void {
    for (const sw of serverWindows.values()) sw.themeChanged();
    settings.current()?.setLook(lookFor(appState.appearance(), null, editing));
}

/**
 * After the app theme or a server's changes. Every window restyles to what it
 * now resolves to, Settings is sent its state, and the menu is rebuilt so
 * View > Server Theme's radio agrees.
 */
function appearanceChanged(): void {
    restyle();
    pushSettings();
    installAppMenu();
}

/**
 * Ends the draft, when there is one: every window goes back to the theme it
 * is set to wear. The menu is left alone: it shows what each window is set to
 * wear — the app theme and each server's own, the stored choices — and a
 * draft never changes those.
 */
function endEditing(): void {
    if (!editing) return;
    editing = null;
    restyle();
    pushSettings();
}

/**
 * Opens Settings, or brings it forward. `anchor` is the window that asked —
 * the one whose gear was clicked, or, from the menu's Settings…, whichever
 * game window has focus. Placed beside it when there is room, against the work
 * area's edge when there is not; centred on the display only with no anchor
 * at all. See `settingsBounds`.
 *
 * Pinned to match `anchor`'s own pin, or the app's last-remembered one with
 * no anchor — set after `settings.open()` returns, on every call, so an
 * already-open Settings re-follows whichever window's gear was just pressed
 * rather than keeping the pin it happened to open with.
 */
function openSettings(anchor: ServerWindow | undefined = focusedServerWindow()): void {
    const pinned = anchor ? anchor.alwaysOnTop() : appState.alwaysOnTop();
    const opened = settings.open(anchor && !anchor.window.isDestroyed() ? anchor.window.getBounds() : null);
    opened.window.setAlwaysOnTop(pinned);
}

/**
 * What a game window last asked Settings to show, until Settings takes it
 * (`settings.takeShow`). Cleared when Settings closes, so the gear never
 * opens onto a request nobody took.
 */
let settingsShow: SettingsShow | null = null;

/**
 * Opens Settings beside `anchor`, as its gear does, on what `request` asks
 * for: held for Settings to take, and Settings told so once its page has
 * loaded — at once, when it already has.
 */
function showInSettings(anchor: ServerWindow, request: SettingsShow): void {
    settingsShow = request;
    openSettings(anchor);
    const open = settings.current();
    if (open) void open.loaded.then(() => open.ping());
}

/**
 * Customise or Edit, from a window's Theme menu — Back to Editing while a
 * draft is open: the editor open on what the window's server wears, saving
 * for that server while it keeps its own theme (`appearance.editFromWindow`).
 * The draft goes with every request. Settings keeps an editor it already has
 * (`useShowRequests`) and comes forward on Appearance with it as it is, so
 * nothing here asks main's `editing`, which trails the editor by a report: a
 * Cancel still on its way would otherwise have Customise open no editor.
 */
function customiseFrom(sw: ServerWindow): void {
    const id = sw.state().server.id;
    showInSettings(sw, { section: 'appearance', edit: editFromWindow(appState.appearance(), id, catalog.get(id) !== undefined) });
}

/** What a window's Theme menu lists now: `appearance.themeMenu` given this window's server and the draft open in Settings, if any. */
function themeMenuFor(sw: ServerWindow): ThemeMenuEntry[] {
    const { server } = sw.state();
    return themeMenu({
        appearance: appState.appearance(),
        server: { id: server.id, name: server.name },
        listed: catalog.get(server.id) !== undefined,
        isMac: process.platform === 'darwin',
        drafting: editing?.name ?? null
    });
}

/** What the Servers menu at the start of a window's tab bar lists now: `servers.serversMenu`, given the list and the windows open on it. */
function serversMenuFor(): ServersMenuEntry[] {
    return serversMenu({ catalog: catalog.list(), openCounts: windowCounts(), isMac: process.platform === 'darwin' });
}

/**
 * A choice in a window's Servers menu: a new window of the server picked, as
 * File > New Window For opens one, or Settings beside this window on Servers.
 * Nothing for a server gone from the list since the menu opened, or for a
 * window gone since then when it would have anchored Settings.
 */
function serversMenuChose(sw: ServerWindow, action: ServersMenuAction): void {
    if (action.kind === 'open') {
        const server = catalog.get(action.server);
        if (server) openServer(server);
        return;
    }
    if (!sw.window.isDestroyed()) showInSettings(sw, { section: 'servers', edit: null });
}

/** A choice in a window's Theme menu. Nothing for a window gone since the menu opened. */
function themeMenuChose(sw: ServerWindow, action: ThemeMenuAction): void {
    if (sw.window.isDestroyed()) return;
    if (action.kind === 'customise') {
        customiseFrom(sw);
        return;
    }
    if (action.kind === 'all') {
        showInSettings(sw, { section: 'appearance', edit: null });
        return;
    }
    const id = sw.state().server.id;
    const change = themeChoice(appState.appearance(), id, catalog.get(id) !== undefined, action);
    if (!change) return;
    if ('server' in change) appState.setServerTheme(change.server, change.theme);
    else appState.setTheme(change.theme);
    appearanceChanged();
}

/** Whether an IPC call may manage the catalog: only the Settings window, the one page that has a servers UI. */
function mayManageServers(sender: WebContents): boolean {
    return settings.isSender(sender.id);
}

function windowFor(sender: WebContents): ServerWindow | undefined {
    return byShell.get(sender.id);
}

/** The shell of a window running your home server, or undefined for any other sender. */
function homeServerWindow(sender: WebContents): ServerWindow | undefined {
    const sw = windowFor(sender);
    return sw?.state().server.kind === 'singleplayer' ? sw : undefined;
}

// ── the server list ───────────────────────────────────────────────────────

function catalogMtime(): number {
    return existsSync(catalog.file) ? statSync(catalog.file).mtimeMs : 0;
}

function loadCatalog(): void {
    catalog.load();
    catalogSeen = catalogMtime();
    installAppMenu();
    // Settings reads the catalog too, and has no poll of its own, so it only
    // ever learns of a change through a push. A no-op at the `whenReady` call
    // site, where Settings is never open yet.
    pushSettings();
    if (catalog.recovered) {
        log(`[main] ${catalog.file} could not be read; the defaults were written and the old file kept beside it`);
        void dialog.showMessageBox({
            type: 'warning',
            message: "Your server list couldn't be read and was reset to the defaults.",
            detail: `The old file was kept beside ${catalog.file}.`
        });
    }
}

/**
 * Whether to run on files a newer kit wrote. Both are read as far as this kit
 * can and never written (`AppState.newerVersion`, `Catalog.newer`), which on
 * its own would go unnoticed until a change the player made did not come
 * back. So it is said once, at launch, with Quit beside Continue.
 */
async function continueWithNewerFiles(): Promise<boolean> {
    const settingsNewer = appState.newerVersion() !== null;
    const listNewer = catalog.newer !== null;
    if (!settingsNewer && !listNewer) return true;
    const what = settingsNewer && listNewer ? 'settings and server list are' : settingsNewer ? 'settings are' : 'server list is';
    const lost = settingsNewer && listNewer ? 'Anything you change' : settingsNewer ? 'Changes to themes, chat, timers and the rest' : 'Servers you add or remove';
    log(`[main] ${what} from a newer kit; reading ${settingsNewer && listNewer ? 'them' : 'it'} and writing nothing`);
    const { response } = await dialog.showMessageBox({
        type: 'warning',
        buttons: ['Continue', 'Quit'],
        defaultId: 0,
        cancelId: 1,
        message: `Your ${what} from a newer version of Zanaris Kit.`,
        detail: `${lost} won't be kept until you update.`
    });
    return response === 0;
}

/** Re-read servers.json if it changed since the last load. Runs when the app regains focus. */
function reloadCatalogIfChanged(): void {
    if (catalogMtime() === catalogSeen) return;
    loadCatalog();
    log(`[main] server list reloaded: ${catalog.list().length} servers`);
}

/** The one writer of the preference: saves it, then rebuilds the menu so its checkbox agrees. */
function setWarnOnSwitch(value: boolean): void {
    appState.setWarnOnSwitch(value);
    installAppMenu();
}

/**
 * Pins the focused window, and remembers the choice for the windows opened
 * after it. The doing is per window — four windows all claiming the top is four
 * windows covering whatever each was pinned above — while what is written down
 * is simply the last thing asked for anywhere, which is what a new window and
 * the next launch start with.
 *
 * The menu is rebuilt from the window rather than from the number just saved:
 * a window that refused the pin, or was destroyed between the click and here,
 * must leave the checkbox unticked rather than claiming a state nothing is in.
 *
 * A no-op with nothing to pin — the item disables itself for that case
 * (`canPin`), but the click still has to be refused rather than trusted, and a
 * refusal here must not write down a pin nothing asked for. Settings focused
 * is exactly this case: it is not a game window, so there is nothing here for
 * it to act on.
 */
function setAlwaysOnTop(value: boolean): void {
    const sw = focusedServerWindow();
    if (!sw) {
        installAppMenu();
        return;
    }
    sw.setAlwaysOnTop(value);
    appState.setAlwaysOnTop(value);
    installAppMenu();
}

/**
 * Opens a file or folder with whatever the system opens it with, and says so
 * when that fails.
 *
 * `shell.openPath` reports a failure by answering with the reason rather than
 * by throwing, and an empty answer means it worked. Every call here used to
 * discard that, so on a machine with nothing registered for `.json` — which is
 * an ordinary state for a Mac — Edit Server List… was a click that did nothing
 * at all, with nothing in the log either. The dialog offers the folder as the
 * way out, since showing a file in Finder needs no handler for its type.
 */
async function openInSystem(path: string, what: string): Promise<void> {
    const problem = await shell.openPath(path);
    if (problem === '') return;
    log(`[main] could not open ${path}: ${problem}`);
    const reveal = process.platform === 'darwin' ? 'Show in Finder' : 'Show in Folder';
    const choice = await dialog.showMessageBox({
        type: 'warning',
        message: `Couldn't open ${what}.`,
        detail: `${problem}\n\n${path}`,
        buttons: ['OK', reveal],
        defaultId: 0,
        cancelId: 0
    });
    if (choice.response === 1) shell.showItemInFolder(path);
}

// ── the Zanaris window ─────────────────────────────────────────────────────

/** zanaris.rs/play, or the local copy a development run names (`appRules.appUrl`). */
const ZANARIS_APP_URL = appUrl(process.env);

/**
 * The one Zanaris window, or none. One, not one per click: it holds the game,
 * and two would be two logins of one player.
 */
let zanaris: AppWindow | null = null;
/** Whether the Zanaris window holds your home server up (`HomeServerService.acquire`); released when it asks, or when it closes. */
let zanarisWantsWorld = false;

function releaseZanarisWorld(): void {
    if (!zanarisWantsWorld) return;
    zanarisWantsWorld = false;
    homeServer?.release();
}

/** The update button the app draws, where a game window's tab bar would. */
function pushZanarisUpdate(): void {
    if (!zanaris || zanaris.contents.isDestroyed()) return;
    zanaris.contents.send(APP_IPC.updateChanged, updates.button());
}

function pushZanarisWorld(): void {
    if (!zanaris || zanaris.contents.isDestroyed() || !homeServer) return;
    zanaris.contents.send(APP_IPC.homeWorldChanged, kitHomeWorld(homeServer.view(), zanarisWantsWorld));
}

/** Brings the Zanaris window forward, or opens it. */
function openZanaris(): void {
    const open = zanaris?.window;
    if (open && !open.isDestroyed()) {
        if (open.isMinimized()) open.restore();
        open.show();
        open.focus();
        return;
    }
    zanaris = createAppWindow({
        url: ZANARIS_APP_URL,
        placeFile: join(userData, 'zanaris-window.json'),
        log,
        openExternal: url => void shell.openExternal(url),
        openHomeServer,
        onClosed: () => {
            zanaris = null;
            releaseZanarisWorld();
            syncMenuWindowItems();
        }
    });
}

/** Your home server's own window: its characters, commands, builds and sharing. An open one is brought forward. */
function openHomeServer(): void {
    const open = [...serverWindows.values()].find(sw => sw.state().server.kind === 'singleplayer');
    if (open) {
        if (open.window.isMinimized()) open.window.restore();
        open.window.show();
        open.window.focus();
        open.showHomeServer();
        return;
    }
    const server = catalog.list().find(s => s.kind === 'singleplayer');
    if (server) openServer(server).showHomeServer();
}

/** The Zanaris window's contents, when it is the one focused: the View menu's Reload and zoom act on it alone. */
function focusedZanaris(): WebContents | null {
    const win = zanaris?.window;
    return win && !win.isDestroyed() && win.isFocused() ? zanaris!.contents : null;
}

/** Whether a call on the app's bridge is the Zanaris window's own page (`isAppCall`). */
function fromZanaris(event: Electron.IpcMainEvent | Electron.IpcMainInvokeEvent): boolean {
    if (!zanaris || event.sender !== zanaris.contents) return false;
    const frame = event.senderFrame;
    return isAppCall({ frameOrigin: frame?.origin ?? null, mainFrame: frame !== null && frame === event.sender.mainFrame, app: ZANARIS_APP_URL });
}

ipcMain.on(APP_IPC.hello, event => {
    const hello: KitHello | null = fromZanaris(event) ? { version: app.getVersion(), platform: process.platform } : null;
    event.returnValue = hello;
});
ipcMain.handle(APP_IPC.homeWorldGet, event => (fromZanaris(event) && homeServer ? kitHomeWorld(homeServer.view(), zanarisWantsWorld) : null));
ipcMain.handle(APP_IPC.homeWorldStart, event => {
    if (!fromZanaris(event) || !homeServer || zanarisWantsWorld) return;
    zanarisWantsWorld = true;
    // What happens arrives through the service's own pushes; a failure is its status, not this call's.
    homeServer.acquire().catch(() => undefined);
    pushZanarisWorld();
});
ipcMain.handle(APP_IPC.homeWorldStop, event => {
    if (!fromZanaris(event)) return;
    releaseZanarisWorld();
    pushZanarisWorld();
});
ipcMain.handle(APP_IPC.homeWorldDownload, async event => {
    if (!fromZanaris(event) || !homeServer) return;
    const status = homeServer.view().status;
    // Try again from failed as well: a failed start is retried for the windows already counted.
    if (status === 'failed' && zanarisWantsWorld) await homeServer.retry().catch(() => undefined);
    else await homeServer.download().catch(() => undefined);
});
ipcMain.handle(APP_IPC.openHomeServer, event => {
    if (fromZanaris(event)) openHomeServer();
});
ipcMain.handle(APP_IPC.updateGet, event => (fromZanaris(event) ? updates.button() : null));
ipcMain.handle(APP_IPC.updatePress, async event => {
    if (fromZanaris(event) && zanaris) await askAboutUpdate(zanaris.window);
});

const actions: MenuActions = {
    newWindow: () => {
        const focused = focusedServerWindow();
        // With no game window in front — the Zanaris window, Settings, or nothing at all — New Window is the Zanaris window.
        if (!focused) {
            openZanaris();
            return;
        }
        const server = focused ? (catalog.get(focused.state().server.id) ?? focused.state().server) : catalog.list()[0];
        if (!server) {
            void dialog.showMessageBox({ type: 'info', message: 'The server list is empty.', detail: 'Add one in Settings.' });
            return;
        }
        openServer(server);
    },
    newWindowFor: id => {
        const server = catalog.get(id);
        if (server) openServer(server);
    },
    editServers: () => {
        void openInSystem(catalog.file, 'the server list');
    },
    reloadServers: () => {
        loadCatalog();
        log(`[main] server list reloaded: ${catalog.list().length} servers`);
    },
    openSettings: () => openSettings(),
    openZanaris,
    reloadZanaris: () => focusedZanaris()?.reload(),
    zoomZanaris: step => {
        const contents = focusedZanaris();
        if (contents) contents.setZoomLevel(step === 0 ? 0 : Math.max(-3, Math.min(3, contents.getZoomLevel() + step)));
    },
    setWarnOnSwitch,
    setAlwaysOnTop,
    /**
     * The focused window's server's theme. A no-op with no game window in
     * front, or one whose server Settings has removed — the item disables
     * itself for both, but a click is refused rather than trusted, as Always
     * on Top's is, and by the same catalog check Settings' own handler makes.
     */
    setServerTheme: themeId => {
        const sw = focusedServerWindow();
        if (!sw || !catalog.get(sw.state().server.id)) {
            installAppMenu();
            return;
        }
        appState.setServerTheme(sw.state().server.id, themeId);
        appearanceChanged();
    },
    splitPane: axis => {
        const sw = focusedServerWindow();
        if (sw) sw.splitPane(sw.state().panes.find(p => p.focused)?.paneId ?? '', axis);
    },
    closePane: () => {
        const sw = focusedServerWindow();
        if (sw) {
            void sw.closePane(sw.state().panes.find(p => p.focused)?.paneId ?? '');
            return;
        }
        // Cmd/Ctrl+W is Close Pane's. Settings has no panes, so there it closes
        // the window, as the same keys would anywhere else.
        const open = settings.current();
        if (open?.window.isFocused()) open.window.close();
    },
    evenOut: () => focusedServerWindow()?.evenOutFocused(),
    newTab: () => focusedServerWindow()?.newTab(),
    closeTab: () => {
        const sw = focusedServerWindow();
        const active = sw?.state().tabs.find(t => t.active);
        if (sw && active) void sw.closeTab(active.id);
    },
    selectTabAt: index => {
        const sw = focusedServerWindow();
        const tab = sw?.state().tabs[index];
        if (sw && tab) sw.selectTab(tab.id);
    },
    // Only https reaches the system browser from here: this opens whatever the
    // menu and the update's dialog carry, which the kit builds itself, but a
    // guard here does not have to take that on trust. (A game or
    // a page asking for a new window is let through on http too, in
    // serverWindow and paneHost, but only straight after a press in it.)
    openExternal: url => {
        if (!/^https:\/\//.test(url)) {
            log(`[main] refused to open ${url}: not https`);
            return;
        }
        void shell.openExternal(url);
    },
    reportProblem: () =>
        actions.openExternal(
            reportUrl({ version: app.getVersion(), electron: process.versions.electron, platform: process.platform, arch: process.arch, osVersion: process.getSystemVersion() })
        ),
    checkForUpdates: () => void checkForUpdatesNow()
};

// ── ipc ───────────────────────────────────────────────────────────────────

ipcMain.handle(IPC.shellGet, (event): ShellState | null => windowFor(event.sender)?.state() ?? null);

ipcMain.handle(IPC.settingsGet, (event): SettingsState | null => (settings.isSender(event.sender.id) ? settingsState() : null));

ipcMain.handle(IPC.settingsOpen, event => {
    const sw = windowFor(event.sender);
    if (sw) openSettings(sw);
});

/*
 * Settings taking what a game window asked it to show (`showInSettings`):
 * once, and only once its page has finished loading, so the first load's
 * reset (`onPageReset`, which ends any draft) can never end the draft a
 * request has just opened.
 */
ipcMain.handle(IPC.settingsTakeShow, (event): SettingsShow | null => {
    const open = settings.current();
    if (!open || !settings.isSender(event.sender.id) || !open.hasLoaded()) return null;
    const request = settingsShow;
    settingsShow = null;
    return request;
});

/*
 * The file behind the server list, for the fields no form in Settings exposes.
 * Opened with the system's own editor, as File > Edit Server List… does. Only
 * Settings may ask: it hands out a path inside the profile, and a game window
 * has no reason to want one.
 */
ipcMain.handle(IPC.settingsEditServers, event => {
    if (settings.isSender(event.sender.id)) void openInSystem(catalog.file, 'the server list');
});

// ── appearance ────────────────────────────────────────────────────────────

// Settings only, as the servers handlers are: the app theme is the app's, and
// no game window's page has a control for it.
ipcMain.handle(IPC.appearanceTheme, (event, id: unknown) => {
    if (!settings.isSender(event.sender.id) || !isThemeId(id, appState.appearance().custom)) return;
    appState.setTheme(id);
    appearanceChanged();
});

ipcMain.handle(IPC.appearanceServer, (event, serverId: unknown, id: unknown) => {
    if (!settings.isSender(event.sender.id) || typeof serverId !== 'string' || !catalog.get(serverId)) return;
    if (id !== null && !isThemeId(id, appState.appearance().custom)) return;
    appState.setServerTheme(serverId, id);
    appearanceChanged();
});

/**
 * The editor's draft, reported on every change while it is open and as null
 * when it closes. Every window wears it until then. The menu is not rebuilt:
 * View > Server Theme shows the theme each server is set to wear, its stored
 * choice, which a draft never changes, and a colour well reports on every
 * step of a drag.
 */
ipcMain.handle(IPC.appearanceEditing, (event, raw: unknown) => {
    if (!settings.isSender(event.sender.id)) return;
    if (raw === null) {
        endEditing();
        return;
    }
    const next = readEditing(raw);
    if (!next) return;
    editing = next;
    restyle();
    pushSettings();
});

/** Settings' window, or null when a call came from anywhere else: every handler below writes, asks or opens a dialog, and only Settings may. */
function settingsWindowFor(sender: WebContents): BrowserWindow | null {
    return settings.isSender(sender.id) ? (settings.current()?.window ?? null) : null;
}

const TOO_MANY_THEMES = `The kit keeps up to ${CUSTOM_MAX} themes of your own. Delete one to make another.`;

/** A fresh custom id and a name no other theme has, for a theme about to be added or renamed. `except` is the theme's own id when it is already stored. */
function placeTheme(name: string, except: string | null): { id: string; name: string } {
    const { custom } = appState.appearance();
    const others = [...THEMES, ...custom].filter(theme => theme.id !== except).map(theme => theme.name);
    const id = except ?? newThemeId(custom.map(theme => theme.id), () => randomBytes(4).toString('hex'));
    return { id, name: uniqueName(name, others) };
}

/**
 * The editor's Save. Read as strictly as a stored theme; a new theme gets an
 * id, and any theme a name no other has. Windows wearing it restyle, and a
 * picture chosen and then replaced, or chosen in an editor that was then
 * cancelled, is pruned here. Save makes the theme the app theme and ends the
 * draft (Decision 2 of the 2026-09-26 spec). Every window has been wearing
 * it, and one that flipped back the moment it was kept would read as Save
 * undoing the work. A server with its own theme goes back to that one —
 * unless the editor was opened from that server's window by its Theme menu,
 * when Save makes the theme that server's own instead (`savesTo`), so the
 * window it was made in keeps wearing it.
 *
 * Making it the app theme, or the server's, is a second write, after the
 * theme is already kept, so a failure there is only logged: answering that
 * the save failed would be untrue, and a second Save of a new theme would add
 * a copy of it. The window wears it for the rest of the session either way,
 * since `setTheme` and `setServerTheme` take the choice before they write;
 * only the next launch would not.
 */
ipcMain.handle(IPC.appearanceSaveCustom, (event, raw: unknown): { id: string } | { error: string } => {
    if (!settings.isSender(event.sender.id)) return { error: 'Only Settings saves themes.' };
    const draft = readThemeDraft(raw);
    if (!draft) return { error: "That theme can't be saved: its name or one of its colours isn't one the kit can keep." };
    if (draft.id !== null && !appState.appearance().custom.some(theme => theme.id === draft.id)) {
        return { error: 'That theme is no longer there: it was deleted while it was open.' };
    }
    if (draft.background && pictures.read(draft.background.picture) === null) return { error: 'Its picture is no longer there. Choose it again.' };
    const placed = placeTheme(draft.name, draft.id);
    try {
        if (!appState.saveCustomTheme({ ...placed, colors: draft.colors, background: draft.background })) return { error: TOO_MANY_THEMES };
    } catch (err) {
        log(`[main] could not save a theme: ${(err as Error).message}`);
        return { error: "Couldn't save the theme: the kit's settings file couldn't be written." };
    }
    // Read before the draft ends: where Save goes is the draft's (`savesTo`).
    const target = savesTo(appState.appearance(), catalog.list(), editing);
    try {
        if (target) appState.setServerTheme(target.id, placed.id);
        else appState.setTheme(placed.id);
    } catch (err) {
        log(`[main] saved ${placed.id} but could not write it down as ${target ? `${target.id}'s theme` : 'the app theme'}: ${(err as Error).message}`);
    }
    editing = null;
    prunePictures();
    appearanceChanged();
    return { id: placed.id };
});

/**
 * The editor's Delete, after asking. Only the editor offers it, on the theme
 * it holds, so a delete that goes ends the draft, and ends it before the
 * prune: a draft is never worn over a picture that is already gone.
 */
ipcMain.handle(IPC.appearanceDeleteCustom, async (event, id: unknown): Promise<boolean> => {
    const win = settingsWindowFor(event.sender);
    if (!win || typeof id !== 'string') return false;
    const question = deleteQuestion({ appearance: appState.appearance(), catalog: catalog.list(), id });
    if (!question) return false;
    const { response } = await dialog.showMessageBox(win, {
        type: 'question',
        message: question.message,
        detail: question.detail,
        buttons: ['Delete', 'Cancel'],
        defaultId: 1,
        cancelId: 1
    });
    if (response !== 0) return false;
    try {
        if (!appState.deleteCustomTheme(id)) return false;
    } catch (err) {
        log(`[main] could not delete a theme: ${(err as Error).message}`);
        await dialog.showMessageBox(win, { type: 'warning', message: "Couldn't delete the theme.", detail: "The kit's settings file couldn't be written." });
        return false;
    }
    editing = null;
    prunePictures();
    appearanceChanged();
    return true;
});

/** The editor's Choose your own…: a dialog here, never a path from the page. The picture is stored at once and answered by name; Save is what keeps it. */
ipcMain.handle(IPC.appearanceChoosePicture, async (event): Promise<{ picture: string } | { error: string } | null> => {
    const win = settingsWindowFor(event.sender);
    if (!win) return null;
    const { canceled, filePaths } = await dialog.showOpenDialog(win, {
        title: 'Choose a picture',
        buttonLabel: 'Choose',
        filters: [{ name: 'Pictures', extensions: ['png', 'jpg', 'jpeg', 'webp', 'gif'] }],
        properties: ['openFile']
    });
    const path = filePaths[0];
    if (canceled || path === undefined) return null;
    try {
        // Sized before it is read, so a huge file costs nothing to refuse.
        if (statSync(path).size > PICTURE_MAX) return { error: 'That picture is over 10 MB. A theme can carry one of up to 10 MB.' };
        return pictures.add(readFileSync(path));
    } catch (err) {
        log(`[main] could not read a picture: ${(err as Error).message}`);
        return { error: `Couldn't read ${basename(path)}.` };
    }
});

/**
 * A picture from the editor's gallery: one of the kit's own, stored as a file
 * of the player's is and answered by name, so the theme that keeps it names a
 * stored picture and never a preset. Only an id comes from the page, and it
 * is looked up in the list, never made into a path.
 */
ipcMain.handle(IPC.appearancePresetPicture, (event, id: unknown): { picture: string } | { error: string } | null => {
    if (!settingsWindowFor(event.sender)) return null;
    const bytes = readPreset(PRESET_DIR, id);
    if (bytes === null) return { error: "That picture isn't one the kit has." };
    try {
        return pictures.add(bytes);
    } catch (err) {
        log(`[main] could not store a preset picture: ${(err as Error).message}`);
        return { error: "Couldn't keep that picture: the kit's data folder couldn't be written." };
    }
});

/** Import theme…: a theme file becomes a new theme, beside whatever is already there and never over it. */
ipcMain.handle(IPC.appearanceImportTheme, async (event): Promise<{ name: string } | { error: string } | null> => {
    const win = settingsWindowFor(event.sender);
    if (!win) return null;
    if (appState.appearance().custom.length >= CUSTOM_MAX) return { error: TOO_MANY_THEMES };
    const { canceled, filePaths } = await dialog.showOpenDialog(win, {
        title: 'Import a theme',
        buttonLabel: 'Import',
        filters: [{ name: 'Zanaris Kit themes', extensions: [THEME_FILE_EXTENSION] }],
        properties: ['openFile']
    });
    const path = filePaths[0];
    if (canceled || path === undefined) return null;
    let text: string;
    try {
        if (statSync(path).size > THEME_FILE_MAX) return { error: "That file is too big to be a Zanaris Kit theme." };
        text = readFileSync(path, 'utf8');
    } catch (err) {
        log(`[main] could not read a theme file: ${(err as Error).message}`);
        return { error: `Couldn't read ${basename(path)}.` };
    }
    const read = readThemeFile(text);
    if (!read.ok) return { error: read.error };
    try {
        let background: Background | null = null;
        if (read.theme.background) {
            const stored = pictures.add(read.theme.background.bytes);
            if ('error' in stored) return stored;
            background = { picture: stored.picture, fit: read.theme.background.fit, show: read.theme.background.show };
        }
        const placed = placeTheme(read.theme.name, null);
        const theme: Theme = { ...placed, colors: read.theme.colors, background };
        if (!appState.saveCustomTheme(theme)) {
            prunePictures();
            return { error: TOO_MANY_THEMES };
        }
        appearanceChanged();
        return { name: placed.name };
    } catch (err) {
        log(`[main] could not import a theme: ${(err as Error).message}`);
        prunePictures();
        return { error: "Couldn't add the theme: the kit couldn't write it down." };
    }
});

/**
 * Export…: the editor's theme as a file, its picture inline — saved or not,
 * since the file is whatever the editor holds. Read as strictly as Save
 * reads it.
 */
ipcMain.handle(IPC.appearanceExportTheme, async (event, raw: unknown): Promise<string | null> => {
    const win = settingsWindowFor(event.sender);
    if (!win) return null;
    const draft = readThemeDraft(raw);
    if (!draft) return "That theme can't be exported: its name or one of its colours isn't one the kit can keep.";
    const picture = draft.background ? pictures.read(draft.background.picture) : null;
    if (draft.background && picture === null) return 'Its picture is no longer there. Choose it again.';
    const { canceled, filePath } = await dialog.showSaveDialog(win, {
        title: 'Export theme',
        buttonLabel: 'Export',
        defaultPath: join(app.getPath('documents'), themeFileName(draft.name)),
        filters: [{ name: 'Zanaris Kit themes', extensions: [THEME_FILE_EXTENSION] }]
    });
    if (canceled || !filePath) return null;
    try {
        writeFileSync(filePath, writeThemeFile(draft, picture));
        return null;
    } catch (err) {
        log(`[main] could not write ${filePath}: ${(err as Error).message}`);
        return `Couldn't write ${basename(filePath)}.`;
    }
});

ipcMain.handle(IPC.worldsRefresh, event => windowFor(event.sender)?.refreshWorlds());

/**
 * Ask before a switch reloads the game and throws the player out. A sheet on
 * the window, not an app-modal box, so the other windows keep running. The
 * checkbox says what the user wants of the warning rather than of this switch,
 * so it is honoured whichever button they pressed. Capture mode never arrives
 * here: it drives switchWorld directly rather than over IPC.
 */
async function confirmSwitch(sw: ServerWindow, intent: SwitchIntent): Promise<boolean> {
    if (!appState.warnOnSwitch()) return true;
    const { message, detail } = switchWarning(intent);
    const { response, checkboxChecked } = await dialog.showMessageBox(sw.window, {
        type: 'question',
        buttons: ['Switch', 'Cancel'],
        defaultId: 0,
        cancelId: 1,
        message,
        detail,
        checkboxLabel: "Don't ask again",
        checkboxChecked: false
    });
    if (checkboxChecked) setWarnOnSwitch(false);
    return response === 0;
}

ipcMain.handle(IPC.worldsSwitch, async (event, world: unknown) => {
    if (typeof world !== 'number' || !Number.isInteger(world)) return;
    const sw = windowFor(event.sender);
    const worlds = sw?.state().worlds;
    // Nothing to confirm when the window has no worlds, or is on that world already.
    if (!sw || !worlds || worlds.current === world) return;
    if (!(await confirmSwitch(sw, { kind: 'world', to: world }))) return;
    await sw.switchWorld(world);
});

ipcMain.handle(IPC.worldsSetDetail, async (event, detail: unknown) => {
    if (detail !== 'low' && detail !== 'high') return;
    const sw = windowFor(event.sender);
    const worlds = sw?.state().worlds;
    if (!sw || !worlds || worlds.detail === detail) return;
    if (!(await confirmSwitch(sw, { kind: 'detail', to: detail }))) return;
    await sw.setDetail(detail);
});

// ── hiscores ──────────────────────────────────────────────────────────────
//
// Per server rather than per app, so each of these starts from the window that
// asked and works out which server that is. A window whose server offers no
// hiscores has no service and no tool to send these from, so every one of them
// is a no-op there rather than an error.

/**
 * The longest name a lookup will carry, deliberately the same number
 * `appState` refuses to store a remembered name past. Agreeing is the whole
 * point: a longer name would be looked up and kept in the box for the rest of
 * the session, then quietly dropped when the profile is read back on the next
 * launch, and the prefill would go missing with nothing to explain it. The two
 * caps answer different questions — what may be stored, and what may be asked
 * of a server — so each states its own number where it enforces it.
 */
const HISCORES_NAME_MAX = 30;

// ── the reference pane ────────────────────────────────────────────────────

/**
 * Every gesture a pane offers: splitting it, closing it, filling it, dragging
 * its seams, and both of the menus it raises.
 *
 * Each belongs to one window, so each finds its window from the sender and goes
 * no further: a pane belongs to the window it is in, and a drag here has no
 * business resizing a pane over there.
 *
 * A `page` carries a url, which the window checks against its own bookmarks.
 * There is no address box anywhere in the shell, so a url that is not one of
 * the server's links can only be a bug or a compromised renderer, and a page
 * view lives in a session shared with every other window's pages.
 */
ipcMain.handle(IPC.paneSplit, (event, paneId: unknown, axis: unknown) => {
    if (typeof paneId !== 'string' || (axis !== 'x' && axis !== 'y')) return;
    windowFor(event.sender)?.splitPane(paneId, axis);
});

ipcMain.handle(IPC.paneClose, async (event, paneId: unknown) => {
    if (typeof paneId !== 'string') return;
    await windowFor(event.sender)?.closePane(paneId);
});

/**
 * What goes in a pane.
 *
 * The window checks a `page` against its own bookmarks, and moves the game
 * rather than placing a second one; this end only reads the shape, since
 * anything richer would be the placement rules written a second time in a
 * second place. What it will not do is trust the shape: `content` arrives from
 * a renderer, so it is read as a stranger's setup file is (`readContent`),
 * and anything that is not one of the four kinds, a tool the kit has, or a
 * room `readRoom` passes on chat alone, is dropped rather than handed on.
 */
ipcMain.handle(IPC.paneSetContent, (event, paneId: unknown, content: unknown) => {
    if (typeof paneId !== 'string') return;
    const read = readContent(content);
    if (read === null) return;
    windowFor(event.sender)?.setPaneContent(paneId, read);
});

ipcMain.handle(IPC.paneFocus, (event, paneId: unknown) => {
    if (typeof paneId !== 'string') return;
    windowFor(event.sender)?.focusPane(paneId);
});

/**
 * A seam drag. Clamping is main's, as it was for the pane and the dock before
 * it: a renderer is not something to take arithmetic on trust from, and the
 * range depends on a tree the shell deliberately knows nothing about.
 *
 * The applied position comes back on every path, including the ones that change
 * nothing. A grip sitting at a boundary already reached has no way to tell its
 * own guess was out of range unless it is told, and without the answer it would
 * keep building the next request on a number main never held.
 */
ipcMain.handle(IPC.paneSetSeam, (event, splitId: unknown, index: unknown, px: unknown): number => {
    const sw = windowFor(event.sender);
    if (!sw || typeof splitId !== 'string' || typeof index !== 'number' || !Number.isInteger(index)) return 0;
    if (typeof px !== 'number' || !Number.isFinite(px)) return 0;
    return sw.setSeam(splitId, index, px);
});

ipcMain.handle(IPC.paneEvenOut, (event, splitId: unknown) => {
    if (typeof splitId !== 'string') return;
    windowFor(event.sender)?.evenOut(splitId);
});

ipcMain.handle(IPC.paneGo, (event, where: unknown) => {
    if (where !== 'back' && where !== 'forward' && where !== 'reload') return;
    windowFor(event.sender)?.pageGo(where);
});

ipcMain.handle(IPC.paneNotice, (event, paneId: unknown, action: unknown) => {
    const act = readNoticeAction(action);
    if (typeof paneId !== 'string' || !act) return;
    windowFor(event.sender)?.paneNotice(paneId, act);
});

ipcMain.handle(IPC.paneContextMenu, (event, paneId: unknown, x: unknown, y: unknown) => {
    if (typeof paneId !== 'string' || typeof x !== 'number' || typeof y !== 'number') return;
    if (!Number.isFinite(x) || !Number.isFinite(y)) return;
    windowFor(event.sender)?.showPaneMenu(paneId, x, y);
});

ipcMain.handle(IPC.paneContentMenu, (event, paneId: unknown, x: unknown, y: unknown) => {
    if (typeof paneId !== 'string' || typeof x !== 'number' || typeof y !== 'number') return;
    if (!Number.isFinite(x) || !Number.isFinite(y)) return;
    windowFor(event.sender)?.showPaneContentMenu(paneId, x, y);
});

ipcMain.handle(IPC.paneBeginDrag, (event, from: unknown): DropTargets | null => {
    if (typeof from !== 'string') return null;
    return windowFor(event.sender)?.beginPaneDrag(from) ?? null;
});

/**
 * A malformed drop still ends the drag. The shell sends this instead of
 * `endDrag` whenever it drops, so refusing it outright would leave every native
 * view hidden with no gesture left to bring them back.
 */
ipcMain.handle(IPC.paneDrop, (event, from: unknown, to: unknown, zone: unknown) => {
    const sw = windowFor(event.sender);
    if (!sw) return;
    if (typeof from !== 'string' || typeof to !== 'string' || !DROP_ZONES.includes(zone as DropZone)) {
        sw.endPaneDrag();
        return;
    }
    sw.dropPane(from, to, zone as DropZone);
});

ipcMain.handle(IPC.paneEndDrag, event => windowFor(event.sender)?.endPaneDrag());

ipcMain.handle(IPC.tabNew, event => windowFor(event.sender)?.newTab());

ipcMain.handle(IPC.tabContextMenu, (event, tabId: unknown, x: unknown, y: unknown) => {
    if (typeof tabId !== 'string' || typeof x !== 'number' || typeof y !== 'number') return;
    if (!Number.isFinite(x) || !Number.isFinite(y)) return;
    windowFor(event.sender)?.showTabMenu(tabId, x, y);
});

ipcMain.handle(IPC.tabAddPaneMenu, (event, x: unknown, y: unknown) => {
    if (typeof x !== 'number' || typeof y !== 'number') return;
    if (!Number.isFinite(x) || !Number.isFinite(y)) return;
    windowFor(event.sender)?.showAddPaneMenu(x, y);
});

ipcMain.handle(IPC.tabSetupsMenu, (event, x: unknown, y: unknown) => {
    if (typeof x !== 'number' || typeof y !== 'number') return;
    if (!Number.isFinite(x) || !Number.isFinite(y)) return;
    windowFor(event.sender)?.showSetupsMenu(x, y);
});

/**
 * The tab bar's Theme menu, under the button. What it lists and what each
 * item writes are `appearance.themeMenu` and `themeChoice`; this only turns
 * the entries into menu items, each theme with its swatch (`swatch.ts`), and
 * pops them on the window, as the ≡ below pops the app menu.
 */
ipcMain.handle(IPC.tabThemeMenu, (event, x: unknown, y: unknown) => {
    if (typeof x !== 'number' || typeof y !== 'number') return;
    if (!Number.isFinite(x) || !Number.isFinite(y)) return;
    const sw = windowFor(event.sender);
    if (!sw || sw.window.isDestroyed()) return;
    const template = themeMenuFor(sw).map(
        (entry): MenuItemConstructorOptions =>
            entry.kind === 'separator'
                ? { type: 'separator' }
                : {
                      label: entry.label,
                      // Checkboxes rather than radios, as View > Server Theme's are and for its reason.
                      ...(entry.checked === null ? {} : { type: 'checkbox' as const, checked: entry.checked }),
                      enabled: entry.enabled,
                      ...(entry.swatch ? { icon: nativeImage.createFromBuffer(swatchPng(entry.swatch, 2), { scaleFactor: 2 }) } : {}),
                      click: () => themeMenuChose(sw, entry.action)
                  }
    );
    Menu.buildFromTemplate(template).popup({ window: sw.window, x: Math.round(x), y: Math.round(y) });
});

/** The server button's menu, at the start of the tab bar: `servers.serversMenu`, popped under the button as the Theme menu is. */
ipcMain.handle(IPC.tabServersMenu, (event, x: unknown, y: unknown) => {
    if (typeof x !== 'number' || typeof y !== 'number') return;
    if (!Number.isFinite(x) || !Number.isFinite(y)) return;
    const sw = windowFor(event.sender);
    if (!sw || sw.window.isDestroyed()) return;
    const template = serversMenuFor().map(
        (entry): MenuItemConstructorOptions =>
            entry.kind === 'separator'
                ? { type: 'separator' }
                : {
                      label: entry.label,
                      enabled: entry.enabled,
                      click: () => {
                          if (entry.action) serversMenuChose(sw, entry.action);
                      }
                  }
    );
    Menu.buildFromTemplate(template).popup({ window: sw.window, x: Math.round(x), y: Math.round(y) });
});

/**
 * The ≡ that starts the tab bar where the window has no menu bar
 * (`windowFrame.ts`): the whole application menu, under the button. The same
 * menu the shortcuts belong to, so the two cannot disagree.
 */
ipcMain.handle(IPC.tabAppMenu, (event, x: unknown, y: unknown) => {
    if (typeof x !== 'number' || typeof y !== 'number') return;
    if (!Number.isFinite(x) || !Number.isFinite(y)) return;
    const sw = windowFor(event.sender);
    if (!sw || sw.window.isDestroyed()) return;
    Menu.getApplicationMenu()?.popup({ window: sw.window, x: Math.round(x), y: Math.round(y) });
});

ipcMain.handle(IPC.tabShowHomeServer, event => windowFor(event.sender)?.showHomeServer());
ipcMain.handle(IPC.updatePress, async event => {
    const sw = windowFor(event.sender);
    if (sw) await askAboutUpdate(sw.window);
});

ipcMain.handle(IPC.tabClose, async (event, tabId: unknown) => {
    if (typeof tabId !== 'string') return;
    await windowFor(event.sender)?.closeTab(tabId);
});

ipcMain.handle(IPC.tabSelect, (event, tabId: unknown) => {
    if (typeof tabId !== 'string') return;
    windowFor(event.sender)?.selectTab(tabId);
});

ipcMain.handle(IPC.paneOpenExternal, (event, url: unknown) => {
    if (typeof url !== 'string') return;
    const server = windowFor(event.sender)?.state().server;
    if (!server?.bookmarks.some(b => b.url === url)) {
        log(`[main] refused to open ${String(url)}: not one of that server's links`);
        return;
    }
    if (!/^https:\/\//.test(url)) {
        log(`[main] refused to open ${url}: not https`);
        return;
    }
    void shell.openExternal(url);
});

/**
 * Awaited rather than fired and forgotten, though nothing is waiting on it
 * today. Nothing comes back over the wire — every row the panel draws arrives
 * by pushState — and the panel does not hold this promise at all: it `void`s
 * the call and gates the Look up button, and the submit behind it, on
 * `loading` from the pushed view. What the await buys is that the handler's
 * own promise means what the channel name says, settling when the lookup is
 * over rather than the moment the request goes out. It is what the handlers
 * around it that do real work do — `worldsRefresh` hands back
 * `refreshWorlds()`'s promise, the switch and your home server's handlers await
 * theirs — and one layer down capture mode leans on that settle directly,
 * awaiting `service.lookup` because it is the only "the lookup has finished"
 * this feature has to offer.
 *
 * A box with no name in it is not a lookup, and the test for that is
 * `normaliseName`'s own: it keeps only [a-z0-9_], so `   ` and `!!!` alike come
 * out empty and would otherwise send a request to a nameless URL — a round trip
 * spent on nothing against a server that rate-limits after a handful of them,
 * answered with a parse failure the player cannot act on, and `!!!` written
 * into the profile as the name to open the box on next time. Asking the same
 * function the URL is built from is what keeps this guard and that URL from
 * ever disagreeing about what counts as a name.
 *
 * Too long is refused rather than shortened, as `appState` refuses rather than
 * truncates: a name cut to fit is a different, still-plausible player.
 */
ipcMain.handle(IPC.hiscoresLookup, async (event, name: unknown) => {
    if (typeof name !== 'string') return;
    const wanted = name.trim();
    if (normaliseName(wanted) === '' || wanted.length > HISCORES_NAME_MAX) return;
    const server = windowFor(event.sender)?.state().server;
    if (!server) return;
    const service = hiscoresServiceFor(server);
    if (!service) return;
    // Remembered before the request rather than after it, and whatever the
    // server answers: the box keeps the name that was looked up even when
    // nobody by that name exists, so the profile keeps the same thing the box
    // does. Waiting for a reply would only mean a name typed just before the
    // app quits is the one that goes missing.
    appState.setHiscoresName(server.id, wanted);
    await service.lookup(wanted);
});

/**
 * "Full hiscores" opens the server's own page in the system browser.
 *
 * The reference pane could hold it now, but it deliberately does not: the pane
 * shows the server's own curated links, and a hiscores page is not one of them
 * — `openPage` refuses any url that is not in `server.bookmarks`, and widening
 * that to "anything on an allowed host" would give the shell an address box it
 * does not have. So the page opens outside the kit, and the pane's own label
 * says where the link goes rather than letting the browser window be how the
 * user finds out.
 *
 * https only, as the menu's `openExternal` above is: `servers.json` is a file
 * the user edits by hand, so this URL is no more trusted than the update
 * feed's.
 */
ipcMain.handle(IPC.hiscoresOpenSite, event => {
    const site = windowFor(event.sender)?.state().server.hiscores?.site ?? null;
    if (!site) return;
    if (!/^https:\/\//.test(site)) {
        log(`[main] refused to open ${site}: not https`);
        return;
    }
    void shell.openExternal(site);
});

// ── chat ──────────────────────────────────────────────────────────────────
//
// One connection for the app: any window's chat drives it, and every window
// is shown the result. Which room each pane shows is its window's, so a line
// typed, a tab picked or a room opened goes to the sender's window to say
// where.

/** The Settings form off the wire, or null when it is not one. Its contents are judged next, by the same rules the form used. */
function readSettingsSave(x: unknown): SettingsSave | null {
    if (typeof x !== 'object' || x === null) return null;
    const form = x as Record<string, unknown>;
    if (typeof form.nick !== 'string' || typeof form.channels !== 'string') return null;
    if (form.password !== undefined && form.password !== null && typeof form.password !== 'string') return null;
    if (form.ignore !== undefined && typeof form.ignore !== 'string') return null;
    if (form.notify !== undefined && typeof form.notify !== 'boolean') return null;
    return {
        nick: form.nick,
        channels: form.channels,
        ...(form.password === undefined ? {} : { password: form.password as string | null }),
        ...(form.ignore === undefined ? {} : { ignore: form.ignore as string }),
        ...(form.notify === undefined ? {} : { notify: form.notify as boolean })
    };
}

ipcMain.handle(IPC.chatGet, (): ChatView => chatView());

/**
 * A line typed in a pane. It goes to the room the pane shows, which is read
 * here from the sender's window rather than taken from the shell, and only
 * where `chatPanes.maySend` lets it: nothing said aloud goes to a channel
 * chat does not have. A line that opens a room — a /join, a /query — opens it
 * from that pane (`chatOpened`). What was typed is never logged: it can be a
 * password on its way to NickServ.
 */
ipcMain.handle(IPC.chatSend, (event, paneId: unknown, text: unknown) => {
    if (typeof paneId !== 'string' || typeof text !== 'string') return;
    const sw = windowFor(event.sender);
    const service = chat;
    if (sw === undefined || service === null) return;
    const at = sw.chatRoomOf(paneId);
    if (at === null || !maySend(at, text, service.view().channels)) {
        log(`[main] refused a line typed in ${at === null ? 'a pane showing no room' : `${at}, which chat is not in`}`);
        return;
    }
    const { open } = service.send(text, at);
    if (open !== null) sw.chatOpened(paneId, open);
});

/**
 * The ping in the game's header, clicked: the room the ping came in, in its
 * panel when this window has one, or in the chat pane in the tab in front,
 * or in one added beside the game or in a tab of its own (`showChat`). The
 * room is read here rather than taken from the shell, so a click only ever
 * opens one that chat already has.
 */
ipcMain.handle(IPC.chatOpenPing, event => {
    windowFor(event.sender)?.showChat(chat?.view().ping?.line.channel ?? null, 'chat');
});

/**
 * A chat pane's gear, or Connect on its Settings: that pane shows Settings
 * or the conversation. Kept in main rather than the shell, since a pane on
 * Settings shows no room and is chat out of sight.
 */
ipcMain.handle(IPC.chatShowPage, (event, paneId: unknown, page: unknown) => {
    if (typeof paneId !== 'string' || (page !== 'settings' && page !== 'chat')) return;
    windowFor(event.sender)?.showChatPage(paneId, page);
});

/** A tab in a chat pane's row, clicked: that pane on the room's conversation. The window refuses a room its row does not list. */
ipcMain.handle(IPC.chatShowRoom, (event, paneId: unknown, room: unknown) => {
    if (typeof paneId !== 'string' || typeof room !== 'string') return;
    windowFor(event.sender)?.showChatRoom(paneId, room);
});

/** A room panel's note that chat needs a nick, clicked: chat's pane on its Settings page, found or added. */
ipcMain.handle(IPC.chatShowSettings, event => {
    windowFor(event.sender)?.showChat(null, 'settings');
});

/**
 * A room's tab, right-clicked: Open Right, Open Below and Open in New Tab,
 * in a native menu the window builds, since one the shell drew would sit
 * under the game beside it. Resolves when the menu closes.
 */
ipcMain.handle(IPC.chatRoomMenu, async (event, paneId: unknown, room: unknown, x: unknown, y: unknown): Promise<void> => {
    if (typeof paneId !== 'string' || typeof room !== 'string' || typeof x !== 'number' || typeof y !== 'number') return;
    if (!Number.isFinite(x) || !Number.isFinite(y)) return;
    await windowFor(event.sender)?.showRoomMenu(paneId, room, x, y);
});

/** A room's tab dragged out of its row: every native view hidden, and where a panel for it could go. Null when the window refuses the room. */
ipcMain.handle(IPC.chatBeginRoomDrag, (event, room: unknown): DropTargets | null => {
    if (typeof room !== 'string') return null;
    return windowFor(event.sender)?.beginRoomDrag(room) ?? null;
});

/** A dragged room dropped on a pane's edge. A malformed drop still ends the drag, as a pane's does (`paneDrop`'s handler). */
ipcMain.handle(IPC.chatDropRoom, (event, room: unknown, to: unknown, zone: unknown) => {
    const sw = windowFor(event.sender);
    if (!sw) return;
    if (typeof room !== 'string' || typeof to !== 'string' || !DROP_ZONES.includes(zone as DropZone)) {
        sw.endPaneDrag();
        return;
    }
    sw.dropRoom(room, to, zone as DropZone);
});

/**
 * A link clicked in the log, opened in the system browser. Read again here by
 * the same rule the log drew it with, so only http and https ever reach the
 * browser, whatever the shell sent: a chat line is a stranger's writing.
 */
ipcMain.handle(IPC.chatOpenLink, (_event, text: unknown) => {
    if (typeof text !== 'string') return;
    const url = linkTarget(text);
    if (url === null) {
        log(`[main] refused to open a chat link: not http or https`);
        return;
    }
    void shell.openExternal(url);
});

/**
 * Someone's name clicked in the user list or the log: a native menu, since
 * a menu drawn by the shell would sit under the game beside it. What main can
 * do it does here, as though typed in the pane it was raised from and
 * through the same gate (`chatPanes.maySend`), so a whois answer lands in
 * that pane's room and Message opens the conversation from it
 * (`chatOpened`). From a pane the gate refuses, or one showing no room, it
 * is typed in Status instead. What belongs to the message box — a mention —
 * is handed back for the shell to do. Resolves to the choice, or null when
 * the menu was dismissed.
 */
ipcMain.handle(IPC.chatUserMenu, (event, paneId: unknown, nick: unknown, x: unknown, y: unknown): Promise<UserAction | null> | null => {
    if (typeof paneId !== 'string' || typeof nick !== 'string' || !isNick(nick) || typeof x !== 'number' || typeof y !== 'number') return null;
    const sw = windowFor(event.sender);
    const service = chat;
    if (sw === undefined || service === null) return null;
    const win = sw.window;
    const view = service.view();
    return new Promise(resolve => {
        let settled = false;
        const settle = (choice: UserAction | null): void => {
            if (settled) return;
            settled = true;
            resolve(choice);
        };
        const typed = (text: string): void => {
            const at = sw.chatRoomOf(paneId);
            const { open } = service.send(text, at !== null && maySend(at, text, service.view().channels) ? at : SERVER_LOG);
            if (open !== null) sw.chatOpened(paneId, open);
        };
        const act = (action: UserAction): void => {
            if (action === 'message') typed(`/query ${nick}`);
            else if (action === 'whois') typed(`/whois ${nick}`);
            else if (action === 'ignore') typed(`/ignore ${nick}`);
            else if (action === 'unignore') typed(`/unignore ${nick}`);
            settle(action);
        };
        const items = userActions(nick, view.nick, view.settings.ignore).map(item => ({ label: item.label, click: () => act(item.action) }));
        Menu.buildFromTemplate([{ label: nick, enabled: false }, { type: 'separator' as const }, ...items]).popup({
            window: win,
            x: Math.round(x),
            y: Math.round(y),
            // Settled a moment after the close rather than at it, in case the close is reported before the click that ended it.
            callback: () => setTimeout(() => settle(null), 100)
        });
    });
});

/** Any channel or conversation may be closed, for the session; the service refuses Status, and a tab that is not open. */
ipcMain.handle(IPC.chatCloseRoom, (_event, channel: unknown) => {
    if (typeof channel !== 'string') return;
    chat?.closeRoom(channel);
});

/**
 * A save from the Settings tab. The form is checked again here, since what
 * arrives over IPC is only as trustworthy as the renderer that sent it, and
 * then written and applied.
 *
 * Settings is the only writer of chat's saved nick and list. Nothing learnt
 * from the connection is saved: a /nick, a taken nick's underscore and a
 * services rename to a guest nick all last for the session, the way closing a
 * tab and /join do — and the guest nick is exactly the one that must never
 * become what the next launch registers with.
 *
 * The password is sealed by the OS store when there is one; where there is
 * not, it is held by the service for this run and nothing is written, and the
 * tab says so.
 */
ipcMain.handle(IPC.chatSaveSettings, (_event, input: unknown): string | null => {
    const service = chat;
    if (service === null) return 'Chat is still starting. Try again in a moment.';
    const form = readSettingsSave(input);
    if (form === null) return 'Those settings could not be read.';
    const reading = readSettingsDraft(form);
    if (!reading.ok) return reading.problem.message;
    if (typeof form.password === 'string') {
        const problem = passwordProblem(form.password);
        if (problem !== null) return problem;
    }

    const ignore = form.ignore === undefined ? null : readIgnore(form.ignore);
    if (ignore !== null && !ignore.ok) return ignore.message;

    const { draft } = reading;
    const change: SettingsChange = { nick: draft.nick, autoJoin: draft.autoJoin };
    if (ignore !== null) change.ignore = ignore.ignore;
    if (form.notify !== undefined) change.notify = form.notify;
    appState.setChat({ nick: draft.nick, autoJoin: draft.autoJoin, ...(change.ignore ? { ignore: change.ignore } : {}), ...(change.notify !== undefined ? { notify: change.notify } : {}) });
    if (form.password !== undefined) {
        change.password = form.password;
        appState.setNickservSealed(form.password === null ? null : seal(form.password, safeStorage, process.platform));
    }
    service.applySettings(change);
    return null;
});

/** Connect, and connect on the next launch too — the service tells `appState` so. */
ipcMain.handle(IPC.chatConnect, () => {
    chat?.connect();
});

/** Disconnect, and stay offline on the next launch until Connect — the service tells `appState` so. */
ipcMain.handle(IPC.chatDisconnect, () => {
    chat?.disconnect();
});

// ── your home server ─────────────────────────────────────────────────────────

/**
 * Ask before closing the game — its pane, a tab holding it, or a setup opened
 * over the tab holding it — which destroys the view and disconnects the player.
 *
 * The same shape as `confirmSwitch`: a sheet on the window rather than an
 * app-modal box, so other windows keep running, and the same "don't ask again"
 * the switch warning uses — it is the same preference, since it answers the same
 * question about the same cost. Capture mode never arrives here.
 */
async function confirmCloseGame(spec: WindowSpec, via: 'pane' | 'tab' | 'setup'): Promise<boolean> {
    const sw = serverWindows.get(spec.id);
    if (!sw || quitting) return true;
    if (!appState.warnOnSwitch()) return true;
    const { response, checkboxChecked } = await dialog.showMessageBox(sw.window, {
        type: 'question',
        buttons: ['Close', 'Cancel'],
        defaultId: 1,
        cancelId: 1,
        message: via === 'tab' ? 'Close this tab and the game in it?' : via === 'setup' ? 'Open this setup and close the game?' : 'Close the game?',
        detail: `You'll be logged out of ${spec.server.name}.`,
        checkboxLabel: "Don't ask again",
        checkboxChecked: false
    });
    if (checkboxChecked) setWarnOnSwitch(false);
    return response === 0;
}

/**
 * Asks on the window, as a sheet, so other windows keep running. Every
 * question your home server asks goes through here; the words are written by
 * `homeserver/settings.ts` and `homeserver/characters.ts`, where they are
 * tested.
 */
function confirmOn(sw: ServerWindow): Confirm {
    return async (question: Confirmation) => {
        const { response } = await dialog.showMessageBox(sw.window, {
            type: 'question',
            buttons: [question.button, 'Cancel'],
            defaultId: question.destructive ? 1 : 0,
            cancelId: 1,
            message: question.message,
            detail: question.detail
        });
        return response === 0;
    };
}

ipcMain.handle(IPC.homeServerSetSetting, async (event, key: unknown, value: unknown) => {
    const sw = homeServerWindow(event.sender);
    const patch = readSettingChange(key, value);
    if (!sw || !homeServer || !patch) return;
    if (!changesSettings(homeServer.view().settings, patch)) return;
    if (worldRunning(homeServer.view().status) && !(await confirmOn(sw)(restartConfirmation(patch)))) return;
    await homeServer.setSettings(patch);
});

ipcMain.handle(IPC.homeServerRetry, async event => {
    if (!homeServerWindow(event.sender) || !homeServer) return;
    await homeServer.retry().catch(() => undefined);
});

// ── your home server's builds ────────────────────────────────────────────────

/** Switching restarts a running world, so it asks first; the words are `switchConfirmation`'s. */
ipcMain.handle(IPC.homeServerUseBuild, async (event, id: unknown) => {
    const sw = homeServerWindow(event.sender);
    if (!sw || !homeServer || typeof id !== 'string') return;
    const view = homeServer.view();
    const line = view.builds.find(l => l.id === id);
    if (!line || id === view.selected) return;
    if (worldRunning(view.status) && !(await confirmOn(sw)(switchConfirmation(line, view.revision)))) return;
    await homeServer.useBuild(id);
});

/** The button is the ask: the page and the panel say what downloads and how big it is. */
ipcMain.handle(IPC.homeServerDownloadBuild, async (event, id: unknown) => {
    if (!homeServerWindow(event.sender) || !homeServer || typeof id !== 'string') return;
    await homeServer.download(id);
});

/** Null when the build went, or was not asked to; otherwise why not. */
ipcMain.handle(IPC.homeServerRemoveBuild, async (event, id: unknown): Promise<string | null> => {
    const sw = homeServerWindow(event.sender);
    if (!sw || !homeServer || typeof id !== 'string') return null;
    const line = homeServer.view().builds.find(l => l.id === id);
    if (!line || !(await confirmOn(sw)(removeBuildConfirmation(line)))) return null;
    return homeServer.removeBuild(id);
});

/** What a character handler answers for a payload that is not a change. */
const NOT_A_CHANGE: CharacterOutcome = { kind: 'refused', message: 'That is not a change the kit can make.' };
/** A name as typed. Its rules are `shared/names.ts`'s; this only bounds what crosses the bridge. */
const isTyped = (x: unknown): x is string => typeof x === 'string' && x.length <= NAME_INPUT_MAX;

ipcMain.handle(IPC.homeServerPickImport, async (event): Promise<ImportPick | null> => {
    const sw = homeServerWindow(event.sender);
    if (!sw || !homeServer) return null;
    const { canceled, filePaths } = await dialog.showOpenDialog(sw.window, {
        title: 'Import a character',
        buttonLabel: 'Import',
        filters: [{ name: 'Character saves', extensions: ['sav'] }],
        properties: ['openFile']
    });
    const path = filePaths[0];
    return canceled || path === undefined ? null : homeServer.pickCharacter(path);
});

ipcMain.handle(IPC.homeServerImport, async (event, token: unknown, name: unknown): Promise<CharacterOutcome> => {
    const sw = homeServerWindow(event.sender);
    if (!sw || !homeServer || typeof token !== 'string' || !isTyped(name)) return NOT_A_CHANGE;
    return homeServer.importCharacter(token, name, confirmOn(sw));
});

ipcMain.handle(IPC.homeServerRename, async (event, from: unknown, to: unknown): Promise<CharacterOutcome> => {
    const sw = homeServerWindow(event.sender);
    if (!sw || !homeServer || typeof from !== 'string' || !isTyped(to)) return NOT_A_CHANGE;
    return homeServer.renameCharacter(from, to, confirmOn(sw));
});

ipcMain.handle(IPC.homeServerDuplicate, async (event, from: unknown, to: unknown): Promise<CharacterOutcome> => {
    const sw = homeServerWindow(event.sender);
    if (!sw || !homeServer || typeof from !== 'string' || !isTyped(to)) return NOT_A_CHANGE;
    return homeServer.duplicateCharacter(from, to, confirmOn(sw));
});

ipcMain.handle(IPC.homeServerCopyTo, async (event, name: unknown, revision: unknown): Promise<CharacterOutcome> => {
    const sw = homeServerWindow(event.sender);
    if (!sw || !homeServer || typeof name !== 'string' || typeof revision !== 'number') return NOT_A_CHANGE;
    return homeServer.copyCharacterTo(name, revision, confirmOn(sw));
});

ipcMain.handle(IPC.homeServerDelete, async (event, name: unknown): Promise<CharacterOutcome> => {
    const sw = homeServerWindow(event.sender);
    if (!sw || !homeServer || typeof name !== 'string') return NOT_A_CHANGE;
    return homeServer.deleteCharacter(name, confirmOn(sw));
});

/**
 * A native menu that only asks: resolves with the value of the item picked,
 * or null when it closed on none. Settled a moment after the close rather than
 * at it, as the nick menu is, in case the close is reported before the click
 * that ended it. A title, when given, heads it greyed, as a nick heads its menu.
 */
function pickFromMenu<T>(win: BrowserWindow, items: readonly ({ label: string; value: T; enabled?: boolean; checked?: boolean } | 'separator')[], x: number, y: number, title?: string): Promise<T | null> {
    return new Promise(resolve => {
        let settled = false;
        const settle = (choice: T | null): void => {
            if (settled) return;
            settled = true;
            resolve(choice);
        };
        const template: MenuItemConstructorOptions[] = items.map(item =>
            item === 'separator'
                ? { type: 'separator' }
                : { label: item.label, enabled: item.enabled ?? true, ...(item.checked === undefined ? {} : { type: 'radio' as const, checked: item.checked }), click: () => settle(item.value) }
        );
        if (title !== undefined) template.unshift({ label: title, enabled: false }, { type: 'separator' });
        Menu.buildFromTemplate(template).popup({ window: win, x: Math.round(x), y: Math.round(y), callback: () => setTimeout(() => settle(null), 100) });
    });
}

/**
 * A character's menu, from its row in Characters: native, as a nick's is,
 * since a menu the shell drew could land under the game beside the pane. It
 * only asks. The choice goes back to the shell, which carries it out through
 * the calls above, so what main answers shows where it always has; and a
 * rename or a copy wants a name, which only the shell can ask for.
 */
ipcMain.handle(IPC.homeServerCharacterMenu, (event, name: unknown, x: unknown, y: unknown): Promise<CharacterAction | null> | null => {
    const sw = homeServerWindow(event.sender);
    if (!sw || !homeServer || typeof name !== 'string' || typeof x !== 'number' || typeof y !== 'number' || !Number.isFinite(x + y)) return null;
    const character = homeServer.view().characters.find(c => c.name === name);
    if (!character) return null;
    const items = characterMenu(character, homeServer.otherRevisions()).map(item => (item.kind === 'separator' ? ('separator' as const) : { label: item.label, value: item.action, enabled: item.enabled }));
    return pickFromMenu(sw.window, items, x, y, character.displayName);
});

/** The sections a narrow tool offers in place of its tabs, the open one ticked. */
ipcMain.handle(IPC.homeServerSectionMenu, (event, open: unknown, x: unknown, y: unknown): Promise<HomeServerSection | null> | null => {
    const sw = homeServerWindow(event.sender);
    if (!sw || !isSection(open) || typeof x !== 'number' || typeof y !== 'number' || !Number.isFinite(x + y)) return null;
    const items = sectionsOffered(sw.state().share !== null).map(section => ({ label: section.label, value: section.id, checked: section.id === open }));
    return pickFromMenu(sw.window, items, x, y);
});

/** Where to is the save dialog's question, and so is whether to write over a file already there. */
ipcMain.handle(IPC.homeServerExport, async (event, name: unknown): Promise<CharacterOutcome> => {
    const sw = homeServerWindow(event.sender);
    if (!sw || !homeServer || typeof name !== 'string' || !homeServer.hasCharacter(name)) return NOT_A_CHANGE;
    const { canceled, filePath } = await dialog.showSaveDialog(sw.window, {
        title: 'Export a character',
        buttonLabel: 'Export',
        defaultPath: join(app.getPath('documents'), `${name}.sav`),
        filters: [{ name: 'Character saves', extensions: ['sav'] }]
    });
    if (canceled || !filePath) return { kind: 'cancelled' };
    return homeServer.exportCharacter(name, filePath);
});

/**
 * Read once per build and kept, since a switch changes the build and so the
 * list. A missing list is asked for again, so a stage run while the app is
 * open is picked up.
 */
let commands: { build: string; list: CommandRef[] | null } | null = null;
ipcMain.handle(IPC.homeServerCommands, (event): CommandRef[] | null => {
    if (!homeServerWindow(event.sender) || !homeServer || !builds) return null;
    const build = builds.installed(homeServer.view().selected);
    if (!build) return null;
    const key = `${build.resources}\0${build.tag}`;
    if (commands?.build !== key || commands.list === null) commands = { build: key, list: readCommands(build.resources) };
    return commands.list;
});

ipcMain.handle(IPC.homeServerOpenSaves, async () => {
    if (!homeServer) return;
    mkdirSync(homeServer.savesDir, { recursive: true });
    await openInSystem(homeServer.savesDir, 'the characters folder');
});

ipcMain.handle(IPC.homeServerShowLog, async () => {
    if (!homeServer) return;
    // The log of the world the selected line runs, in that revision's folder.
    mkdirSync(homeServer.home, { recursive: true });
    const logPath = join(homeServer.home, 'world.log');
    if (!existsSync(logPath)) writeFileSync(logPath, '');
    await openInSystem(logPath, "your home server's log");
});

// ── sharing your home server ──────────────────────────────────────────
// Asked for from the Sharing section of a window running your home server, and nowhere else.

ipcMain.handle(IPC.shareStart, async event => {
    const sw = homeServerWindow(event.sender);
    if (!sw || !share || !homeServer || !shareAsset) return;
    const { status } = share.view();
    if (status !== 'off' && status !== 'failed') return;
    const dialogs = shareDialogs({ asset: shareAsset, installed: await cloudflaredInstalled(), cheats: homeServer.view().settings.cheats });
    for (const ask of dialogs) {
        const { response } = await dialog.showMessageBox(sw.window, {
            type: ask.kind === 'share' ? 'warning' : 'question',
            buttons: [ask.confirm, 'Cancel'],
            // Letting strangers into the world is not something Return should do by accident.
            defaultId: ask.kind === 'share' ? 1 : 0,
            cancelId: 1,
            message: ask.message,
            detail: ask.detail
        });
        if (response !== 0) return;
    }
    await share.start();
});

ipcMain.handle(IPC.shareStop, async event => {
    if (!homeServerWindow(event.sender) || !share) return;
    await share.stop();
});

ipcMain.handle(IPC.shareCopy, event => {
    const url = homeServerWindow(event.sender) ? share?.view().url : null;
    if (url) clipboard.writeText(url);
});

ipcMain.handle(IPC.shareOpen, async event => {
    const url = homeServerWindow(event.sender) ? share?.view().url : null;
    if (url?.startsWith('https://')) await shell.openExternal(url);
});

// ── timers ────────────────────────────────────────────────────────────────

ipcMain.handle(IPC.timersStart, (event, id: unknown) => {
    if (typeof id === 'string') windowFor(event.sender)?.startTimer(id);
});
ipcMain.handle(IPC.timersPause, (event, id: unknown) => {
    if (typeof id === 'string') windowFor(event.sender)?.pauseTimer(id);
});
ipcMain.handle(IPC.timersReset, (event, id: unknown) => {
    if (typeof id === 'string') windowFor(event.sender)?.resetTimer(id);
});

/**
 * Stores a change to the app-wide definitions and hands every window its new
 * list. Answers what to tell the player when the change was refused, or null.
 */
function applyTimers(change: TimersChange): string | null {
    if (!change.ok) return change.error;
    appState.setTimers(change.state);
    for (const sw of serverWindows.values()) sw.timersChanged();
    return null;
}

/**
 * A save is judged against the calling window's own server, because an edit
 * to a built-in stores only what differs from that server's definition of it.
 */
ipcMain.handle(IPC.timersSave, (event, raw: unknown): string | null => {
    const sw = windowFor(event.sender);
    if (!sw) return null;
    const input = readSaveInput(raw);
    if (!input) return 'That is not a clock the kit can save.';
    const state = appState.timers();
    const taken = new Set(state.custom.map(def => def.id));
    return applyTimers(saveTimer(state, sw.state().server.timers, input, () => newCustomId(() => randomBytes(4).toString('hex'), taken)));
});
ipcMain.handle(IPC.timersDelete, (event, id: unknown): string | null => {
    if (typeof id !== 'string' || !windowFor(event.sender)) return null;
    return applyTimers(deleteTimer(appState.timers(), id));
});
ipcMain.handle(IPC.timersRestore, (event, id: unknown): string | null => {
    if (typeof id !== 'string' || !windowFor(event.sender)) return null;
    return applyTimers(restoreTimer(appState.timers(), id));
});
ipcMain.handle(IPC.timersSound, async (event): Promise<Uint8Array | null> => {
    if (!windowFor(event.sender)) return null;
    return readAlertSound();
});

// ── servers ───────────────────────────────────────────────────────────────

/**
 * Everything that must happen after the catalog changes, from Settings — the
 * only page that can change it. The startup set does not come through here —
 * it touches no file and no menu, so its handler does the smaller push
 * itself. The menu is rebuilt so File > New Window For agrees, Settings is
 * pushed since it shows these rows, and `catalogSeen` is refreshed so the
 * on-focus reload does not mistake our own write for somebody editing
 * servers.json underneath us.
 */
function catalogChanged(): void {
    catalogSeen = catalogMtime();
    installAppMenu();
    pushSettings();
}

ipcMain.handle(IPC.serversOpen, (event, id: unknown) => {
    if (!mayManageServers(event.sender) || typeof id !== 'string') return;
    const server = catalog.get(id);
    if (!server) return;
    // windows.open() (inside openServer) tells ServerWindows' onChange, which
    // pushes Settings, so opening does not need its own push here.
    openServer(server);
});

ipcMain.handle(IPC.serversStartup, (event, id: unknown, on: unknown) => {
    if (!mayManageServers(event.sender) || typeof id !== 'string' || typeof on !== 'boolean') return;
    if (!catalog.get(id)) return;
    appState.setStartup(nextStartup(appState.startupIds(), catalog.list(), id, on));
    pushSettings();
});

/**
 * The add form's submit. `readNewServerInput` checks the shape only; what the
 * values mean is `catalog.add`'s, which runs `createServer` — the one
 * authority, since the renderer cannot import it.
 */
ipcMain.handle(IPC.serversAdd, (event, raw: unknown): string | null => {
    if (!mayManageServers(event.sender)) return null;
    const input = readNewServerInput(raw);
    if (!input) return 'That is not a server the kit can add.';
    const result = catalog.add(input);
    if (!result.ok) return result.error;
    catalogChanged();
    return null;
});

ipcMain.handle(IPC.serversRemove, async (event, id: unknown): Promise<string | null> => {
    const win = settingsWindowFor(event.sender);
    if (!win) return null;
    if (typeof id !== 'string') return 'That is not a server.';
    // The guard is here and in the row's `removable`, both from `isRemovable`:
    // nothing in the app puts a removed built-in back.
    if (!isRemovable(id)) return 'That server came with the kit and cannot be removed.';
    const server = catalog.get(id);
    if (!server) return 'That server is no longer in the list.';
    // Asked first, since nothing puts it back (`servers.removeQuestion`).
    // Cancel is an answer with nothing to say, as a remove that went is.
    const question = removeQuestion(server);
    const { response } = await dialog.showMessageBox(win, {
        type: 'question',
        message: question.message,
        detail: question.detail,
        buttons: ['Remove', 'Cancel'],
        defaultId: 1,
        cancelId: 1
    });
    if (response !== 0) return null;
    if (!catalog.remove(id)) return 'That server is no longer in the list.';
    // Otherwise a later add can reuse this id (`uniqueId` only avoids ids that
    // currently exist) and inherit a tick nobody meant for it — or a theme.
    // Its open windows keep their copy of the server but follow the app theme
    // from here, since the one they wore is gone.
    appState.setStartupServer(id, false);
    const hadTheme = serverOverride(appState.appearance(), id) !== null;
    appState.setServerTheme(id, null);
    catalogChanged();
    if (hadTheme) appearanceChanged();
    return null;
});

// ── dev capture ───────────────────────────────────────────────────────────

const wait = (ms: number): Promise<void> => new Promise(resolve => setTimeout(resolve, ms));

/** `save` wants a capture that either produces an image or throws; a pane with nothing in it produces neither. */
const shotOfThePage =
    (sw: ServerWindow) =>
    async (): Promise<NativeImage> => {
        const image = await sw.capturePage();
        if (!image) throw new Error('the pane is not showing a page');
        return image;
    };

/**
 * Open every catalog server, wait for each game to load (or fail over to the
 * offline page), let the clients draw, then write each window's shell and game
 * views as PNGs. A window's own webContents holds nothing, so the views are
 * captured one by one, and a view with no frame yet is skipped rather than
 * allowed to abort the run.
 *
 * Then, in this order: Settings; a split, a swap and a move on the first
 * loaded window; the Worlds tool, maximised, a world switch and a split down;
 * Hiscores on each server that has it; Timers; a seam dragged and a pane
 * closed giving its room back; the Home server tool, as it opens and on World
 * at `PANE_MIN_WIDTH`; the reference pane — the
 * launcher, two pages beside the game, and the first of them brought back to
 * prove a tab switch did not reload it; Reset Game Size on a window widened
 * by hand, and splits filled in one step, the game's own pane among them, and
 * a page pane given another link, each on a window of its own; a second
 * instance of the first server (slots and partitions), with a setup saved and
 * opened into a new tab and the game left behind another tab; new windows of
 * the first server opened with Game, Chat and Tools, with a saved setup, with
 * a setup gone from the folder, at a place handed to them and at one on no
 * display; every theme, Settings on Appearance, a server's own theme and a
 * custom theme with a picture and its editor, with
 * a draft typed there worn by the first window and cancelled; a built-in
 * setup opened on the first window, its tools column closed and the setup
 * opened again, the window sized around the game each way. Last comes
 * Settings' close question, left up while the run quits.
 *
 * A shell that never paints, or a shell shot with the same bytes as an
 * earlier one, is a shot that does not show its step while the log reports it
 * as good, so either fails the run: it still finishes, and exits 1.
 */
async function captureAndExit(dir: string): Promise<void> {
    mkdirSync(dir, { recursive: true });
    const settleMs = Number(process.env.ZANARIS_CAPTURE_WAIT) || 15_000;
    const loadTimeoutMs = 60_000;
    const paintTimeoutMs = 10_000;

    /** What makes this run's shots untrustworthy. Any at all and the run exits 1, in `finally` below. */
    const faults: string[] = [];
    const fault = (message: string): void => {
        faults.push(message);
        log(`[capture] ${message}`);
    };
    const shells = new ShotLedger();

    /**
     * Writes a shot and returns its bytes, or returns null having removed any
     * file of that name an earlier run left: a shot this run did not take must
     * not sit in the folder looking like one it did.
     */
    const save = async (name: string, capture: () => Promise<NativeImage>): Promise<Buffer | null> => {
        const file = join(dir, `${name}.png`);
        let lastError: unknown = null;
        for (let attempt = 1; attempt <= 3; attempt++) {
            try {
                const image = await capture();
                const png = image.toPNG();
                writeFileSync(file, png);
                const { width, height } = image.getSize();
                log(`[capture] ${name}.png ${width}x${height}${attempt > 1 ? ` (attempt ${attempt})` : ''}`);
                return png;
            } catch (err) {
                lastError = err;
                await wait(1_500);
            }
        }
        rmSync(file, { force: true });
        log(`[capture] ${name}.png skipped: ${(lastError as Error).message}`);
        return null;
    };
    /** What a shell shot needs from a window: a game window, or Settings. */
    type ShotTarget = { settle(): Promise<boolean>; captureShell(): Promise<NativeImage> };
    /**
     * Waits for the shell to paint, which is what makes a shot of it current.
     * A shell that is not painting leaves capturePage the last frame it drew —
     * some earlier step's — and the log would report it as this one. Nothing
     * is fronted: the kit shows none of the windows, and the switch set beside
     * CAPTURE_DIR keeps them painting out of sight. Fronting is what this did
     * before that switch, and it took the screen from whoever was using the
     * machine on every shot. Resolves false if the shell never painted.
     */
    const waitForPaint = async (sw: ShotTarget, shot: string): Promise<boolean> => {
        const started = Date.now();
        for (let attempt = 1; ; attempt++) {
            if (await sw.settle()) {
                if (attempt > 1) log(`[capture] ${shot}: the shell painted only after ${Date.now() - started}ms`);
                return true;
            }
            if (Date.now() - started >= paintTimeoutMs) return false;
        }
    };
    const shootShell = async (name: string, target: ShotTarget): Promise<void> => {
        const shell = `${name}-shell`;
        if (await waitForPaint(target, shell)) {
            const png = await save(shell, () => target.captureShell());
            const twin = png && shells.record(`${shell}.png`, png);
            if (twin) fault(`${shell}.png is byte-identical to ${twin}, so one of the two does not show its step: a stale frame, or a change gone before the shot`);
        } else {
            rmSync(join(dir, `${shell}.png`), { force: true });
            fault(`${shell}.png not written: the shell did not paint in ${paintTimeoutMs}ms, so a shot would repeat its last frame`);
        }
    };
    const shoot = async (name: string, sw: ServerWindow): Promise<void> => {
        await shootShell(name, sw);
        await save(`${name}-game`, () => sw.captureGame());
    };
    /**
     * Put a tool in a pane the way the tab bar's Add pane does. Idempotent by
     * construction — `addPane` focuses a tool already in the tab rather than
     * opening a second copy — so this needs none of the toggle-avoidance the
     * panel version did.
     */
    const showTool = (sw: ServerWindow, tool: ToolId): void => sw.addPane({ kind: 'tool', tool });
    /** Chat's pane, with its row of tabs: not a room panel, which holds chat too. */
    const isChatPane = (pane: { content: PaneContent }): boolean => pane.content.kind === 'tool' && pane.content.tool === 'chat' && pane.content.room === undefined;
    /** The focused pane, which is what every split and close below acts on. */
    const focused = (sw: ServerWindow): string => sw.state().panes.find(p => p.focused)?.paneId ?? '';
    const loaded = (sw: ServerWindow): Promise<'loaded' | 'failed' | 'timeout'> =>
        Promise.race([sw.whenGameLoaded(), wait(loadTimeoutMs).then((): 'timeout' => 'timeout')]);

    try {
        const started = Date.now();
        // The capture profile persists between runs, and the theme pass below
        // changes the theme: start from stone so the shots before it are the
        // look they always were, even after a run that died mid-pass.
        appState.setTheme(DEFAULT_THEME);
        for (const id of Object.keys(appState.appearance().servers)) appState.setServerTheme(id, null);
        for (const theme of appState.appearance().custom) appState.deleteCustomTheme(theme.id);
        prunePictures();
        // Every window a capture opens is its default — Game, Chat and Home
        // server for your home server's, Game and Chat for the rest — unless a
        // step below says otherwise, whatever a run that died mid-step left chosen.
        for (const server of catalog.list()) appState.setNewWindowSetup(server.id, null);
        // Home server needs its build on disk. Where there is none the entry is
        // dropped rather than left to wait on a download — so a capture wants the
        // selected build already downloaded in the real profile.
        const playable = homeServer !== null && builds?.installed(homeServer.view().selected) != null;
        const servers = catalog.list().filter(s => s.kind !== 'singleplayer' || playable);
        if (servers.length < catalog.list().length) log('[capture] your home server skipped: its build is not on disk');
        const opened = servers.map(openServer);
        const results = await Promise.all(
            opened.map(async sw => {
                const result = await loaded(sw);
                const text = result === 'timeout' ? `still loading after ${loadTimeoutMs}ms` : result;
                log(`[capture] ${sw.state().title}: ${text} (+${Date.now() - started}ms)`);
                return result;
            })
        );
        log(`[capture] settling for ${settleMs}ms`);
        await wait(settleMs);

        for (const sw of opened) await shoot(sw.state().server.id, sw);

        // Settings, the one window that is not a game window. Anchored to the
        // first game window as the gear in its tab bar would, and closed once
        // shot, so each later step that wants it opens its own.
        {
            const settingsWindow = settings.open(opened[0]?.window.getBounds() ?? null);
            await settingsWindow.loaded;
            await wait(500);
            await shootShell('settings', settingsWindow);
            log(`[capture] settings lists ${settingsState().servers.rows.length} servers`);
            settingsWindow.window.close();
        }

        // The layout and slot checks use a window whose game actually loaded, if any did.
        const first = opened[results.indexOf('loaded')] ?? opened[0];
        if (!first) throw new Error('the server list is empty');
        // A split across the game's pane, which a window opens focused on — so
        // the shot has three panes, the game and an empty one side by side over
        // the chat every window opens with, and the new pane's header is the
        // one carrying the focus dot. Splitting the game's pane is the
        // interesting case, since that is the one the old layout refused to do
        // at all.
        first.splitPane(focused(first), 'x');
        await wait(500);
        const split = first.state();
        log(`[capture] ${split.title}: ${split.panes.length} pane(s), ${split.seams.length} seam(s), focus on ${split.panes.find(p => p.focused)?.content.kind}`);
        await shoot(`${first.state().server.id}-split`, first);

        // And swapped: what dropping a dragged header in the middle of another
        // pane does. Driven on the window rather than through the pointer, as
        // everything else here is — there is no renderer to drag from. It
        // evidences the tree operation and the views following it; the gesture
        // that reaches it, and the preview it draws, cannot be shot from here.
        const order = (panes: readonly { paneId: string; content: PaneContent }[]): string => panes.map(p => `${p.paneId}:${p.content.kind}`).join(' ');
        const pair = first.state().panes;
        const a = pair[0];
        const b = pair[1];
        if (a && b) {
            first.beginPaneDrag(a.paneId);
            first.dropPane(a.paneId, b.paneId, 'centre');
            await wait(500);
            log(`[capture] ${first.state().title}: swapped — reading order was ${order(pair)}, now ${order(first.state().panes)}`);
            await shoot(`${first.state().server.id}-swapped`, first);

            // And moved: the last pane in reading order dropped on the right
            // edge of the one just swapped, which splits that pane and gives
            // the dropped one its right half. A window opens on the game over
            // chat, so this is chat moved up beside the game.
            const before = first.state().panes;
            const last = before[before.length - 1];
            if (last && last.paneId !== a.paneId) {
                first.beginPaneDrag(last.paneId);
                first.dropPane(last.paneId, a.paneId, 'right');
                await wait(500);
                const moved = first.state();
                log(`[capture] ${moved.title}: moved — reading order was ${order(before)}, now ${order(moved.panes)}, ${moved.seams.length} seam(s), focus on ${moved.panes.find(p => p.focused)?.paneId}`);
                await shoot(`${moved.server.id}-moved`, first);
            }
        }

        // The Worlds tool: open it on a loaded window that has worlds, wait for
        // the list, capture it, switch to another world, capture that.
        const hopper = opened.find((sw, i) => results[i] === 'loaded' && sw.state().worlds !== null);
        if (hopper) {
            const id = hopper.state().server.id;
            showTool(hopper, 'worlds');
            const until = Date.now() + 20_000;
            while (Date.now() < until && hopper.state().worlds?.status === 'loading') await wait(250);
            await wait(4_000);
            const view = hopper.state().worlds;
            log(`[capture] ${id} worlds: ${view?.status} ${view?.worlds.map(w => `W${w.id}=${w.players ?? '?'}p/${w.latencyMs ?? '?'}ms`).join(' ')}${view?.error ? ` error: ${view.error}` : ''}`);
            await shoot(`${id}-worlds`, hopper);

            // Chat beside the still-open Worlds column: two tools and the game
            // laid out at once, which is the arrangement the whole tree exists
            // to allow and which the fixed column could not express at all.
            // Every window opens with chat already there, so this only focuses
            // it — `addPane` never opens a second copy — and Worlds stays
            // exactly as the shot above left it.
            showTool(hopper, 'chat');
            await wait(500);
            // Maximised, which is now simply a bigger rect for the tree to
            // divide rather than the state that forced the old ladder into
            // 'push' on both axes. It is still the shot worth having: every
            // pane's share is a fraction, so maximising is what proves they
            // scale together instead of one of them absorbing the difference.
            // Waited out rather than assumed:
            // macOS's zoom is an animated, OS-driven transition, and
            // proceeding while it is still in flight left a genuinely racy
            // run — one in several — with a stray maximize/resize event
            // landing after `second` opened a few steps below, and this
            // shot's PNG showed it: a brand new window neither this function
            // nor `reduce` ever touched came up with its own dock open.
            // isMaximized() polled to true is what "settled" actually means
            // here; a fixed wait is a guess at how long that takes.
            //
            // The one step that puts a game window on screen: macOS shows a
            // hidden window to maximise it, over whatever is there, though
            // without the keyboard, since nothing here focuses it. It stays
            // shown once restored, because hiding it again would stop it
            // painting even with the switch; shown, the switch keeps it
            // painting under whatever the owner puts over it.
            hopper.window.maximize();
            const maximised = Date.now() + 5_000;
            while (Date.now() < maximised && !hopper.window.isMaximized()) await wait(100);
            await wait(500);
            const maximisedState = hopper.state();
            log(`[capture] ${maximisedState.title}: maximised with ${maximisedState.panes.length} panes — ${maximisedState.panes.map(p => `${p.content.kind} ${p.rect.width}x${p.rect.height}`).join(', ')}`);
            await shoot(`${id}-maximised`, hopper);
            // Undone immediately, and waited out the same way: the shots
            // below must start from a genuinely restored window, not one
            // mid-animation back down, or the same race runs again on
            // whatever opens next.
            hopper.window.unmaximize();
            const restored = Date.now() + 5_000;
            while (Date.now() < restored && hopper.window.isMaximized()) await wait(100);
            showTool(hopper, 'chat');
            await wait(500);

            const target = view?.worlds.find(w => w.id !== view.current);
            if (target) {
                const result = await Promise.race([hopper.switchWorld(target.id), wait(loadTimeoutMs).then((): 'timeout' => 'timeout')]);
                log(`[capture] ${id} switched to world ${target.id}: ${result}`);
                await wait(Math.min(settleMs, 8_000));
                await shoot(`${id}-w${target.id}`, hopper);
                log(`[capture] the game pane's header now reads "${hopper.state().gameLabel}", title "${hopper.window.getTitle()}"`);
                log(`[capture] state file: ${existsSync(appState.file) ? readFileSync(appState.file, 'utf8').replace(/\s+/g, ' ') : '(none)'}`);
            }

            // A split down rather than across: the one arrangement a reader
            // cannot infer from the shots above, and the axis the fixed column
            // layout had no way to express at all.
            hopper.splitPane(focused(hopper), 'y');
            await wait(500);
            const stacked = hopper.state();
            log(`[capture] ${stacked.title}: split down — ${stacked.seams.map(seam => `${seam.axis} seam at ${seam.size}px of ${seam.gross}`).join(', ')}`);
            await shoot(`${stacked.server.id}-split-down`, hopper);
        } else {
            log('[capture] split-down skipped: no window had worlds open');
        }

        // The Hiscores tool: unlike chat below, a lookup needs no nick, only a
        // public GET, so this is the first capture of a working panel on this
        // branch. One lookup per server and never more — Lost City rate-limits
        // after a handful of requests inside a minute, and a second round trip
        // here would spend budget this run has no use for. `granny_grunt` and
        // `knight` are known to resolve on Lost City and Labs; Zanaris gets a
        // plausible guess, and if it comes back notFound that panel is
        // captured and logged exactly as honestly as a hit would be, rather
        // than swapped for a friendlier name.
        const HISCORES_LOOKUP: Record<string, string> = { lostcity: 'granny_grunt', zanaris: 'zezima', lostcitylabs: 'knight' };
        for (const sw of opened) {
            const server = sw.state().server;
            if (!server.hiscores) continue;
            const name = HISCORES_LOOKUP[server.id];
            const service = name && hiscoresServiceFor(server);
            if (!name || !service) continue;
            showTool(sw, 'hiscores');
            // Driven directly on the service, as switchWorld is above, rather
            // than over IPC — there is no renderer here to send the request.
            // The promise settles only once the lookup has left 'loading', so
            // there is nothing here to poll for.
            const view = await service.lookup(name);
            await wait(500);
            log(`[capture] ${server.id} hiscores: ${view.status} "${name}" ${view.skills.length} row(s)${view.error ? ` error: ${view.error}` : ''}`);
            await shoot(`${server.id}-hiscores`, sw);
        }

        // The Timers tool as a player finds it after a minute of play: AFK
        // running, Thieving idle, and one clock of the capture's own past its
        // threshold so the red can be seen. That clock is saved through the
        // same `saveTimer` the IPC handler uses — into this capture profile's
        // state.json, never the owner's — at volume 0 so the run makes no
        // sound, and deleted again after the shot.
        {
            const sw = first;
            showTool(sw, 'timers');
            const refused = applyTimers(
                saveTimer(appState.timers(), sw.state().server.timers, { id: null, name: 'Capture', kind: 'countdown', durationMs: 5_000, thresholdMs: 4_000, volume: 0, afk: false }, () => 'custom-capture')
            );
            if (refused) log(`[capture] timers: could not add the capture clock: ${refused}`);
            sw.startTimer('afk');
            sw.startTimer('custom-capture');
            await wait(1_500);
            const clocks = sw.state().timers.clocks.map(c => `${c.def.id}=${c.phase}${c.alerted ? '!' : ''}`).join(' ');
            log(`[capture] ${sw.state().server.id} timers: ${clocks}`);
            await shoot(`${sw.state().server.id}-timers`, sw);
            applyTimers(deleteTimer(appState.timers(), 'custom-capture'));
        }

        // Chat: this profile has no nick — see the chat block in
        // app.whenReady, below — so chat does not connect, and every shot
        // from here to the room panels near the end lands on the Settings tab
        // rather than a conversation. That is chat as a player first finds
        // it, not a bug to paper over: logged plainly so nobody later mistakes
        // offline chat for broken chat. The room panels give chat a nick, and
        // connect it to capture's scripted server, after every shot that
        // shows chat without one.
        log('[capture] chat: no nick in this profile, so chat captures its Settings tab until the room panels near the end give it one');

        // A seam dragged without a pointer: the same clamp `paneSetSeam`
        // applies, driven directly the way this whole function drives
        // ServerWindow rather than over IPC — there is no renderer here to send
        // the request. Proves the drag path end to end: the conversion from
        // pixels, the clamp against both neighbours' minimums, and the window
        // laying out around the answer.
        const seam = first.state().seams[0];
        if (seam) {
            const asked = Math.round(seam.gross * 0.25);
            const applied = first.setSeam(seam.splitId, seam.index, asked);
            await wait(500);
            log(`[capture] ${first.state().title}: seam asked for ${asked}px of ${seam.gross}, got ${applied}${applied === asked ? '' : ' (clamped)'}`);
            await shoot(`${first.state().server.id}-seam-dragged`, first);

            // And closed again: the focused pane is Timers, appended into the
            // same row the game sits in (by the Hiscores loop above, or by
            // `showTool` a few lines up if that loop skipped this server), so
            // the window gives that room back to the screen instead of
            // handing it to a sibling (`closeGivingBack`) — the half of the
            // tree's behaviour no shot above evidences.
            const widthBefore = first.window.getBounds().width;
            await first.closePane(focused(first));
            await wait(500);
            const closed = first.state();
            const widthAfter = first.window.getBounds().width;
            log(`[capture] ${closed.title}: after close — ${closed.panes.length} pane(s), ${closed.seams.length} seam(s), window ${widthBefore}px -> ${widthAfter}px`);
            await shoot(`${closed.server.id}-pane-closed`, first);
        } else {
            log('[capture] seam drag skipped: the window had no split to drag');
        }

        // The Home server tool: the world is up by the time the game loaded,
        // so this is the panel as a player finds it — status, port and the World section.
        const single = opened.find((sw, i) => results[i] === 'loaded' && sw.state().server.kind === 'singleplayer');
        if (single) {
            showTool(single, 'singleplayer');
            await wait(500);
            await shoot('homeserver-tool', single);
            log(`[capture] your home server: ${single.state().homeServer?.status} on port ${single.state().homeServer?.port}`);

            // And narrow: the seam before the tool dragged as far as it goes,
            // which leaves the tool at `PANE_MIN_WIDTH`. The tool opens on
            // World, so this shows World's narrow shape: the Cheats note under
            // its button, as at any width, and the XP rates wrapping under their label.
            const tool = single.state().panes.find(p => p.content.kind === 'tool' && p.content.tool === 'singleplayer');
            const seam = tool && single.state().seams.find(s => s.axis === 'x' && Math.abs(s.rect.x + s.rect.width - tool.rect.x) <= 1);
            if (tool && seam) {
                single.setSeam(seam.splitId, seam.index, seam.max);
                await wait(500);
                log(`[capture] your home server: narrowed from ${tool.rect.width}px to ${single.state().panes.find(p => p.paneId === tool.paneId)?.rect.width}px`);
                await shoot('homeserver-tool-narrow', single);
            } else {
                log('[capture] your home server: not narrowed, since no seam sits before the tool');
            }
        }

        // The reference pane. Last, because it is the one thing here that
        // changes the window's width as well as its chrome, and every shot
        // above is of a window whose game rect the pane has not touched.
        //
        // Three shots, because three separate claims are being made: the
        // Guides list is a menu of this server's own links; a page renders
        // beside the game rather than in front of it; and switching tabs does
        // not reload — the last shot is the first page again, and its view was
        // never destroyed, so what it photographs is the page as it was left.
        // The reload claim is the pane's whole reason to exist and nothing
        // else here can evidence it.
        // Deliberately not `first` or `hopper` when another window will do.
        // Those two have been split several times by the passes above, and a
        // tree that deep in a 760px window puts every pane on its 120px floor —
        // which is honest about what the layout does, and useless as a
        // photograph of a page. A window that has not been split yet shows the
        // launcher and two pages at a size someone can actually read.
        const readers = opened.filter((sw, i) => results[i] === 'loaded' && sw.state().server.bookmarks.length > 0);
        const reader = readers.find(sw => sw !== first && sw !== hopper) ?? readers[0];
        if (reader) {
            const id = reader.state().server.id;

            // The launcher, which is what an empty pane shows and what replaced
            // the Guides panel: split a pane and photograph what the new half
            // offers before anything is chosen.
            reader.splitPane(focused(reader), 'x');
            await wait(500);
            // The list the launcher actually draws rather than the catalog it is
            // built from: what a pane may become is main's answer, and the game
            // row is the half of it the catalog cannot show — it reads "Move
            // game here" while the game is in some other pane of this window.
            const offered = reader.state().panes.find(pane => pane.content.kind === 'empty')?.contents;
            log(`[capture] ${id} launcher offers: ${offered?.map(item => item.label).join(' · ') ?? 'nothing — no empty pane'}`);
            await shoot(`${id}-launcher`, reader);

            // Two pages in two panes, side by side — which is the arrangement
            // the single reference pane could not hold at all. Driven on the
            // window rather than over IPC, as everything else here is: there is
            // no renderer to send the request from.
            const links = reader.state().server.bookmarks.slice(0, 2);
            const firstLink = links[0];
            if (firstLink) {
                reader.setPaneContent(focused(reader), { kind: 'page', bookmark: firstLink.url });
                await wait(Math.min(settleMs, 8_000));
            }
            const secondLink = links[1];
            if (secondLink) {
                reader.splitPane(focused(reader), 'y');
                reader.setPaneContent(focused(reader), { kind: 'page', bookmark: secondLink.url });
                await wait(Math.min(settleMs, 8_000));
            }
            const pages = reader.state().panes.filter(p => p.content.kind === 'page');
            log(`[capture] ${id} pages: ${pages.map(p => `"${p.page?.title ?? 'nothing'}" (${p.page?.url ?? '—'}) at ${p.rect.width}x${p.rect.height}${p.page?.loading ? ', loading' : ''}`).join(' · ')}`);
            await shoot(`${id}-pages`, reader);
            // A page's own view, which neither half of shoot() reaches: the
            // shell leaves a page pane's rect empty and captureGame is the game.
            // Without this the run could only claim a page loaded, never show one.
            await save(`${id}-page`, shotOfThePage(reader));

            // Focus back to the first page and shoot again. Its view was never
            // destroyed — nothing here creates or destroys one except a change
            // in which panes hold pages — so what this photographs is the page
            // exactly as it was left. That no-reload claim is the pane system's
            // whole reason to exist and nothing else in this run evidences it.
            const firstPage = pages[0];
            if (firstPage) {
                reader.focusPane(firstPage.paneId);
                // Generous, and not only for the page: capturePage hands back
                // the last composited frame, and a view that has just been
                // shown has not composited one yet.
                await wait(Math.min(settleMs, 8_000));
                const shown = reader.state().panes.find(p => p.paneId === firstPage.paneId)?.page;
                log(`[capture] ${id} focused back on ${firstPage.paneId}: "${shown?.title ?? 'nothing'}" (${shown?.url ?? '—'}), ${shown?.loading ? 'still loading' : 'loaded'}`);
                await shoot(`${id}-pages-back`, reader);
                await save(`${id}-page-back`, shotOfThePage(reader));

                // A page opening a window with nobody pressing anything, as
                // one could on a timer: refused, never the player's browser
                // (`guard.mayOpenBrowser`). The refusal is the pane's own log
                // line, "refused a new window for", just after this one.
                const view = webContents.getAllWebContents().find(wc => shown?.url && wc.getURL() === shown.url);
                if (view) {
                    log(`[capture] ${id}: the page asks for a window with no press — expect it refused`);
                    await view.executeJavaScript(`window.open('https://example.com/zanaris-capture-unpressed'); true`);
                    await wait(500);
                }
            }
        } else {
            log('[capture] pages skipped: no loaded window offers any links');
        }

        // Reset Game Size on a window made wider and taller by hand: the game
        // spans the width alone, so only the window can give that back. The
        // height the hand resize added went to chat, the game holding its own,
        // and the reset leaves it there: the panes beside the game keep their
        // size across it. On a window of its own, destroyed after, and before
        // the second window, whose views are counted as whatever appeared
        // after it opened.
        {
            const resetter = openServer(first.state().server);
            log(`[capture] ${resetter.state().title}: ${await loaded(resetter)}`);
            await wait(Math.min(settleMs, 8_000));
            const gameRect = (): string => {
                const rect = resetter.state().panes.find(p => p.content.kind === 'game')?.rect;
                return rect ? `${rect.width}x${rect.height}` : 'none';
            };
            const chatHeight = (): number | undefined => resetter.state().panes.find(isChatPane)?.rect.height;
            const opened = { game: gameRect(), chat: chatHeight(), window: resetter.window.getContentBounds() };
            const frame = resetter.window.getBounds();
            resetter.window.setBounds({ ...frame, width: frame.width + 300, height: frame.height + 120 });
            await wait(800);
            const widened = { game: gameRect(), chat: chatHeight(), window: resetter.window.getContentBounds() };
            resetter.resetGameSize();
            await wait(800);
            const back = resetter.window.getContentBounds();
            const preferred = `${GAME_PREFERRED_WIDTH}x${resetter.state().server.id === 'lostcity' ? LOSTCITY_GAME_PREFERRED_HEIGHT : GAME_PREFERRED_HEIGHT}`;
            log(`[capture] ${resetter.state().title}: reset game size — game ${opened.game} → ${widened.game} by hand → ${gameRect()}, window ${opened.window.width}x${opened.window.height} → ${widened.window.width}x${widened.window.height} → ${back.width}x${back.height}, chat ${opened.chat} → ${widened.chat} → ${chatHeight()}`);
            if (opened.game !== preferred) {
                log(`[capture] reset game size: not checked, the window opened its game at ${opened.game} rather than ${preferred} — a display too short for it`);
            } else {
                if (gameRect() !== preferred) fault(`reset game size: the game came back at ${gameRect()}, not ${preferred}`);
                if (back.width !== opened.window.width) fault(`reset game size: the window came back ${back.width} wide, not the ${opened.window.width} it opened at`);
                if (back.height !== widened.window.height) fault(`reset game size: the window went from ${widened.window.height} to ${back.height} tall, though the game's height had not changed`);
                if (chatHeight() !== widened.chat) fault(`reset game size: chat went from ${widened.chat} to ${chatHeight()} tall, though the panes beside the game keep their size`);
            }
            resetter.window.destroy();
            await wait(1_000);
        }

        // A split filled in one step, as an item in Split Right or Split Down's
        // list does it, through the same `splitPaneWith` the menus call. On a
        // window of its own, destroyed after, so no later step inherits its
        // panes, and before the second window, whose views are counted as
        // whatever appeared after it opened. The game's own pane split right
        // with Worlds, which the window grows for, the game keeping its
        // pixels; chat split right with Timers; chat split down with the
        // game, which moves rather than copies, leaving the launcher where it
        // was; then a page pane given another link, whose view must follow.
        {
            const beforeSplitter = new Set(webContents.getAllWebContents().map(wc => wc.id));
            const splitter = openServer(first.state().server);
            const kinds = (): string => splitter.state().panes.map(p => (p.content.kind === 'tool' ? p.content.tool : p.content.kind)).join(' over ');
            const gameRect = (): { width: number; height: number } | undefined => splitter.state().panes.find(p => p.content.kind === 'game')?.rect;
            log(`[capture] ${splitter.state().title}: ${await loaded(splitter)}`);
            await wait(Math.min(settleMs, 8_000));
            const game = splitter.state().panes.find(p => p.content.kind === 'game')?.paneId;
            const chat = splitter.state().panes.find(isChatPane)?.paneId;
            if (!game || !chat) {
                fault('split with: the window opened without the game and chat to split');
            } else {
                const before = gameRect()!;
                const windowBefore = splitter.window.getContentBounds().width;
                splitter.splitPaneWith(game, 'x', { kind: 'tool', tool: 'worlds' });
                await wait(800);
                const after = gameRect()!;
                const windowAfter = splitter.window.getContentBounds().width;
                log(`[capture] ${splitter.state().title}: game split right with Worlds — "${kinds()}", game ${before.width}x${before.height} → ${after.width}x${after.height}, window ${windowBefore} → ${windowAfter} wide`);
                if (kinds() !== 'game over worlds over chat') fault(`split with: Worlds beside the game came out as "${kinds()}"`);
                if (windowAfter > windowBefore && (after.width !== before.width || after.height !== before.height)) {
                    fault(`split with: the window grew for Worlds but the game went from ${before.width}x${before.height} to ${after.width}x${after.height}`);
                }

                splitter.splitPaneWith(chat, 'x', { kind: 'tool', tool: 'timers' });
                await wait(500);
                const focusKind = splitter.state().panes.find(p => p.focused)?.content;
                log(`[capture] ${splitter.state().title}: chat split right with Timers — "${kinds()}", focus on ${focusKind?.kind === 'tool' ? focusKind.tool : focusKind?.kind}`);
                if (kinds() !== 'game over worlds over chat over timers') fault(`split with: Timers beside chat came out as "${kinds()}"`);
                await shoot(`${first.state().server.id}-split-with`, splitter);
                splitter.splitPaneWith(chat, 'y', { kind: 'game' });
                await wait(500);
                log(`[capture] ${splitter.state().title}: chat split down with the game — "${kinds()}"`);
                if (kinds() !== 'empty over worlds over chat over game over timers') fault(`split with: the game moved below chat came out as "${kinds()}"`);

                const links = splitter.state().server.bookmarks;
                const worlds = splitter.state().panes.find(p => p.content.kind === 'tool' && p.content.tool === 'worlds')?.paneId;
                if (links.length >= 2 && worlds) {
                    // This window's own views only: the pages step above left
                    // the same links open in another window.
                    const hostname = (url: string): string => new URL(url).hostname;
                    const pageHosts = (): string[] =>
                        webContents
                            .getAllWebContents()
                            .filter(wc => !beforeSplitter.has(wc.id) && !wc.isDestroyed() && wc.getURL().startsWith('http') && hostname(wc.getURL()) !== hostname(splitter.state().server.url))
                            .map(wc => hostname(wc.getURL()));
                    void splitter.setPaneContent(worlds, { kind: 'page', bookmark: links[0]!.url });
                    await wait(3_000);
                    void splitter.setPaneContent(worlds, { kind: 'page', bookmark: links[1]!.url });
                    await wait(3_000);
                    const showing = pageHosts().includes(hostname(links[1]!.url));
                    const stale = hostname(links[0]!.url) !== hostname(links[1]!.url) && pageHosts().includes(hostname(links[0]!.url));
                    log(`[capture] ${splitter.state().title}: ${links[0]!.name} replaced with ${links[1]!.name} — header "${splitter.state().panes.find(p => p.paneId === worlds)?.name}", ${showing ? 'its page is showing' : 'its page is not showing'}${stale ? `, and ${links[0]!.name} is still open` : ''}`);
                    if (!showing || stale) fault(`replace with: a page pane given ${links[1]!.name} still shows ${links[0]!.name}`);
                } else {
                    log('[capture] replace with: skipped, the server has fewer than two links');
                }
            }
            splitter.window.destroy();
            await wait(1_000);
        }

        // Every view that exists now is some other window's, so what is new
        // once the second window has loaded is its own: its shell and its game.
        const beforeSecond = new Set(webContents.getAllWebContents().map(wc => wc.id));
        const second = openServer(first.state().server);
        log(`[capture] ${second.state().title}: ${await loaded(second)}`);
        await wait(Math.min(settleMs, 8_000));
        const secondViews = webContents.getAllWebContents().filter(wc => !beforeSecond.has(wc.id));
        await shoot(`${first.state().server.id}-2`, second);

        // A setup saved and opened, driven on the window rather than through
        // the Setups menu — the save and open dialogs are native sheets nothing
        // here can click. The fresh window's game-and-chat tab is written to a
        // file, a new empty tab is opened, and the file opened into it: the
        // game should move into the new tab's game pane without a reload, and
        // the first tab's game pane should be left empty. Written to the temp
        // directory and removed, so a run leaves nothing in the setups folder.
        const activeTab = (sw: ServerWindow): string => sw.state().tabs.find(tab => tab.active)?.id ?? '';
        const panesOf = (sw: ServerWindow): string => sw.state().panes.map(p => (p.content.kind === 'tool' ? p.content.tool : p.content.kind)).join(' over ');
        const setupPath = join(app.getPath('temp'), `zanaris-kit-capture-setup-${Date.now()}.json`);
        try {
            const saved = panesOf(second);
            second.saveSetupTo(activeTab(second), setupPath);
            second.newTab();
            await wait(300);
            const result = await second.openSetupFrom(activeTab(second), setupPath);
            await wait(500);
            const tabs = second.state().tabs.map(tab => tab.label).join(', ');
            log(`[capture] ${second.state().title}: saved setup "${saved}", opened into a new tab: ${result} — now "${panesOf(second)}", tabs ${tabs}`);
            await shoot(`${first.state().server.id}-setup-loaded`, second);

            // The game is in the second tab now, so bringing the first one to
            // the front hides it: the second tab should carry the game's flag,
            // and the tab in front should carry nothing.
            const front = second.state().tabs[0];
            if (front && !front.active) {
                second.selectTab(front.id);
                await wait(500);
                const marks = second.state().tabs.map(tab => `${tab.label}${tab.active ? ' (front)' : ''}: [${tab.marks.join(', ')}]`).join('; ');
                log(`[capture] ${second.state().title}: game behind another tab — ${marks}`);
                await shoot(`${first.state().server.id}-game-behind`, second);
            }
        } finally {
            rmSync(setupPath, { force: true });
        }

        // What new windows open with, and where. Each is opened as File >
        // New Window opens one, read back, and destroyed — `close` would
        // raise a confirm nothing here can answer. The choices are set on the
        // state, since the Setups menu is native, and cleared after.
        {
            const server = first.state().server;
            const made: ServerWindow[] = [];
            const sized = (sw: ServerWindow): string => {
                const { width, height } = sw.window.getContentBounds();
                return `${width}x${height}`;
            };
            const openWith = async (choice: NewWindowSetup | null, shot: string | null): Promise<ServerWindow> => {
                appState.setNewWindowSetup(server.id, choice);
                const sw = openServer(server);
                made.push(sw);
                log(`[capture] ${sw.state().title}: new window with ${choice ? JSON.stringify(choice) : 'nothing chosen'} — "${panesOf(sw)}" at ${sized(sw)}`);
                if (shot) {
                    log(`[capture] ${sw.state().title}: ${await loaded(sw)}`);
                    await wait(Math.min(settleMs, 8_000));
                    await shoot(shot, sw);
                }
                return sw;
            };
            const setupsDir = join(userData, 'setups', slugify(server.id));
            const savedFile = 'capture-game-and-timers.json';
            try {
                const tools = await openWith({ builtIn: 'game-chat-tools' }, `${server.id}-new-tools`);
                if (panesOf(tools) === 'game over chat') fault('new window: Game, Chat and Tools opened as Game and Chat');

                mkdirSync(setupsDir, { recursive: true });
                const width = GAME_PREFERRED_WIDTH + SEAM + 400;
                const gameAndTimers = splitOf('split-1', 'x', [leaf('pane-1', { kind: 'game' }), leaf('pane-2', { kind: 'tool', tool: 'timers' })], [GAME_PREFERRED_WIDTH / (width - SEAM), 400 / (width - SEAM)]);
                writeFileSync(join(setupsDir, savedFile), writeLayout(gameAndTimers, server.id, { width, height: GAME_PREFERRED_HEIGHT }));
                const saved = await openWith({ file: savedFile }, `${server.id}-new-saved`);
                if (panesOf(saved) !== 'game over timers') fault(`new window: the saved setup opened as "${panesOf(saved)}"`);
                if (sized(saved) !== `${width}x${TAB_BAR_HEIGHT + GAME_PREFERRED_HEIGHT}`) log(`[capture] new window: the saved setup is ${sized(saved)}, not ${width}x${TAB_BAR_HEIGHT + GAME_PREFERRED_HEIGHT} — expected only on a display too small for it`);

                const missing = await openWith({ file: 'capture-no-such-setup.json' }, null);
                if (panesOf(missing) !== 'game over chat') fault(`new window: a missing setup opened as "${panesOf(missing)}", not Game and Chat`);

                const area = screen.getPrimaryDisplay().workArea;
                capturePlace = { x: area.x + 48, y: area.y + 36, maximized: false, fullScreen: false };
                const placed = await openWith(null, null);
                const at = placed.window.getBounds();
                log(`[capture] ${placed.state().title}: opened at ${at.x},${at.y} for a place at ${capturePlace.x},${capturePlace.y}`);
                if (at.x !== capturePlace.x || at.y !== capturePlace.y) fault(`place: ${placed.state().title} opened at ${at.x},${at.y}, not at its place ${capturePlace.x},${capturePlace.y}`);

                capturePlace = { x: -100_000, y: -100_000, maximized: false, fullScreen: false };
                const lost = await openWith(null, null);
                const fell = lost.window.getBounds();
                log(`[capture] ${lost.state().title}: a place on no display opened it at ${fell.x},${fell.y}`);
                if (fell.x === capturePlace.x || fell.y === capturePlace.y) fault(`place: ${lost.state().title} opened on no display`);
            } finally {
                capturePlace = null;
                appState.setNewWindowSetup(server.id, null);
                rmSync(join(setupsDir, savedFile), { force: true });
                for (const sw of made) if (!sw.window.isDestroyed()) sw.window.destroy();
                await wait(500);
            }
        }

        // Themes. Each as the app theme on the first window, with a tool
        // opened beside what it already holds. Shell shots only here: the
        // game page wearing a theme is shot once, in the override step below.
        // The ledger flags a shot byte-identical to an earlier one, so a
        // theme that failed to apply fails the run.
        showTool(first, 'timers');
        // A native menu cannot be shot, so the Theme menu's swatches are
        // written as pictures of their own, through the same `nativeImage`
        // call the menu makes.
        for (const theme of THEMES) await save(`swatch-${theme.id}`, async () => nativeImage.createFromBuffer(swatchPng(theme.colors, 2), { scaleFactor: 2 }));
        // What the pass starts from: a server with a theme of its own here
        // would wear it through every shot below, and they would all match.
        log(`[capture] themes before the pass: app ${appState.appearance().theme}, servers ${JSON.stringify(appState.appearance().servers)}${editing ? `, a draft of ${editing.name}` : ''}`);
        for (const theme of THEMES) {
            appState.setTheme(theme.id);
            appearanceChanged();
            await wait(500);
            const worn = first.state().theme.colors;
            log(`[capture] theme ${theme.id}: stone ${worn.stone}, stone-lit ${worn['stone-lit']}, well ${worn.well}`);
            await shootShell(`theme-${theme.id}`, first);
        }
        // Settings on Appearance, in the last theme. The section is the page's
        // own state, so its tab is clicked as a person would click it — and
        // then read back, since a missed click would still leave a shot that
        // differs from every other, Servers in this theme, for the ledger to pass.
        {
            const settingsWindow = settings.open(first.window.getBounds());
            await settingsWindow.loaded;
            const contents = settingsWindow.window.webContents;
            const open = (): Promise<string | null> => contents.executeJavaScript(`document.querySelector('button[aria-current="true"]')?.textContent ?? null`);
            for (let tries = 0; tries < 20 && (await open()) !== 'Appearance'; tries++) {
                await contents.executeJavaScript(`[...document.querySelectorAll('button')].find(b => b.textContent === 'Appearance')?.click()`);
                await wait(250);
            }
            if ((await open()) !== 'Appearance') fault('settings-appearance: the Appearance tab could not be opened, so the shot would show another section');
            await wait(250);
            await shootShell('settings-appearance', settingsWindow);
            log(`[capture] settings appearance: app ${settingsState().appearance.theme}, ${settingsState().appearance.themes.length} themes`);
            settingsWindow.window.close();
        }
        // An override: the first window's server in the Wilderness while the
        // app wears Morytania. `second` is that server's other window and
        // wears the override; a window of any other server wears the app's.
        {
            const own = first.state().server.id;
            appState.setTheme('morytania');
            appState.setServerTheme(own, 'wilderness');
            appearanceChanged();
            await wait(500);
            await shootShell(`theme-override-${own}`, second);
            // The game page in the Wilderness: its ground and controls strip,
            // on the first window, whose tab in front holds the game.
            await save(`theme-override-${own}-game`, () => first.captureGame());
            const other = opened.find(sw => sw.state().server.id !== own);
            if (other) {
                await shootShell(`theme-override-${other.state().server.id}`, other);
                // Its game page in the app's Morytania, at the game's own width.
                await save(`theme-override-${other.state().server.id}-game`, () => other.captureGame());
            }
            log(`[capture] override: ${own} wears stone ${second.state().theme.colors.stone}, ${other ? `${other.state().server.id} wears stone ${other.state().theme.colors.stone}` : 'no other server open'}`);
            appState.setServerTheme(own, null);
            appState.setTheme(DEFAULT_THEME);
            appearanceChanged();
        }

        // The Theme menu's choices, through the function the menu calls,
        // since a native menu cannot be clicked from here, each read back
        // from the state: a pick sets the app theme while the server follows
        // it; Just for gives the server the app's theme as its own; a pick
        // then is the server's alone; unticked, it follows the app again.
        // Then Customise from a window whose server keeps its own theme: the
        // editor opens on a copy of that theme, and says where Save goes.
        {
            const own = first.state().server.id;
            const read = (): string => `app ${appState.appearance().theme}, ${own} ${appState.appearance().servers[own] ?? 'follows'}`;
            const expect = (step: string, wanted: string): void => {
                if (read() !== wanted) fault(`theme-menu: after ${step}, ${read()} — expected ${wanted}`);
            };
            themeMenuChose(first, { kind: 'wear', theme: 'zanaris' });
            expect('a pick', `app zanaris, ${own} follows`);
            themeMenuChose(first, { kind: 'own', on: true });
            expect('Just for', `app zanaris, ${own} zanaris`);
            themeMenuChose(first, { kind: 'wear', theme: 'lumbridge' });
            expect('a pick with Just for ticked', `app zanaris, ${own} lumbridge`);
            if (first.state().theme.colors.stone !== themeById('lumbridge').colors.stone) fault(`theme-menu: ${own}'s window does not wear its own Lumbridge`);
            themeMenuChose(first, { kind: 'own', on: false });
            expect('Just for unticked', `app zanaris, ${own} follows`);
            log(`[capture] theme menu: ${read()}`);

            appState.setServerTheme(own, 'wilderness');
            appearanceChanged();
            themeMenuChose(first, { kind: 'customise' });
            const settingsWindow = settings.current();
            if (!settingsWindow) fault('settings-editor-from-window: Customise opened no Settings');
            else {
                await settingsWindow.loaded;
                const contents = settingsWindow.window.webContents;
                const heading = (): Promise<string[]> => contents.executeJavaScript(`[...document.querySelectorAll('h2')].map(h => h.textContent)`);
                const saying = (): Promise<string | null> => contents.executeJavaScript(`[...document.querySelectorAll('p')].map(p => p.textContent).find(t => t.startsWith('Save makes this')) ?? null`);
                for (let tries = 0; tries < 20 && !((await heading()).includes('New theme') && (await saying()) !== null); tries++) await wait(250);
                if (!(await heading()).includes('New theme')) fault('settings-editor-from-window: Customise from a window did not open the editor');
                const line = await saying();
                if (line === null) fault('settings-editor-from-window: the editor does not say Save goes to the server');
                const name = await contents.executeJavaScript(`document.querySelector('input')?.value ?? null`);
                if (name !== `${themeById('wilderness').name} (copy)`) fault(`settings-editor-from-window: the editor opened on ${String(name)}, not a copy of the Wilderness`);
                await wait(500);
                await shootShell('settings-editor-from-window', settingsWindow);
                log(`[capture] customise from ${own}: editor on ${String(name)}, "${line ?? 'no line'}"`);

                // With the draft open, the window's menu greys its picks and
                // offers the editor back; and Customise again, with the server
                // now in another theme, keeps the draft that is open rather
                // than opening one on the new theme.
                const during = themeMenuFor(first);
                const picksOpen = during.filter(e => e.kind === 'item' && e.action.kind === 'wear' && e.enabled).length;
                const back = during.find(e => e.kind === 'item' && e.action.kind === 'customise');
                const backLabel = back?.kind === 'item' ? back.label : 'no editor item';
                if (picksOpen > 0 || !backLabel.startsWith('Back to Editing')) fault(`theme-menu-draft: with the editor open, ${picksOpen} pick(s) still open and "${backLabel}"`);
                appState.setServerTheme(own, 'lumbridge');
                appearanceChanged();
                themeMenuChose(first, { kind: 'customise' });
                await wait(800);
                const kept = await contents.executeJavaScript(`document.querySelector('input')?.value ?? null`);
                if (kept !== name) fault(`theme-menu-draft: Customise again replaced the open draft ${String(name)} with ${String(kept)}`);
                log(`[capture] theme menu with a draft: ${picksOpen} picks open, "${backLabel}"; Customise again kept ${String(kept)}`);
                settingsWindow.window.close();
                await wait(800);
            }
            appState.setServerTheme(own, null);
            appState.setTheme(DEFAULT_THEME);
            appearanceChanged();
        }

        // The Servers menu, through the function its items call, since a
        // native menu cannot be clicked from here: Manage Servers opens
        // Settings on Servers, and a pick opens a new window of that server,
        // closed again once it is there. Not shot: Settings on Servers is the
        // shot the run starts with.
        {
            const listed = serversMenuFor()
                .flatMap(e => (e.kind === 'item' ? [e.label] : []))
                .join(' · ');
            log(`[capture] servers menu: ${listed}`);
            serversMenuChose(first, { kind: 'manage' });
            const settingsWindow = settings.current();
            if (!settingsWindow) fault('servers-menu: Manage Servers opened no Settings');
            else {
                await settingsWindow.loaded;
                const contents = settingsWindow.window.webContents;
                const section = (): Promise<string | null> => contents.executeJavaScript(`document.querySelector('button[aria-current="true"]')?.textContent ?? null`);
                for (let tries = 0; tries < 20 && (await section()) !== 'Servers'; tries++) await wait(250);
                const open = await section();
                if (open !== 'Servers') fault(`servers-menu: Manage Servers opened Settings on ${String(open)}, not Servers`);
                log(`[capture] servers menu: Manage Servers opened Settings on ${String(open)}`);
                settingsWindow.window.close();
                await wait(500);
            }
            const before = new Set(serverWindows.keys());
            const server = first.state().server;
            serversMenuChose(first, { kind: 'open', server: server.id });
            const made = [...serverWindows.entries()].filter(([id]) => !before.has(id)).map(([, sw]) => sw);
            if (made.length !== 1 || made[0]!.state().server.id !== server.id) fault(`servers-menu: a pick of ${server.name} opened ${made.length} window(s): ${made.map(sw => sw.state().title).join(', ') || 'none'}`);
            log(`[capture] servers menu: a pick of ${server.name} opened ${made.map(sw => sw.state().title).join(', ') || 'nothing'}`);
            for (const sw of made) if (!sw.window.isDestroyed()) sw.window.destroy();
            await wait(500);
        }

        // A crash, on the second window, which is closed next anyway. The
        // game's tab brought to the front first — the step before left
        // another tab there, and a notice is drawn only in the tab in front.
        // The game's renderer killed as a crash would: its pane should say so
        // in place of the view, with Reload game first, and Reload game should
        // start a fresh load that lands with the notice gone. Then the
        // shell's, which should come back by itself and paint. That one is
        // not shot: redrawn, it is the same picture as before it went.
        {
            const title = second.state().title;
            const gameTab = second.state().tabs.find(tab => tab.marks.includes('game'));
            if (gameTab) second.selectTab(gameTab.id);
            await wait(500);
            const gamePane = (): ShellState['panes'][number] | undefined => second.state().panes.find(p => p.content.kind === 'game');
            if (!gamePane()) fault(`crash: ${title} has no game pane in front to crash`);
            second.crashForCapture('game');
            await wait(1_500);
            const notice = gamePane()?.notice ?? null;
            log(`[capture] ${title}: game crashed — notice ${notice ? `"${notice.title}" [${notice.actions.map(a => a.label).join(', ')}]` : 'none'}`);
            if (!notice) fault(`crash: ${title}'s game pane showed no notice after its renderer went`);
            else if (notice.actions[0]?.id !== 'reload') fault(`crash: the game's notice does not offer a reload first (${notice.actions.map(a => a.id).join(', ')})`);
            await shootShell('crash-notice', second);
            const before = second.whenGameLoaded();
            const pane = gamePane();
            if (pane) second.paneNotice(pane.paneId, 'reload');
            const fresh = second.whenGameLoaded() !== before;
            const reloaded = await loaded(second);
            await wait(1_000);
            const after = gamePane()?.notice ?? null;
            log(`[capture] ${title}: Reload game — ${fresh ? 'a fresh load' : 'no new load'}, ${reloaded}, notice ${after ? 'still up' : 'gone'}`);
            if (!fresh || reloaded !== 'loaded' || after) fault(`crash: Reload game did not bring the game back (${fresh ? 'a fresh load' : 'no new load'}, ${reloaded}, notice ${after ? 'still up' : 'gone'})`);

            second.crashForCapture('shell');
            await wait(3_000);
            const painted = await second.settle();
            log(`[capture] ${title}: shell crashed — ${painted ? 'reloaded and painting' : 'not painting'}`);
            if (!painted) fault(`crash: ${title}'s shell did not come back after its renderer went`);
        }

        // The second window closed: its views must go with it. Electron leaves
        // a closed window's views running, and a game left running is a
        // character still logged in with nothing on screen. `destroy` rather
        // than `close`, which would raise a confirm nothing here can answer;
        // both end in the same `closed`, which is where the views are closed.
        {
            const title = second.state().title;
            second.window.destroy();
            await wait(1_000);
            const left = secondViews.filter(wc => !wc.isDestroyed());
            log(`[capture] ${title} closed: ${secondViews.length} view(s) of its own, ${left.length} still running`);
            if (secondViews.length === 0) fault(`window close: no views of ${title}'s own were found, so their closing was not checked`);
            if (left.length > 0) fault(`window close: ${title} left ${left.length} view(s) running after its window closed: ${left.map(wc => wc.getURL()).join(', ')}`);
        }

        // A custom theme with one of the kit's own pictures, the way a player
        // makes one: the Title screen stored through the store, a theme saved
        // around it, worn as the app theme. Then Settings on Appearance with
        // the theme's card, and the editor open on it with the gallery marking
        // the Title screen, each opened by clicking as a person would and read
        // back before the shot. Then a colour typed into the editor, worn by
        // every window, and cancelled; the editor opened again; and Cobbles
        // clicked in the gallery and the theme saved from the page — main's
        // handler, the store and Save, as a player's click takes them — and
        // the window shot wearing it, tiled.
        {
            const title = readPreset(PRESET_DIR, 'title');
            const stored = title ? pictures.add(title) : { error: `the Title screen is not in ${PRESET_DIR}` };
            if ('error' in stored) {
                fault(`custom theme: the picture was refused: ${stored.error}`);
            } else {
                const id = 'custom-ca97e001';
                const saved = appState.saveCustomTheme({
                    id,
                    name: 'Title screen',
                    colors: themeById(DEFAULT_THEME).colors,
                    background: { picture: stored.picture, fit: 'cover', show: 0.4 }
                });
                if (!saved) fault('custom theme: it would not save');
                appState.setTheme(id);
                appearanceChanged();
                await wait(800);
                log(`[capture] custom theme: ${first.state().theme.background?.picture ?? 'no picture'} at ${first.state().theme.background?.show ?? 0}`);
                await shootShell('theme-custom', first);

                const settingsWindow = settings.open(first.window.getBounds());
                await settingsWindow.loaded;
                const contents = settingsWindow.window.webContents;
                const click = (label: string): Promise<boolean> =>
                    contents.executeJavaScript(
                        `(() => { const b = [...document.querySelectorAll('button')].find(b => b.textContent === ${JSON.stringify(label)}); if (!b) return false; b.click(); return true; })()`
                    );
                const heading = (): Promise<string[]> => contents.executeJavaScript(`[...document.querySelectorAll('h2')].map(h => h.textContent)`);
                for (let tries = 0; tries < 20 && !(await heading()).includes('Theme'); tries++) {
                    await click('Appearance');
                    await wait(250);
                }
                await wait(500);
                await shootShell('settings-appearance-custom', settingsWindow);
                for (let tries = 0; tries < 20 && !(await heading()).includes('Edit theme'); tries++) {
                    await click('Edit');
                    await wait(250);
                }
                if (!(await heading()).includes('Edit theme')) fault('settings-editor: the editor could not be opened, so the shot would show the list');
                await wait(500);
                await shootShell('settings-editor', settingsWindow);

                // The live draft: Settings.tsx reports every change through
                // appearance.editing, main reads it into `editing`, and
                // `lookFor` resolves every window's theme from it while the
                // editor is open — the path from a typed hex to a repainted
                // window, worn by nothing but the shots above until now.
                // Typed as a person would: a native input event, since React
                // only hears one.
                const stoneBefore = first.state().theme.colors.stone;
                const draftStone = '#7a2a2a';
                const typed = await contents.executeJavaScript(
                    `(() => { const el = document.querySelector('input[data-token="stone"]'); if (!el) return false;
                      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, ${JSON.stringify(draftStone)});
                      el.dispatchEvent(new Event('input', { bubbles: true })); return true; })()`
                );
                if (!typed) fault('theme-draft: the stone field could not be found, so no draft was typed');
                await wait(800);
                const stoneDuring = first.state().theme.colors.stone;
                const settingsStoneDuring = settingsState().appearance.look.colors.stone;
                if (stoneDuring !== draftStone) fault(`theme-draft: the first window did not wear the draft (stone ${stoneDuring}, expected ${draftStone})`);
                if (settingsStoneDuring !== draftStone) fault(`theme-draft: Settings did not wear the draft (stone ${settingsStoneDuring}, expected ${draftStone})`);
                await shootShell('theme-draft', first);

                await click('Cancel');
                await wait(800);
                const stoneAfter = first.state().theme.colors.stone;
                if (stoneAfter !== stoneBefore) fault(`theme-draft: Cancel did not restore the first window's stone (before ${stoneBefore}, after ${stoneAfter})`);
                log(`[capture] draft: stone ${stoneBefore} -> during ${stoneDuring} -> after Cancel ${stoneAfter}`);

                // Cancel closed the editor with the draft; the gallery below
                // needs it open again, on the theme as it was saved.
                for (let tries = 0; tries < 20 && !(await heading()).includes('Edit theme'); tries++) {
                    await click('Edit');
                    await wait(250);
                }
                if (!(await heading()).includes('Edit theme')) fault('settings-editor-preset: the editor could not be opened again after Cancel');
                await wait(500);
                // The gallery, as a person uses it: Cobbles clicked, the draft read back, then Save.
                const cobbles = `document.querySelector('button[aria-label="Cobbles"]')`;
                if (!(await contents.executeJavaScript(`(() => { const b = ${cobbles}; if (!b) return false; b.click(); return true; })()`))) {
                    fault('settings-editor-preset: the gallery has no Cobbles to click');
                }
                for (let tries = 0; tries < 20 && !(await contents.executeJavaScript(`${cobbles}?.getAttribute('aria-pressed') === 'true'`)); tries++) await wait(250);
                await wait(500);
                await shootShell('settings-editor-preset', settingsWindow);
                await click('Save');
                const worn = (): Background | null | undefined => appState.appearance().custom.find(theme => theme.id === id)?.background;
                for (let tries = 0; tries < 20 && worn()?.fit !== 'tile'; tries++) await wait(250);
                const tiled = worn();
                if (tiled?.fit !== 'tile') fault('theme-preset-tile: Cobbles, picked and saved, never reached the theme');
                settingsWindow.window.close();
                await wait(800);
                log(`[capture] preset theme: ${tiled?.picture ?? 'no picture'}, ${tiled?.fit ?? 'no fit'}`);
                await shootShell('theme-preset-tile', first);
            }
            for (const theme of appState.appearance().custom) appState.deleteCustomTheme(theme.id);
            appState.setTheme(DEFAULT_THEME);
            prunePictures();
            appearanceChanged();
        }

        // A built-in setup opened, then its tools column closed pane by pane,
        // then the setup opened again: the window should grow or shrink to
        // hold the column when the setup opens, give the column back when its
        // last pane closes, and grow by the column and its seam when it opens
        // again from the game over chat — as far as the display has room for
        // — and the game keep its width through all three. On the first
        // window, whose tab in front holds the game; skipped, and said, when
        // it does not. Widths are the window's frame, as the pane-closed line
        // above reads them.
        {
            const gamePane = (): { rect: { width: number; height: number } } | undefined => first.state().panes.find(p => p.content.kind === 'game');
            const game = (): string => {
                const rect = gamePane()?.rect;
                return rect ? `${rect.width}x${rect.height}` : 'none';
            };
            const width = (): number => first.window.getBounds().width;
            if (!gamePane()) {
                log('[capture] setups: the first window has no game in its tab in front; the setup and close check was skipped');
            } else {
                const before = { window: width(), game: gamePane()!.rect.width, size: game() };
                const opened = await first.openBuiltInSetup('game-chat-tools');
                await wait(800);
                const during = { window: width(), game: gamePane()?.rect.width ?? 0, size: game() };
                log(`[capture] setup Game, Chat and Tools: ${opened} — window ${before.window}px -> ${during.window}px, game ${before.size} -> ${during.size}, panes ${first.state().panes.map(p => (p.content.kind === 'tool' ? p.content.tool : p.content.kind)).join(' · ')}`);
                await shootShell('setup-tools', first);
                for (const pane of first.state().panes.filter(p => p.content.kind === 'tool' && !isChatPane(p))) {
                    await first.closePane(pane.paneId);
                    await wait(300);
                }
                await wait(500);
                const after = { window: width(), game: gamePane()?.rect.width ?? 0, size: game() };
                log(`[capture] setups: tools column closed — window ${during.window}px -> ${after.window}px, game ${during.size} -> ${after.size}`);
                if (during.game !== before.game || after.game !== before.game) fault(`setups: the game did not keep its width (${before.game}, ${during.game}, ${after.game})`);
                if (after.window >= during.window) fault(`setups: closing the tools column did not give the window its width back (${during.window}px -> ${after.window}px)`);
                await shootShell('setup-closed', first);

                const frame = first.window.getBounds();
                const room = roomFor(frame, screen.getDisplayMatching(frame).workArea).width;
                const column = COLUMN_PREFERRED_WIDTH + SEAM;
                const reopened = await first.openBuiltInSetup('game-chat-tools');
                await wait(800);
                const grown = { window: width(), game: gamePane()?.rect.width ?? 0, size: game() };
                log(
                    `[capture] setup Game, Chat and Tools again: ${reopened} — window ${after.window}px -> ${grown.window}px (grew ${grown.window - after.window}px; the column and its seam are ${column}px, the display had room for ${room}px), game ${after.size} -> ${grown.size}`
                );
                if (first.window.isMaximized() || first.window.isFullScreen()) {
                    log('[capture] setups: the window is maximised or full screen, which a setup does not resize; the growth was not checked');
                } else if (room < column) {
                    log(`[capture] setups: the display had room for ${room}px of the ${column}px column, so the growth was capped and not checked`);
                } else {
                    if (Math.abs(grown.window - after.window - column) > 2) fault(`setups: opening Game, Chat and Tools again did not grow the window by the column (${after.window}px -> ${grown.window}px, expected +${column}px)`);
                    if (grown.game !== after.game) fault(`setups: the game did not keep its width as the window grew (${after.game}px -> ${grown.game}px)`);
                }
                await shootShell('setup-grown', first);
            }
        }

        // Room panels. Every shot above is of chat with no nick, and stays
        // so: this comes after all of them. Here chat is given a nick and
        // connected, to capture's scripted server (`captureChat`) — the only
        // server chat is given in a capture — and a room comes out of the
        // chat pane's row into a panel of its own. On a window of its own,
        // destroyed after, which opens on the game over chat. Driven on the
        // window, as everything here is: the drag and the menus that reach
        // these calls are the shell's, and nothing here can press them. Each
        // step logs every pane's `chat` view, with how many lines it carries
        // rather than the lines.
        {
            const service = chat;
            const scripted = captureChat;
            const server = first.state().server;
            const roomName = (room: string | null): string => (room === null ? 'none' : room === SERVER_LOG ? 'Status' : room);
            const chatViews = (sw: ServerWindow): string =>
                sw
                    .state()
                    .panes.flatMap(p =>
                        p.chat === null
                            ? []
                            : [`${p.paneId} ${p.chat.panel ? 'room panel' : 'chat pane'} on ${p.chat.page}, room ${roomName(p.chat.room)}, row [${p.chat.row.map(roomName).join(', ')}], ${p.chat.lines.length} line(s)${p.chat.newFrom === null ? '' : `, New from line ${p.chat.newFrom}`}`]
                    )
                    .join('; ');
            const chatOf = (sw: ServerWindow, paneId: string): ShellState['panes'][number]['chat'] => sw.state().panes.find(p => p.paneId === paneId)?.chat ?? null;
            const panelFor = (sw: ServerWindow, room: string): ShellState['panes'][number] | undefined =>
                sw.state().panes.find(p => p.chat?.panel === true && p.chat.room !== null && sameName(p.chat.room, room));
            const until = async (done: () => boolean, ms: number): Promise<boolean> => {
                const end = Date.now() + ms;
                while (!done() && Date.now() < end) await wait(100);
                return done();
            };
            const rooms = async (talker: ServerWindow): Promise<void> => {
                const title = talker.state().title;
                const chatPane = talker.state().panes.find(isChatPane)?.paneId;
                if (!chatPane) return fault(`room panels: ${title} opened with no chat pane`);

                // A nick saved and Connect pressed, as the chat pane's
                // Settings page does both — the nick only for this run, since
                // `applySettings` writes nothing to the profile, so the next
                // capture starts with no nick again.
                const autoJoin = CAPTURE_ROOMS.map(room => room.name);
                service!.applySettings({ nick: CAPTURE_NICK, autoJoin });
                service!.connect();
                const heard = (): boolean => {
                    const view = service!.view();
                    return (
                        view.status === 'online' &&
                        CAPTURE_ROOMS.every(
                            room =>
                                view.channels.some(c => sameName(c.name, room.name) && c.users.length > 0) &&
                                service!.log(room.name).lines.filter(line => line.kind === 'say').length >= room.lines.length
                        )
                    );
                };
                const online = await until(heard, 10_000);
                const view = service!.view();
                log(`[capture] chat: ${view.status} as ${view.nick ?? 'nobody'} on capture's scripted server, in ${view.channels.map(c => `${roomName(c.name)} (${c.users.length} user(s), ${service!.log(c.name).lines.length} line(s))`).join(', ')}`);
                if (!online) return fault(`room panels: chat never had ${autoJoin.join(', ')} joined and heard on the scripted server (status ${view.status})`);

                // Connect on the Settings page shows the conversation, and a
                // click on #LostHQ's tab puts the pane on it.
                talker.showChatPage(chatPane, 'chat');
                talker.showChatRoom(chatPane, '#LostHQ');
                await wait(800);
                log(`[capture] ${title}: chat with rooms — ${chatViews(talker)}`);
                const before = chatOf(talker, chatPane);
                if (before?.page !== 'chat' || before.room !== '#LostHQ' || before.lines.length === 0) fault(`room panels: the chat pane is on ${before?.page} in ${roomName(before?.room ?? null)} with ${before?.lines.length ?? 0} line(s), not on #LostHQ's lines`);
                if (!autoJoin.every(room => before?.row.includes(room))) fault(`room panels: the chat pane's row is [${before?.row.map(roomName).join(', ')}], not every room joined`);
                await shoot(`${server.id}-chat-rooms`, talker);

                // Open Right on #LostHQ's tab: a panel for it beside the chat
                // pane, whose row loses it and which steps aside to the room
                // after it.
                const width = talker.window.getContentBounds().width;
                talker.openRoom(chatPane, '#LostHQ', 'right');
                await wait(800);
                log(`[capture] ${title}: #LostHQ opened right, window ${width} → ${talker.window.getContentBounds().width} wide — ${chatViews(talker)}`);
                const panel = panelFor(talker, '#LostHQ');
                const aside = chatOf(talker, chatPane);
                if (!panel) fault('room panels: Open Right on #LostHQ made no panel for it');
                else if ((panel.chat?.lines.length ?? 0) === 0) fault('room panels: the #LostHQ panel has none of its lines');
                if (aside?.row.some(room => sameName(room, '#LostHQ'))) fault('room panels: #LostHQ is still in the chat pane\'s row, though it has a panel');
                if (aside?.room !== '#Zanaris') fault(`room panels: the chat pane stepped aside to ${roomName(aside?.room ?? null)}, not #Zanaris, the room after #LostHQ`);
                await shoot(`${server.id}-room-panel`, talker);

                // Per window: another window's chat pane still lists #LostHQ.
                const other = openServer(server);
                try {
                    log(`[capture] ${other.state().title}: ${await loaded(other)}`);
                    await wait(Math.min(settleMs, 8_000));
                    log(`[capture] ${other.state().title}: beside the panel in ${title} — ${chatViews(other)}`);
                    const row = other.state().panes.find(isChatPane)?.chat?.row ?? [];
                    if (!row.some(room => sameName(room, '#LostHQ'))) fault(`room panels: ${other.state().title}'s chat pane lost #LostHQ from its row [${row.map(roomName).join(', ')}], though its panel is in ${title}`);
                    await shoot(`${server.id}-room-other-window`, other);
                } finally {
                    other.window.destroy();
                    await wait(1_000);
                }

                // #Zanaris's tab dragged out and let go of anywhere but an
                // edge: the drag hides the game, as a header drag does, and
                // ending it must show the game again.
                const targets = talker.beginRoomDrag('#Zanaris');
                const hidden = !talker.gameShown();
                talker.endPaneDrag();
                await wait(300);
                const shown = talker.gameShown();
                log(`[capture] ${title}: #Zanaris dragged and let go — ${targets === null ? 'refused' : `${Object.keys(targets).length} pane(s) to drop on`}, the game ${hidden ? 'hidden' : 'shown'} during the drag and ${shown ? 'shown' : 'hidden'} after; ${chatViews(talker)}`);
                if (targets === null) fault('room drag: #Zanaris could not be dragged out of the row');
                else if (!hidden) fault('room drag: the game stayed on screen through the drag, where nothing can be drawn over it');
                if (!shown) fault('room drag: the game was left hidden after the drag ended');
                if (panelFor(talker, '#Zanaris')) fault('room drag: a drag let go of off every edge made a panel for #Zanaris');

                // A panel for a room chat is not in, as a stranger's setup
                // could hold: it offers Join, and never joins on its own.
                talker.splitPaneWith(chatPane, 'y', { kind: 'tool', tool: 'chat', room: '#notjoined' });
                await wait(800);
                log(`[capture] ${title}: a panel for #notjoined below chat — ${chatViews(talker)}`);
                if (!panelFor(talker, '#notjoined')) fault('room panels: no panel for #notjoined was made');
                if (scripted!.joins().some(room => sameName(room, '#notjoined'))) fault('room panels: the #notjoined panel sent a JOIN for it on its own');
                if (service!.view().channels.some(c => sameName(c.name, '#notjoined'))) fault('room panels: chat has #notjoined as a room, though nothing joined it');
                await shoot(`${server.id}-room-join`, talker);

                // A line naming us in #Zanaris while nothing shows it: chat's
                // pane goes to its Settings page, which shows no room and,
                // though it still draws its row, counts as chat out of sight,
                // and #Zanaris has no panel. Every other window's chat pane has
                // been on Settings since before chat had a nick. The ping is in
                // the game's header, in the tab in front.
                talker.showChatPage(chatPane, 'settings');
                await wait(500);
                if (!talker.state().panes.some(p => p.content.kind === 'game')) fault(`ping: ${title} has no game in its tab in front, so no header to show a ping in`);
                if (panelFor(talker, '#Zanaris')) fault('ping: #Zanaris has a panel on screen, so a line in it would be seen');
                const text = `${CAPTURE_NICK}, have you tried dragging a room out of the row?`;
                if (!scripted!.say('#Zanaris', 'Shed_Door', text)) fault('ping: the scripted server had no connection to say anything on');
                const pinged = await until(() => talker.state().chat.ping?.line.text === text, 5_000);
                const ping = talker.state().chat.ping;
                log(`[capture] ${title}: a mention in #Zanaris with chat on its Settings page — ping ${ping ? `from ${ping.line.nick} in ${roomName(ping.line.channel)}, ${ping.more} more` : 'none'}; ${chatViews(talker)}`);
                if (!pinged || !ping || !sameName(ping.line.channel, '#Zanaris')) fault(`ping: a mention in #Zanaris out of sight showed ${ping ? `a ping in ${roomName(ping.line.channel)}` : 'no ping'} in the game's header`);
                await shoot(`${server.id}-room-ping`, talker);

                // The ping clicked with no chat pane in the tab in front, so
                // the click adds one (`chatPanes.chatTarget`). #2004scape is
                // where a new pane starts here (`freshRoom`: #LostHQ, the room
                // last picked, has a panel), and has lines nobody has seen.
                // The added pane must start on #Zanaris, where the mention
                // is: had it started on #2004scape and been moved after,
                // #2004scape would be read on the way, and lose its count and
                // its New divider without ever being on screen.
                await talker.closePane(chatPane);
                await wait(500);
                if (talker.state().panes.some(isChatPane)) fault(`ping click: ${title}'s chat pane did not close`);
                const unread = (room: string): number => service!.view().channels.find(c => sameName(c.name, room))?.unread ?? 0;
                const missed = unread('#2004scape');
                if (!scripted!.say('#2004scape', 'Iron_Fen', 'fish banked, heading over') || !scripted!.say('#2004scape', 'Lumby_Lad', 'see you at the bridge')) fault('ping click: the scripted server had no connection to say anything on');
                if (!(await until(() => unread('#2004scape') >= missed + 2, 5_000))) fault(`ping click: #2004scape counted ${unread('#2004scape') - missed} of the 2 lines said in it out of sight`);
                const waiting = unread('#2004scape');
                const again = `${CAPTURE_NICK}: the ping opens chat on the room it came from`;
                if (!scripted!.say('#Zanaris', 'Fairy_Ring', again)) fault('ping click: the scripted server had no connection to say anything on');
                if (!(await until(() => talker.state().chat.ping?.line.text === again, 5_000))) fault('ping click: a second mention in #Zanaris showed no ping in the game\'s header');
                // What the ping's click calls (`IPC.chatOpenPing`).
                const pingRoom = service!.view().ping?.line.channel ?? null;
                talker.showChat(pingRoom, 'chat');
                await wait(800);
                const added = talker.state().panes.find(isChatPane)?.chat ?? null;
                const left = unread('#2004scape');
                log(`[capture] ${title}: the ping in ${roomName(pingRoom)} clicked with no chat pane in front — #2004scape ${waiting} unread before, ${left} after; ${chatViews(talker)}`);
                if (left === 0 || left < waiting) fault(`ping click: #2004scape went from ${waiting} unread to ${left}, read on the way by the chat pane the click added`);
                if (added === null) fault('ping click: no chat pane was added');
                else if (added.page !== 'chat' || added.room === null || !sameName(added.room, '#Zanaris')) fault(`ping click: the chat pane opened on ${added.page} in ${roomName(added.room)}, not on #Zanaris's conversation`);
                await shoot(`${server.id}-room-ping-opened`, talker);
            };
            if (service === null || scripted === null) {
                fault('room panels: chat or its scripted server is missing, so no room was shot');
            } else {
                const talker = openServer(server);
                try {
                    log(`[capture] ${talker.state().title}: ${await loaded(talker)}`);
                    await wait(Math.min(settleMs, 8_000));
                    await rooms(talker);
                } finally {
                    talker.window.destroy();
                    await wait(1_000);
                }
            }
        }

        // The close question, and a quit while it is still on screen. This
        // must be the run's last act: nothing after it can shoot or log,
        // since the process is meant to exit with the sheet up. Settings
        // never holds up a quit (Decision 3 of the live-themes design) —
        // `closeQuestion` answers null once `quitting` is true, whatever the
        // draft — so the run's own `app.quit()` below, in `finally`, must
        // still go through with this window's question unanswered: the case
        // commit 2f34b03's fix exists for. If it does not, the run hangs.
        // A sheet needs its window on screen, so this puts Settings there,
        // unfocused, for the moment before the quit.
        {
            const settingsWindow = settings.open(first.window.getBounds());
            await settingsWindow.loaded;
            const contents = settingsWindow.window.webContents;
            const click = (label: string): Promise<boolean> =>
                contents.executeJavaScript(
                    `(() => { const b = [...document.querySelectorAll('button')].find(b => b.textContent === ${JSON.stringify(label)}); if (!b) return false; b.click(); return true; })()`
                );
            const heading = (): Promise<string[]> => contents.executeJavaScript(`[...document.querySelectorAll('h2')].map(h => h.textContent)`);
            const openSection = (): Promise<string | null> => contents.executeJavaScript(`document.querySelector('button[aria-current="true"]')?.textContent ?? null`);
            for (let tries = 0; tries < 20 && (await openSection()) !== 'Appearance'; tries++) {
                await click('Appearance');
                await wait(250);
            }
            for (let tries = 0; tries < 20 && !(await heading()).some(h => h === 'Edit theme' || h === 'New theme'); tries++) {
                await click('Customise');
                await wait(250);
            }
            const editorOpen = (await heading()).some(h => h === 'Edit theme' || h === 'New theme');
            if (!editorOpen) fault('close-question: the editor could not be opened on a built-in, so the close question was never tried');
            const typed = await contents.executeJavaScript(
                `(() => { const el = document.querySelector('input[data-token="stone"]'); if (!el) return false;
                  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, '#2a5a7a');
                  el.dispatchEvent(new Event('input', { bubbles: true })); return true; })()`
            );
            if (!typed) fault('close-question: the stone field could not be found, so no unsaved change was made');
            await wait(800);
            settingsWindow.window.close();
            await wait(800);
            const held = settings.current() === settingsWindow;
            log(`[capture] close-question: closing Settings with an unsaved draft ${held ? 'was held — the window is still open with the question up' : 'was NOT held — the window closed'}`);
            if (!held) fault('close-question: closing Settings with unsaved changes did not ask');

            // Teardown must not leave the draft, or a theme it was never
            // asked to save, behind: a Customise draft that is only ever
            // Cancelled or discarded creates nothing on disk.
            const customLeft = appState.appearance().custom.length;
            log(`[capture] close-question: ${customLeft} custom theme(s) saved before quit, with the question still on screen`);
            if (customLeft > 0) fault(`close-question: a Customise draft that was never saved left ${customLeft} custom theme(s) behind`);
        }
    } catch (err) {
        fault(`aborted: ${(err as Error).stack ?? String(err)}`);
    } finally {
        if (faults.length > 0) {
            log(`[capture] failed, exiting 1:\n${faults.map(f => `  ${f}`).join('\n')}`);
            // app.quit exits 0 whatever happened, and process.exitCode does not
            // change that. Exiting from will-quit keeps the quit's own work —
            // your home server stopped, the share closed — and still hands the failure
            // to `npm run capture`, which exits with Electron's code.
            app.once('will-quit', () => app.exit(1));
        } else {
            log('[capture] every shell painted, and no two shell shots are the same');
        }
        quitting = true;
        app.quit();
    }
}

// ── app ───────────────────────────────────────────────────────────────────

app.whenReady().then(async () => {
    // Before any window: a ready update shows in the first one's tab bar.
    updates.start();
    updates.subscribe(() => {
        for (const sw of serverWindows.values()) sw.pushState();
        pushZanarisUpdate();
    });
    // Before loadCatalog: it builds the menu, which draws the switch-warning preference.
    appState.load();
    // The catalog says so when it resets; state.json used to reset in silence,
    // costing the themes, the chat nick and password, the timers and the
    // startup set with nothing on screen to say where they went.
    const aside = appState.setAsideAt();
    if (aside) {
        log(`[main] ${appState.file} could not be read; it was kept as ${basename(aside)} and the kit started from the defaults`);
        void dialog.showMessageBox({
            type: 'warning',
            message: "Your settings couldn't be read and were reset.",
            detail: `The old file was kept as ${basename(aside)}.`
        });
    }
    if (branding) app.dock?.setIcon(branding.dockIcon);
    // A picture no theme names — its theme deleted, or chosen in an editor that
    // was then closed — goes, and the scheme serves whatever is left. A
    // state.json that could not be read was set aside with the themes that
    // name its pictures, and those are kept too (`keptPictures`), this launch
    // and every one after.
    prunePictures();
    protocol.handle(PICTURE_SCHEME, request => {
        const url = new URL(request.url);
        let name: string;
        try {
            name = decodeURIComponent(url.pathname.slice(1));
        } catch {
            // A malformed escape names nothing.
            return new Response(null, { status: 404 });
        }
        if (url.host === 'preset') {
            // The gallery's thumbnails, by id. Not marked immutable: unlike a stored picture, named by its content, an id's file can change between releases.
            const preset = presetFile(PRESET_DIR, name);
            if (!preset) return new Response(null, { status: 404 });
            return new Response(new Uint8Array(preset.bytes), { headers: { 'content-type': MIME[preset.type], 'x-content-type-options': 'nosniff' } });
        }
        const found = url.host === 'picture' ? pictures.read(name) : null;
        if (!found) return new Response(null, { status: 404 });
        return new Response(new Uint8Array(found.bytes), {
            headers: { 'content-type': MIME[found.type], 'x-content-type-options': 'nosniff', 'cache-control': 'max-age=31536000, immutable' }
        });
    });
    // A timeout does not count the time asleep, so on a wake every window's clocks are judged at once rather than when theirs fires.
    powerMonitor.on('resume', () => {
        for (const sw of serverWindows.values()) sw.settleTimers();
        // Chat's silence count stood still too, and a sleep is how its socket dies without closing.
        chat?.wake();
        // The six-hourly check's timer stood still as well.
        autoCheckForUpdates();
    });
    // The reference pages' shared session. They are somebody else's pages shown
    // inside the kit, so they get the web and nothing else: no file the user
    // did not ask for, and none of the permissions a browser would prompt over.
    const pages = session.fromPartition('persist:pages');
    pages.on('will-download', event => event.preventDefault());
    pages.setPermissionRequestHandler((_contents, permission, callback) => callback(allowPermission(permission, 'page')));
    // Asked without a request by some APIs — `Notification.permission`, a
    // permissions query — which a request handler alone never sees.
    pages.setPermissionCheckHandler((_contents, permission) => allowPermission(permission, 'page'));
    // Offline until a nick is set: a capture's profile has none, so its chat
    // shots are of the Settings page until its last steps give chat one. In
    // capture mode the transport is capture's scripted server (`captureChat`)
    // rather than TLS, so even then no socket opens. The password is opened
    // here, after ready, because the OS store is not available before it.
    chat = new ChatService(
        {
            ...appState.chat(),
            password: openSecret(appState.sealedNickserv(), safeStorage, process.platform),
            canSavePassword: canSeal(safeStorage, process.platform),
            // Connect, Disconnect and /quit all land here, so the next launch does what the user last asked.
            onConnectionWanted: wanted => appState.setChat({ autoConnect: wanted }),
            onIgnoreChanged: ignore => appState.setChat({ ignore }),
            onMention: notifyMention,
            // Told inside the line that renamed the conversation, before chat
            // tells anyone of it: every pane and panel on it, the room last
            // picked and what each window last showed follow it now, so the
            // push that follows finds them on the new name rather than
            // stepping aside from the old one. Nothing is pushed from here.
            onRenamed: (from, to) => {
                for (const sw of serverWindows.values()) sw.chatRenamed(from, to);
                for (const [id, sight] of chatSights) chatSights.set(id, renameSight(sight, from, to));
                if (lastRoom !== null) lastRoom = renamedRoom(lastRoom, from, to);
            }
        },
        {
            connect: captureChat ? captureChat.connect : tlsConnect,
            now: Date.now,
            setTimer: (fn, ms) => {
                const timer = setTimeout(fn, ms);
                return () => clearTimeout(timer);
            }
        }
    );
    // Every window's chat follows the one connection. Nothing is saved from
    // here: chat's saved settings change only in the Settings tab. Chat is
    // told what is on screen before any window reads the view, so a line in
    // a room on screen is read, and a ping in one seen, before it is drawn,
    // and no game header shows it even for the length of a push. Every
    // window is pushed after, so none needs pushing from in there.
    chat.subscribe(() => {
        chat?.see(unionSight(chatSights.values()));
        for (const sw of serverWindows.values()) sw.pushState();
    });
    loadCatalog();
    // The builds — 50 MB each, and pinned and checked whichever profile they
    // sit in — are the live profile's in every run (`profile.ts`): a
    // development run and a capture keep profiles of their own, which would
    // otherwise download each again. The characters are not: they stay in the
    // run's own profile, where a capture wants a fresh world and a
    // development run must not touch the player's.
    builds = new BuildStore(buildStoreDeps(join(homeServerDir(LIVE_USER_DATA), 'builds'), log));
    const world = new HomeServerService(
        electronDeps({
            baseUrl: catalog.get('singleplayer')?.url ?? 'http://127.0.0.1/rs2.cgi?lowmem=1',
            settings: { get: () => appState.homeServerSettings(), set: patch => appState.setHomeServerSettings(patch) },
            builds,
            selection: { get: () => appState.homeServerBuild(), set: id => appState.setHomeServerBuild(id) },
            log
        })
    );
    homeServer = world;
    // The File menu names the revision of the line the world runs; a switch
    // changes it, and it is a catalog change like any other, so Settings
    // learns of it too.
    const followRevision = (): void => {
        if (!catalog.followHomeServer()) return;
        catalogSeen = catalogMtime();
        installAppMenu();
        pushSettings();
    };
    let revision = world.view().revision;
    world.subscribe(() => {
        for (const sw of serverWindows.values()) if (sw.state().server.kind === 'singleplayer') sw.pushState();
        pushZanarisWorld();
        if (world.view().revision === revision) return;
        revision = world.view().revision;
        followRevision();
    });
    // The catalog loaded before the service could say what the local build's revision is.
    followRevision();
    share = new ShareService(
        shareDeps({
            // Asked per request by the relay, so a restarted world is found on its new port.
            worldPort: () => {
                const view = homeServer?.view();
                return view?.status === 'ready' ? view.port : null;
            },
            log
        })
    );
    share.subscribe(() => {
        for (const sw of serverWindows.values()) if (sw.state().server.kind === 'singleplayer') sw.pushState();
    });
    startUpdateChecks();

    log('');
    log('  Zanaris Kit');
    log(`  catalog : ${catalog.file}`);
    for (const server of catalog.list()) {
        log(`  ${server.id.padEnd(16)} rev ${String(server.revision ?? '?').padEnd(4)} ${server.url}`);
    }
    log('');

    if (CAPTURE_DIR) {
        await captureAndExit(CAPTURE_DIR);
        return;
    }
    // Asked before the launch opens its windows, so Quit leaves nothing half
    // started. A second launch or a dock click while it is up can still open
    // one of its own, as they always could.
    if (!(await continueWithNewerFiles())) {
        app.quit();
        return;
    }
    // `startupServers` falls back to the catalog's first entry, so an empty answer
    // means the catalog itself is empty — the one case a launch cannot open a
    // window for. `actions.newWindow` already says so, and says it the same way
    // the File menu does, so the empty list is handed back to it rather than
    // given a second dialog of its own.
    // Zanaris in the startup set — the set's own default — is the Zanaris
    // window, not a game window of Zanaris's client; any other server ticked
    // there opens its game window beside it.
    for (const server of startupServers(appState.startupIds(), catalog.list())) {
        if (server.id === ZANARIS_ID) openZanaris();
        else openServer(server);
    }
});

app.on('activate', () => {
    // Settings counts as a window here, agreeing with 'second-instance' below:
    // a dock click with only Settings on screen must surface it, not open a
    // game window underneath it.
    if (BrowserWindow.getAllWindows().length === 0) openZanaris();
    // A dock click on a window already in front brings no focus event.
    autoCheckForUpdates();
});

/**
 * Someone launched the kit again while this instance holds the lock. That
 * launch has already exited, so surface this one rather than let the click do
 * nothing: the window they were last on, restored if they had minimised it.
 */
app.on('second-instance', () => {
    // The Zanaris window is the kit, so a relaunch brings it back when it is open.
    if (zanaris) {
        openZanaris();
        return;
    }
    const window = (focusedServerWindow() ?? [...serverWindows.values()].at(-1))?.window ?? BrowserWindow.getAllWindows()[0];
    if (!window || window.isDestroyed()) {
        actions.newWindow();
        return;
    }
    if (window.isMinimized()) window.restore();
    window.show();
    window.focus();
});

app.on('browser-window-focus', () => {
    // Opening the kit again mostly brings a window forward, so this is when a release out since the last check is found.
    autoCheckForUpdates();
    reloadCatalogIfChanged();
    syncMenuWindowItems();
});

/** Set once the world and the share have been stopped for the quit, so the second quit goes through. */
let worldStoppedForQuit = false;
app.on('before-quit', event => {
    quitting = true;
    // Our own close, so nothing waits to reconnect a connection the app is leaving.
    chat?.stop();
    homeServer?.dispose();
    if (worldStoppedForQuit) return;
    // The world writes the player's saves as it shuts down, so the quit waits for
    // it — bounded by the service's own ten-second grace before it kills the world.
    const status = homeServer?.view().status;
    const world = homeServer && status !== 'stopped' && status !== 'failed' && status !== undefined ? homeServer : null;
    const sharing = share && share.view().status !== 'off' ? share : null;
    if (world || sharing) {
        event.preventDefault();
        // The link closes first, so nobody new walks into a world on its way down.
        void (async () => {
            await sharing?.stop();
            await world?.stop();
        })().finally(() => {
            worldStoppedForQuit = true;
            // Asked again on the next turn, never inside this one. A stop with
            // nothing to wait for — a Home server window whose build was never
            // downloaded — resolves in microtasks, which run before Electron
            // has finished the quit this handler cancelled. A quit asked from
            // there closed every window, and then Electron finished the first,
            // cancelled one: no will-quit followed, and on macOS the kit stayed
            // running with no windows until a second quit.
            setImmediate(() => app.quit());
        });
    }
});

/*
 * The update installs here, not in before-quit: this runs after the world and
 * the share have stopped and every window has closed, just before the process
 * ends — which the Windows installer needs, since it closes a kit still running
 * after about a second. Quitting never asks, and a ready update is installed
 * on every quit, Restart to Update's or not.
 */
app.on('quit', () => {
    // Restart promised the kit back: when nothing could be handed off to open
    // it again, Electron does, as the version it already is.
    if (!updates.installAtQuit(restartForUpdate) && restartForUpdate) app.relaunch();
});

// macOS keeps running with no windows; the menu and the dock open the next one.
app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit();
});
