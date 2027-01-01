# Zanaris Kit for 04scape

An Electron client that opens several 04scape servers at once, one window per
server, where every window knows which server it is running and can hop
between that server's worlds.

**Status: test releases (0.9.x) for a few players, on the way to 1.0.** Each
window is a tree of panes — the game, a reference page and any tool, split
left/right or up/down, every seam dragging — with workspace tabs, setups you
can save and hand to someone else, themes with pictures, chat, and your home
server, which friends can join by link. The layout's design is in
`docs/superpowers/specs/2026-09-12-panes-and-tabs-design.md`; the other specs
and the plans are beside it under `docs/superpowers/`.

## Download

Installers for macOS, Windows and Linux are on the
[releases page](https://github.com/Zanaris-rs/Zanaris-kit/releases/latest):
`Zanaris-Kit-<version>-universal.dmg`, `Zanaris-Kit-Setup-<version>.exe` and
`Zanaris-Kit-<version>.AppImage`.

The builds are not signed with a developer certificate, so each system asks
once before running something it cannot attribute:

- **macOS.** Open the DMG and drag Zanaris Kit to Applications. The first
  launch is refused with "Apple could not verify". Open System Settings >
  Privacy & Security, scroll to the message about Zanaris Kit, and choose
  **Open Anyway**. It asks once more; after that it opens like any app.
- **Windows.** Run the installer. SmartScreen says "Windows protected your
  PC": choose **More info**, then **Run anyway**. It installs for your user
  only and needs no administrator password.
- **Linux.** `chmod +x Zanaris-Kit-<version>.AppImage` and run it. If it
  complains about FUSE, install `libfuse2` from your distribution. On Ubuntu
  24.04 it may instead refuse to start with a sandbox error, because AppArmor
  there restricts unprivileged user namespaces: run it once with
  `--no-sandbox`, or allow them with
  `sudo sysctl kernel.apparmor_restrict_unprivileged_userns=0`.

The kit updates itself. It looks for a newer release as it starts, every
six hours after, and when you bring it back to the front or wake the
computer if it last looked half an hour ago, and Check for Updates… (in the
Zanaris Kit menu on macOS, Help elsewhere) looks straight away. A newer one
puts a button in the tab bar, or in the Zanaris window's top bar beside
Theme, which downloads it when you say so; it installs the next time you quit,
or at once from Restart to Update. It never restarts on its own. A copy that
can't replace itself — run from the disk image, or from a folder it can't
write to — says so and offers the release page instead. Set
`ZANARIS_NO_UPDATE_CHECK=1` to turn the automatic checks off.

### Reporting a problem

**Help > Report a Problem…** opens a new
[issue](https://github.com/Zanaris-rs/Zanaris-kit/issues) in your browser with
three questions to answer and, underneath, the kit's version, Electron's and
your system's — nothing else, no server, nick or path. That line is in the
link, so GitHub sees it as the page opens; the issue itself is filed only when
you press Submit. The version is also in the About panel: Zanaris Kit > About
Zanaris Kit on macOS, Help > About Zanaris Kit on Windows, Help > About on
Linux. A release has no Developer Tools; a build run from source does, in the
View menu.

## The Zanaris window

A launch opens the **Zanaris window** first: zanaris.rs's own app, `/play`,
the same page a browser shows at zanaris.rs, loaded live. The kit does not
keep a copy of the app's look or its tools; it shows the site's, so the two
are identical and stay so, a change to the site reaching the kit the moment
it deploys. File > Zanaris, the dock menu, and New Window with no game
window in front open it, or bring the open one forward; there is one, since
it holds the game. Where it was left is kept in `zanaris-window.json` in the
profile.

The kit adds only what a browser cannot give the app, through a bridge the
page finds as `window.zanarisKit` and only on the app
(`src/preload/app.ts`, rules in `src/main/appRules.ts`):

- **Your home server is a world.** The app's Worlds lists Home server, on
  this computer, beside the site's worlds; switching to it starts the world
  the kit runs (see Home server below) and frames its client as any world's,
  and switching away or closing the game lets it stop. A missing build is
  downloaded from the game's pane; its characters, commands and builds are
  the kit's own Home server window, which the Zanaris menu opens.
- **Links off the app open in the system browser**, as the answer to a press.
- **Closing asks while the game runs**, in the kit's own words, where a
  browser would ask in its own.
- **The kit's own update** shows as a button in the app's top bar, beside
  Theme, where a game window has it in its tab bar, and opens the same
  dialog.
- **Reload (Cmd/Ctrl+R) and zoom** act on it alone, as a browser's keys do.
- **Offline**, it shows the kit's own page, which tries again on its own and
  opens Home server, which needs no connection.

A development run opens a local copy of the site with
`ZANARIS_APP_URL=http://localhost:3000/play`; only loopback and zanaris.rs
are honoured.

The kit's own game windows, below, are still there for every other server in
the catalog, and for Zanaris's client on its own. A launch opens what is
ticked in Settings' Servers, where Zanaris is ticked to start with; Zanaris's
tick is the Zanaris window, and any other server ticked opens its game window
beside it.

## What it does

There are game windows, and one Settings window for the app; new game windows
come from the **server button** at the start of every window's tab bar, from
the **File menu**, from Settings' Open buttons, and at launch from the servers
ticked there. The server button is named after its window's server, and its
menu lists the catalog, each server with how many windows of it are open: a
pick opens a new window of it, and Manage Servers… opens Settings on Servers.
New Window (Cmd/Ctrl+N) opens another window of the focused window's server,
and New Window For lists the catalog too. On macOS the
app keeps running with no windows and the dock menu opens one; elsewhere
closing the last window quits, since the menu lives in the window.

The catalog lives in **Settings**, one window for the whole app, opened from
the gear at the right of every window's tab bar or from Settings…
(Cmd/Ctrl+,); opening it again brings the open one forward rather than making
another. It has two sections, Servers and Appearance, which holds the themes
(see How it looks). Its Servers section lists every server with how many of its windows
are open, an Open button that starts another, and a checkbox for whether a
launch opens it: tick two servers and relaunching opens both. A launch always
opens one — Zanaris, which a launch shows as the Zanaris window, or the
catalog's first entry once Zanaris is removed — when nothing else is
chosen, so that one starts ticked, and the last box ticked cannot be unticked
until another is. The same section adds a server through a short form and
removes one, after asking, since the address and notes typed into it go with
it — except the handful the kit ships with, which nothing in the app can put
back once gone, so it does not offer to take them out. Below the list,
Edit server list… opens `servers.json` itself, for the fields no form here
exposes — a server's worlds source, its bookmarks, its map — and the kit
re-reads that file whenever a window regains focus, so it is safe to edit with
the kit running. Settings opens when you ask for it and never on its own. It is a window
rather than a pane or a popover because the game is a
native view drawn above the tab bar's own page, so anything that page drew
over the game would sit underneath it.

A **server window** is bound to one catalog entry for its whole life. The game
pane's own header reads "Lost City · W5 · low · 43 ms": the server, the world,
the detail level and the latency to that world's host, measured as the game
loads and every fifteen minutes while it is open — every probe is a connect to
somebody else's server, and every open kit makes them. It is the window's fact
rather than the pane's — one server, one game — and it sat at the left of the
tab bar for exactly that reason, until it became
clear that a read-out nobody can place is a read-out nobody reads. Beside the
game it describes, it is obviously about the thing under it, and the bar is left
to tabs. The first of the server's tools is **Worlds**, opened from **Add pane**
at the right end of the tab bar like everything else a pane can hold. What it
shows is Low / High detail, then every world with region, players online, members or free, and
latency, the current world marked — measured as the pane opens and every
fifteen minutes while it stays open, or now with Refresh. Choosing a world
loads it in the same window; flipping detail reloads the current world. The world and detail you
chose are remembered per server; the next window for that server opens there.

Either switch asks first. The dialog names where you are going and says that,
if you are in game, you'll be logged out. Switch goes, Cancel changes nothing. The dialog carries a "don't ask again" checkbox, and ticking
it is reversible from View > Warn Before Logging Out, which shows the
current setting and covers closing the game as well.

Opening the same server twice gives the second window its own storage
partition (`persist:server:<id>:2`) and the title "Lost City — World 5 (2)",
so two accounts on one server never share cookies or client prefs. Slot
numbers are reused once a window closes.

**View > Always on Top** pins the window you are in above other apps, so the
game stays visible while you are reading something outside the kit. It pins
the focused window rather than all of them — four windows all claiming the top
is four windows covering whatever each was pinned above — and the checkbox
follows focus, so it reads the window in front of you and is greyed out when
none is. What is remembered is simply the last thing you asked for: windows
opened after it, and the next launch, start pinned or unpinned to match.

**Hiscores** is the other server tool, offered for the three remote
servers only — a one-player world has nobody to rank, so your home server never
gets it. A name box and a Look up button sit above a Skill · Rank · Lvl · XP
table; the lookup fires on submit, never on a keystroke, since Lost City
rate-limits after a handful of requests inside a minute and typing a name would
spend that budget before you finished it. Overall comes first and is picked out
in gold, then whatever skills the server actually sent — Lost City Labs runs a
later revision than 274 and returns Slayer and Farming rows 274 never will, so
the table shows exactly what a lookup handed it rather than a fixed list. A
name nobody holds gets its own message instead of an empty table or a raw
error, and a 429 gets the same plain rate-limiting sentence wherever it comes
from. Lost City's raw API carries xp with one extra digit of precision, a
genuine tenth the client keeps internally; main's parser floors it away before
the panel ever sees it, matching the whole numbers Zanaris and Labs already
send, which is the one place comparing the panel against the raw API will look
wrong without being wrong. The **Full hiscores** link at the foot opens the
server's own page in your system browser rather than in the reference pane —
the pane shows the server's own curated links and refuses anything else, so its
icon and tooltip say where the link goes rather than leaving a new window to
explain itself.

**Timers** is in every window. It holds countdowns, which run down to 0:00, and
timers, which count up. Every clock has a threshold, a volume and AFK mode. A
countdown alerts when it has that much left and then holds at 0:00; a timer
alerts once when that much has passed and keeps counting. An alert is a silent
system banner — shown only when the window is not the one in front — and a
sound the kit plays at the clock's volume, since a banner's sound cannot have
its volume set. The sound is the same on every platform:
`static/sounds/alert.wav`, `confirmation_002` from
[Kenney's Interface Sounds](https://kenney.nl/assets/interface-sounds) (CC0),
made 6 dB louder with a limiter so it carries over the game. The system's own
alert sound was tried first and was too quiet.

The time is the largest thing in each row, with the clock's name, its kind and
AFK mode small above it and Start or Pause, Reset and Edit as small glyphs beside
it. One button in the pane is gold at a time — Add, or Save while a form is open —
and the rest are quiet.

Every server comes with two countdowns. **AFK** is 90 seconds with a 15-second
threshold and AFK mode on: a click or key anywhere in the game pane starts it
again, and a world switch sets it back to waiting for the next input. That is
close to the client's own idle timer but not the same. The client counts mouse
movement too, which the kit does not, so the warning can come early. But the
client counts only input on the game's own picture, so a click beside the game,
on the page around it, restarts the countdown without resetting the client's
idle timer, and then the warning can come late: click the game itself.
**Thieving** is five minutes with a 30-second threshold, for an npc that
despawns when it has not moved for that long; press Reset when it moves. Both
can be edited and restored to their defaults. Clocks you add are yours
everywhere, in every server's windows; the clocks themselves run per window,
since each window is its own login, and they keep running with the pane closed.

While the game's tab has no Timers pane — closed, or left in another tab — the
game pane's header carries the clocks instead, after the world and the latency:
each one running, and each countdown holding at 0:00, with its name and its
digits in the pane's colours. So an alert that sounds has something on screen
to have come from. They are only shown there; the hint under the pointer says
when each one alerts, and the Timers pane is where one is started, paused,
reset or changed. They take only the room the header has to spare, so the
world and the latency read as they always did, and a header too narrow for all
of them drops whole clocks from its end.

**The launcher** is the way into the reference pages, and it is what an empty
pane shows. It lists this server's links, in order — for Lost City: Forums,
Coordinates, Clue Help, Puzzle Solver, World Map, Markets, Quest Guides, Skill
Guides, Skills Calculator, Bestiary and Item Database; for Zanaris the nine of
those that are not Lost City's own forums and prices; for Lost City Labs and
your home server nothing — alongside the tools this window offers and the game.
Clicking one fills the pane you are looking at. Split first and you fill the new
half instead, which is how two pages end up side by side.

There is one game per window and there always will be: two of them side by side
would read as an endorsement of multi-boxing, and the window has one storage
partition and one login. So the launcher's game entry **moves** the game rather
than offering a second — it says "Move game here" when the game is somewhere
else, in this tab or another, and the pane it leaves shows the launcher. That
costs nothing: the view is repositioned, never reloaded, so a move keeps you
logged in exactly as dragging a seam does. Only a window whose game pane has
been closed pays a fresh login, and that is the close doing it rather than the
move.

There is no Guides tool any more. A chooser inside the pane it is about to fill
is a shorter path than a panel that opens somewhere else and puts the page
somewhere else again.

Each tab keeps its own live view for as long as it is open, so switching
between them is instant and nothing reloads — a half-filled coordinate
lookup, a map panned to where you are standing and a drop table scrolled to
the right row are all still there when you come back to them. A page pane's
header carries back, forward and reload and no address box: it browses freely
within the hosts that server allows, and a link off them opens in your system
browser instead — when you clicked it, one link per click. A page can no more
open your browser on its own than it can leave its hosts: a `window.open`
nobody pressed for goes nowhere, and an ad's frame redirecting stays in its
frame rather than opening a tab. Every seam drags, on both axes, and the
pane before a seam — the one to its left, or above it — is the one that grows
as you push the seam away from it.

**Home server** needs no one else's server: File > New Window For > Home server
starts a world on this computer. The kit does not carry the server itself. The
first time, the window offers to download it — a build of Lost City, about
50 MB, from the kit's own releases on GitHub, checked against a digest this
version of the kit carries before anything runs. There is no account and
nothing to sign up for — any name typed at the login screen becomes a
character, and its saves live in the app's own data folder, one world per game
revision: `Application Support/zanaris-kit/homeserver/worlds/274/data/players/main`
on macOS, `%APPDATA%\zanaris-kit\homeserver\worlds\274\...` on Windows,
`~/.config/zanaris-kit/homeserver/worlds/274/...` on Linux. The Home server
tool says what the world is doing, and has five sections. **World** holds what the kit
writes into the world's configuration: Cheats, which turns the engine's
developer commands on for the whole world; an XP rate of 1×, 2×, 5× or 10×; and
Members, which off makes it a free world. Each change restarts a running world,
so it logs you out and asks first. **Characters** lists every save with its
combat level, total level and play time, and imports, exports, renames, copies
and deletes them, the last four from a menu a click or a right-click on a
character opens; a deleted character, or one another replaces, goes to the
system trash. The game writes a save when you log out and every 15 minutes.
**Commands** lists what cheats unlock: the content's debug procs, typed
`::~name` in the chat box, and the engine's own `::` commands. The game cannot
paste, so the list is there to read and type from. **Builds** lists the builds
this kit knows — Lost City 274, and Lost City 289, which Lost City itself marks
as for developers — and downloads, switches between and removes them. Each
revision keeps its own characters: switching from 274 to 289 starts with none,
and switching back finds them again. A character's Copy to rev copies it across,
after saying the other game may read it differently, since a save holds items
and progress from the game that wrote it. **Sharing** shares your home server
with a link; see Sharing your home server below.

Your home server is not a live one, and it does not pretend to be: the RuneScape
Guide will offer to skip the tutorial, whether cheats are on or off and however
many characters you start. That is deliberate. Nobody should have to redo the
tutorial on their own machine to get to the game, and a world that only you, and
whoever you share it with, can reach has nothing to protect by making them. What
the Cheats switch controls is the staff level the world gives you and everyone
you share it with: it turns the developer commands on, and with them the few
things the game does differently for staff — random events, for one, stop.

**Sharing your home server.** The Home server tool's Sharing section lets
friends join your home server from a browser. Share downloads Cloudflare's tunnel
program the first time — 19 to 55 MB depending on the system, from Cloudflare's
own GitHub release, checked against a digest pinned in the kit — then opens a
free Cloudflare quick tunnel, which needs no Cloudflare account. Once the link
works from the internet, which takes from a few seconds to about a minute, the
kit shows it: a `https://<words>.trycloudflare.com/rs2.cgi` link to copy. A link
that has not worked within two minutes ends the share, with Try again. Until
then the kit asks only Cloudflare's own nameservers about the link: an ordinary
resolver that asks too early can go on saying it does not exist for half an
hour. The kit asks before
the download and before every share. The link lasts until you stop sharing,
close the last window for your home server, or quit. Restarting the world, which any
change in World does, keeps it: friends reload once the world is back. Each new
share gets a new link.

The link is the only lock. A world on this computer checks no passwords, so
anyone holding the link can log in as any character, yours included, and has
cheats whenever you have them on. The kit says so before it shares and, above
whichever section is open, for as long as it does. Friends join with the web
client only. Cloudflare offers quick tunnels for testing, with no uptime promise
and a cap of 200 requests in flight at once, which a ten-player world stays well
under.

Nothing but two stylesheets is injected into a game page — one for its layout
(Layout, below) and one for its theme (How it looks) — and no preload or
main-world code. The page that runs is byte-for-byte the page the server
served. A modified client is
both the most detectable thing we could ship and the most likely to be against
server policy. LostKit 2 injects a preload for its screenshots, zoom and AFK
detection; everything equivalent here is done from main or not at all.

## Chat

Chat is one IRC connection for the whole app, not one per window: it stays up
while you open and close game windows, and every window lists the same rooms.
Which room a chat pane shows is that pane's own, so two chat panes, in one
window or in two, can sit on two different rooms. It connects to SwiftIRC over
TLS, the network LostHQ's community actually uses, and joins the channels on
its auto-join list: `#2004scape, #LostHQ, #Zanaris` until you change it.

A chat pane's tabs are **Chat settings**, drawn as a gear, **Status**, then one
per channel or private conversation in the order they were opened. A tab's
unread count is gold when a line in it is for you, naming you or said to you
alone, and cream when none is:

- **Chat settings** can't be closed. It has the nickname, an optional NickServ
  password, the auto-join list, the ignore list, whether mentions raise a
  system notification, and Connect or Disconnect.
- **Status** is where the server talks to you. It shows the welcome, the
  message of the day, notices and anything refused. It can't be closed either.
- **A private message opens a tab** named for whoever sent it, and `/query
  nick` opens one yourself. A notice never opens one, so NickServ's answers
  stay in Status. The tab follows its person through a nick change. Twenty is
  the most: past that, a message from someone new lands in Status, marked pm,
  until you close one.
- **Every channel has its own close.** Closing a tab leaves that channel for
  the session, and `/join` joins one for the session. Only Chat settings changes the
  saved list, and each Connect joins that list again.
- **The nick works the same way.** A `/nick`, the underscore added to a taken
  nick, or a services rename to a guest nick lasts until the connection drops:
  every connection, a reconnect included, starts from the saved nick. A saved
  nick the server refuses — taken, with its three underscored tries, or not
  one it will take at all — stops chat with a message rather than retrying,
  and Connect tries again. Chat settings shows the saved nick and, while they
  differ, what the connection is called.
- **Disconnect is remembered.** A kit you disconnected stays offline on its
  next launch until you press Connect.
- **The NickServ password** is sent when the server welcomes you, as
  `IDENTIFY <saved nick> <password>`, so a password with spaces works and the
  right account is identified even under a fallback nick. It goes out before
  the joins. Services may still confirm after them, so a registered-only room
  can refuse; that refusal shows in Status.
  - It is sealed by the system's own secret store (Electron's `safeStorage`)
    rather than written into `state.json` in the clear.
  - The chat pane is never given it back.
  - Where there is no real store, such as Linux with no keyring, it is kept only
    until you quit, and Chat settings says so.

Inside a channel, each line carries the time it arrived, with the full date in
its tooltip. The log has the pane to itself: nothing sits between it and the
tabs. Two buttons at the end of the tab row change what fills its space.
**People**, with the count on it, shows or hides the user list. **ⓘ** swaps
the log for the channel's info: the topic in full with its links, who set it
and when, how many are in, the modes, and when the channel was made. The user
list is ranked first and named second: owners, admins and ops in gold,
half-ops in orange, voices in green. Each nick has the same colour as in the
log. Another channel, or a line you send, brings the log back.

People coming and going is folded: a run of joins, parts, quits and renames is
one faint line, "3 joined, 2 left", which opens to the lines on a click. Coming
back to a room where something arrived while you were away draws a gold **New**
rule above the first line you missed, until you leave it again. Reading is per
room: a room is read while the tab in front of some window has a chat pane
showing it or a panel holding it. Out of sight counts as away, even for the
room a chat pane was left on. With that pane closed, behind another tab, or on
its Chat settings page, the room counts what arrives like any other, and the
rule marks it once the room is on screen again. What you have half-typed stays
with the room you typed it in, and goes with it into a panel.

Click a name, in the list or the log, for a menu: message them, mention them,
look them up, or ignore them. Ignoring hides someone's messages, notices and
invites, and lasts across launches; `/ignore` and `/unignore` do the same from
the message box. Links in a line open in your browser, http and https only,
and a channel name joins it, which is how an invite is accepted. Tab finishes
a nick, a channel or a command, and pressing it again moves to the next match.
Up and Down bring back what you sent. A slash at the start of the box lists
the commands, with what each takes and does, narrowing as you type: Up and
Down move through them, Tab takes one, and so does Enter, unless you have typed
a whole command that needs nothing more, which Enter sends. Once the command
is taken, a line above the box says how it is used. While the kit is in the background, a
line that names you or a private message raises a system notification, unless
Chat settings turns them off — at most one every five seconds, and one a minute
from any one person.

Chat is a pane like anything else: drag its header to wherever you want it, drag
its seams, close it. A new window opens with it already there, in a pane below the game,
unless another setup is chosen for that server's new windows —
chat is the kit's own reason to be open instead of a browser tab, and a pane
nobody knows is there is a pane nobody opens. Closed, chat comes back from
**Add pane** in the tab bar, as a column down the tab's right edge.

**A room can have a pane of its own.** Drag its tab out of the row and drop it
on any pane's edge, as a pane's header is dragged; the drop shows where the
panel will land, and over a pane's middle it says to drop on an edge. Or
right-click the tab for **Open Right**, **Open Below** or **Open in New Tab**.
The window grows to make room for the panel, as it does for any pane you add.
Any tab can come out: a channel, a private conversation, or Status. A room
panel is just that room — its log, its people and its own message box, with no
row of tabs. A channel's panel has a slim row across its top with the topic,
cut to one line and whole in its tooltip, and People and **ⓘ** at its end. To
see another room beside it, open another panel.

While a room has a panel, its tab leaves this window's chat panes, and closing
the panel puts the tab back; closing a panel never leaves the room. A panel is
per window: another window's chat pane still lists the room. A panel never
joins its room on its own. One for a channel you are not in — from a setup,
after `/part`, or one you were kicked from — says so and offers **Join**, and
waits for the click. Typing `/join` or `/query` in a panel, or picking Message
from a name's menu in it, opens that room as clicking a ping does (below). With
every room in a panel, a chat pane says so instead of showing a log. A setup
you save keeps channel and Status panels as they are, and saves a
conversation's panel as a plain chat pane.

A line that names you, or a private message, arriving in a room no window has
on screen — no panel for it, no chat pane showing it, and no chat pane on its
conversation whose row lists its tab — shows in the game pane's header, after
the world: the newest one in gold, cut to fit, with how many more are waiting.
Its tooltip has the whole line and the room. Clicking it opens that room: in
its panel when the window has one; otherwise in the chat pane in front, put on
the room's conversation even if it was on Chat settings; otherwise in a new
chat pane already on the room, as a column beside the game with the window
growing to make room, as Add pane's does, or in a tab of its own when there is
no room for one. A ping goes once its room is on screen in any window — its
panel, or its tab in the row of a chat pane on its conversation rather than on
Chat settings — and the tab keeps counting in gold until the room is read.

It draws itself two ways, and picks between them by reading its own width
rather than remembering a preference. A conversation is a column of short
lines, and at 320px almost every one of them wraps. Past about 560px the same
log runs wide and short instead, so six rows hold roughly what eleven hold in a
narrow column. Wide, the tabs keep to one row and the user list sits beside the
log, and People hides it to give the log the width. Narrow, the tabs wrap, and
People swaps the log for the list. Dragging the seam is what "move chat to the bottom" used to
mean.

The first time you open chat it opens on Chat settings, because there is nothing
sensible to default a nick to, and a name others see should be chosen rather
than assigned. Nothing connects until you pick one. A capture run gives chat
one only near its end, and connects it to a scripted server inside the kit,
never to a network.

Some commands are the kit's own, because they change what it draws or take the
room they are typed in: `/me`, `/msg`, `/query`, `/notice`, `/nick`, `/join`,
`/part`, `/close`, `/topic`, `/away`, `/back`, `/whois`, `/kick`, `/invite`,
`/op`, `/deop`, `/voice`, `/devoice`, `/ignore`, `/unignore`, `/clear`, `/help`
and `/quit`. `/help` lists them, from the same table the slash menu reads.
`/quit [reason]` is the Disconnect button, remembered the same way, rather than
a dropped connection the kit would reconnect behind. What the kit says back
about a command lands in the room it was typed in, and a whois answer is
written out as sentences there. Every other slash command goes to the server as
typed — `/mode`, `/who`, `/list` — in IRC's own argument order, colons and all.
The answer comes back in Status, including the complaint when the command was
a typo. A slash followed by something that is not a command at all, like
`/123`, is still refused here rather than sent.

The protocol layer is hand-written and tested rather than a dependency: a
parser and serializer for the commands and numerics this needs, including the
server's ISUPPORT rank prefixes, which modes take a parameter, and the
`multi-prefix` capability, so someone who is both op and voiced keeps their
voice when they lose op. The client is
pure over an injected `send`, so the whole conversation can be driven in tests
without a socket. The service around it owns the TLS socket and the reconnect
backoff, which grows and caps: a client that retries harder the longer a
network is down is a client that gets banned. It starts over only after a
connection has stayed up a minute, so a server that takes the kit and drops it
at once is not answered every second, and each wait is spread by a quarter
either way, so kits dropped together do not come back together. A ban — a 465,
or an ERROR naming a K-, G-, Z- or D-line — is not retried at all: chat goes
offline with the server's reason, and Connect tries again. A message is
measured in bytes as the server will relay it, and one too long is refused
rather than cut off.

Not carried over from LostKit, which reaches LostHQ's community through
`https://irc.losthq.rs/`, a hosted web client rather than a server: that host
exposes no public IRC port. But it is the same room, not a different one — the
web client's own defaults are `wss://irc.swiftirc.net:4443/`, joining
`#LostCity` and `#LostHQ`, and SwiftIRC also exposes ordinary IRC ports, so
this app's raw-TLS client reaches those same channels directly.

## How it looks

The client is dressed as the game it launches. The 2004 interface is built from
warm olive stone: panels around `#443d31`, tabs cut into it at `#342e24`, lists
recessed to `#37311f`, gold headings, cream text and yellow-green values. Those
numbers were sampled out of a screenshot of the running client, quantising each
region so the stone separated from the text, rather than guessed. The panels
sit a little below the client's own panel mid, `#504d3b`–`#565344`: they were
set for a grain of noise to lighten, and with the grain gone the stone is flat
and a shade darker than the client's.

Two things carry the period feel, and both are load-bearing rather than
decorative:

- **Bevels are explicit.** Light above and left, shadow below and right, on
  every raised surface, inverted for every recess. CSS `outset` derives its
  edges from a single colour and always reads flat by comparison.
- **Every glyph has a hard black shadow.** The client does this, and without it
  cream text on the stone goes soft at the sizes the kit sets it.

Tabs are not a row of buttons on a dark strip: they are cut *into* the stone,
resting ones sunk with an inner shadow and the open one raised and lit. That is
how the client draws its inventory and friends tabs, and it is what makes the
open tab obvious.

Type has two roles. Headings and buttons are set in Pixelify Sans, bundled at
`src/renderer/fonts/` under the SIL Open Font License and loaded from disk so
the interface never waits on the network. Everything carrying data is Arial.
That split is forced rather than chosen: in Pixelify Sans a 5 reads as an S and
a 7 as a 1, so an early build showed "W5" as "WS" and "59 online" as "S9
online". A world switcher cannot afford that.

Latency colour marks the standout rather than grading everything. Most worlds
sit in a band set by where you live, so colouring them all by absolute
thresholds painted the whole column orange and said nothing. Green marks a
world worth switching to, orange one that is genuinely far, and everything
between is left as a plain number.

**Themes.** The frame can wear one of nine: 2004 stone, which is the look
described here, and eight places in the 2004 world — Zanaris, the Wilderness,
Al Kharid, Morytania, Lumbridge, Draynor Manor, Baxtorian Falls and White Wolf
Mountain. Theme, in every window's tab bar between
Setups and Add pane, lists them — on macOS each beside a swatch of its stone —
with the one the window's server is set to wear ticked. A pick sets the app's theme, which Settings and
every server wear. Just for, in the same menu, gives the window's server a
theme of its own instead, and while it is ticked a pick is that server's
alone; unticked, the server follows the app again. Settings > Appearance sets
the same two things, and so does View > Server Theme for the window in front.
A change restyles every window it touches at once and reloads nothing. While
the theme editor holds a draft, which every window wears, the menu's themes
and Just for are greyed, since a pick would change nothing on screen, and
Back to Editing brings the editor forward.

The game pane's page wears the theme too: its ground around the canvas, and
the controls strip under the canvas as a band of the theme's stone, its
dropdowns sunk into it and its words and icons in the theme's text. That is a
stylesheet and nothing else. The canvas, and everything the client draws on
it, is the game's own art and is never themed; neither are the reference
pages. The kit's own offline and starting pages, which show in the game's
pane, follow the theme as well.

On macOS and Windows a theme runs to the window's top edge. The system's title
bar can't wear one, since its colour is the system's whatever the frame is, so
the kit's windows don't draw it: the tab bar stands in for it, and in Settings
the row of sections does. It moves the window as a title bar does. macOS's
window buttons sit at its left end, level with the tabs; Windows' sit at its
right end on the stone, in the theme's text colour. Windows hung the menu in
its title bar, so there the tab bar starts with a ≡ that opens it. Linux keeps
the system's title bar, and its menu bar in it.

Each place is sampled rather than invented, like the stone.
`scripts/sample-floors.mjs` reads the 274 map and ranks the floors laid in a
place by how much more of it they cover than of the whole map — by plain count
almost everywhere is grass — and the theme takes a ground colour and a trim
colour from the top of that list. One rule, in `src/shared/themes.ts`, turns
the pair into every colour the frame uses: each takes the place's hue and
keeps the stone's own lightness, never darker or lighter, so the text reads
as it does on the stone. A darker place once made a darker frame, but the
words kept their light and glared on it. Zanaris in 274 is brown floors and bright
grass in black void, not the blue of later years. A test holds every theme to
the stone's own contrast, pair by pair, neither lower nor much higher.

**Your own themes.** Customise, under any theme's card in Settings > Appearance,
opens an editor on a copy of it, and Customise in a window's Theme menu opens
Settings there on the theme that window wears. Every one of the frame's 21 colours can be
set there, by a colour well or by hex. While the editor is open, every window
— Settings and every server's, whatever each would otherwise wear — wears the
theme as it is being edited, so each change shows on the app itself as it is
made. When a pair of colours reads worse than it does in 2004 stone, the
editor names the pair under Hard to read; saving is still yours. Save keeps the
theme and makes it the app theme; a server with its own theme goes back to
that one — unless the editor was opened from that server's window, when Save
makes the theme that server's own, and the editor says so above its buttons. Cancel puts every window back as it was, and closing Settings with
changes unsaved asks first. Up to 32 themes of your own are kept, and each is
chosen from its card, per server and from View > Server Theme like any other.

A theme can carry a picture, shown across the whole window: behind the tab
bar, the headers and every panel, with the game and the pages covering their
own part of it. The stone turns partly see-through over it, by as much as the
theme says, up to 60%; the bevels and the words stay solid, and a list inside
a panel shows less of the picture than the panel's frame, so the text sits on
the most solid stone.

The picture can be one of the kit's own, from the gallery at the top of the
editor's Picture section: the 2004 title screen, laid as the client lays it,
or one of eleven of the textures the game puts on its walls, roofs and floors
— lava, water, swamp, marble, brick, cobbles, sandstone, rock, roof tiles,
thatch and oak — tiled. They are the game's own art, made from the 274
content by `npm run make:pictures` into `static/pictures/`. Or it can be your
own: a PNG, JPEG, WebP or GIF of up to 10 MB and a 5K screen's worth of
pixels, checked by its own bytes rather than its name. Either way the kit
keeps a copy in its data folder, under `backgrounds/`.

Export…, in the editor, writes the theme as the editor holds it, saved or
not, to a `.zktheme` file, its picture inside it, to hand to someone else;
Import theme… adds one as a new theme beside yours and never over one. A
theme file carries the look and nothing else — no server, no setup.

The mockups this was ported from live in `design/`: `build.mjs` generates the
artboards, and `seed-canvas.mjs` from the design skill packages them into a
canvas. The seeded output is gitignored because it is 2.5 MB of editor payload;
regenerate it rather than committing it.

## Why a window keeps playing when it is not in front

All three hosted clients drive their main loop with `setTimeout`; none of the
served bundles contain `requestAnimationFrame`, and `visibilitychange` is used
only to resume audio. Chromium throttles timers in a background window to once
a second, which would stall any game you were not looking at.
`backgroundThrottling: false` on each game view turns that off.

## The catalog

`<userData>/servers.json` (on macOS, `~/Library/Application Support/zanaris-kit/`),
seeded on first run, one entry per server, now at file version 5:


| id | revision | worlds from | detail switch | wiki |
|---|---|---|---|---|
| `lostcity` | 274 | LostHQ's world API (`2004.losthq.rs/pages/api/worlds.php`), which carries players and both detail URLs | yes | losthq |
| `zanaris` | 274 | `zanaris.rs/worlds.json`, players from each world's `world.json` | yes | losthq |
| `lostcitylabs` | unknown, "May 2005 per Lost City Labs" | a static list, worlds 1 to 4 | no parameter found | none |
| `singleplayer` | the build line it runs, 274 until another is picked | none | | losthq |

The last id is the tool's first name, from before it was Your world and then
Home server. It is a key in files people already have — a stored
`servers.json`, a saved setup — so it stays as it is; nothing shows it.

Each entry carries a `worlds` block (the source, a URL template with `{world}`,
`{url}` and `{lowmem}`, whether detail is switchable, the default world),
`bookmarks` — the reference links the Guides list offers, which is also the
whole of which servers offer it: Lost City has eleven including its own forums
and prices, Zanaris the nine that are not Lost City's, and Labs and single
player none, so their menus list no links — the `hosts` those pages may visit,
and a wiki URL that never claims which revision it describes, since losthq
moves on its own schedule. The three remote entries also carry a `hiscores`
block: a `source` — a `kind` naming which of the three lookup APIs it is, plus
the URL for it — and a `site` the panel's "Full hiscores" link opens. Version 3
kept only Lost City's as a bare URL template; version 4 is what turned it into
this shape, and what gave Zanaris and Labs one of their own for the first time.
The entry for your home server carries no `hiscores`, since a one-player
world has nobody to rank. Every entry also carries `timers`, the server's built-in clocks,
re-adopted on every launch the same way `hiscores` is; version 5 is what added
it.

A built-in server's `hiscores` is read back from the defaults above on every
launch rather than frozen from the file on disk — the same trade single
player's own revision already makes. It is the kit's knowledge, not something
the add form ever offered a way to set, so hand-editing or deleting one only
lasts until the next launch, when it comes right back.

The app was called SwiftKit until the rename, and `userData` follows the
package name, so that directory used to be `.../Application Support/swiftkit/`.
The first launch after the rename carries the old profile over — `servers.json`,
`state.json`, and the game logins and caches under `Partitions/` — taking each
of the three only if the new directory has not got it already, since Chromium
builds that directory during startup before any of our code runs. See the note
at the top of `src/main/index.ts`.

Settings adds and removes whole entries; changing one already there —
its address, its revision, its worlds source — is still done as a file:
File > Edit Server List… opens it in your editor, and the app re-reads it when
it regains focus, or from File > Reload Server List. A file that cannot be read is renamed
to `servers.json.broken-<timestamp>` and the defaults are written in its
place; a message box says so. A version 1 file from the launcher-era build
(one entry per world) is migrated in place: its built-in entries become the
per-server ones above and any custom entries are kept. The ids changed with
it, so each server's storage partition starts fresh once. A window keeps its
own copy of its server, so editing the file never affects windows already
open.

`<userData>/state.json` remembers the last world and detail per server,
whether the switch confirmation still shows, which setup each server's new
windows open with, and where each window was when it last closed. It is
not configuration and never interrupts a launch: a broken file is kept aside
and the state starts empty. It does not remember how the panes were arranged:
that is saved only when you ask, as a setup (see Layout below).

## Layout

Main owns all geometry. Each server window is one full-window **shell** view
(React, the only view with a preload) with the game and page views placed on
top of it, inside the rects main worked out.

A window is a bar across the top and a **tree of panes** in everything below
it. A pane holds exactly one thing — the game, a reference
page, or one of the tools — and any pane can be split left/right or up/down,
dragged at its seams, or closed. Splitting a pane halves that pane's own share
and leaves its neighbours where they are; splitting along the grain of an
existing row appends to it rather than nesting, which is what keeps a seam drag
moving exactly the two panes either side of it. Repeated splitting halves each
time, as it does in iTerm and tmux, and **Even Out** in the View menu is what
answers "make these the same size".

Resizing the window leaves the game alone. On every split between the tab's edge
and the game, the game's side keeps its pixels and the panes beside it take the
difference, in proportion to their size — a game sized tight stays tight while
the window changes around it. Shrinking takes the other panes to their floor
before the game gives anything up, and growing back returns the game to the size
it was left at, because each resize is worked out from the arrangement as the
player left it rather than from the frame before. The game still grows along an
axis where nothing sits beside it: the game over chat of Game and Chat widens
with the window. **Reset Game Size**, in the game pane's dropdown and its
right-click menu, puts the game back at its preferred size, the size the kit's
own setups open it at, and resizes the window by exactly what that changed, on
both axes — so the width the game spans alone comes back too. The panes beside
the game keep their size across it; chat under the game narrows with it, since
it shares the game's width. The window grows no further than its display and
shrinks no further than the panes' floors. Maximised or full screen, the window
stays as it is and the seams around the game move instead, taking the room from
the panes beside it down to their floor. It is greyed when it would change
nothing: the game already at its size, or the window unable to give it more —
at the edge of its display, at the panes' floors, or, maximised or full screen,
with nothing beside the game to trade with. It used to only move seams, and in
the window a launch opens, where the game spans the width alone, a window made
wider left the game wider for good.

Adding a pane leaves the game alone too. When Add pane's column, a split or a
chat room's panel (see Chat) would take pixels from the game — Split Right or
Split Down on the game's own pane, or a column beside a tab the game spans — the
window grows by exactly what the game
would have lost, to the right or down, and the game keeps its size. The new pane
arrives at the size it would have had anyway, and every other pane keeps what
the gesture left it. A window that would run off its display moves back onto it,
and one that cannot grow far enough — at the display's size already, maximised,
or full screen — takes what is still short from the game, as it always did. A
split of any other pane costs the game nothing and never grows the window.

Closing a pane in the game's own row or column gives that room back to the
window: it shrinks by the closed pane and its seam, off that pane's own
side — left, right, top or bottom, whichever it was — so the game keeps its
pixels and stays exactly where it was on screen. What the window cannot give
up — maximised, full screen, or short of the tree's own floor — is shared by
the pane's neighbours instead, as it always was. Closing a pane that does not
share a row or column with the game costs the window nothing, and a drop,
which also closes a pane on its way to moving it, never resizes the window
either.

**Add pane**, at the right end of the tab bar, adds a pane without splitting one
by hand. It lists what a pane's own dropdown does — the tools, the game, this
server's links — and whatever you pick opens as a new column down the tab's
right edge: 320px wide, or an even share of the row on a narrow window, with the
columns already there giving up the room in proportion and the window growing
by the game's part of it (above). It adds a column at the tab's edge, where a
pane's own Split Right and Split Down add beside that pane. Something
already in the tab is ticked, and choosing it goes to that pane rather than
opening a second copy; the game, when it is in another tab, is moved here. With
no room for another column above the 120px floor, everything not already open is
greyed. It replaced a rail of tool icons down the window's right edge, which
reached only the tools, put them in whichever pane had focus, and gave no sign
that a second pane was possible.

Panes are rearranged by dragging one header onto another. Where on the other
pane you let go decides what happens:

- **An edge** (the outer quarter of the pane on that side) splits that pane and
  moves the dragged one into the half on that side. Along the grain of a row or
  column it joins it, taking half the target's share; across it, the target
  and the dragged pane nest in a new split. The pane you dragged leaves its old
  place exactly as `closePane` always has, so its neighbours take back the
  room — never the window, even from the game's own row or column, where an
  explicit close now would.
- **The middle** swaps the two panes, and nothing else moves: every other
  pane's size and every seam stay exactly where they were.

A gold box shows exactly where the pane will land. It is main's own layout of
the result, not an estimate, so the pane ends up where the box was. An edge
too small to hold two panes above the 120x80 floor is outlined dim and dashed,
says "Too small to split", and letting go there does nothing. So does letting
go over a seam or the tab bar, and Escape cancels a drag. A click on a header
still only focuses its pane: a press has to move a few pixels before it drags.

The header is the handle because it is the only part of a game or a page pane
the shell can see; those are native views stacked above it and they take every
pointer event that lands on them. For the length of the drag the views are
hidden and each pane says its own name, for the same reason: a drop target
painted under a game view would be invisible. Nothing reloads — it is the same
hiding a tab switch does. A page keeps its history wherever it is dropped,
since the pane moves whole rather than handing its contents to another.

The pane you are standing in — the one Cmd/Ctrl+D and Cmd/Ctrl+W act on — has a small gold dot before its name in its header, shown
only when the tab has more than one pane. It used to be a gold ring drawn round
the whole pane, which was the loudest line in the window for the least
interesting fact in it.

Right-clicking a pane offers Split Right, Split Down, Even Out and Close, and
focuses that pane first so the menu acts on what was clicked. Split Right and
Split Down are lists, as in the pane's dropdown: whatever you pick opens in the
new half in one step, rather than an empty pane to fill afterwards. A split that
could not be drawn — either half under the 120x80 floor — is offered greyed
rather than offered and then refused, and so is Close on a tab's only pane when
it is already empty, since closing it would empty an empty pane. Even Out and
Close show their shortcuts. The same four are in the View menu with
Cmd/Ctrl+D, Cmd/Ctrl+Shift+D, Cmd/Ctrl+W and Cmd/Ctrl+Alt+=, where a split
opens an empty pane showing the launcher, as it always has; tabs are
Cmd/Ctrl+T, Cmd/Ctrl+Shift+W and Cmd/Ctrl+1 to 9. **Cmd/Ctrl+W closes a pane,
not the window** — the window goes when its last tab does, or from File >
Close Window, which has no shortcut of its own: Electron's close gave it
Cmd/Ctrl+W, which took the keys from Close Pane, and on Windows and Linux its
Window menu carried a second Close with the same keys, so that menu is
written out there with Minimize alone.

Each tab carries its close inside it and is named for its **first pane**, the
top-left one, in the words that pane's header uses — a link's curated name, a
tool's name, "Game" or "Empty" — so clicking between panes never renames the
tab under the pointer. Closing a tab that holds the game asks first, as closing
the game's own pane does: either one destroys the game view and logs the player
out, rather than leaving a live game in the world with nowhere to show it.

A fresh pane is empty and shows a launcher: this server's links, the tools this
window offers, and the game. That list is why there is no longer a Guides tool —
a chooser in the pane it is about to fill is a shorter path than a panel that
opens somewhere else and puts the page somewhere else again.

**Every pane has a header**, 32px of stone across its top, and the native views
are inset below it so it costs that pane's height rather than the window's. It
carries four things and refuses a fifth. The pane's **name** comes first — a
link's curated name from the catalog rather than the page's own `<title>`, which
changes as you click through a wiki and would make the pane's identity move
under it; then the tool's name, or "Game", or "Empty". Then **that pane's own
controls**, which only a page has: back, forward, reload. Then a **dropdown**,
because nothing on screen says a right-click exists and the arrow is the control
a new player will actually try. It adds first: Split Right and Split Down, each
a list of what the new half could hold — the tools, the game, this server's
links — so whatever you pick opens beside this pane in one step. Then **Replace
With**, the same list again, which changes what this pane holds. The arrow used
to open with that replacing list at the top, and opening something beside the
pane is what it was reached for far more often, so the slip was replacing a pane
you meant to keep. An empty pane is the exception: filling it is the point, so
its list stays at the top and the splits follow. Splitting the game's own pane
does not offer the game, which is already there; anywhere else it reads "Move
game here", since there is one game and choosing it moves it.
Last, a **close**, the same act as the right-click menu's, which asks first on
the game's pane. Nothing else gets controls: Hiscores' name box, Worlds' detail switch and chat's
Send stay in the pane body, because they are the pane's *work* rather than its
identity, and a header that collected them would become a second body.

The dropdown is a native menu main pops rather than a panel the shell draws.
In a game or page pane the header sits directly above a `WebContentsView`, so
anything drawn below it by the shell would open behind that view — and building
it in main is what lets one menu serve all four kinds of pane, the same way the
right-click menu does. Which items it offers, what they are called, which one is
already showing and which split is greyed are decided in `main/paneMenu.ts`
(`paneDropdown`, `splitMenus`), which is pure and tested,
for the reason the right-click menu is: an item offered and then refused is
worse than one never offered, and the launcher would otherwise be a second
opinion about the same question. It was a second opinion, and it was wrong.

The window resizes itself for four things: a pane added where the game would
have paid for it, a pane closed that would have handed the game that room back,
Reset Game Size (all three above), and a setup opened around the game (below). Opening the old panel
or dock grew the window rather than shrinking the game, through a
`widen → shift → push` ladder, because reloading or rescaling the game view was
believed to cost the player their login. That turned out not to be true of
resizing — `setBounds` does not reload a `WebContentsView`; only `loadURL` does,
which is why a world switch warns and a drag does not — so the ladder, the
per-axis mode notes and the protected content extent went with the fixed columns
that motivated them, and for a while the window never grew at all. What came
back is the plain half of the old idea: a new pane is paid for by the window
rather than the game, because the cost of the other way was dragging the window
wider after every Add pane to see the game again.

What a small game pane costs is the bottom of the canvas. The served page does
not rescale to follow unless the player picked **Auto Sizing** from the controls
under the game, so the canvas clips rather than shrinking — still reachable by
scrolling, though with no bar to hint at it, since the injected stylesheet hides
them. 765x503 plus the client page's controls strip plus the pane header — 765
by 567 — is what a game pane *asks for*: the size the kit's own setups place
it at and what Reset Game Size goes back to, not a floor anything protects.

Below that the client page is not ours: every server serves the same template,
and its own `overflow: auto` around a `100vh` centring column can put up a
vertical and a horizontal scrollbar that induce each other once the game view is
shorter than the page's natural height. Main injects a small stylesheet into the
game view's `dom-ready` (the kit's own offline and starting pages are left
alone) that hides the scrollbar — a hidden bar reserves no gutter, which is what
actually stops the two axes inducing each other — and separately swaps that
`100vh` for a percentage of the view's own height, which keeps the canvas centred
in an oversized pane now that `vh` is gone rather than fixing anything itself.
The theme's sheet goes in beside it, on the kit's own pages too. It moves
nothing that sets the page's height — its bevels are inset shadows, never
borders — since the sizes here are measured off the stock page.

Nothing about the arrangement is saved on its own. A new window opens with
the setup chosen for its server's new windows (Setups, below), or Game and
Chat when none is: the game at its full 765x567 (765x573 on Lost City, whose
client page has a taller controls strip and drew scrollbars at the stock
size), a 232px chat pane below it, and the game's pane focused, so a split
starts from the game rather than from chat. The window is built at the
setup's size, no bigger than the display it opens on; on a display too short,
the other panes give way to their floors before the game loses any height, as
a resize does — for Game and Chat, chat gives way to its 80px floor first.

**Where it opens** is the one thing remembered without asking. Each window
records its place as it closes — a quit closes every window — per server and
window number, so Lost City and Lost City (2) each come back to their own
place, maximised or full screen if they were. Only the place: the size is the
setup's, so a window dragged larger by hand comes back at its setup's size,
and a size worth keeping is a saved setup. A place whose tab bar would land on
no display — a monitor since unplugged, or one whose resolution dropped so far
that the window's tab bar is no longer on it — is passed over for the usual
cascade, 32px from the window in front, or the centre of the display under
the pointer. One whose tab bar is only a little above the top, where a taller
menu bar now sits, is moved down onto the display. A capture neither reads nor writes places.

**Setups**, in the tab bar just before Add pane, is a set of panes in a
shape, one click away. Whatever you pick replaces the panes of the tab in front:

- **Game**, **Game and Chat**, **Game, Chat and Home server** and **Game,
  Chat and Tools** are the kit's own. Game is the game alone; Game and Chat is
  the game over chat, which a new window opens with unless another is chosen.
  Game, Chat and Home server, offered only in your home server's window, adds
  the Home server tool alone in a 320px column down the right, and is what
  that window opens with unless another is chosen, so its settings are in view
  from the start. Game, Chat and Tools adds a 320px column down the right holding every
  other tool the window offers — Worlds, Hiscores, Timers, and Home server in
  its own window — sharing the column's height evenly. A built-in leaves out a
  tool the window does not offer rather than showing an empty pane.
- **Your saved setups** follow, by file name: the `.json` files in that server's
  own folder, `<userData>/setups/<server>/`, or "No Saved Setups" greyed.
- **Save This Tab as a Setup…** writes the tab in front — the splits, the seam
  positions, what each pane shows, and the tab's size in pixels — to a file
  named for the tab, in that folder. The save dialog lets you rename it.
- **Open Setups Folder** opens the folder in Finder or Explorer, which is how a
  setup is shared: copy the file out, or drop somebody else's in and it is
  listed with your own.
- **Use for New Windows** chooses what this server's new windows open
  with — at launch, from the File menu, from Settings and from the dock:
  any of the kit's own, or a saved setup holding the game. A saved setup
  without the game is greyed, since a game window opens onto its game. The
  tick is what the next window will open with: a choice whose file has since
  gone, or no longer holds the game, ticks the window's own default, which is
  what opens instead. The file is read as each window opens, so editing it changes the
  next window. Choosing changes nothing already open.

A setup opens around the game. The game keeps the pixels it has — or, with no
game running, the ones the setup was saved with — every other pane gets the
pixels the setup was saved with, and the window is sized to hold the setup
around the game as it is, growing or shrinking to fit. From a new window's game
over chat, Game, Chat and Tools widens the window by its column; from an
arrangement wider than the setup it narrows it instead, as the Verified run
below did, 1482 to 732; and Game sizes the window to the game alone. It grows no
further than its display, moving back onto it as it does for
a pane added, and shrinks no further than the panes' floors. Maximised or full
screen it does not resize at all, and the panes are fitted to it as a resize
fits them, holding the game. A setup with no game, or a file saved before
setups carried a size, is fitted to the tab by its proportions and leaves the
window alone.

Right-clicking a tab offers **Close Tab**, the same close as the one inside the
tab. That menu used to save the tab's arrangement and load one into it; Setups
took that over, since a setup goes into whichever tab is in front.

The window used to save its arrangement after every split and seam drag, which
made the last accident the thing the next window opened with, and left nothing
to hand anyone.

A setup holds up to ten panes. It is passed between people, and every page in
one is a browser process of its own, so a file of hundreds would start hundreds
the moment it opened; a tab with more than ten is refused when it is saved,
with a sheet saying so, rather than written into a file no kit would open.

A setup file holds no pane or split ids — the window hands out its own when it
opens one — and is validated whole and refused whole, with a sheet saying the
file is not a setup and the tab left as it was. A setup made on another server
still opens: a tool this window does not offer, or a page that is not one of
this server's links, comes up as an empty pane showing the launcher rather than
failing the rest. Opening one keeps the one-game rule. A setup with a game pane
moves the game into it from wherever it was, with no reload; a setup with no
game, opened over the tab that holds the game, is closing the game, so it asks
first and ends the game view exactly as closing that tab would.

The floor on a pane is 120x80: the point at which it stops being able to show
that it exists, not the point at which its content is comfortable. A pane that
lands under it is held there and its siblings pay; when even the minimums do not
fit, every pane is cut by the same proportion, because clipping everything a
little beats clipping one pane to nothing.

**When something stops, its pane says so.** Every pane that can go wrong shows
the same notice, drawn by one component (`renderer/paneNotice.tsx`, its words
in `shared/paneNotice.ts`), with a way back beside it:

- A game or a page whose renderer crashes is hidden, and its pane says it
  stopped, and why in words — out of memory, closed by something outside the
  kit — with **Reload game** or **Reload page**, and **Close pane**. The game's
  says a reload is a fresh login, because it is. Closing a crashed game's pane
  does not ask, since there is no login left to lose.
- One that stops responding is hidden the same way, with **Wait**, which shows
  it again, and a reload, which kills the hung renderer first. The game's
  clears itself if the game comes back; a page's waits for Wait, since hiding a
  page is itself what makes Chromium call it responsive again.
- A tool that throws while drawing shows its own notice with **Open again** and
  **Close pane**, rather than taking the tab bar and every other pane with it.
- The shell and Settings are reloaded by themselves when their renderer goes,
  up to three times a minute; the game under a shell keeps running through it.
  A page-wide throw shows the same notice with Reload — across the whole of
  Settings, and in a game window in the tab bar's strip, the one part of it no
  game or page view ever covers.

## Running it

```sh
npm start            # build + launch
npm test             # the pure modules, no Electron
npm run typecheck
npm run capture      # open every server, screenshot every view, hop a world, exit
npm run stage:engine -- <id>  # stage engines/<id>.json into engine-dist/ and engine-<id>.tar.gz (default lostcity-274)
npm run pin:engine -- <id>    # write a published build's size and digest into its recipe
npm run dist         # package this platform into release/
```

A run from the checkout — `npm run dev`, `npm start` — keeps a profile of its
own, `zanaris-kit-dev`, beside the installed kit's `zanaris-kit`, so it starts
while the installed kit is open and never touches what that one holds: the
server list, logins, themes and characters are each its own. The one thing it
shares is the home server's builds, which it reads from the installed kit's
profile rather than downloading again. `npm run fresh` sets the development
profile aside, keeping its characters, so the next run is a first launch.

Home server's builds are recipes, one file per line under `engines/`: the
engine and content commits of Lost City upstream (`LostCityRS/Engine-TS` and
`LostCityRS/Content`) at one of its revisions, the patches the stage script lays
over the engine, and the published archive's size and sha-256. Your home server
runs that game, not a fork of it. The one exception is `patches/engine/`: three
backwards-compatible changes a world running on a player's own machine needs,
on their way upstream. `patches/engine/README.md` says what they are and why.
Any server shaped like Lost City 274 — its layout, `world.json`, Node — can be a
recipe, as long as that patch applies and the stage script's boot check passes.

CI builds them. The Engines workflow stages every recipe on a pull request that
touches one, and on a manual dispatch stages one and publishes it as a
prerelease of this repository, under a tag naming both commits and the patch
set. `npm run pin:engine -- <id>` then writes GitHub's size and digest for it into
the recipe, and the kit, which carries every recipe, runs no build whose digest
it did not ship with. `RELEASE.md` says how to move a build and how a release is
cut. Everything under `engine-dist/`, `.engine-work/`, `engine-*.tar.gz` and
`release/` is build output.

A staged `engine-dist/` is not a build the kit will run. It is what
`stage:engine` hands to the archive and to CI, and nothing else: playing a
stage means publishing it as a prerelease and pinning it, which is what
`engines.yml` and `pin:engine` are for. The kit offers no unpinned build,
packaged or not.

Capture mode (`ZANARIS_CAPTURE=<dir>`, settle time `ZANARIS_CAPTURE_WAIT` in
ms, default 15000) writes each window's shell and game views separately,
because a window's own webContents holds nothing when its content lives in
child views. It opens the panel on a loaded window, opens the Worlds tool,
waits for the list, switches to another world and captures that, opens the
Hiscores tool on each server that has one and looks a single name up there —
one request per server and no retry, since Lost City rate-limits after a
handful inside a minute — opens the Home server tool, then opens a second
instance of that server. Near the end, it gives chat a nick and connects it to
a scripted server inside the kit (`src/main/chat/scripted.ts`), never a
network, and shoots a room opened in a panel of its own, the same room still in
another window's row, a panel offering Join, a mention's ping in the game's
header, and the chat pane clicking a ping adds when there is none in front.
Settings' close question comes last of all. It reads the builds from the installed kit's
profile, as a development run does; a line that profile has not downloaded is
skipped rather than left waiting. It keeps everything else in a profile of its
own, `zanaris-kit-capture`, so a test switch never changes what the next real
launch opens. The kit shows none of its windows, and Chromium's
`disable-backgrounding-occluded-windows` switch keeps them painting out of
sight, so the machine stays usable while it runs. Two steps put a window on
screen, and on macOS neither takes the keyboard: the maximised shot, whose
window stays up for the rest of the run, and Settings' close question at the
very end. Leave that window be: minimised, or hidden with the kit (another
app's Hide Others does that), it stops painting, and every shot of it after
fails. A view that has no frame yet is retried, then
skipped, and a file of that name left by an earlier run is removed. A shell is
shot only once it has painted; one that has not painted within ten seconds is
not written, and a shell shot byte-identical to an earlier one is flagged.
Either fails the run: it finishes, lists what went wrong, and exits 1.

## Verified

One capture run with every catalog server open at once:

| window | game | shell |
|---|---|---|
| Lost City | the whole login screen, canvas and controls strip, nothing clipped at 765x535 inside the window's own opening size of 813x839 | the game's pane headed "Game · Lost City · W2 · low · 283 ms · rev 274" with the focus dot before its name, over a 232px chat pane showing the nick prompt (since 2026-09-15, its Settings tab); no ring round either |
| Zanaris | login screen | "Game · Zanaris · W1 · low · 268 ms" |
| Lost City Labs | login screen | "Game · Lost City Labs · W1 · N ms", no detail since Labs has no switch |
| Lost City, split right | untouched at 765px wide (a later run, 2026-09-24: the window grew from 765 to 1149 for the new pane; before, the game went to 381) | the new pane headed "Empty", its launcher offering Chat, Worlds, Hiscores, **Move game here**, then the eleven links under a rule |
| Zanaris, Hiscores added to a new window (2026-09-24) | untouched at 765px wide | the window grew by exactly the column and its seam, 765 to 1089, and Hiscores got its full 320px beside the game over chat |
| Lost City, Worlds open | untouched | the pane headed "Worlds" with no heading of its own inside it, the red Low detail slab pressed |
| Lost City, Hiscores and Chat open beside the game | untouched | three headers — "Game" with its read-out, "Chat", "Hiscores" — and "Showing granny_grunt", Overall in gold at rank 18, level 1,724, 143,195,458 xp. Every xp is a whole number: Attack reads 13,073,159, the floor of the raw `value` 130731598 |
| Zanaris, Hiscores open | untouched | the header row and nothing else, with "No hiscores entry for that name." in warn: `zezima` is nobody on Zanaris, and the pane says so rather than showing an empty table |
| Lost City Labs, Hiscores open | untouched | "Showing knight", Overall in gold at rank 1, level 1,176, 18,174,678 xp; 22 rows in all, Labs' later revision sending the Slayer and Farming lines 274 never does |
| Zanaris, two pages stacked | untouched | both page panes headed with their catalog names — "Coord…", "Clue H…" — before their back, forward and reload, the name truncating rather than vanishing at 189px |
| Lost City, seam dragged | 190px wide | asked for 190px of 761 and got 190; the game pane's header keeps its name and drops "rev 274", which is the half worth losing |
| Lost City, split right then swapped | untouched | "Empty" beside "Game" over "Chat", the dot on the game's header only — the split shot itself came back a stale frame of the window before it (the capture hazard; so did the Home server tool's), and the swapped shot straight after it shows the three panes |
| Lost City, swapped then moved (a later run, 2026-09-15) | followed its pane both times: 760x742 on the right after the swap, then 378x1554 as a full-height column after the move | swapped: "Empty" beside "Game" over "Chat", the dot on the game that was dragged, and the tab renamed "Empty" for its new first pane; moved: chat dropped on the game's right edge and became a third full-height column — "Empty", "Game", "Chat" — with the dot on chat. The split, swapped and moved shots all hash differently, so none is a stale frame |
| Lost City (2) | login screen, its own partition | slot 2, `persist:server:lostcity:2`, opening on the game over chat like every new window rather than on the first window's arrangement, which nothing saves any more |
| Lost City (2), a setup saved and opened into a new tab (as a layout before 2026-09-26; as a setup, a run of 2026-09-26) | not reloaded — one load of the window in the log | tabs "Empty" and "Game": the file saved "game over chat", the new tab opened it at 765x809, the size it was saved at, so the window did not resize, and the game moved into it, leaving the first tab's game pane empty. `state.json` holds no setups. That run's shell shot of this step was not written: the window did not paint |
| Lost City, Setups > Game, Chat and Tools, then its tools column closed pane by pane (2026-09-26) | kept at 408x809 through both — 408 wide because the seam drag earlier in the run left it there | the window went from 1482 to 732 wide: the game over chat, and a 320px column of Worlds, Hiscores and Timers beside it. The window could not grow the full height on that display, so chat gave up the difference and the game none. Closing the column's three panes took the window to 408, the game over chat alone |

1511 tests cover the pure modules: layout, catalog (validation, defaults, file
recovery, a version 1, 2 or 3 file each migrating into version 4, and a
built-in's hiscores block re-adopted from the defaults), slots, tabs, the
window registry, the world sources against the real API payloads (including a
check that the Lost City template reproduces LostHQ's URLs exactly), the
worlds service (cache, shared fetch, last-good-on-error, latency by host), the
hiscores sources against each server's own payload (the xp floor, Lost City's
empty 200, and the 404s that are and are not a missing player), the hiscores
service (supersession by sequence number, the last table kept through a
failure, the rate-limit message), the per-window switch state, the app state
store, the navigation guard, the latency probe against a local listener, the
pane tree and its solver, the workspace tabs — including moving the game out of
one tab and into another, Game and Chat as a new window opens it at full, short
and tiny heights, what a new window opens with and where, and what a closing
one records, and what opening a setup over a tab costs the
game — the setup file (refusing anything that could not have been saved, the
size it was saved at, fresh ids, and whatever this window cannot show coming up
empty), the built-in setups per window, a setup arranged around the game, and
what a pane is called and may be turned into, the header's dropdown adding first
and replacing from a submenu, and both menus' splits offering what the new half
could hold.

## Known

- **Latency measures the front door, not the game.** The probe is a TCP connect
  to the world's web host, so for a server behind a CDN it times the nearest
  edge rather than the game server. Lost City's Singapore world reads 45 ms
  from the UK, which is the edge answering, not Singapore. Real game latency
  would have to come off the websocket.
- **Capture mode needs a waking display.** Once the screen sleeps, most shots
  come back "Current display surface not available for capture". That was
  seen before capture's windows ran out of sight and has not been tried since.
  The run still completes, but a shell that cannot paint fails it; rerun it
  under `caffeinate -d`.
- **A capture no longer needs the machine to itself.** `capturePage` does not
  always fail loudly when a view is not painting — it can hand back the last
  frame the view composited, with no error at all, so the log reports success
  over a PNG byte-identical to an earlier shot. That happened whenever another
  app's window covered the kit's: `caffeinate -d` did not prevent it, and an
  instrumented run caught `moveTop` before each of two shots eight seconds
  apart not getting a covered window back. The kit now shows none of
  capture's windows, and Chromium's `disable-backgrounding-occluded-windows`
  switch keeps a window that is off screen or covered painting, so covering
  them no longer reaches the shots. A window minimised, or hidden after it was
  shown, still stops painting, switch or not. In a capture that is the
  maximised shot's window, minimised, or hidden with the kit by another app's
  Hide Others; the windows never shown paint through both. Capture still
  waits for each shell to paint and fails the run rather than write one that
  did not, or one identical to an earlier shot. Game and page shots are not
  compared, since a page brought back unchanged is meant to match, and a log
  line still reads state rather than pixels, so the PNGs still need opening.
- **A kit that is killed outright can leave cloudflared running.** A quit, a
  closed window or Stop sharing ends it, and so does any exit that runs Node's
  `exit` handlers. A `kill -9` does not, and the orphan keeps a link that only
  answers errors, since the relay behind it is gone, until it is stopped by hand.

## Security posture

`contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`,
`webSecurity: true` on every view. The game view accepts no page-initiated
navigation at all: links, `location` changes, form submits and mouse back or
forward gestures are blocked, and web links open in the system browser — only
as the answer to a press in the view, within five seconds of it, one link per
press (`guard.mayOpenBrowser`), so no page opens the browser by itself or
opens a tab for every loop of a script. The
one exception is our own offline page returning to the page main asked for.
The only way the game view changes page is main calling `loadURL`, which is
how a world switch happens, and the history is cleared after every load so
nothing can walk back through worlds. The preload exposes exactly the calls
`ZanarisApi` declares in `src/shared/ipc.ts`, and IPC handlers identify a
window from `event.sender`, never from a value the renderer supplies. So the
two pages that carry it, each window's shell and Settings, stay where they
are: a page brought into either would be answered as its window. `loadShell`
refuses every navigation they start except a reload of the page itself, which
is how Vite's full reload arrives in development, and lets neither open a
window. A link or file dropped on the shell does nothing: Electron's
`navigateOnDragDrop` is off by default, and the kit leaves it off.

**Sharing** exposes one thing: a loopback relay in the main process, which
forwards `GET`, `HEAD` and the game's websocket upgrade to the world's web port
and refuses every other method. It answers one path itself: a random one, new
with every share, that echoes its own token back, so the kit can tell the link
reaches it. The world still binds loopback only, and its
management port, which answers `POST /shutdown`, is never the relay's target.
What makes the web port safe to expose is the `node.debug: false` the kit
writes into `world.json`: with debug on, the engine would also serve `/data/` —
the world's RSA key and every save — and accept writes under `/content/`.
`src/main/share/invariants.test.ts` pins that and the loopback binds.
cloudflared is started with `--no-autoupdate`, a `--config` file holding `{}`
and none of its `TUNNEL_*` environment, so nothing else on the machine can
point the tunnel somewhere else or swap the checked binary. The link itself
is the only access control; see Sharing your home server.

**Home server's builds** are one of the two things the kit downloads and then
runs as a program; the kit's own update, below, is the other. It downloads only the archive a recipe it shipped with pins, from
this repository's releases, and refuses one whose size or sha-256 differs. The
archive is unpacked beside the builds, not among them, and moved into place only
once the VERSION.json it unpacked to names the pinned line, commits and tag;
nothing half-downloaded or unexpected sits where the world could run it. Every
build was staged with `patches/engine/` applied and passed the stage script's
boot check — loopback-only binds, `POST /shutdown`, a populated map — so the
sharing guarantees above hold for each of them, not only for one. There is no
build the kit runs unpinned: `engine-dist/` is staging output, never a line.

**An update** is one file: the latest release's download for your system, at
the size and sha-256 GitHub lists for it, from a URL the kit builds itself
rather than one the release names. That catches a broken or cut-off
download, not somebody who controls the repository — no weaker than
downloading it by hand, and with no signing identity nothing stronger is
available. On a Mac the download must also be a validly signed app with the
kit's bundle id and the version expected before it replaces the one in
Applications. It is installed only as the kit quits, after your home server
has stopped and saved.

## Layout of the source

```
src/shared/layout.ts        geometry constants shared by main and the shell
src/shared/panes.ts         PaneView, SeamView, PageState — what the shell draws
src/shared/dropZone.ts      pure: which zone of a pane a dragged header is over      (tested)
src/shared/catalog.ts       ServerDef and the add-form input
src/shared/worlds.ts        WorldsDef, World, Detail, WorldsView, RememberedWorld
src/shared/ipc.ts           channel names, ShellState, the tool ids
src/shared/timers.ts        pure: clocks, their limits, digits and the edit form    (tested)
src/shared/chatSettings.ts  pure: the chat Settings form, line times, rank tones    (tested)
src/shared/share.ts         ShareView — what the Sharing section draws
src/shared/engines.ts       pure: a build recipe, its tag and its download url      (tested)
src/main/paneTree.ts        pure: the split tree, its solver, splits, moves, swaps  (tested)
src/main/paneDrop.ts        pure: what a header drop does and where the pane lands  (tested)
src/main/tabs.ts            pure: workspace tabs, moving the game, the opening
                            arrangement, opening a setup into a tab                 (tested)
src/main/layoutFile.ts      pure: a setup file — writing, validating, fresh ids     (tested)
src/main/setups.ts          pure: the built-in setups, from a window's tools, and
                            what a new window opens with                            (tested)
src/main/paneMenu.ts        pure: a pane's name, its gestures, what it may become    (tested)
src/main/paneHost.ts        the views inside a tab's panes; holds no rules
src/main/catalog.ts         pure validation, migration; the servers.json store     (tested)
src/main/servers.ts         pure: Settings' Servers section — rows, isRemovable,
                            startup picks, the add form — and the Servers menu    (tested)
src/main/settingsWindow.ts  pure: the Settings window's slot, and where it opens   (tested)
src/main/slots.ts           pure: slot numbers, partitions, titles                  (tested)
src/main/windowFrame.ts     pure: the title bar macOS and Windows don't draw, and
                            where their window buttons go                           (tested)
src/main/windowPlace.ts     pure: where a new window opens, and what a closing
                            one records                                             (tested)
src/main/windows.ts         pure: registry of open windows over a factory           (tested)
src/main/guard.ts           pure: what a page-initiated navigation may do           (tested)
src/main/appState.ts        the state.json store                                    (tested)
src/main/worlds/sources.ts  pure: LostHQ, Zanaris and static parsers, url templates (tested)
src/main/worlds/service.ts  per-server world list and latency over injected IO      (tested)
src/main/worlds/switch.ts   pure: one window's world, detail, url and labels        (tested)
src/main/worlds/probe.ts    TCP connect latency, node-only                          (tested)
src/main/worlds/warning.ts  pure: what the switch confirmation says                 (tested)
src/main/timers/defs.ts     pure: built-ins, the player's clocks and edits          (tested)
src/main/timers/runner.ts   one window's clocks over an injected clock              (tested)
src/main/timers/electron.ts reads the alert sound; the banner
src/main/chat/protocol.ts   pure: IRC lines, ISUPPORT, modes, what a typed line is  (tested)
src/main/chat/client.ts     one IRC conversation over an injected send              (tested)
src/main/chat/service.ts    the app's one connection: socket, backoff, settings     (tested)
src/main/chat/secret.ts     sealing the NickServ password with the OS store         (tested)
src/main/migrate.ts         pure: what a pre-rename profile carries across          (tested)
src/main/download.ts        a pinned download: size, sha-256, the system tar        (tested)
src/main/homeserver/buildStore.ts  the home server's builds: install, check, remove  (tested)
src/main/homeserver/recipes.ts     the recipes the kit carries                       (tested)
src/main/share/cloudflared.ts  the pinned cloudflared: which build, where, checked   (tested)
src/main/share/quickTunnel.ts  a quick tunnel: its arguments, its log, the retry     (tested)
src/main/share/relay.ts     loopback relay: GET, HEAD and the websocket to the world (tested)
src/main/share/reachable.ts whether the link works yet, asking no caching resolver  (tested)
src/main/share/service.ts   the one share, and what to ask before it                (tested)
src/main/share/electron.ts  cloudflared's folder, net.fetch, killing it at exit
src/main/serverWindow.ts    one server window: shell view over game view, the switch
src/main/settingsView.ts    builds the Settings window; holds no rules, as paneHost.ts
                            does for panes
src/main/menu.ts            application menu: new windows, the server list, the pane
                            gestures, the switch warning
src/main/renderer.ts        preload path; load the shell and hold it to its page
src/main/index.ts           wiring, world services, IPC handlers, capture mode
src/preload/index.ts        the window.zanaris bridge
src/renderer/Shell.tsx      the tab bar, Add pane, and every pane where main put it
src/renderer/Settings.tsx   the Settings window's page: one section today, Servers
src/renderer/settings/Servers.tsx  the Servers section: the list, Open, the startup
                            checkbox, the add form, Remove
src/renderer/paneHeader.tsx a pane's name, its own controls, and what it may become
src/renderer/Launcher.tsx   what an empty pane offers: links, tools, the game
src/renderer/grip.tsx       one draggable seam, and its keyboard path
src/renderer/dropIndicator.tsx where a dragged pane will land
src/renderer/tab.tsx        the shared tab button, worn by the workspace tab bar
src/renderer/topBar.tsx     the strip across a window's top, its title bar on macOS and Windows
src/renderer/tools/Worlds.tsx
src/renderer/tools/Chat.tsx the chat tabs, the log with its times and folds, a channel's info, the command menu
src/renderer/tools/ChatSettings.tsx  nickname, NickServ password, auto-join, connect
src/renderer/tools/ChatUsers.tsx     a channel's users by rank
src/renderer/tools/homeserver/Builds.tsx   the build lines: use, download, remove
src/renderer/tools/homeserver/Friends.tsx  the Sharing section: share, the link, stop
src/renderer/alertSound.ts  plays an alert at a clock's volume
src/renderer/clocks.ts      what the Timers pane and the game's header share to draw digits
static/offline.html         shown when a server can't be reached
static/starting.html        your home server starting, failed, or not downloaded yet
engines/*.json              your home server's build lines, pinned by digest
static/sounds/alert.wav     every timer's alert: Kenney's confirmation_002 (CC0), louder
```

## Where v1 went

`main` before the reset keeps the observe-only CDP tap, ISAAC seed recovery,
session decoder, XP tracker and the original sidebar (from `ee5116f` back).
The uncommitted work from just before the reset (the six-hour recorder and
the reload button) is parked in `git stash`.

## Next

3. **The reference pane, beyond the links.** An address row and wiki search,
   per-pane zoom, and tearing a pane off into its own window.
4. **Shared tools.** Screenshot cropped to the canvas, notes, settings.
5. **Chat.** Private-message tabs, input history and nick completion. IRC on
   SwiftIRC, with Settings, users and topics, landed on 2026-09-15.
6. **Server tools.** Clue lookup and calculators, with the data pack loader.
