import { useState, type ReactNode } from 'react';
import { lineTitle, sectionsOffered, HOME_SERVER_SECTIONS, type HomeServerSection, type HomeServerView } from '../../shared/homeserver';
import type { ShareView } from '../../shared/share';
import Tab from '../tab';
import Builds from './homeserver/Builds';
import Characters from './homeserver/Characters';
import Commands, { SectionLink } from './homeserver/Commands';
import Friends from './homeserver/Friends';
import World from './homeserver/World';

const STATUS: Record<HomeServerView['status'], string> = {
    stopped: 'Stopped',
    missing: 'Not downloaded yet',
    downloading: 'Downloading',
    preparing: 'Getting ready',
    starting: 'Starting',
    ready: 'Running',
    stopping: 'Stopping',
    failed: 'Failed'
};

/**
 * The pane width below which the sections stack what they otherwise set side
 * by side: Characters puts the name box above its buttons, and Sharing its
 * Cancel under what it cancels. The lists in Characters, Commands and Builds
 * also give their rows 4px sides rather than 8. The row of sections becomes
 * one tab that opens a menu of them, and under it the section scrolls as one
 * page rather than each list scrolling inside it (homeserver/fill.ts). A note
 * on one button, a World switch's or Share's, sits under it at every width.
 *
 * The name box beside Duplicate, the widest of its buttons, and Cancel holds
 * "Character name" whole from about 284: it was 273 beside Rename, and
 * Duplicate is 11px wider in the pixel face at 13px. The width was set while Share's note sat
 * beside it, where it ran out first, at three lines here and nine at 240. A
 * pane knows its own width, so the shape is read from it, as Worlds' is.
 */
const WIDE_ENOUGH = 300;

/**
 * The Home server tool. What the world is doing sits above the sections, since it is true of all of them,
 * and so does a live share's warning: Sharing says it too, and nothing else would while another section is open.
 * Which section is open belongs to this pane and is not kept. Sharing is offered only when main sends a share.
 */
export default function HomeServer({ view, share, width }: { view: HomeServerView; share: ShareView | null; width: number }): ReactNode {
    const wide = width >= WIDE_ENOUGH;
    const [open, setOpen] = useState<HomeServerSection>('world');
    const line = view.builds.find(l => l.id === view.selected);
    const status = view.status === 'ready' && view.port !== null ? `Running on port ${view.port}` : STATUS[view.status];
    /*
     * The download's share, as Builds shows it, so a player on another section
     * sees it move. Hidden from the live region the status line is, which
     * would otherwise read out every percent.
     */
    const progress =
        view.status === 'downloading' && line?.state === 'downloading' ? <span aria-hidden="true"> {Math.floor((line.progress ?? 0) * 100)}%</span> : null;

    const failed = view.status === 'failed' && (
        <>
            {/*
             * A word longer than the line, a stack frame's name say, breaks
             * rather than scrolling the log sideways. Narrow, where the
             * section scrolls, the log keeps its height: as the one thing
             * there that scrolls itself, it was the one squeezed to fit the
             * pane, to 8px at `PANE_MIN_WIDTH`.
             */}
            {view.logTail.length > 0 && (
                <pre className={`sunk max-h-[9em] overflow-auto px-2 py-1 font-mono text-[11px] break-words whitespace-pre-wrap text-dim${wide ? '' : ' shrink-0'}`}>
                    {view.logTail.slice(-20).join('\n')}
                </pre>
            )}
            <div>
                <button type="button" onClick={() => void window.zanaris.homeServer.retry()} className="btn btn-red">
                    Try again
                </button>
            </div>
        </>
    );

    const section = (
        <>
            {open === 'world' && <World view={view} wide={wide} />}
            {open === 'characters' && <Characters view={view} wide={wide} />}
            {/* Keyed by the build, so a switch or a finished download reads that build's list. */}
            {open === 'commands' && (
                <Commands key={`${view.selected}:${line?.state ?? ''}`} cheats={view.settings.cheats} downloaded={line?.state === 'installed'} onOpen={setOpen} wide={wide} />
            )}
            {open === 'builds' && <Builds view={view} wide={wide} />}
            {open === 'friends' && share && <Friends view={share} status={view.status} wide={wide} />}
        </>
    );

    return (
        <div className="flex min-h-0 flex-1 flex-col gap-2">
            {/*
             * What the world is doing, which build it runs, the way to Builds
             * while that build is not downloaded, and a live share's warning,
             * which leads to Sharing. The build's commits are Builds', beside
             * the rest of that build.
             */}
            <div>
                <p className={view.status === 'failed' ? 'text-warn' : 'text-cream'} aria-live="polite">
                    {status}
                    {progress}
                    {/* A reason can hold a path, one word to the browser, which breaks rather than running past the pane. */}
                    {view.status === 'failed' && view.reason && <span className="block text-[12px] break-words text-dim">{view.reason}</span>}
                </p>
                {line && <p className="text-[12px] text-dim">{lineTitle(line)}</p>}
                {/* Only Builds downloads one, and narrow it is a menu away. A quiet button, as Characters' are: its colour sits on a span. */}
                {view.status === 'missing' && open !== 'builds' && (
                    <button type="button" onClick={() => setOpen('builds')} style={{ fontSize: 13, padding: '1px 8px' }} className="btn group mt-1">
                        <span className="text-dim group-hover:text-cream">Open Builds</span>
                    </button>
                )}
                {share?.status === 'live' && open !== 'friends' && (
                    <p className="text-[12px] text-warn">
                        Shared: anyone with the link can log in as anyone. <SectionLink label="Sharing" onClick={() => setOpen('friends')} />
                    </p>
                )}
            </div>

            {wide && failed}

            {/*
             * Chat's row of tabs, worn the same way and for the same reason:
             * buttons with aria-current, since there is no tabpanel here that
             * a tablist could point at.
             *
             * Narrow, the row is one tab naming the open section, which opens
             * main's menu of them: the row was a tab to a line at
             * `PANE_MIN_WIDTH`, five lines before any section. Under it the
             * rest scrolls as one page (homeserver/fill.ts), so what is running
             * and the way to another section stay in view.
             */}
            <div role="group" aria-label="Home server" className={wide ? 'flex flex-wrap items-center gap-[5px]' : 'flex'}>
                {wide ? (
                    sectionsOffered(share !== null).map(offered => (
                        <Tab key={offered.id} role="button" label={offered.label} open={open === offered.id} onSelect={() => setOpen(offered.id)} />
                    ))
                ) : (
                    <Tab
                        role="button"
                        menu
                        open
                        label={HOME_SERVER_SECTIONS.find(offered => offered.id === open)?.label ?? ''}
                        onSelect={event => {
                            const box = event.currentTarget.getBoundingClientRect();
                            void window.zanaris.homeServer.sectionMenu(open, box.left, box.bottom).then(chosen => {
                                if (chosen !== null) setOpen(chosen);
                            });
                        }}
                    />
                )}
            </div>

            {/*
             * The section sits in this one place in both shapes, so a pane
             * crossing `WIDE_ENOUGH` keeps what is open in it: a name half
             * typed, a search, a change still running.
             */}
            <div className={`flex min-h-0 flex-1 flex-col gap-2${wide ? '' : ' overflow-y-auto'}`}>
                {!wide && failed}
                {section}
            </div>
        </div>
    );
}
