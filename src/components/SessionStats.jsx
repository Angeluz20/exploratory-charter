import { useState } from 'react';
import { useApp } from '../contexts/AppContext';
import { useT } from '../i18n/index.jsx';
import { History, Trash2, ChevronDown, ChevronUp, Download } from 'lucide-react';
import { Button } from './ui/button';
import { rehydrateEvidenceMedia } from '../utils/evidenceStore';

function sevCount(entry, sev) {
    return entry[sev] ?? (entry.findings || []).filter(f => f.sev === sev).length;
}

function fmtTime(secs) {
    const h = Math.floor(secs / 3600);
    const m = Math.floor((secs % 3600) / 60);
    if (h > 0) return `${h}h${String(m).padStart(2,'0')}`;
    return `${m}min`;
}

export function SessionStats({ onNavigate }) {
    const { t, lang } = useT();
    const { history, clearHistory: clearStoredHistory, loadSession: loadIntoApp, showToast } = useApp();
    const [open, setOpen] = useState(false);

    if (history.length === 0) return null;

    const totalFindings = history.reduce((s, h) => s + h.total, 0);
    const totalTime     = history.reduce((s, h) => s + h.elapsed, 0);
    const n             = history.length;

    const clearHistory = () => {
        clearStoredHistory();
        setOpen(false);
    };

    const loadSession = async (s) => {
        const findings = await rehydrateEvidenceMedia(s.findings || []);
        loadIntoApp({ ...s, findings });
        showToast(t('stats.loaded'));
        setOpen(false);
        onNavigate?.('report');
    };

    const sessionsLabel = n === 1
        ? t('stats.sessions', { n })
        : t('stats.sessionsPlural', { n });

    return (
        <div className="border-t border-white/[0.13] px-3 pt-2 pb-1">
            <Button
                variant="ghost"
                onClick={() => setOpen(o => !o)}
                className="w-full h-auto justify-start gap-1.5 px-1.5 py-1 rounded-md text-on-s3"
            >
                <History size={12} className="flex-shrink-0" />
                <span className="text-[11px] font-semibold flex-1 text-left">
                    {sessionsLabel}
                </span>
                {open ? <ChevronUp size={11} /> : <ChevronDown size={11} />}
            </Button>

            {open && (
                <div className="pt-2 pb-1">
                    <div className="flex gap-1.5 mb-2.5">
                        <div className="flex-1 rounded-lg bg-primary-action/10 border border-primary-action/20 px-2 py-1.5 text-center">
                            <div className="text-[15px] font-bold text-primary font-mono">{totalFindings}</div>
                            <div className="text-[9px] text-on-s3 uppercase tracking-[0.06em] mt-px">
                                {lang === 'en' ? 'findings' : 'achados'}
                            </div>
                        </div>
                        <div className="flex-1 rounded-lg bg-sev-low/[0.06] border border-sev-low/[0.15] px-2 py-1.5 text-center">
                            <div className="text-[15px] font-bold text-sev-low font-mono">{fmtTime(totalTime)}</div>
                            <div className="text-[9px] text-on-s3 uppercase tracking-[0.06em] mt-px">
                                {t('stats.time')}
                            </div>
                        </div>
                    </div>

                    <div className="flex flex-col gap-1 max-h-40 overflow-y-auto">
                        {[...history].reverse().slice(0, 5).map((s, i) => {
                            const canLoad = !!s.mission;
                            return (
                                <div key={i} className="rounded-md bg-white/[0.03] border border-white/[0.13] px-2 py-1.5">
                                    <div className="flex justify-between items-center gap-1.5">
                                        <span className="text-[11px] text-on-s2 font-semibold overflow-hidden text-ellipsis whitespace-nowrap flex-1">
                                            {s.explorar || (lang === 'en' ? 'Untitled' : 'Sem título')}
                                        </span>
                                        <span className="text-[11px] text-on-s3 font-mono flex-shrink-0">
                                            {s.total} · {fmtTime(s.elapsed)}
                                        </span>
                                        <Button
                                            variant="ghost"
                                            size="icon"
                                            onClick={() => canLoad && loadSession(s)}
                                            disabled={!canLoad}
                                            title={canLoad ? t('stats.load') : t('stats.legacyNoData')}
                                            className={`h-5 w-5 flex-shrink-0 p-0.5 rounded ${canLoad ? 'text-primary' : 'text-on-s3'}`}
                                        >
                                            <Download size={11} />
                                        </Button>
                                    </div>
                                    <div className="flex gap-0.5 mt-1">
                                        {sevCount(s, 'critico') > 0 && <span className="text-[9px] px-1.5 py-px rounded-full bg-sev-critical/10 text-sev-critical font-bold">●{sevCount(s, 'critico')}</span>}
                                        {s.high > 0 && <span className="text-[9px] px-1.5 py-px rounded-full bg-sev-high/10 text-sev-high font-bold">●{s.high}</span>}
                                        {s.med  > 0 && <span className="text-[9px] px-1.5 py-px rounded-full bg-sev-med/10 text-sev-med font-bold">●{s.med}</span>}
                                        {s.low  > 0 && <span className="text-[9px] px-1.5 py-px rounded-full bg-sev-low/10 text-sev-low font-bold">●{s.low}</span>}
                                        {s.obs  > 0 && <span className="text-[9px] px-1.5 py-px rounded-full bg-sev-obs/10 text-sev-obs font-bold">●{s.obs}</span>}
                                        {sevCount(s, 'improvement') > 0 && <span className="text-[9px] px-1.5 py-px rounded-full bg-sev-improvement/10 text-sev-improvement font-bold">●{sevCount(s, 'improvement')}</span>}
                                    </div>
                                </div>
                            );
                        })}
                    </div>

                    <Button
                        variant="destructive"
                        onClick={clearHistory}
                        className="mt-2 w-full h-auto py-1 gap-1 text-[11px] font-semibold opacity-60 hover:opacity-100"
                    >
                        <Trash2 size={10} /> {t('stats.clear')}
                    </Button>
                </div>
            )}
        </div>
    );
}
