import { useEffect, useMemo, useRef, useState } from 'react';
import { Search, Check } from 'lucide-react';
import { useT } from '../i18n/index.jsx';

export function CommandPalette({ open, onClose, commands }) {
    return open ? <PaletteDialog onClose={onClose} commands={commands} /> : null;
}

function PaletteDialog({ onClose, commands }) {
    const { t } = useT();
    const [query, setQuery] = useState('');
    const [active, setActive] = useState(0);
    const listRef = useRef(null);

    const results = useMemo(() => {
        const q = query.trim().toLowerCase();
        return q ? commands.filter(c => c.label.toLowerCase().includes(q)) : commands;
    }, [commands, query]);

    useEffect(() => {
        listRef.current?.querySelector('[data-active="true"]')?.scrollIntoView({ block: 'nearest' });
    }, [active, results]);

    const runAt = (i) => {
        const cmd = results[i];
        if (!cmd || cmd.disabled) return;
        onClose();
        cmd.run();
    };

    const onKeyDown = (e) => {
        if (e.key === 'Escape') { e.preventDefault(); onClose(); }
        else if (e.key === 'ArrowDown') { e.preventDefault(); setActive(i => Math.min(i + 1, results.length - 1)); }
        else if (e.key === 'ArrowUp') { e.preventDefault(); setActive(i => Math.max(i - 1, 0)); }
        else if (e.key === 'Enter') { e.preventDefault(); runAt(active); }
    };

    return (
        <div
            className="fixed inset-0 z-[600] flex items-start justify-center pt-[14vh] px-4 bg-black/60"
            onMouseDown={e => { if (e.target === e.currentTarget) onClose(); }}
        >
            <div
                role="dialog"
                aria-modal="true"
                aria-label={t('palette.title')}
                onKeyDown={onKeyDown}
                className="w-full max-w-[520px] rounded-lg border border-white/[0.16] bg-surface-high shadow-[0_12px_40px_rgba(0,0,0,0.55)] overflow-hidden"
            >
                <div className="flex items-center gap-2.5 px-4 border-b border-white/[0.13]">
                    <Search size={15} className="text-on-s3 flex-shrink-0" aria-hidden="true" />
                    <input
                        autoFocus
                        value={query}
                        onChange={e => { setQuery(e.target.value); setActive(0); }}
                        placeholder={t('palette.placeholder')}
                        aria-label={t('palette.placeholder')}
                        className="w-full bg-surface-low py-3.5 text-sm text-on-surface placeholder:text-on-s3 outline-none"
                    />
                    <kbd className="kbd flex-shrink-0">Esc</kbd>
                </div>

                <div ref={listRef} role="listbox" className="max-h-[320px] overflow-y-auto p-1.5">
                    {results.length === 0 && (
                        <div className="px-3 py-6 text-center text-xs text-on-s3">{t('palette.empty')}</div>
                    )}
                    {results.map((cmd, i) => {
                        const showGroup = i === 0 || results[i - 1].group !== cmd.group;
                        const isActive = i === active;
                        return (
                            <div key={cmd.id}>
                                {showGroup && (
                                    <div className="px-2.5 pt-2 pb-1 text-[11px] font-semibold uppercase tracking-[0.08em] text-on-s3">
                                        {cmd.group}
                                    </div>
                                )}
                                <button
                                    type="button"
                                    role="option"
                                    aria-selected={isActive}
                                    aria-disabled={cmd.disabled || undefined}
                                    data-active={isActive}
                                    onMouseMove={() => setActive(i)}
                                    onClick={() => runAt(i)}
                                    className={`w-full flex items-center justify-between gap-3 rounded-lg px-2.5 py-2 text-left text-sm transition-colors ${
                                        isActive ? 'bg-primary-action/20 text-on-surface' : 'text-on-s2'
                                    } ${cmd.disabled ? 'opacity-50 cursor-not-allowed' : ''}`}
                                >
                                    <span className="truncate">{cmd.label}</span>
                                    {cmd.disabled
                                        ? <span className="text-[11px] text-on-s3 flex-shrink-0">{cmd.disabledReason}</span>
                                        : cmd.hint && <kbd className="kbd flex-shrink-0">{cmd.hint}</kbd>}
                                </button>
                            </div>
                        );
                    })}
                </div>

                <div className="flex items-center gap-3 border-t border-white/[0.13] px-4 py-2 text-[11px] text-on-s3">
                    <span><kbd className="kbd">↑</kbd> <kbd className="kbd">↓</kbd></span>
                    <span><kbd className="kbd">Enter</kbd></span>
                </div>
            </div>
        </div>
    );
}

export function SaveIndicator({ lastSavedAt }) {
    const { t } = useT();
    const [now, setNow] = useState(() => Date.now());

    useEffect(() => {
        const id = setInterval(() => setNow(Date.now()), 5000);
        return () => clearInterval(id);
    }, []);

    if (!lastSavedAt) return null;
    const secs = Math.max(0, Math.round((now - lastSavedAt) / 1000));
    const label = secs < 5
        ? t('saveState.saved')
        : secs < 60
            ? t('saveState.savedAgo', { n: secs })
            : t('saveState.savedMin', { n: Math.floor(secs / 60) });

    return (
        <span className="hidden lg:inline-flex items-center gap-1.5 text-[11px] text-on-s3" role="status" aria-live="polite">
            <Check size={11} aria-hidden="true" />
            {label}
        </span>
    );
}
