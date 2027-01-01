import { app, Menu, type MenuItemConstructorOptions } from 'electron';
import type { ServerDef } from '../shared/catalog';
import { serverMenuLabel } from './catalog';
import { THEMES, type Theme } from '../shared/themes';
import { themeLabel } from './appearance';
import { REPO_URL } from './branding';

export interface MenuActions {
    /** Another window of the focused window's server, or of the first server when none is focused. */
    newWindow(): void;
    newWindowFor(serverId: string): void;
    /** Opens servers.json in the system editor. */
    editServers(): void;
    reloadServers(): void;
    /** Opens the Settings window, or brings the open one forward. */
    openSettings(): void;
    /** Opens the Zanaris window — zanaris.rs's own app — or brings the open one forward. */
    openZanaris(): void;
    /** Reloads the Zanaris window when it is in front. Its page asks first while the game runs. */
    reloadZanaris(): void;
    /** Zooms the Zanaris window when it is in front: +1, −1, or 0 for actual size. */
    zoomZanaris(step: -1 | 0 | 1): void;
    splitPane(axis: 'x' | 'y'): void;
    closePane(): void;
    evenOut(): void;
    newTab(): void;
    closeTab(): void;
    /** Cmd/Ctrl+1..9. Out of range is a no-op, so a window with three tabs ignores the other six. */
    selectTabAt(index: number): void;
    /** Whether a world or detail switch, or closing the game, is confirmed before it logs the player out. */
    setWarnOnSwitch(value: boolean): void;
    /** Pins the focused window above other apps, and remembers the choice for the windows opened after it. */
    setAlwaysOnTop(value: boolean): void;
    /** Gives the focused window's server its own theme, or null to follow the app again. */
    setServerTheme(themeId: string | null): void;
    /** Opens a web page in the system browser: the release page, the repository. */
    openExternal(url: string): void;
    /** Help > Report a Problem…: a new issue on GitHub, with the kit's version and the system filled in (`report.reportUrl`). */
    reportProblem(): void;
    /** Check for Updates…: asks GitHub now, and says what it found. */
    checkForUpdates(): void;
}

/**
 * The application menu is where new windows come from — File's own items, and
 * Settings' Open buttons behind them; there is no launcher beyond that.
 * Native menus follow the platform's Title Case; everything the renderer
 * draws is sentence case. Rebuilt whenever the catalog changes so the server
 * submenu stays current, whenever the switch warning is turned on or off so
 * its checkbox agrees, when any of the window-scoped items below would
 * change, and whenever a theme changes so Server Theme's radio agrees.
 *
 * `window` holds the inputs that belong to a window rather than to the app:
 * there is one menu for every window, so it tracks whichever has focus. With
 * nothing focused or with Settings focused, the two booleans read false and
 * `serverTheme` null — Settings is not a game window, so neither Always on Top
 * nor Server Theme has a window of that kind to act on. Everything else here,
 * `appTheme` included, is the app's and is the same whatever is in front.
 */
export interface MenuWindowState {
    /** Whether the focused window is pinned above other apps. */
    alwaysOnTop: boolean;
    /** Whether a game window has focus — Always on Top has nothing to act on otherwise. */
    canPin: boolean;
    /** The focused game window's server's own theme, or null when it follows the app; null altogether when no game window has focus, or its server is no longer in the catalog. */
    serverTheme: { override: string | null } | null;
}

export function installMenu(
    servers: readonly ServerDef[],
    actions: MenuActions,
    warnOnSwitch: boolean,
    window: MenuWindowState,
    /** The app's theme, which Same as App names, and the player's own themes, listed after the built-ins. */
    themes: { app: Theme; custom: readonly Theme[] }
): void {
    const isMac = process.platform === 'darwin';
    const serverItems = (): MenuItemConstructorOptions[] =>
        servers.length === 0
            ? [{ label: 'No servers in the list', enabled: false }]
            : servers.map(server => ({ label: serverMenuLabel(server), click: () => actions.newWindowFor(server.id) }));

    const themeItems = (list: readonly Theme[]): MenuItemConstructorOptions[] =>
        list.map(theme => ({
            label: themeLabel(theme, isMac),
            type: 'checkbox' as const,
            checked: window.serverTheme?.override === theme.id,
            click: () => actions.setServerTheme(theme.id)
        }));

    const settingsItem: MenuItemConstructorOptions = { label: 'Settings…', accelerator: 'CmdOrCtrl+,', click: () => actions.openSettings() };
    // Spelled out rather than `role: 'appMenu'`, which cannot take an item of
    // ours, because Settings belongs in the app menu on macOS.
    const appMenu: MenuItemConstructorOptions = {
        label: app.name,
        submenu: [
            { role: 'about' },
            { label: 'Check for Updates…', click: () => actions.checkForUpdates() },
            { type: 'separator' },
            settingsItem,
            { type: 'separator' },
            { role: 'services' },
            { type: 'separator' },
            { role: 'hide' },
            { role: 'hideOthers' },
            { role: 'unhide' },
            { type: 'separator' },
            { role: 'quit' }
        ]
    };

    const template: MenuItemConstructorOptions[] = [
        ...(isMac ? [appMenu] : []),
        {
            label: 'File',
            submenu: [
                { label: 'Zanaris', click: () => actions.openZanaris() },
                { label: 'New Window', accelerator: 'CmdOrCtrl+N', click: () => actions.newWindow() },
                { label: 'New Window For', submenu: serverItems() },
                { type: 'separator' },
                { label: 'Edit Server List…', click: () => actions.editServers() },
                { label: 'Reload Server List', click: () => actions.reloadServers() },
                ...(isMac ? [] : [settingsItem]),
                { type: 'separator' },
                // Not `role: 'close'`, which brings Electron's own Cmd/Ctrl+W:
                // on macOS File is searched before View, so it took the keys
                // from Close Pane, and Cmd/Ctrl+W offered to close the whole
                // window with two panes open. No shortcut here, then; a
                // window goes when its last tab does (Cmd/Ctrl+Shift+W), or
                // from here.
                { label: 'Close Window', click: (_item, window) => window?.close() }
            ]
        },
        { role: 'editMenu' },
        {
            label: 'View',
            submenu: [
                // One preference for both questions that log the player out —
                // switching worlds and closing the game — and the only way back
                // once either one's "Don't ask again" has been ticked.
                { label: 'Warn Before Logging Out', type: 'checkbox', checked: warnOnSwitch, click: item => actions.setWarnOnSwitch(item.checked) },
                { type: 'separator' },
                { label: 'New Tab', accelerator: 'CmdOrCtrl+T', click: () => actions.newTab() },
                { label: 'Close Tab', accelerator: 'CmdOrCtrl+Shift+W', click: () => actions.closeTab() },
                /*
                 * Hidden, because nine items of "Select Tab 1..9" is most of a
                 * menu for something nobody reads it to discover — but real, so
                 * the accelerators fire. `visible: false` still registers them.
                 */
                ...Array.from({ length: 9 }, (_unused, i) => ({
                    label: `Select Tab ${i + 1}`,
                    accelerator: `CmdOrCtrl+${i + 1}`,
                    visible: false,
                    click: () => actions.selectTabAt(i)
                })),
                { type: 'separator' as const },
                { label: 'Split Right', accelerator: 'CmdOrCtrl+D', click: () => actions.splitPane('x') },
                { label: 'Split Down', accelerator: 'CmdOrCtrl+Shift+D', click: () => actions.splitPane('y') },
                { label: 'Close Pane', accelerator: 'CmdOrCtrl+W', click: () => actions.closePane() },
                { label: 'Even Out', accelerator: 'CmdOrCtrl+Alt+=', click: () => actions.evenOut() },
                // Acts on the focused window and reads back from it, so it is
                // disabled whenever there is no game window to act on —
                // nothing focused, or Settings, which is not one — rather
                // than showing the remembered value as though some window
                // were wearing it.
                {
                    label: 'Always on Top',
                    type: 'checkbox',
                    checked: window.alwaysOnTop,
                    enabled: window.canPin,
                    click: item => actions.setAlwaysOnTop(item.checked)
                },
                // Acts on the focused window's server, so every window of that
                // server restyles, not only the one in front — which is why it
                // says Server. Disabled with no game window focused, as Always
                // on Top is, and for a window whose server Settings has
                // removed. Checkboxes, not radios: Electron ticks the first
                // item of any radio group with nothing ticked as the menu
                // opens, and the separators here make groups — so radios
                // showed two or three ticks at once. Exactly one of these is
                // ticked, and the menu is rebuilt after every change.
                {
                    label: 'Server Theme',
                    enabled: window.serverTheme !== null,
                    submenu: [
                        {
                            label: `Same as App (${themeLabel(themes.app, isMac)})`,
                            type: 'checkbox',
                            checked: window.serverTheme?.override === null,
                            click: () => actions.setServerTheme(null)
                        },
                        { type: 'separator' },
                        ...themeItems(THEMES),
                        ...(themes.custom.length > 0 ? [{ type: 'separator' as const }, ...themeItems(themes.custom)] : [])
                    ]
                },
                { type: 'separator' },
                // The Zanaris window is a web page, and gets a browser's keys for one. They act on it alone:
                // a game window's shell is not a page anyone should reload or zoom.
                { label: 'Reload Zanaris', accelerator: 'CmdOrCtrl+R', click: () => actions.reloadZanaris() },
                { label: 'Actual Size', accelerator: 'CmdOrCtrl+0', click: () => actions.zoomZanaris(0) },
                { label: 'Zoom In', accelerator: 'CmdOrCtrl+Plus', click: () => actions.zoomZanaris(1) },
                { label: 'Zoom Out', accelerator: 'CmdOrCtrl+-', click: () => actions.zoomZanaris(-1) },
                { type: 'separator' },
                { role: 'togglefullscreen' },
                // Development only. In a release it opens a console on the
                // pages that carry the preload, and "paste this into the
                // console" is how people are talked into running a
                // stranger's code; with no item, its shortcut goes too.
                ...(app.isPackaged ? [] : [{ role: 'toggleDevTools' as const }])
            ]
        },
        // Electron's Window menu off macOS ends in a Close of its own, with
        // Ctrl+W again — the same theft as File's, by a menu Windows and
        // Linux read after View — so there it is written out without one.
        isMac ? { role: 'windowMenu' } : { label: 'Window', submenu: [{ role: 'minimize' }] },
        {
            role: 'help',
            submenu: [
                // In the app menu on macOS, beside About, where a Mac app keeps it.
                ...(isMac ? [] : [{ label: 'Check for Updates…', click: () => actions.checkForUpdates() }, { type: 'separator' as const }]),
                { label: 'Report a Problem…', click: () => actions.reportProblem() },
                { label: 'Zanaris Kit on GitHub', click: () => actions.openExternal(REPO_URL) },
                // macOS has About in the app menu already. Elsewhere this is
                // the one place the version shows, which a report needs.
                ...(isMac ? [] : [{ type: 'separator' as const }, { role: 'about' as const }])
            ]
        }
    ];
    Menu.setApplicationMenu(Menu.buildFromTemplate(template));

    // With no windows open on macOS the dock is the other way in.
    if (isMac) app.dock?.setMenu(Menu.buildFromTemplate([{ label: 'Zanaris', click: () => actions.openZanaris() }, { label: 'New Window For', submenu: serverItems() }]));
}
