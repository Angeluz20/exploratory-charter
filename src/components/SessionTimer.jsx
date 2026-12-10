import { useEffect, useRef, useState } from 'react';
import { useApp } from '../contexts/AppContext';
import { useT } from '../i18n/index.jsx';
import { Play, Square, Pause, Compass, Target, ChevronDown, BarChart2, Check } from 'lucide-react';
import { ConfirmDialog } from './ConfirmDialog';
import { Button } from './ui/button';
import { scopeCoverage } from '../utils/sessionHistory';

const HEUR_VISIBLE = 2;
const IDLE_THRESHOLD_MS = 5 * 60 * 1000;
const IDLE_CHECK_INTERVAL_MS = 30 * 1000;

export function SessionContextBar() {
    const {
        mission, selHeur, selScope, exploredScope, setExploredScope,
        elapsed, setElapsed, running, setRunning,
        started, setStarted, ended, setEnded, showToast, saveCurrentToHistory,
    } = useApp();
    const { t } = useT();
    const [heurOpen, setHeurOpen] = useState(false);
    const [scopeOpen, setScopeOpen] = useState(false);
    const scopeRef = useRef(null);
    const [confirmStop, setConfirmStop] = useState(false);
    const heurRef = useRef(null);
    const intervalRef = useRef(null);
    const lastActivityRef = useRef(null);

    useEffect(() => {
        if (!heurOpen) return;
        const handler = (e) => { if (heurRef.current && !heurRef.current.contains(e.target)) setHeurOpen(false); };
        document.addEventListener('mousedown', handler);
        return () => document.removeEventListener('mousedown', handler);
    }, [heurOpen]);

    useEffect(() => {
        if (!scopeOpen) return;
        const handler = (e) => { if (scopeRef.current && !scopeRef.current.contains(e.target)) setScopeOpen(false); };
        const onKey = (e) => { if (e.key === 'Escape') setScopeOpen(false); };
        document.addEventListener('mousedown', handler);
        document.addEventListener('keydown', onKey);
        return () => {
            document.removeEventListener('mousedown', handler);
            document.removeEventListener('keydown', onKey);
        };
    }, [scopeOpen]);

    const toggleExplored = (area) => setExploredScope(prev =>
        prev.includes(area) ? prev.filter(a => a !== area) : [...prev, area]);
    const exploredCount = selScope.filter(a => exploredScope.includes(a)).length;
    const coveragePct = scopeCoverage(selScope, exploredScope) ?? 0;

    function pad(n) { return String(n).padStart(2, '0'); }

    const elapsedRef = useRef(elapsed);
    useEffect(() => { elapsedRef.current = elapsed; });
    const runStartRef = useRef(null);

    useEffect(() => {
        if (!running) {
            runStartRef.current = null;
            return undefined;
        }
        runStartRef.current = { at: Date.now(), base: elapsedRef.current };
        const tick = () => {
            const start = runStartRef.current;
            if (start) setElapsed(start.base + Math.floor((Date.now() - start.at) / 1000));
        };
        intervalRef.current = setInterval(tick, 1000);
        document.addEventListener('visibilitychange', tick);
        return () => {
            clearInterval(intervalRef.current);
            document.removeEventListener('visibilitychange', tick);
        };
    }, [running, setElapsed]);

    useEffect(() => {
        if (!running) return undefined;
        lastActivityRef.current = Date.now();
        const markActive = () => { lastActivityRef.current = Date.now(); };
        const events = ['mousemove', 'keydown', 'click', 'scroll', 'touchstart', 'focus'];
        events.forEach(ev => window.addEventListener(ev, markActive, { passive: true }));
        document.addEventListener('visibilitychange', markActive);
        const checkId = setInterval(() => {
            if (document.hidden || !document.hasFocus()) {
                markActive();
                return;
            }
            if (Date.now() - lastActivityRef.current >= IDLE_THRESHOLD_MS) {
                const start = runStartRef.current;
                if (start) {
                    setElapsed(start.base + Math.max(0, Math.floor((lastActivityRef.current - start.at) / 1000)));
                }
                runStartRef.current = null;
                setRunning(false);
                showToast(t('timer.autoPaused'));
            }
        }, IDLE_CHECK_INTERVAL_MS);
        return () => {
            events.forEach(ev => window.removeEventListener(ev, markActive));
            document.removeEventListener('visibilitychange', markActive);
            clearInterval(checkId);
        };
    }, [running, setRunning, setElapsed, showToast, t]);

    const totalSec = (parseInt(mission.duracao) || 60) * 60;
    const pct = Math.min(100, Math.round((elapsed / totalSec) * 100));
    const m = Math.floor(elapsed / 60), s = elapsed % 60;

    const startTimer = () => {
        setRunning(true);
        setStarted(true);
        showToast(t('timer.started'));
    };

    const pauseTimer = () => setRunning(r => !r);

    const doStop = () => {
        setRunning(false);
        setEnded(true);
        saveCurrentToHistory({ ended: true }).then(failed => {
            if (failed) showToast(t('timer.historyMediaFailed', { count: failed }), 'warning');
        });
        showToast(t('timer.stopped'));
        setConfirmStop(false);
    };

    const statusDotClass = !started ? '' : ended ? 'ended' : running ? 'running' : 'paused';
    const statusLabel = !started
        ? t('timer.timerStatus.waiting')
        : ended
        ? t('timer.timerStatus.ended')
        : running
        ? t('timer.timerStatus.active')
        : t('timer.timerStatus.paused');

    const visibleHeur = selHeur.slice(0, HEUR_VISIBLE);
    const restCount = selHeur.length - HEUR_VISIBLE;

    const tagClass = 'inline-flex items-center px-1.5 py-0.5 rounded-full text-[11px] font-medium border border-primary/30 text-primary bg-primary-action/8';

    return (
        <div className="relative z-30 flex flex-wrap gap-3">
            <div className="rounded-lg border border-white/[0.13] px-2.5 py-2 bg-gradient-to-br from-white/[0.02] to-transparent backdrop-blur-[12px]" style={{ minWidth: 240, maxWidth: 310, flex: '1 1 240px' }}>
                <div className="flex items-center gap-1.5 text-[9px] font-bold tracking-[0.06em] uppercase text-on-s3 mb-1">
                    <span className={`timer-status-dot ${statusDotClass}`} /> {statusLabel}
                </div>
                <div className="flex items-center justify-between gap-2 mb-1.5">
                    <span className="font-mono text-base font-bold text-on-surface leading-none flex-shrink-0">{pad(m)}:{pad(s)}</span>
                    <div className="flex items-center gap-1 flex-shrink-0">
                        {!ended && (
                            <Button
                                variant={running ? 'outline' : 'action'} size="xs" className="h-6 px-2 gap-1"
                                onClick={running ? pauseTimer : startTimer}
                            >
                                {running ? <Pause size={10} fill="currentColor" /> : <Play size={10} fill="currentColor" />}
                                {running ? t('timer.pause') : started ? t('timer.resume') : t('timer.start')}
                            </Button>
                        )}
                        {started && !ended && (
                            <Button
                                variant="ghost" size="icon" className="h-6 w-6 text-sev-high hover:bg-sev-high/10"
                                onClick={() => setConfirmStop(true)}
                                title={t('timer.stop')}
                            >
                                <Square size={10} fill="currentColor" />
                            </Button>
                        )}
                    </div>
                </div>
                <div className="h-1 rounded-full bg-white/[0.08] overflow-hidden">
                    <div
                        className="h-full rounded-full bg-primary-action transition-all duration-1000"
                        style={{ width: `${pct}%` }}
                    />
                </div>
            </div>
            <div className="rounded-lg border border-white/[0.13] px-2.5 py-2 bg-gradient-to-br from-white/[0.02] to-transparent backdrop-blur-[12px]" style={{ minWidth: 200, maxWidth: 300, flex: '1 1 200px' }}>
                <div className="flex items-center gap-1 text-[9px] font-bold tracking-[0.06em] uppercase text-on-s3 mb-1">
                    <Compass size={10} className="text-primary" /> {t('timer.mission')}
                </div>
                <div className="text-[11px] text-on-s2 leading-snug overflow-hidden" style={{ display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical' }}>
                    {mission.objetivo || t('timer.noObjective')}
                </div>
            </div>
            <div ref={heurRef} className="relative rounded-lg border border-white/[0.13] px-2.5 py-2 bg-gradient-to-br from-white/[0.02] to-transparent backdrop-blur-[12px]" style={{ minWidth: 200, maxWidth: 300, flex: '1 1 200px' }}>
                <div className="flex items-center gap-1 text-[9px] font-bold tracking-[0.06em] uppercase text-on-s3 mb-1">
                    <Target size={10} className="text-primary" /> {t('timer.heuristics')}
                </div>
                <div>
                    {selHeur.length > 0 ? (
                        <div className="flex flex-wrap items-center gap-1">
                            {visibleHeur.map(h => <span key={h} className={tagClass}>{h}</span>)}
                            {restCount > 0 && (
                                <Button
                                    variant="ghost"
                                    onClick={() => setHeurOpen(o => !o)}
                                    className={`${tagClass} h-auto hover:bg-primary-action/16 transition-colors`}
                                >
                                    +{restCount} <ChevronDown size={10} className="ml-0.5" />
                                </Button>
                            )}
                        </div>
                    ) : (
                        <span className="text-[11px] opacity-50">{t('timer.noHeuristics')}</span>
                    )}
                </div>
                {heurOpen && (
                    <div className="absolute z-20 top-full left-0 right-0 mt-1 rounded-lg border border-white/[0.16] p-2 flex flex-wrap gap-1 shadow-[0_8px_24px_rgba(0,0,0,0.5)]" style={{ background: 'linear-gradient(160deg, #1c1e25 0%, #0e1a2a 60%)', backdropFilter: 'blur(20px)' }}>
                        {selHeur.map(h => <span key={h} className={tagClass}>{h}</span>)}
                    </div>
                )}
            </div>
            <div ref={scopeRef} className="relative rounded-lg border border-white/[0.13] bg-gradient-to-br from-white/[0.02] to-transparent backdrop-blur-[12px]" style={{ minWidth: 160, maxWidth: 240, flex: '1 1 160px' }}>
                <button
                    type="button"
                    onClick={() => selScope.length && setScopeOpen(o => !o)}
                    disabled={!selScope.length}
                    aria-expanded={scopeOpen}
                    aria-haspopup="true"
                    title={selScope.length ? t('timer.scopeHint') : undefined}
                    className="w-full text-left px-2.5 py-2 rounded-lg enabled:hover:bg-white/[0.03] transition-colors"
                >
                    <div className="flex items-center gap-1 text-[9px] font-bold tracking-[0.06em] uppercase text-on-s3 mb-1">
                        <BarChart2 size={10} className="text-primary" /> {t('timer.scope')}
                        {selScope.length > 0 && <ChevronDown size={10} className={`ml-auto transition-transform ${scopeOpen ? 'rotate-180' : ''}`} />}
                    </div>
                    {selScope.length ? (
                        <div className="flex items-center gap-2">
                            <span className="text-[11px] text-on-s2 font-semibold flex-shrink-0">{exploredCount}/{selScope.length}</span>
                            <div className="flex-1 h-1 rounded-full bg-white/[0.08] overflow-hidden">
                                <div className="h-full rounded-full bg-primary-action transition-all" style={{ width: `${coveragePct}%` }} />
                            </div>
                        </div>
                    ) : (
                        <span className="text-[11px] text-on-s3">{t('timer.noScope')}</span>
                    )}
                </button>
                {scopeOpen && (
                    <div
                        className="absolute z-20 top-full right-0 mt-1 w-64 rounded-lg border border-white/[0.16] p-2 shadow-[0_8px_24px_rgba(0,0,0,0.5)]"
                        style={{ background: 'linear-gradient(160deg, #1c1e25 0%, #0e1a2a 60%)', backdropFilter: 'blur(20px)' }}
                    >
                        <div className="text-[11px] text-on-s3 mb-1.5 px-1">{t('timer.scopeHint')}</div>
                        <ul className="flex flex-col gap-0.5">
                            {selScope.map(area => {
                                const done = exploredScope.includes(area);
                                return (
                                    <li key={area}>
                                        <button
                                            type="button"
                                            role="checkbox"
                                            aria-checked={done}
                                            onClick={() => toggleExplored(area)}
                                            className="w-full flex items-center gap-2 rounded-md px-1.5 py-1 text-left text-[12px] text-on-s2 hover:bg-white/[0.05] focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"
                                        >
                                            <span className={`flex h-3.5 w-3.5 flex-shrink-0 items-center justify-center rounded border ${done ? 'border-primary-action bg-primary-action text-white' : 'border-white/25'}`}>
                                                {done && <Check size={10} strokeWidth={3} />}
                                            </span>
                                            <span className={done ? 'text-on-surface' : ''}>{area}</span>
                                        </button>
                                    </li>
                                );
                            })}
                        </ul>
                    </div>
                )}
            </div>

            {confirmStop && (
                <ConfirmDialog
                    message={t('timer.stopConfirm')}
                    onConfirm={doStop}
                    onCancel={() => setConfirmStop(false)}
                    danger
                />
            )}
        </div>
    );
}
