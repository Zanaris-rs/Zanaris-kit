import { useState, type FormEvent, type ReactNode } from 'react';
import type { HiscoresView, PlayerSkill } from '../../shared/hiscores';
import { hiscoresSkillName, normaliseName } from '../../shared/hiscores';
import { OpenExternal } from '../icons';

/**
 * The profile keeps a looked-up name only while it is 30 characters or less
 * and drops it otherwise, so the box refuses to take one longer than that
 * rather than accepting a name the prefill would silently lose. Main rejects
 * the same length at the IPC boundary; this only spares the user typing it.
 */
const NAME_MAX = 30;

/*
 * Three numeric columns of fixed width and one name column that gives way.
 * The numbers are the reason: right-aligned tabular figures only line up
 * across rows if every row hands them the same box, so the columns are sized
 * for the widest value each can hold at 13px Arial — a seven-figure rank, a
 * total level of four digits and a comma, an Overall xp of nine digits and
 * two — and the skill name is the one that truncates when the panel narrows or
 * a scrollbar takes its 12px, as far as `WIDE_ENOUGH`, below which the table
 * gives way to a list. Sized in border-box terms because `table-fixed`
 * reads a <col> width that way, so the cell padding below comes out of these
 * numbers rather than adding to them. A column too narrow for its number does
 * not clip it and cannot wrap it either — a comma-separated figure offers no
 * break opportunity — so it overflows the cell, leftward out of a right-aligned
 * one and across its neighbour. That is why these are generous: the failure is
 * two numbers on top of each other, not a scrollbar.
 */
const COL_RANK = 'w-[66px]';
const COL_LEVEL = 'w-[44px]';
const COL_XP = 'w-[92px]';

/* The well's own padding, carried by the cells: a table cannot inherit it from the scroller. */
const CELL = 'px-1 py-[3px]';
const FIRST = 'pl-2';
const LAST = 'pr-2';

/*
 * The header stays put while the rows scroll under it. It carries its own
 * background because a sticky row is painted over the ones passing beneath
 * it: the well's colour, on the `thead` rather than each cell, so it is one
 * band with no seam between columns.
 */
const HEAD_GROUP = 'sticky top-0 bg-well';
const HEAD = `${CELL} text-[12px] font-normal text-dim`;

/** One skill's line. Overall is picked out in gold, as the client picks out a total. */
function Row({ skill }: { skill: PlayerSkill }): ReactNode {
    const name = hiscoresSkillName(skill.type);
    return (
        <tr className={skill.type === 0 ? 'text-gold' : undefined}>
            {/* The title is the whole name, however much of it the column has room for. */}
            <th scope="row" title={name} className={`${CELL} ${FIRST} truncate text-left font-normal`}>
                {name}
            </th>
            <td className={`${CELL} text-right tabular-nums`}>{skill.rank.toLocaleString()}</td>
            <td className={`${CELL} text-right tabular-nums`}>{skill.level.toLocaleString()}</td>
            <td className={`${CELL} ${LAST} text-right tabular-nums`}>{skill.xp.toLocaleString()}</td>
        </tr>
    );
}

/*
 * Narrow, a skill is two lines in the table's order: its name and level, then
 * its rank and xp, smaller, under them. The header above says so once, in
 * the same two lines, so a row need not label its numbers — labelled, an
 * eight-digit xp and its label no longer fit a line at `PANE_MIN_WIDTH`. Each
 * pair keeps to one line while it fits and puts its second figure on a line
 * of its own, still at the right, when it does not, as most ranks and xps do
 * not at `PANE_MIN_WIDTH` with the list's scrollbar showing.
 */
const PAIR = 'flex flex-wrap justify-between gap-x-2';
const NARROW_ROW = 'border-b border-edge-dark px-1 py-[3px] last:border-b-0';

/** The narrow header: which figure is which, in the lines the rows put them on. */
function NarrowHead(): ReactNode {
    return (
        <div aria-hidden="true" className={`${HEAD_GROUP} border-b border-edge-dark px-1 py-[3px] text-[12px] text-dim`}>
            <div className={PAIR}>
                <span>Skill</span>
                <span className="ml-auto">Lvl</span>
            </div>
            <div className={PAIR}>
                <span>Rank</span>
                <span className="ml-auto">XP</span>
            </div>
        </div>
    );
}

/** One skill, narrow. The header is hidden from a screen reader, so the figures are named here for one instead. */
function NarrowRow({ skill }: { skill: PlayerSkill }): ReactNode {
    return (
        <li className={NARROW_ROW}>
            <div className={`${PAIR}${skill.type === 0 ? ' text-gold' : ''}`}>
                <span>{hiscoresSkillName(skill.type)}</span>
                <span className="ml-auto tabular-nums">
                    <span className="sr-only">level </span>
                    {skill.level.toLocaleString()}
                </span>
            </div>
            <div className={`${PAIR} text-[12px] text-dim tabular-nums`}>
                <span>
                    <span className="sr-only">rank </span>
                    {skill.rank.toLocaleString()}
                </span>
                <span className="ml-auto">
                    {skill.xp.toLocaleString()}
                    <span className="sr-only"> xp</span>
                </span>
            </div>
        </li>
    );
}

/**
 * The pane width below which the lookup's button goes under the name box and
 * the table becomes the two-line list above.
 *
 * The table's three figures take 202px whatever the width, and the skill's
 * name has what is left: from here, with the list's scrollbar showing, 50px.
 * That holds most names whole and cuts the six longest, Woodcutting the
 * furthest, to "Wood…", which is still no other skill; the title has the
 * rest. Narrower, most names are cut to two or three letters, and below 238px
 * the figures no longer fit at all and the table scrolls sideways. A pane
 * knows its own width, so the shape is read from it, as Worlds' is.
 */
const WIDE_ENOUGH = 300;

/**
 * The Hiscores tool: a name, a table, and the server's own page.
 *
 * The lookup fires on submit and never on a keystroke. Lost City rate-limits
 * after a handful of requests inside a minute — typing a twelve-character name
 * would spend that budget before the player finished the name — so Enter or
 * the button is the only thing that asks the server anything.
 */
export default function Hiscores({ view, width }: { view: HiscoresView; width: number }): ReactNode {
    const wide = width >= WIDE_ENOUGH;
    /*
     * Seeded from the view once, then the box is the user's. `view.name` moves
     * only when some window on this server looks a name up, and following it
     * afterwards would rewrite a half-typed name under the cursor because
     * another window went first. The panel is unmounted whenever its pane
     * closes or is given something else, so reopening it does pick the
     * remembered name back up.
     */
    const [draft, setDraft] = useState(view.name);

    const loading = view.status === 'loading';
    const failed = !loading && view.error !== null;
    /*
     * Whether the box holds a name at all, asked of `normaliseName` rather than
     * of the string's length: it keeps only [a-z0-9_], so a box holding `!!!`
     * is as empty as one holding spaces, and the URL built from it would name
     * nobody. Main refuses both at the boundary; this keeps the button spent
     * rather than letting it look live and be ignored.
     */
    const ready = normaliseName(draft) !== '';

    const submit = (event: FormEvent): void => {
        event.preventDefault();
        if (!ready || loading) return;
        void window.zanaris.hiscores.lookup(draft.trim());
    };

    /*
     * Whose rows these are, in the form that actually went to the server.
     * `normaliseName` drops everything outside [a-z0-9_], so `José` is looked
     * up as `jos` — a valid three-letter name that may well belong to somebody
     * else, which comes back as another player's table rather than an honest
     * not-found. The same function the URL is built from is called here, so
     * this is the name that was asked for and not a second guess at it. It is
     * a caption rather than a warning: it also answers "whose numbers am I
     * looking at" when a failed lookup has left the last good table up under a
     * different name in the box.
     */
    const shown = view.shown === null ? null : normaliseName(view.shown);

    /* Canonical type order, Overall first, whatever order the server sent — and only the types it actually sent. */
    const rows = [...view.skills].sort((a, b) => a.type - b.type);

    return (
        <div className="flex min-h-0 flex-1 flex-col gap-2">
            {/* Narrow, the button is as wide as the pane under the box, as Worlds' Refresh is: beside it, the box was cut to a few letters. */}
            <form onSubmit={submit} className={wide ? 'flex items-center gap-1.5' : 'flex flex-col gap-1.5'}>
                <input
                    value={draft}
                    onChange={event => setDraft(event.target.value)}
                    aria-label="Player name"
                    placeholder="Player name"
                    maxLength={NAME_MAX}
                    autoComplete="off"
                    spellCheck={false}
                    className="sunk min-w-0 flex-1 px-[7px] py-[3px] font-sans text-[13px] text-cream placeholder:text-faint"
                />
                <button type="submit" disabled={!ready || loading} className="btn shrink-0">
                    {loading ? 'Looking up…' : 'Look up'}
                </button>
            </form>

            {/*
             * What the last lookup came to, under the box it answers, in the
             * words the service chose for it — except a name nobody holds,
             * which is said with the name, since the service's words name
             * nobody. A failed lookup leaves the last good table up below.
             * One live line says both a failure and a lookup under way, so
             * nothing is announced twice. A lookup under way is on the button
             * for the eye, and the last one's failure goes while it runs, so
             * the line is seen only for a failure. Unseen, it is `sr-only`,
             * out of the column's flow, so it adds no gap.
             */}
            <p aria-live="polite" className={failed ? 'text-[12px] break-words text-warn' : 'sr-only'}>
                {loading ? (
                    'Looking up…'
                ) : view.status === 'notFound' ? (
                    <>
                        No hiscores entry for <span className="text-cream">{normaliseName(view.name)}</span>.
                    </>
                ) : (
                    view.error
                )}
            </p>

            {shown !== null && (
                <p className="text-[12px] break-words text-dim">
                    Showing <span className="text-cream">{shown}</span>
                </p>
            )}

            <div className="sunk min-h-0 flex-1 overflow-y-auto">
                {rows.length === 0 ? (
                    /* Before any lookup, what the empty well is for. A lookup under way or refused says so in the line under the box. */
                    view.status === 'idle' && <p className="px-2 py-3 text-center text-[13px] text-dim">Type a name and press Enter to look it up.</p>
                ) : wide ? (
                    <table className="w-full table-fixed">
                        <colgroup>
                            <col />
                            <col className={COL_RANK} />
                            <col className={COL_LEVEL} />
                            <col className={COL_XP} />
                        </colgroup>
                        <thead className={HEAD_GROUP}>
                            <tr>
                                <th scope="col" className={`${HEAD} ${FIRST} truncate text-left`}>
                                    Skill
                                </th>
                                <th scope="col" className={`${HEAD} text-right`}>
                                    Rank
                                </th>
                                <th scope="col" className={`${HEAD} text-right`}>
                                    Lvl
                                </th>
                                <th scope="col" className={`${HEAD} ${LAST} text-right`}>
                                    XP
                                </th>
                            </tr>
                        </thead>
                        <tbody>
                            {rows.map(skill => (
                                <Row key={skill.type} skill={skill} />
                            ))}
                        </tbody>
                    </table>
                ) : (
                    <>
                        <NarrowHead />
                        <ul aria-label="Skills">
                            {rows.map(skill => (
                                <NarrowRow key={skill.type} skill={skill} />
                            ))}
                        </ul>
                    </>
                )}
            </div>

            {view.site && (
                <p className="text-[12px]">
                    {/*
                     * This leaves the kit, and not for want of somewhere to put it:
                     * the reference pane could hold it, but the pane shows the
                     * server's own curated links and main refuses any url that is
                     * not one of them. So it opens in the system browser, and the
                     * launcher's icon for a link off to the browser says so, with
                     * its label, rather than letting the window that appears be
                     * the way the user finds out.
                     */}
                    <button
                        type="button"
                        title="Open Full hiscores in your browser"
                        aria-label="Open Full hiscores in your browser"
                        onClick={() => void window.zanaris.hiscores.openSite()}
                        className="link inline-flex items-center gap-1"
                    >
                        Full hiscores
                        <OpenExternal />
                    </button>
                </p>
            )}
        </div>
    );
}
