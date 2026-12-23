/** Channel names and payload types, shared by main, preload and the renderer so they can't drift. */
import type { NewServerInput, ServerDef } from './catalog';
import type { Detail, WorldsView } from './worlds';
import type { ChatPage, ChatView } from './chat';
import type { UserAction } from './chatInput';
import type { SettingsSave } from './chatSettings';
import type { HiscoresView } from './hiscores';
import type { DropTargets, DropZone, PaneView, SeamView, TabView } from './panes';
import type { PaneContent } from '../main/paneTree';
import type { CharacterAction, CharacterOutcome, ImportPick, HomeServerSection, HomeServerSettings, HomeServerView } from './homeserver';
import type { CommandRef } from './commands';
import type { ShareView } from './share';
import type { TimerAlert, TimerSaveInput, TimersView } from './timers';
import type { ServersView } from '../main/servers.ts';
import type { AppearanceView, Editing } from '../main/appearance.ts';
import type { ThemeDraft, ThemeLook } from './themes';

export const IPC = {
    shellState: 'zanaris:shell-state',
    shellGet: 'zanaris:shell-get',
    paneSplit: 'zanaris:pane-split',
    paneClose: 'zanaris:pane-close',
    paneSetContent: 'zanaris:pane-set-content',
    paneFocus: 'zanaris:pane-focus',
    paneSetSeam: 'zanaris:pane-set-seam',
    paneEvenOut: 'zanaris:pane-even-out',
    paneGo: 'zanaris:pane-go',
    paneContextMenu: 'zanaris:pane-context-menu',
    paneBeginDrag: 'zanaris:pane-begin-drag',
    paneDrop: 'zanaris:pane-drop',
    paneEndDrag: 'zanaris:pane-end-drag',
    paneContentMenu: 'zanaris:pane-content-menu',
    tabNew: 'zanaris:tab-new',
    tabClose: 'zanaris:tab-close',
    tabSelect: 'zanaris:tab-select',
    tabContextMenu: 'zanaris:tab-context-menu',
    tabAddPaneMenu: 'zanaris:tab-add-pane-menu',
    tabSetupsMenu: 'zanaris:tab-setups-menu',
    tabThemeMenu: 'zanaris:tab-theme-menu',
    tabServersMenu: 'zanaris:tab-servers-menu',
    tabMoreMenu: 'zanaris:tab-more-menu',
    tabAppMenu: 'zanaris:tab-app-menu',
    tabShowHomeServer: 'zanaris:tab-show-home-server',
    paneOpenExternal: 'zanaris:pane-open-external',
    paneNotice: 'zanaris:pane-notice',
    worldsRefresh: 'zanaris:worlds-refresh',
    worldsSwitch: 'zanaris:worlds-switch',
    worldsSetDetail: 'zanaris:worlds-set-detail',
    hiscoresLookup: 'zanaris:hiscores-lookup',
    hiscoresOpenSite: 'zanaris:hiscores-open-site',
    chatState: 'zanaris:chat-state',
    chatGet: 'zanaris:chat-get',
    chatSend: 'zanaris:chat-send',
    chatShowRoom: 'zanaris:chat-show-room',
    chatShowSettings: 'zanaris:chat-show-settings',
    chatRoomMenu: 'zanaris:chat-room-menu',
    chatBeginRoomDrag: 'zanaris:chat-begin-room-drag',
    chatDropRoom: 'zanaris:chat-drop-room',
    chatCloseRoom: 'zanaris:chat-close-room',
    chatSaveSettings: 'zanaris:chat-save-settings',
    chatConnect: 'zanaris:chat-connect',
    chatDisconnect: 'zanaris:chat-disconnect',
    chatOpenLink: 'zanaris:chat-open-link',
    chatUserMenu: 'zanaris:chat-user-menu',
    chatOpenPing: 'zanaris:chat-open-ping',
    chatShowPage: 'zanaris:chat-show-page',
    homeServerSetSetting: 'zanaris:homeserver-set-setting',
    homeServerRetry: 'zanaris:homeserver-retry',
    homeServerOpenSaves: 'zanaris:homeserver-open-saves',
    homeServerShowLog: 'zanaris:homeserver-show-log',
    homeServerPickImport: 'zanaris:homeserver-pick-import',
    homeServerImport: 'zanaris:homeserver-import',
    homeServerExport: 'zanaris:homeserver-export',
    homeServerRename: 'zanaris:homeserver-rename',
    homeServerDuplicate: 'zanaris:homeserver-duplicate',
    homeServerDelete: 'zanaris:homeserver-delete',
    homeServerCommands: 'zanaris:homeserver-commands',
    homeServerCopyTo: 'zanaris:homeserver-copy-to',
    homeServerCharacterMenu: 'zanaris:homeserver-character-menu',
    homeServerSectionMenu: 'zanaris:homeserver-section-menu',
    homeServerUseBuild: 'zanaris:homeserver-use-build',
    homeServerDownloadBuild: 'zanaris:homeserver-download-build',
    homeServerRemoveBuild: 'zanaris:homeserver-remove-build',
    shareStart: 'zanaris:share-start',
    shareStop: 'zanaris:share-stop',
    shareCopy: 'zanaris:share-copy',
    shareOpen: 'zanaris:share-open',
    timersStart: 'zanaris:timers-start',
    timersPause: 'zanaris:timers-pause',
    timersReset: 'zanaris:timers-reset',
    timersSave: 'zanaris:timers-save',
    timersDelete: 'zanaris:timers-delete',
    timersRestore: 'zanaris:timers-restore',
    timersSound: 'zanaris:timers-sound',
    timersAlert: 'zanaris:timers-alert',
    serversOpen: 'zanaris:servers-open',
    serversStartup: 'zanaris:servers-startup',
    serversAdd: 'zanaris:servers-add',
    serversRemove: 'zanaris:servers-remove',
    settingsGet: 'zanaris:settings-get',
    settingsState: 'zanaris:settings-state',
    settingsOpen: 'zanaris:settings-open',
    settingsEditServers: 'zanaris:settings-edit-servers',
    settingsTakeShow: 'zanaris:settings-take-show',
    settingsShow: 'zanaris:settings-show',
    appearanceTheme: 'zanaris:appearance-theme',
    appearanceServer: 'zanaris:appearance-server',
    appearanceSaveCustom: 'zanaris:appearance-save-custom',
    appearanceDeleteCustom: 'zanaris:appearance-delete-custom',
    appearanceChoosePicture: 'zanaris:appearance-choose-picture',
    appearancePresetPicture: 'zanaris:appearance-preset-picture',
    appearanceImportTheme: 'zanaris:appearance-import-theme',
    appearanceExportTheme: 'zanaris:appearance-export-theme',
    appearanceEditing: 'zanaris:appearance-editing',
    updatePress: 'zanaris:update-press'
} as const;

/**
 * The tools a window can offer. Five: `guides` stopped being one when an empty
 * pane started showing a launcher that lists this server's links beside the
 * tools, leaving the Guides panel with no separate job, and `timers` joined. A
 * registry is worth it when the list grows. This is the set, not the menu
 * order — which tools a given window offers and in what order is
 * `serverWindow`'s to say, and it is deliberately not spelled out again here:
 * that order already lives in three places that have to be edited together,
 * and a fourth copy sitting in a docstring none of them cross-reference is the
 * one that would go stale first and be believed longest.
 */
export const TOOL_IDS = ['worlds', 'hiscores', 'chat', 'singleplayer', 'timers'] as const;
export type ToolId = (typeof TOOL_IDS)[number];

export interface Rect {
    x: number;
    y: number;
    width: number;
    height: number;
}

/**
 * How the OS frames a window's top row: `windowFrame.ts` decides, and the
 * shell and Settings draw from it.
 */
export interface WindowFrame {
    /**
     * The row stands in for the OS's title bar, which is not drawn: it moves
     * the window, and the theme runs to the window's top edge. On macOS and
     * Windows; Linux keeps the system's bar, which holds its menu bar.
     */
    ownTitleBar: boolean;
    /** How far in from the window's left edge the row's first control must start, to clear the window buttons macOS draws over it. Zero where there are none to clear: off macOS, and in full screen. */
    buttonsInset: number;
    /** Windows draws its window buttons over the row's right end, which the row then ends short of, by their own rect (`topBar.tsx`). On Windows, and not in full screen, where it takes them away. */
    buttonsAtEnd: boolean;
    /**
     * The app menu has no bar of its own here, so a game window's row starts
     * with a button that opens it: on Windows, whose title bar held it.
     * Settings' row draws none — its menu bar was hidden already, and nearly
     * everything in the menu acts on a game window.
     */
    menuButton: boolean;
}

/** The tab bar's update button, the same in every window: main words it (`update.updateButton`), and a press asks about it. */
export interface UpdateButton {
    label: string;
    /** Its tooltip, absent where the label says it all. */
    title?: string;
}

export interface ShellState {
    windowId: number;
    server: ServerDef;
    slot: number;
    /** The window's title, which follows the world. */
    title: string;
    /**
     * What the game pane's header says about the game: the server, its world,
     * its detail and its latency. It sat at the left of the tab bar once, as a
     * read-out where a pinned game tab used to be.
     */
    gameLabel: string;
    /** Where main placed the window's own chrome, relative to its content area, so the shell draws exactly there. */
    rects: {
        tabBar: Rect;
        /** The region the active tab's panes are laid out in: everything below the bar. */
        tree: Rect;
    };
    /** How the OS frames the tab bar, which is the window's title bar on macOS and Windows. */
    frame: WindowFrame;
    /** This window's workspace tabs. Each is a whole arrangement of the same server's things, not a different server. */
    tabs: TabView[];
    /**
     * Every pane of the active tab, in reading order. The shell draws the tool
     * and empty ones and leaves the game and page rects alone — those are
     * native views main has already positioned.
     */
    panes: PaneView[];
    /** The grabbable gaps between them, each already carrying its own pixel range. */
    seams: SeamView[];
    /** Tools this window offers, in the order its menus list them. */
    tools: ToolId[];
    /** Null when the server has one page. */
    worlds: WorldsView | null;
    /** Null when the server offers no hiscores — your home server above all, where a one-player world has nothing to rank. */
    hiscores: HiscoresView | null;
    /** One connection serves every window, so this is the same in all of them. */
    chat: ChatView;
    /** The world this computer runs; null for every other kind of window. */
    homeServer: HomeServerView | null;
    /** Whether that world is shared with a link; null wherever `homeServer` is. */
    share: ShareView | null;
    /**
     * A link to your home server is live and no pane in any tab shows it, so no tab
     * can carry the mark and the bar shows it instead. Main's, from
     * `tabs.sharingWithoutPane`.
     */
    sharingWithoutPane: boolean;
    /** The kit's own update, while there is one to act on and Not Now has not hidden it. */
    update: UpdateButton | null;
    /** This window's clocks. Every window has them: the built-ins are on every server and the player's own are app-wide. */
    timers: TimersView;
    /**
     * The look this window wears — the theme being edited while Settings'
     * editor is open, and otherwise its server's theme or the app's — palette
     * and picture. Resolved in main (`appearance.lookFor`), so the shell only
     * applies it.
     */
    theme: ThemeLook;
}

/**
 * What a game window asks Settings to show: a section, and for Customise in
 * its Theme menu, the editor open on a draft that saves for `forServer`
 * (`appearance.editFromWindow`). Main holds it until Settings takes it, since
 * Settings may not have loaded yet when it is asked for.
 */
export interface SettingsShow {
    section: 'servers' | 'appearance';
    edit: { draft: ThemeDraft; forServer: string | null } | null;
}

/**
 * What the Settings window draws. Its own channel rather than a field on
 * `ShellState`: it is not a game window, and no game window draws any of it.
 */
export interface SettingsState {
    servers: ServersView;
    /** The Appearance section: the app theme, every theme's palette, and each server's own. */
    appearance: AppearanceView;
    /** How the OS frames the row of sections, which is the window's title bar on macOS and Windows. */
    frame: WindowFrame;
}

export interface ZanarisApi {
    shell: {
        /** Null when the calling view is not a server window's shell. */
        get(): Promise<ShellState | null>;
        onState(cb: (state: ShellState) => void): () => void;
    };
    chat: {
        /**
         * Sends a line typed in a pane, to the room that pane shows, which
         * main reads for itself. Text beginning with / is a command: the
         * kit's own are read in main (`COMMAND_HELP`), and anything else goes
         * to the server as typed. Nothing said aloud goes to a channel chat
         * does not have; in one we were kicked from, chat answers it with how
         * to go back and sends nothing. A line that opens a room — /join,
         * /query — opens it from that pane: a chat pane is put on it, and a
         * room panel shows it as the ping does.
         */
        send(paneId: string, text: string): Promise<void>;
        /** A tab in a chat pane's row, picked: that pane on the room and on its conversation, in one step. Main refuses a room the row does not list. */
        showRoom(paneId: string, room: string): Promise<void>;
        /** Chat's pane on its Settings page, found or added: for a room panel that has no nick to connect as. */
        showSettings(): Promise<void>;
        /**
         * Raises a room tab's menu — Open Right, Open Below and Open in New
         * Tab — at a point in the window. Native and built in main, like the
         * pane menus. Resolves when it closes. Coordinates are the window's.
         */
        roomMenu(paneId: string, room: string, x: number, y: number): Promise<void>;
        /**
         * Starts dragging a room's tab out of its row. Main hides every native
         * view until the drag ends, as for a header drag, and resolves with
         * where a panel for the room would land on each pane's edges: the
         * centre is always null. Null when main refuses the room. A drag
         * ends with `dropRoom`, or with `panes.endDrag`.
         */
        beginRoomDrag(room: string): Promise<DropTargets | null>;
        /**
         * Puts a panel for the dragged room on `to`'s `zone` edge and ends the
         * drag in the same step. Main asks again whether the drop is allowed,
         * and changes nothing but the drag when it is not. The window grows
         * for the new pane as for Split Right, so the panel is the size the
         * preview drew, but it and the game may sit further right or lower.
         */
        dropRoom(room: string, to: string, zone: DropZone): Promise<void>;
        /**
         * Leaves a channel for the rest of the session. The saved auto-join
         * list is not touched, so an auto-join channel comes back on the next
         * connect. Main refuses Status, which is not a channel.
         */
        closeRoom(channel: string): Promise<void>;
        /**
         * Saves the Settings form and applies what it can to the connection as
         * it is. Resolves to null when saved, or to why it was refused — main
         * checks the form again, whatever the shell already checked.
         */
        saveSettings(save: SettingsSave): Promise<string | null>;
        /** Connects with the saved settings, and remembers to connect on the next launch. */
        connect(): Promise<void>;
        /** Says goodbye and stays offline, this launch and the next, until connect. */
        disconnect(): Promise<void>;
        /** Opens a link from the log in the system browser. Main reads it again, and opens only http and https. */
        openLink(url: string): Promise<void>;
        /** Opens the room of `ChatView.ping`: its panel in this window, or chat's pane on it, beside the game or in a tab of its own. */
        openPing(): Promise<void>;
        /** Puts one chat pane on its Settings page or on the conversation. Main keeps the page, since a pane on Settings is chat out of sight. */
        showPage(paneId: string, page: ChatPage): Promise<void>;
        /**
         * Shows the menu for someone's name at a point in the window, and does
         * what was chosen that main can, as though typed in the pane it was
         * raised from: a whois answer lands in that pane's room. Resolves to
         * the choice, so the shell can do the rest — a mention goes in its
         * message box — or null.
         */
        userMenu(paneId: string, nick: string, x: number, y: number): Promise<UserAction | null>;
    };
    worlds: {
        refresh(): Promise<void>;
        /** Loads the given world in this window. Logs the player out. */
        switch(world: number): Promise<void>;
        /** Reloads the current world at the given detail. */
        setDetail(detail: Detail): Promise<void>;
    };
    hiscores: {
        /** Looks a player up on this window's server. One request per press: these servers rate-limit. */
        lookup(name: string): Promise<void>;
        /** Opens the server's own hiscores page. */
        openSite(): Promise<void>;
    };
    panes: {
        /** Splits the named pane, putting an empty pane showing the launcher in the new half. */
        split(paneId: string, axis: 'x' | 'y'): Promise<void>;
        /**
         * Closes a pane. Closing the tab's last pane empties it rather than
         * closing the tab: with the game an ordinary pane, a close that
         * cascaded pane to tab to window would turn one keystroke into a
         * disconnect.
         */
        close(paneId: string): Promise<void>;
        /**
         * Puts something in a pane. Main checks a `page` bookmark against this
         * window's own catalog links and refuses anything else — there is no
         * address box, so the shell has no business naming an arbitrary page —
         * and moves the `game` rather than placing a second, which is
         * unrepresentable. A `room` is judged by `readRoom`, and refused on
         * any tool but chat.
         */
        setContent(paneId: string, content: PaneContent): Promise<void>;
        focus(paneId: string): Promise<void>;
        /**
         * Starts a header drag from `from`. Main hides every native view until
         * the drag ends, because the shell cannot draw a drop target over a game
         * or a page — those views sit above it. Nothing reloads: this is the
         * same hiding a tab switch does.
         *
         * Resolves with every drop the drag could make: for each other pane and
         * each zone, the rect the dragged pane would be drawn at, or null where
         * that drop is refused. Null when the active tab has no such pane.
         */
        beginDrag(from: string): Promise<DropTargets | null>;
        /**
         * Drops the dragged pane on `to`. The centre swaps the two panes; an
         * edge moves the dragged pane beside `to`, splitting it on that side.
         * Ends the drag in the same step, so the views come back already where
         * the drop put them. Main asks again whether the drop is allowed and
         * changes nothing when it is not.
         */
        drop(from: string, to: string, zone: DropZone): Promise<void>;
        /** Ends a drag without dropping, a header's or a room's (`chat.beginRoomDrag`): Escape, a cancelled pointer, or a release over nothing that takes a drop. */
        endDrag(): Promise<void>;
        /**
         * Drags a seam to a pixel position. Resolves with the position main
         * actually applied, after its own clamp — including when the request
         * landed where the seam already was, so a caller sitting at a boundary
         * always learns the true number rather than trusting its own guess.
         */
        setSeam(splitId: string, index: number, px: number): Promise<number>;
        /** Gives one split's children equal shares. Repeated splitting halves each time, so this is what answers "make these the same size". */
        evenOut(splitId: string): Promise<void>;
        /** The focused page pane's toolbar. */
        go(where: 'back' | 'forward' | 'reload'): Promise<void>;
        /** A button on a pane's notice (`PaneView.notice`): reload what stopped, wait for what hung, or close the pane. */
        notice(paneId: string, action: 'reload' | 'wait' | 'close'): Promise<void>;
        /**
         * Raises the pane menu, for a right-click the shell saw. Main builds it
         * — a right-click on a game or a page never reaches the shell, so the
         * menu has to exist there anyway, and one menu is the only way all
         * three kinds of pane offer the same one. Coordinates are the window's,
         * which is what the shell's own are.
         */
        contextMenu(paneId: string, x: number, y: number): Promise<void>;
        /**
         * Raises a pane header's dropdown: Split Right and Split Down, each a
         * list of what the new half could hold, then Replace With, built in
         * main from the same list the launcher shows. Native for the
         * same reason the gesture menu is — a header sits directly over a
         * native view in a game or page pane, and a list the shell drew would
         * open behind it.
         */
        contentMenu(paneId: string, x: number, y: number): Promise<void>;
        /** A new workspace tab, holding one empty pane. */
        newTab(): Promise<void>;
        /** Closes a tab and everything in it, asking first when the game is in it. Closing the last one closes the window. */
        closeTab(tabId: string): Promise<void>;
        selectTab(tabId: string): Promise<void>;
        /**
         * Raises a tab's menu, for a right-click on it, which is Close Tab.
         * Setups moved to the tab bar's Setups menu. Native and built in main
         * like the pane menus. Coordinates are the window's.
         */
        tabMenu(tabId: string, x: number, y: number): Promise<void>;
        /**
         * Raises the tab bar's Add pane menu: everything a new pane could hold.
         * Choosing one adds a column down the active tab's right edge, or goes
         * to the pane in this tab already holding it. Native and built in main
         * like the pane menus, since it drops down over native views.
         * Coordinates are the window's.
         */
        addPaneMenu(x: number, y: number): Promise<void>;
        /**
         * Raises the tab bar's Setups menu: the built-in setups, the saved
         * ones, and saving the active tab as one. Choosing a setup replaces
         * the active tab's panes and, when the setup holds the game and has a
         * size, sizes the window around the game. Native and built in main
         * like the pane menus. Coordinates are the window's.
         */
        setupsMenu(x: number, y: number): Promise<void>;
        /**
         * Raises the tab bar's Theme menu: every theme, ticked where this
         * window's server wears it, Just for the server, Customise and All
         * Themes. A choice acts in main, as View > Server Theme's do — the
         * shell never calls an appearance handler. Native and built in main
         * like the pane menus. Coordinates are the window's.
         */
        themeMenu(x: number, y: number): Promise<void>;
        /**
         * Raises the menu under the server button at the start of the tab
         * bar: every server in the list, a pick opening a new window of it,
         * and Manage Servers. Native and built in main like the pane menus.
         * Coordinates are the window's.
         */
        serversMenu(x: number, y: number): Promise<void>;
        /**
         * Raises the More menu, which stands in for Setups, Theme and Add
         * pane in a bar too narrow for them: each a submenu holding what its
         * button's menu holds. `whole` when the server button and the gear
         * have folded into it as well, which adds the server's menu first
         * and Settings last. Native and built in main like the pane menus.
         * Coordinates are the window's.
         */
        moreMenu(x: number, y: number, whole: boolean): Promise<void>;
        /**
         * Raises the application menu — File, Edit, View, Window and Help —
         * from the ≡ that starts the tab bar where the window has no menu bar
         * of its own (`WindowFrame.menuButton`). The menu is the one the
         * shortcuts belong to. Coordinates are the window's.
         */
        appMenu(x: number, y: number): Promise<void>;
        /**
         * The bar's Sharing button, shown while a link is live and no pane
         * shows Home server: opens its pane as a column down the active tab's
         * right edge, or in a new tab of its own when there is no room for one.
         */
        showHomeServer(): Promise<void>;
        /** Opens one of this server's links in the system browser instead of a pane. Refused, like `setContent`, for anything that is not one of them. */
        openExternal(url: string): Promise<void>;
    };
    homeServer: {
        /** Changes one of the world's settings. Asks first when the world is running, since the change restarts it. */
        setSetting<K extends keyof HomeServerSettings>(key: K, value: HomeServerSettings[K]): Promise<void>;
        retry(): Promise<void>;
        openSaves(): Promise<void>;
        showLog(): Promise<void>;
        /** Opens a file dialog and reads the save picked. Null when the dialog was cancelled. */
        pickImport(): Promise<ImportPick | null>;
        /**
         * Files a picked save under a name. Main checks the name and reads the
         * file again, and asks first when that replaces a character or the
         * world is running.
         */
        importAs(token: string, name: string): Promise<CharacterOutcome>;
        /** Copies a character's save to where a save dialog says. */
        exportCharacter(name: string): Promise<CharacterOutcome>;
        /** Asks first when that replaces a character or the world is running. */
        rename(from: string, to: string): Promise<CharacterOutcome>;
        /** Asks first when that replaces a character or the world is running. */
        duplicate(from: string, to: string): Promise<CharacterOutcome>;
        /** Moves a character's save to the system trash, after asking. */
        remove(name: string): Promise<CharacterOutcome>;
        /** Copies a character into another revision's world, after asking. Never replaces one there. */
        copyTo(name: string, revision: number): Promise<CharacterOutcome>;
        /**
         * Raises a character's menu at a point in the window. It only asks:
         * resolves with the choice, for the shell to carry out through the
         * calls above, or null when it was dismissed or the character is gone.
         */
        characterMenu(name: string, x: number, y: number): Promise<CharacterAction | null>;
        /** Raises the menu of sections a narrow tool shows in place of its tabs, with `open` ticked. Null when it was dismissed. */
        sectionMenu(open: HomeServerSection, x: number, y: number): Promise<HomeServerSection | null>;
        /**
         * Makes a build line the one the world runs, downloading it first if it
         * is not here. Asks first when the world is running, since it restarts.
         */
        useBuild(id: string): Promise<void>;
        /** Downloads a line's build. The button that calls this says what and how big. */
        downloadBuild(id: string): Promise<void>;
        /** Deletes a line's build after asking. Resolves with why not when it could not, else null. */
        removeBuild(id: string): Promise<string | null>;
        /**
         * The content's debug procs, from the selected build's COMMANDS.json.
         * Null when that build has none, or is not downloaded. Asked for by the
         * Commands section once per build rather than carried in ShellState:
         * some 250 entries that change only with the build, which the shell
         * state would push to every window on every layout.
         */
        commands(): Promise<CommandRef[] | null>;
    };
    share: {
        /** Asks first: to download cloudflared if it is not here yet, then to share. */
        start(): Promise<void>;
        stop(): Promise<void>;
        /** Main copies the link it holds; the renderer never supplies one. */
        copyLink(): Promise<void>;
        /** Opens the link in the system browser, to see what friends see. */
        openLink(): Promise<void>;
    };
    update: {
        /** The tab bar's update button: main asks, in a dialog on this window, what it should do. */
        press(): Promise<void>;
    };
    timers: {
        start(id: string): Promise<void>;
        pause(id: string): Promise<void>;
        /** Back to the beginning, and running. */
        reset(id: string): Promise<void>;
        /** Saves a clock for every window. Resolves with what main refused it for, or null once it is saved. */
        save(input: TimerSaveInput): Promise<string | null>;
        /** Custom clocks only. Resolves like `save`. */
        delete(id: string): Promise<string | null>;
        /** Built-ins only: clears the player's changes. Resolves like `save`. */
        restore(id: string): Promise<string | null>;
        /** The alert sound's bytes: the one bundled sound every alert plays. Null when the caller is not a server window's shell. */
        sound(): Promise<Uint8Array | null>;
        /** Main asking this window to play the alert. Returns an unsubscribe. */
        onAlert(cb: (alert: TimerAlert) => void): () => void;
    };
    servers: {
        /** Opens a new window on this catalog entry. */
        open(id: string): Promise<void>;
        /** Whether a launch opens this entry. */
        setStartup(id: string, on: boolean): Promise<void>;
        /** Null when it was added; a sentence saying why not otherwise. */
        add(input: NewServerInput): Promise<string | null>;
        remove(id: string): Promise<string | null>;
    };
    settings: {
        /** Null when the calling page is not the Settings window. */
        get(): Promise<SettingsState | null>;
        onState(cb: (state: SettingsState) => void): () => void;
        /** Opens the Settings window, or brings the open one forward. */
        open(): Promise<void>;
        /** Opens `servers.json` in whatever the system opens it with. Safe with the kit running: it is re-read on focus. */
        editServers(): Promise<void>;
        /**
         * What a game window last asked Settings to show, taken: main answers
         * it once and clears it, and answers null before the page has
         * finished loading, or to anything but Settings.
         */
        takeShow(): Promise<SettingsShow | null>;
        /** Main saying there is something to take. Returns an unsubscribe. */
        onShow(cb: () => void): () => void;
    };
    appearance: {
        /** The app theme. Settings only: main ignores it from anywhere else. */
        setTheme(id: string): Promise<void>;
        /** A server's own theme, or null to follow the app. Settings only. */
        setServerTheme(serverId: string, id: string | null): Promise<void>;
        /** Saves the editor's theme: a new one when its id is null. Answers its id, or why not. Settings only, as is everything below. */
        saveCustom(draft: ThemeDraft): Promise<{ id: string } | { error: string }>;
        /** Asks in a dialog of main's, naming who wears it, then deletes. True when it went. */
        deleteCustom(id: string): Promise<boolean>;
        /** A picture from a file, picked in a dialog of main's and stored: its name — a hash, never a path — or why not, or null when cancelled. */
        choosePicture(): Promise<{ picture: string } | { error: string } | null>;
        /** One of the kit's own pictures, by its id, stored as a chosen file is: its name, or why not. Null from anywhere but Settings. */
        presetPicture(id: string): Promise<{ picture: string } | { error: string } | null>;
        /** A theme file, picked in a dialog of main's, added as a new theme: its name, or why not, or null when cancelled. */
        importTheme(): Promise<{ name: string } | { error: string } | null>;
        /** Writes the editor's theme, saved or not, to a file the player picks. Null when written or cancelled; otherwise why not. */
        exportTheme(draft: ThemeDraft): Promise<string | null>;
        /**
         * The theme being edited, reported on every change while the editor
         * is open and as null when it closes. Every window wears it until
         * then; nothing is kept until Save. Settings only.
         */
        editing(report: Editing | null): Promise<void>;
    };
}
