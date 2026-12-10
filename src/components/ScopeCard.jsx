import { useState } from 'react';
import { useApp } from '../contexts/AppContext';
import { useT } from '../i18n/index.jsx';
import { BarChart2, Plus, Check } from 'lucide-react';
import { Card, CardHeader, CardHeaderIcon, CardTitle, CardContent } from './ui/card';

function ChipGroup({ label, placeholder, opts, sel, addVal, onToggle, onAdd, onChangeVal, divider = false }) {
    const { t } = useT();
    const [adding, setAdding] = useState(false);

    const close = () => { setAdding(false); onChangeVal(''); };

    return (
        <div className={`flex-1 min-w-[240px] flex flex-col gap-3${divider ? ' lg:border-l lg:border-white/[0.13] lg:pl-8' : ''}`}>
            <div className="flex items-center justify-between">
                <span className="text-[13px] font-semibold text-on-surface">{label}</span>
                {sel.length > 0 && (
                    <span className="inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 rounded-full bg-primary/15 text-primary text-[11px] font-semibold font-mono" aria-label={t('common.nSelected', { n: sel.length })}>
                        {sel.length}
                    </span>
                )}
            </div>

            <div className="flex flex-wrap gap-2" role="group" aria-label={label}>
                {opts.map(opt => {
                    const on = sel.includes(opt);
                    return (
                        <button
                            key={opt}
                            type="button"
                            aria-pressed={on}
                            onClick={() => onToggle(opt)}
                            className={`chip !px-3 !py-1.5 !text-xs${on ? ' active' : ''}`}
                        >
                            {on && <Check size={11} strokeWidth={3} aria-hidden="true" />}
                            {opt}
                        </button>
                    );
                })}

                {adding ? (
                    <form
                        onSubmit={e => { e.preventDefault(); onAdd(); }}
                        className="inline-flex"
                    >
                        <input
                            autoFocus
                            value={addVal}
                            onChange={e => onChangeVal(e.target.value)}
                            onKeyDown={e => { if (e.key === 'Escape') close(); }}
                            onBlur={() => { if (!addVal.trim()) close(); }}
                            placeholder={placeholder}
                            aria-label={placeholder}
                            className="h-[30px] w-40 rounded-full border border-primary/50 bg-surface-low px-3 text-xs text-on-surface placeholder:text-on-s3 outline-none"
                        />
                    </form>
                ) : (
                    <button
                        type="button"
                        onClick={() => setAdding(true)}
                        className="chip !px-3 !py-1.5 !text-xs !border-dashed text-on-s3"
                        title={placeholder}
                    >
                        <Plus size={11} aria-hidden="true" /> {t('common.add')}
                    </button>
                )}
            </div>
        </div>
    );
}

export function ScopeCard() {
    const {
        scopeOpts, setScopeOpts, selScope, setSelScope,
        heurOpts, setHeurOpts, selHeur, setSelHeur,
        showToast,
    } = useApp();
    const { t } = useT();

    const [addVals, setAddVals] = useState({ scope: '', heur: '' });

    const cfgMap = {
        scope: { opts: scopeOpts, setOpts: setScopeOpts, sel: selScope, setSel: setSelScope },
        heur: { opts: heurOpts,  setOpts: setHeurOpts,  sel: selHeur,  setSel: setSelHeur  },
    };

    const toggleSel = (type, opt) => {
        const { sel, setSel } = cfgMap[type];
        if (sel.includes(opt)) setSel(sel.filter(s => s !== opt));
        else setSel([...sel, opt]);
    };

    const addItem = (type) => {
        const { opts, setOpts, sel, setSel } = cfgMap[type];
        const val = addVals[type].trim();
        if (!val) return;
        if (opts.includes(val)) { showToast(t('scope.alreadyExists')); return; }
        setOpts([...opts, val]);
        setSel([...sel, val]);
        setAddVals(prev => ({ ...prev, [type]: '' }));
        showToast(t('scope.added', { item: val }));
    };

    const changeVal = (type, value) => setAddVals(prev => ({ ...prev, [type]: value }));

    return (
        <Card>
            <CardHeader>
                <CardHeaderIcon><BarChart2 size={16} /></CardHeaderIcon>
                <CardTitle>{t('scope.title')}</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col lg:flex-row gap-8">
                <ChipGroup
                    label={t('scope.scope')} placeholder={t('scope.newScope')}
                    opts={scopeOpts} sel={selScope} addVal={addVals.scope}
                    onToggle={opt => toggleSel('scope', opt)} onAdd={() => addItem('scope')} onChangeVal={v => changeVal('scope', v)}
                />
                <ChipGroup
                    label={t('scope.heuristics')} placeholder={t('scope.newHeuristic')}
                    opts={heurOpts} sel={selHeur} addVal={addVals.heur}
                    onToggle={opt => toggleSel('heur', opt)} onAdd={() => addItem('heur')} onChangeVal={v => changeVal('heur', v)} divider
                />
            </CardContent>
        </Card>
    );
}
