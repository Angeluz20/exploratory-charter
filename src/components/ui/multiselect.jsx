import { useState, useRef, useEffect, useId } from 'react';
import { ChevronDown, Check, Plus } from 'lucide-react';
import { useT } from '../../i18n/index.jsx';
import { Input } from './input';
import { Button } from './button';
import { Label } from './label';

export function MultiSelect({ label, opts, sel, onToggle, addVal, onAdd, onChangeVal, placeholder, getLabel = o => o }) {
    const { t } = useT();
    const [open, setOpen] = useState(false);
    const panelRef = useRef(null);
    const triggerRef = useRef(null);
    const listboxId = useId();

    useEffect(() => {
        if (open && panelRef.current) {
            panelRef.current.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        }
    }, [open]);

    const close = () => {
        setOpen(false);
        triggerRef.current?.focus();
    };

    const moveFocus = (dir) => {
        const active = document.activeElement;
        const options = Array.from(panelRef.current?.querySelectorAll('[role="option"]') || []);
        const idx = options.indexOf(active);
        const next = idx === -1 ? options[0] : options[(idx + dir + options.length) % options.length];
        next?.focus();
    };

    const summary = sel.length === 0
        ? t('common.noneSelected')
        : opts.length > 0 && sel.length === opts.length
            ? t('common.allSelected')
            : sel.length <= 2
                ? sel.map(getLabel).join(', ')
                : t('common.nSelected', { n: sel.length });

    return (
        <div className="flex-1 min-w-[220px]">
            <Label id={`${listboxId}-label`}>{label}</Label>
            <button
                ref={triggerRef}
                type="button"
                aria-haspopup="listbox"
                aria-expanded={open}
                aria-controls={listboxId}
                aria-labelledby={`${listboxId}-label`}
                onClick={() => setOpen(o => !o)}
                onKeyDown={e => { if (e.key === 'Escape' && open) { e.preventDefault(); close(); } }}
                className={`w-full flex items-center justify-between gap-2 border px-3 h-9 text-[13px] text-left bg-surface-low transition-colors ${
                    open ? 'border-primary rounded-t-lg' : 'rounded-lg border-white/[0.13] hover:border-white/25'
                }`}
            >
                <span className={`truncate ${sel.length === 0 ? 'text-on-s3' : 'text-on-s2'}`}>{summary}</span>
                <ChevronDown size={14} className={`flex-shrink-0 text-on-s3 transition-transform ${open ? 'rotate-180' : ''}`} />
            </button>

            {open && (
                <div
                    ref={panelRef}
                    id={listboxId}
                    role="listbox"
                    aria-multiselectable="true"
                    aria-labelledby={`${listboxId}-label`}
                    className="rounded-b-lg border border-t-0 border-primary/50 bg-surface-high"
                    onKeyDown={e => {
                        if (e.key === 'Escape') { e.preventDefault(); close(); }
                        else if (e.key === 'ArrowDown') { e.preventDefault(); moveFocus(1); }
                        else if (e.key === 'ArrowUp') { e.preventDefault(); moveFocus(-1); }
                    }}
                >
                    <div className="py-1">
                        {opts.map(o => {
                            const checked = sel.includes(o);
                            return (
                                <div
                                    key={o}
                                    role="option"
                                    aria-selected={checked}
                                    tabIndex={0}
                                    onClick={() => onToggle(o)}
                                    onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onToggle(o); } }}
                                    className="flex items-center gap-2.5 px-3 py-2 text-[13px] text-on-s2 cursor-pointer select-none hover:bg-white/[0.06] focus-visible:bg-white/[0.08] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-primary/60 transition-colors"
                                >
                                    <span className={`w-4 h-4 rounded flex items-center justify-center flex-shrink-0 border transition-all ${
                                        checked ? 'bg-primary-action border-primary-action' : 'border-white/20'
                                    }`}>
                                        {checked && <Check size={10} strokeWidth={3} className="text-white" />}
                                    </span>
                                    <span className={checked ? 'text-on-surface' : ''}>{getLabel(o)}</span>
                                </div>
                            );
                        })}
                    </div>
                    {onAdd && (
                        <div className="flex gap-2 p-2 border-t border-white/[0.13]">
                            <Input
                                value={addVal}
                                onChange={e => onChangeVal(e.target.value)}
                                onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); onAdd(); } }}
                                placeholder={placeholder}
                                className="text-[13px] py-1.5 h-8"
                            />
                            <Button
                                variant="ghost" size="icon" onClick={onAdd} className="flex-shrink-0"
                                title={t('common.add')} aria-label={t('common.add')}
                            >
                                <Plus size={14} />
                            </Button>
                        </div>
                    )}
                </div>
            )}
        </div>
    );
}
