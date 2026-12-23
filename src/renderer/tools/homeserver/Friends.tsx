import { useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import type { HomeServerStatus } from '../../../shared/homeserver';
import type { ShareView } from '../../../shared/share';
import { scrollClass } from './fill';

/* .btn carries the gold label; a quieter button overrides it inline, as World does. */
const MUTED: CSSProperties = { color: 'var(--color-dim)' };
/*
 * Narrow, every button here has 4px sides rather than the 12 `.btn` gives, as
 * World's switches do. At `PANE_MIN_WIDTH`, with the tool's scrollbar showing,
 * a button has 88px, and with the wider sides Open in browser could be no
 * narrower than 91: "browser" and its sides.
 */
const TIGHT: CSSProperties = { paddingLeft: 4, paddingRight: 4 };
const COPIED_MS = 1_500;

/** A world that will not come back by itself: a failed one waits for Try again, and a missing one for a download. */
function worldDown(status: HomeServerStatus): boolean {
    return status === 'failed' || status === 'missing' || status === 'downloading';
}

/**
 * What a live link leads to while the world is not running, or nothing while
 * it is. A restart passes through the other statuses and keeps the link,
 * since the share never follows the world's status.
 */
function worldLine(status: HomeServerStatus): ReactNode {
    if (status === 'ready') return null;
    if (status === 'failed') {
        return (
            <p className="text-[12px] text-warn" aria-live="polite">
                Your home server stopped. Friends can't join until it runs again.
            </p>
        );
    }
    if (status === 'missing' || status === 'downloading') {
        return (
            <p className="text-[12px] text-dim" aria-live="polite">
                Friends can't join until your home server is downloaded and running.
            </p>
        );
    }
    return (
        <p className="text-[12px] text-dim" aria-live="polite">
            Restarting. The link stays the same.
        </p>
    );
}

/**
 * The Sharing section: sharing the world with a link. Every rule is in main —
 * what to ask first, when the share ends — so this only draws the view and
 * forwards four clicks. Share stays offered while the world is not running,
 * since whether to share is main's; what friends would meet is said beside it.
 *
 * Share's note sits under it at every width. Narrow, what sits beside Cancel
 * goes above it instead: beside it, the words it cancels were left a word to
 * a line and Cancel went past the section's edge.
 */
export default function Friends({ view, status, wide }: { view: ShareView; status: HomeServerStatus; wide: boolean }): ReactNode {
    const [copied, setCopied] = useState(false);
    useEffect(() => {
        if (!copied) return;
        const timer = setTimeout(() => setCopied(false), COPIED_MS);
        return () => clearTimeout(timer);
    }, [copied]);

    if (!view.available) {
        return (
            <section aria-label="Sharing">
                <p className="text-[12px] text-dim">Sharing isn't available on this computer: Cloudflare makes no tunnel program for it.</p>
            </section>
        );
    }

    const row = wide ? 'flex items-center gap-2' : 'flex flex-col items-start gap-1.5';
    const sides = wide ? undefined : TIGHT;
    const cancel = (
        <button type="button" onClick={() => void window.zanaris.share.stop()} style={{ ...MUTED, ...sides }} className="btn">
            Cancel
        </button>
    );

    return (
        <section aria-label="Sharing" className={scrollClass(wide)}>
            {view.status === 'off' && (
                <div className="flex flex-col items-start gap-1.5">
                    <button type="button" onClick={() => void window.zanaris.share.start()} style={sides} className="btn">
                        Share
                    </button>
                    <span className="text-[12px] text-dim">Friends join from their browser.</span>
                    {worldDown(status) && <span className="text-[12px] text-dim">Your home server isn't running, so friends will see an error until it is.</span>}
                </div>
            )}
            {view.status === 'downloading' && (
                <div className={row} aria-live="polite">
                    <span className="text-cream">Downloading Cloudflare's tunnel program… {Math.floor((view.progress ?? 0) * 100)}%</span>
                    {cancel}
                </div>
            )}
            {view.status === 'connecting' && (
                <div className={row} aria-live="polite">
                    <span className="text-cream">Opening a link…</span>
                    {cancel}
                </div>
            )}
            {view.status === 'checking' && (
                <div className={row} aria-live="polite">
                    <span className="text-cream">Waiting for the link to go live…</span>
                    {cancel}
                </div>
            )}
            {view.status === 'live' && view.url && (
                <>
                    <p className="sunk mt-1 cursor-text px-2 py-1 font-mono text-[12px] break-all text-cream select-text">{view.url}</p>
                    <div className="mt-1.5 flex flex-wrap items-center gap-2">
                        <button
                            type="button"
                            onClick={() => {
                                void window.zanaris.share.copyLink();
                                setCopied(true);
                            }}
                            style={sides}
                            className="btn"
                        >
                            {copied ? 'Copied' : 'Copy link'}
                        </button>
                        <button type="button" onClick={() => void window.zanaris.share.openLink()} style={sides} className="btn">
                            Open in browser
                        </button>
                        <button type="button" onClick={() => void window.zanaris.share.stop()} style={sides} className="btn btn-red">
                            Stop sharing
                        </button>
                    </div>
                    <p className="mt-1.5 text-[12px] text-warn">Anyone with this link can log in as any character, yours included.</p>
                    {worldLine(status)}
                </>
            )}
            {view.status === 'failed' && (
                <>
                    <p className="text-warn" aria-live="polite">
                        Sharing stopped
                        {view.reason && <span className="block text-[12px] break-words text-dim">{view.reason}</span>}
                    </p>
                    <div className="mt-1.5 flex flex-wrap items-center gap-2">
                        <button type="button" onClick={() => void window.zanaris.share.start()} style={sides} className="btn btn-red">
                            Try again
                        </button>
                        <button type="button" onClick={() => void window.zanaris.share.stop()} style={{ ...MUTED, ...sides }} className="btn">
                            Dismiss
                        </button>
                    </div>
                </>
            )}
        </section>
    );
}
