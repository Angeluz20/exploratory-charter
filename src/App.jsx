import { useState, useEffect, useRef, lazy, Suspense } from 'react';
import { safeSetItem } from './utils/storage';
import { AppProvider, useApp } from './contexts/AppContext';
import { loadAndDecrypt } from './utils/crypto';
import { SetupScreen } from './components/SetupScreen';
import { SettingsModal } from './components/SettingsModal';
import { SessionContextBar } from './components/SessionTimer';
import { MissionCard } from './components/MissionCard';
import { ScopeCard } from './components/ScopeCard';
import { FindingsCard } from './components/FindingsCard';
import { SeverityBarChart } from './components/SeverityBarChart';
import { ReportCard } from './components/ReportCard';
import { PlatformCard } from './components/PlatformCard';
import { WaitingList } from './components/WaitingList';
import { ConfirmDialog } from './components/ConfirmDialog';
import { NotesPanel } from './components/NotesPanel';
import { SessionStats } from './components/SessionStats';
import { CommandPalette, SaveIndicator } from './components/CommandPalette';
import { Button } from './components/ui/button';
import { Separator } from './components/ui/separator';
import { Toaster } from './components/ui/toast';
import { azWhoAmI } from './hooks/usePlatformApi';
import { useT } from './i18n/index.jsx';
import { buildSessionExport, parseSessionImport } from './utils/sessionIO';
import { friendlyError } from './utils/platformSync';
import { RefreshCw, Plus, Check, ArrowRight, PlugZap, History, Settings, LogOut, UserCircle2, Languages, BarChart3, Info, Download, Upload, SearchCheck, Compass, Loader2, PanelLeftClose, PanelLeftOpen } from 'lucide-react';
import './index.css';

const MetricsPage = lazy(() => import('./components/MetricsPage').then(m => ({ default: m.MetricsPage })));
const AboutPage = lazy(() => import('./components/AboutPage').then(m => ({ default: m.AboutPage })));
const BugModal = lazy(() => import('./components/BugModal').then(m => ({ default: m.BugModal })));
const SIDEBAR_HIDDEN_KEY = 'qa_sidebar_hidden';

function PageLoadingFallback() {
    return (
        <div className="flex items-center justify-center py-24">
            <Loader2 size={24} className="spin text-on-s3" />
        </div>
    );
}

function LoadingSplash() {
    const { t } = useT();
    return (
        <div className="min-h-screen flex flex-col items-center justify-center gap-4 bg-bg">
            <Loader2 size={28} className="spin text-on-s3" />
            <span className="text-[13px] text-on-s3">{t('app.loadingSession')}</span>
        </div>
    );
}

function LangToggle() {
    const { lang, toggle } = useT();
    return (
        <button
            onClick={toggle}
            title={lang === 'pt-BR' ? 'Switch to English' : 'Mudar para Português'}
            className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-white/[0.15] text-[11px] font-bold text-on-s3 hover:text-on-surface hover:border-white/25 transition-all tracking-wider"
        >
            <Languages size={13} /> {lang === 'pt-BR' ? 'PT' : 'EN'}
        </button>
    );
}

function Inner() {
    const {
        toasts, dismissToast, mission, setMission,
        showToast, authLoading, config, handleLogin, handleLogout,
        started, ended, running, doReset, refreshCurrentSprint,
        setStarted, setRunning,
        setSelScope, setSelRisk, setSelHeur, setExploredScope,
        pendingSnapshot, restoreSnapshot, discardSnapshot,
        getSessionData, loadSession, queueCurrentSession, lastSavedAt,
        enterOffline, isOffline, startDemo, isDemo,
    } = useApp();
    const { t, lang, toggle: toggleLang } = useT();
    const [paletteOpen, setPaletteOpen] = useState(false);

    const [sidebarHidden, setSidebarHidden] = useState(() => {
        try {
            const stored = localStorage.getItem(SIDEBAR_HIDDEN_KEY);
            if (stored !== null) return stored === '1';
        } catch {  }
        return typeof window !== 'undefined' && window.innerWidth < 1100;
    });
    const toggleSidebar = () => setSidebarHidden(h => {
        safeSetItem(SIDEBAR_HIDDEN_KEY, h ? '0' : '1');
        return !h;
    });

    const STEPS = [
        { id: 'plan',    label: t('nav.plan'),    hint: t('nav.planHint')    },
        { id: 'execute', label: t('nav.explore'), hint: t('nav.exploreHint') },
        { id: 'report',  label: t('nav.report'),  hint: t('nav.reportHint')  },
    ];
    const STEP_IDS = STEPS.map(s => s.id);

    const [activeStep, setActiveStep] = useState('plan');
    const [lastGatedStep, setLastGatedStep] = useState('plan');
    const [bugModalIdx, setBugModalIdx] = useState(null);
    const [fetchedUser, setCurrentUser] = useState(null);
    const currentUser = config?.platform === 'azure' ? fetchedUser : null;
    const [avatarFailed, setAvatarFailed] = useState(false);
    const [showSetup, setShowSetup] = useState(false);
    const [changingCredentials, setChangingCredentials] = useState(false);
    const [pendingConfirm, setPendingConfirm] = useState(null);
    const exportFileRef = useRef(null);

    useEffect(() => {
        if (config?.platform === 'azure' && config?.pat && config?.org) {
            azWhoAmI(config.pat, config.org)
                .then(u => {
                    setCurrentUser(u);
                    setAvatarFailed(false);
                    if (!mission.testador && u?.displayName) {
                        setMission(prev => ({ ...prev, testador: u.displayName }));
                    }
                })
                .catch(err => console.error('Error fetching user profile', err));
        }
    }, [config, mission.testador, setMission]);

    useEffect(() => {
        if (!config) return;
        refreshCurrentSprint()
            .then(result => {
                if (result?.previous && result.previous !== result.name) {
                    showToast(t('platform.sprintChanged', { from: result.previous, sprint: result.name }));
                }
            })
            .catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [config, refreshCurrentSprint]);

    useEffect(() => {
        const onKey = (e) => {
            if (e.key === 'F2') {
                e.preventDefault();
                if (started && !ended) setRunning(r => !r);
            }
            if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
                e.preventDefault();
                setPaletteOpen(o => !o);
            }
            if (e.key === 'F1') {
                e.preventDefault();
                if (activeStep === 'execute') {
                    document.getElementById('finding-input')?.focus();
                }
            }
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [started, ended, activeStep, setRunning]);


    if (authLoading) return <LoadingSplash />;

    if (!config || changingCredentials) {
        return (
            <SetupScreen
                onDone={async () => {
                    const cfg = await loadAndDecrypt();
                    if (cfg) handleLogin(cfg);
                    setChangingCredentials(false);
                    setShowSetup(false);
                }}
                onCancel={config ? () => setChangingCredentials(false) : undefined}
                onSkip={!config ? enterOffline : undefined}
                onDemo={!config ? () => startDemo(lang) : undefined}
                initialConfig={isOffline || isDemo ? null : config}
                forceCredentialsStep={changingCredentials}
            />
        );
    }

    const curIdx = STEP_IDS.indexOf(lastGatedStep);

    const isStepDone = {
        plan: !!(mission.explorar && mission.objetivo && mission.testador),
        execute: ended,
        report: ended,
    };

    const prevGatedId = (targetIdx) => {
        for (let i = targetIdx - 1; i >= 0; i--) {
            if (!STEPS[i].freeNav) return STEP_IDS[i];
        }
        return null;
    };

    const navigate = (id) => {
        const targetIdx = STEP_IDS.indexOf(id);
        const step = STEPS[targetIdx];
        if (step?.freeNav) { setActiveStep(id); return; }
        const prevId = prevGatedId(targetIdx);
        const canGo = targetIdx <= curIdx || (prevId ? isStepDone[prevId] : true);
        if (canGo) { setActiveStep(id); setLastGatedStep(id); }
    };

    const forceNavigate = (id) => { setActiveStep(id); setLastGatedStep(id); };

    const queueSession = () => {
        if (!mission.explorar.trim()) { showToast(t('app.missionRequired')); return; }
        queueCurrentSession();
        showToast(t('app.sessionQueued'));
        forceNavigate('plan');
    };

    const exportSession = () => {
        const data = buildSessionExport(getSessionData());
        const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = `sessao_${mission.dataSessao || new Date().toISOString().slice(0, 10)}.json`;
        a.click();
        showToast(t('app.sessionExported'));
    };

    const importSessionFile = async (file) => {
        try {
            const text = await file.text();
            const data = parseSessionImport(text);
            loadSession(data);
            showToast(t('app.sessionImported'));
            forceNavigate('report');
        } catch {
            showToast(t('app.sessionImportError'));
        }
    };

    const handleReset = () => {
        setPendingConfirm({
            msg: t('app.resetConfirm'),
            onOk: () => {
                doReset(); showToast(t('app.resetDone')); setActiveStep('plan'); setLastGatedStep('plan');
                syncSprintAfterReset();
            },
        });
    };

    const syncSprintAfterReset = async () => {
        try {
            const result = await refreshCurrentSprint();
            if (!result) return;
            showToast(result.previous && result.previous !== result.name
                ? t('platform.sprintChanged', { from: result.previous, sprint: result.name })
                : t('platform.sprintFetched', { sprint: result.name }));
        } catch (err) {
            showToast(err.message === 'NO_ACTIVE_ITERATION' ? t('platform.sprintNotFound') : friendlyError(err, t), 'error');
        }
    };

    const openSettings = () => (isOffline || isDemo ? setChangingCredentials(true) : setShowSetup(true));

    const handleLogoutClick = () => {
        setPendingConfirm({ msg: t('app.logoutConfirm'), onOk: handleLogout });
    };

    const clearPlan = () => {
        setMission({
            explorar: '', objetivo: '', ambiente: '', versao: '',
            contexto: '', testador: '',
            dataSessao: new Date().toISOString().slice(0, 10),
            duracao: '60',
        });
        setSelScope([]); setSelRisk([]); setSelHeur([]); setExploredScope([]);
    };

    const startSession = () => {
        setStarted(true);
        setRunning(true);
        navigate('execute');
        showToast(t('app.sessionStarted'));
    };

    const canGo = (id) => {
        const targetIdx = STEP_IDS.indexOf(id);
        const prevId = prevGatedId(targetIdx);
        return targetIdx <= curIdx || (prevId ? isStepDone[prevId] : true);
    };
    const stepCommand = (id, label) => ({
        id: `go-${id}`, group: t('palette.navGroup'), label,
        disabled: !canGo(id), disabledReason: t('palette.locked'),
        run: () => navigate(id),
    });
    const commands = [
        stepCommand('plan', t('palette.goPlan')),
        stepCommand('execute', t('palette.goExplore')),
        stepCommand('report', t('palette.goReport')),
        { id: 'go-metrics', group: t('palette.navGroup'), label: t('palette.goMetrics'), run: () => setActiveStep('metrics') },
        { id: 'go-about', group: t('palette.navGroup'), label: t('palette.goAbout'), run: () => setActiveStep('about') },
        {
            id: 'new-finding', group: t('palette.actionGroup'), label: t('palette.newFinding'), hint: 'F1',
            disabled: !canGo('execute'), disabledReason: t('palette.locked'),
            run: () => { navigate('execute'); setTimeout(() => document.getElementById('finding-input')?.focus(), 80); },
        },
        {
            id: 'pause', group: t('palette.actionGroup'), label: t('palette.pauseResume'), hint: 'F2',
            disabled: !started || ended, disabledReason: t('status.waiting'),
            run: () => setRunning(r => !r),
        },
        { id: 'queue', group: t('palette.actionGroup'), label: t('palette.queue'), run: queueSession },
        { id: 'export', group: t('palette.actionGroup'), label: t('palette.exportSession'), run: exportSession },
        { id: 'settings', group: t('palette.actionGroup'), label: t('palette.settings'), run: openSettings },
        { id: 'lang', group: t('palette.actionGroup'), label: t('palette.language'), run: toggleLang },
    ];

    const statusDotClass = !started ? '' : ended ? 'ended' : running ? 'running' : 'paused';
    const statusLabel = !started ? t('status.waiting') : ended ? t('status.ended') : running ? t('status.running') : t('status.paused');

    return (
        <div className={`app-shell${sidebarHidden ? ' sidebar-hidden' : ''}`}>
            <NotesPanel />

            <aside className="sidebar" id="app-sidebar" inert={sidebarHidden} aria-hidden={sidebarHidden}>
                <div className="px-5 pt-6 pb-4 flex-shrink-0 border-b border-white/[0.13]">
                    <div className="flex items-center gap-2 mb-1">
                        <div className="w-7 h-7 rounded-lg flex items-center justify-center bg-primary-action/12 border border-primary-action/25 flex-shrink-0">
                            <SearchCheck size={15} strokeWidth={2.25} className="text-primary" />
                        </div>
                        <div className="text-sm font-display font-bold text-on-surface tracking-tight">
                            {t('app.name')}
                        </div>
                    </div>
                    {config?.project && (
                        <div className="text-[11px] text-on-s3 truncate mb-2">{config.project}</div>
                    )}
                    <div className="inline-flex items-center gap-1.5 text-[11px] text-on-s3 font-medium mt-1">
                        <span className={`timer-status-dot ${statusDotClass}`} />
                        {statusLabel}
                    </div>
                </div>

                <nav className="flex flex-col px-3 flex-1 pt-3">
                    {STEPS.map((s, idx) => {
                        const isDone = idx < curIdx || isStepDone[s.id];
                        const isActive = s.id === activeStep;
                        const prevId = prevGatedId(idx);
                        const canNav = s.freeNav || idx <= curIdx || (prevId ? isStepDone[prevId] : true);
                        const isLast = idx === STEPS.length - 1;
                        return (
                            <div key={s.id} className="relative">
                                {!isLast && <span className={`stepper-connector${isDone ? ' done' : ''}`} />}
                                <button
                                    className={`stepper-item${isActive ? ' active' : ''}${isDone && !isActive ? ' done' : ''}${!canNav ? ' locked' : ''}`}
                                    onClick={() => canNav && navigate(s.id)}
                                    title={canNav ? s.hint : t('nav.prevStep')}
                                    aria-current={isActive ? 'step' : undefined}
                                    aria-disabled={!canNav || undefined}
                                >
                                    <span className="stepper-node">
                                        {isDone && !isActive ? <Check size={13} strokeWidth={3} /> : idx + 1}
                                    </span>
                                    <span className="flex flex-col items-start leading-tight">
                                        {s.label}
                                        {!canNav && (
                                            <span className="text-[11px] font-normal text-on-s3">
                                                {idx === 1 ? t('nav.lockedExecute') : t('nav.lockedReport')}
                                            </span>
                                        )}
                                    </span>
                                </button>
                            </div>
                        );
                    })}
                </nav>

                <div className="mt-auto">
                    <SessionStats onNavigate={forceNavigate} />
                    <div className="px-3 pt-3 pb-1 border-t border-white/[0.13] flex flex-col gap-1.5">
                        <Button variant="action" size="sm" className="w-full" onClick={queueSession}>
                            <Plus size={14} /> {t('nav.queue')}
                        </Button>
                        <div className="flex gap-1.5">
                            <Button variant="outline" size="sm" className="flex-1" onClick={exportSession} title={t('app.exportSession')}>
                                <Download size={13} />
                            </Button>
                            <Button variant="outline" size="sm" className="flex-1" onClick={() => exportFileRef.current?.click()} title={t('app.importSession')}>
                                <Upload size={13} />
                            </Button>
                            <input
                                ref={exportFileRef}
                                type="file"
                                accept="application/json"
                                className="hidden"
                                onChange={e => {
                                    const file = e.target.files?.[0];
                                    if (file) importSessionFile(file);
                                    e.target.value = '';
                                }}
                            />
                        </div>
                    </div>
                </div>
            </aside>

            <header className="topbar">
                <Button
                    variant="ghost" size="icon"
                    className="-ml-3 -mr-4 flex-shrink-0 max-md:hidden"
                    onClick={toggleSidebar}
                    aria-controls="app-sidebar"
                    aria-expanded={!sidebarHidden}
                    aria-label={sidebarHidden ? t('topbar.showSidebar') : t('topbar.hideSidebar')}
                    title={sidebarHidden ? t('topbar.showSidebar') : t('topbar.hideSidebar')}
                >
                    {sidebarHidden ? <PanelLeftOpen size={16} /> : <PanelLeftClose size={16} />}
                </Button>
                <div className={`text-[13px] font-semibold text-on-s3 tracking-[0.05em] ${isDemo ? 'max-md:hidden' : 'max-md:truncate'}`}>
                    {config?.project || t('topbar.dashboard')}
                </div>
                {isOffline && (
                    <Button variant="outline" size="xs" onClick={() => setChangingCredentials(true)} title={t('app.offlineDesc')}>
                        <PlugZap size={12} /> {t('app.offlineBtn')}
                    </Button>
                )}
                {isDemo && (
                    <div className="flex items-center gap-2" title={t('app.demoDesc')}>
                        <span className="inline-flex items-center rounded-full bg-white/10 px-2.5 py-1 text-[11px] font-semibold text-on-surface whitespace-nowrap max-md:hidden">
                            {t('app.demoBadge')}
                        </span>
                        <Button variant="outline" size="xs" onClick={handleLogoutClick}>{t('app.demoExit')}</Button>
                    </div>
                )}

                <div className="flex items-center gap-2 ml-auto">
                    <Button
                        variant="ghost" size="icon"
                        onClick={() => setActiveStep('metrics')}
                        title={t('nav.metricsHint')}
                        className={activeStep === 'metrics' ? 'bg-primary-action/15 text-primary' : ''}
                    >
                        <BarChart3 size={15} />
                    </Button>
                    <Button
                        variant="ghost" size="icon"
                        onClick={() => setActiveStep('about')}
                        title={t('nav.aboutHint')}
                        className={activeStep === 'about' ? 'bg-primary-action/15 text-primary' : ''}
                    >
                        <Info size={15} />
                    </Button>

                    <Separator orientation="vertical" className="h-5 mx-1 max-md:hidden" />

                    <span className="max-md:hidden"><SaveIndicator lastSavedAt={lastSavedAt} /></span>

                    <Button
                        variant="ghost" size="sm"
                        onClick={() => setPaletteOpen(true)}
                        title={t('palette.hint')}
                        aria-label={t('palette.title')}
                        className="text-on-s3 max-md:hidden"
                    >
                        <kbd className="kbd">Ctrl K</kbd>
                    </Button>

                    <LangToggle />

                    <Separator orientation="vertical" className="h-5 mx-1 max-md:hidden" />

                    <div className="flex items-center gap-2.5 max-md:hidden">
                        <div className="w-8 h-8 rounded-full border border-white/15 bg-surface-high flex items-center justify-center overflow-hidden flex-shrink-0">
                            {currentUser?.avatarUrl && !avatarFailed ? (
                                <img
                                    src={currentUser.avatarUrl}
                                    alt="Avatar"
                                    className="w-full h-full object-cover"
                                    onError={() => setAvatarFailed(true)}
                                />
                            ) : avatarFailed ? (
                                <UserCircle2 size={22} className="text-on-s3" />
                            ) : currentUser?.displayName ? (
                                <span className="text-sm font-bold text-primary select-none">
                                    {currentUser.displayName.charAt(0).toUpperCase()}
                                </span>
                            ) : (
                                <UserCircle2 size={22} className="text-on-s3" />
                            )}
                        </div>
                        <div className="leading-tight">
                            <div className="text-[13px] font-semibold text-on-surface">
                                {currentUser?.displayName || t('topbar.visitor')}
                            </div>
                            <div className="text-[11px] text-on-s3">{config?.project}</div>
                        </div>
                    </div>

                    <Separator orientation="vertical" className="h-5 mx-1 max-md:hidden" />

                    <Button variant="ghost" size="icon" onClick={openSettings} title={t('topbar.settings')} className="max-md:hidden">
                        <Settings size={15} />
                    </Button>
                    <Button variant="ghost" size="icon" onClick={handleReset} title={t('topbar.reset')} className="max-md:hidden">
                        <RefreshCw size={15} />
                    </Button>
                    <Button
                        variant="ghost" size="icon"
                        onClick={handleLogoutClick}
                        title={t('topbar.logout')}
                        className="border-sev-high/25 text-sev-high hover:bg-sev-high/10"
                    >
                        <LogOut size={15} />
                    </Button>
                </div>
            </header>

            <nav className="mobile-nav md:hidden" aria-label="Etapas">
                {STEPS.map((s, idx) => {
                    const isActive = s.id === activeStep;
                    const prevId = prevGatedId(idx);
                    const canNav = s.freeNav || idx <= curIdx || (prevId ? isStepDone[prevId] : true);
                    return (
                        <button
                            key={s.id}
                            onClick={() => canNav && navigate(s.id)}
                            aria-current={isActive ? 'step' : undefined}
                            aria-disabled={!canNav || undefined}
                            className={`mobile-nav-item${isActive ? ' active' : ''}${!canNav ? ' locked' : ''}`}
                        >
                            <span className="stepper-node">{idx + 1}</span>
                            {s.label}
                        </button>
                    );
                })}
            </nav>

            <div className="main-content">

                {pendingSnapshot && !isDemo && (
                    <div className="page !pt-0 !pb-0">
                        <div role="status" className="mt-4 flex flex-wrap items-center gap-4 rounded-xl border border-primary/30 bg-primary/[0.08] px-5 py-4">
                            <History size={18} className="text-primary flex-shrink-0" aria-hidden="true" />
                            <div className="flex-1 min-w-[200px]">
                                <div className="text-sm font-semibold text-on-surface">{t('app.resumeTitle')}</div>
                                <div className="text-[13px] text-on-s2">{t('app.resumeDesc', { count: pendingSnapshot.findings?.length || 0 })}</div>
                            </div>
                            <Button variant="outline" size="sm" onClick={discardSnapshot}>{t('app.resumeDiscard')}</Button>
                            <Button
                                variant="action" size="sm"
                                onClick={() => {
                                    const wasStarted = pendingSnapshot.started;
                                    restoreSnapshot();
                                    if (wasStarted) { setActiveStep('execute'); setLastGatedStep('execute'); }
                                    showToast(t('app.restoreDone'));
                                }}
                            >
                                {t('app.restoreBtn')}
                            </Button>
                        </div>
                    </div>
                )}

                {activeStep === 'plan' && (
                    <div key="plan" className="page page-enter">
                        <div className="mb-9">
                            <div className="flex items-center gap-2 text-[11px] font-bold tracking-[0.14em] uppercase text-primary mb-3">
                                <Compass size={12} />
                                {t('app.plan.kicker')}
                            </div>
                            <h1
                                className="font-display font-bold text-on-surface tracking-tight leading-[1.05]"
                                style={{ fontSize: 'clamp(28px, 3.6vw, 42px)' }}
                            >
                                {t('app.plan.title')}
                            </h1>
                            <p className="text-[15px] text-on-s2 mt-3 max-w-md leading-relaxed">{t('app.plan.subtitle')}</p>
                        </div>
                        <div className="flex flex-col gap-5 cards-stagger">
                            <MissionCard />
                            <ScopeCard />
                        </div>
                        <div className="flex items-center justify-end gap-4 mt-6">
                            <p className={`text-xs mr-auto ${isStepDone.plan ? 'text-sev-low' : 'text-on-s3'}`} role="status">
                                {isStepDone.plan
                                    ? t('app.plan.ready')
                                    : t('app.plan.missing', {
                                        fields: [
                                            !mission.explorar && t('mission.explorar'),
                                            !mission.objetivo && t('mission.objetivo'),
                                            !mission.testador && t('mission.testador'),
                                        ].filter(Boolean).join(', '),
                                    })}
                            </p>
                            <Button variant="outline" onClick={clearPlan}>{t('common.clear')}</Button>
                            <Button variant="action" onClick={startSession} disabled={!isStepDone.plan}>
                                {t('app.startSession')}
                            </Button>
                        </div>
                        <WaitingList onNavigate={forceNavigate} />
                    </div>
                )}

                {activeStep === 'execute' && (
                    <div key="execute" className="page page-enter">
                        <div className="mb-6 flex items-start justify-between gap-6">
                            <div>
                                <h1 className="text-2xl font-display font-bold text-on-surface tracking-tight">{t('app.execute.title')}</h1>
                                <p className="text-sm text-on-s3 mt-1">
                                    {t('app.execute.subtitle')}
                                    <span className="ml-2">· {t('app.execute.shortcutsHint')}</span>
                                </p>
                            </div>
                            {!isStepDone.execute && (
                                <span className="text-xs text-on-s3 mt-1 flex-shrink-0">
                                    {!started ? t('app.execute.startHint') : t('app.execute.stopHint')}
                                </span>
                            )}
                        </div>
                        {isStepDone.execute && (
                            <div role="status" className="mb-5 flex items-center gap-4 rounded-xl border border-primary/30 bg-primary/[0.08] px-5 py-4">
                                <div className="flex-1 min-w-0">
                                    <div className="text-sm font-semibold text-on-surface">{t('app.endedBannerTitle')}</div>
                                    <div className="text-[13px] text-on-s2">{t('app.endedBannerDesc')}</div>
                                </div>
                                <Button variant="action" onClick={() => navigate('report')}>
                                    {t('app.goReport')} <ArrowRight size={15} />
                                </Button>
                            </div>
                        )}
                        <div className="flex flex-col gap-5 cards-stagger">
                            <SessionContextBar />
                            <SeverityBarChart />
                            <FindingsCard isCompact={false} onEditFinding={setBugModalIdx} />
                        </div>
                    </div>
                )}

                {activeStep === 'metrics' && (
                    <Suspense fallback={<PageLoadingFallback />}>
                        <MetricsPage key="metrics" />
                    </Suspense>
                )}

                {activeStep === 'about' && (
                    <Suspense fallback={<PageLoadingFallback />}>
                        <AboutPage key="about" />
                    </Suspense>
                )}

                {activeStep === 'report' && (
                    <div key="report" className="page page-enter">
                        <div className="mb-6">
                            <h1 className="text-2xl font-display font-bold text-on-surface tracking-tight">{t('app.finish.title')}</h1>
                            <p className="text-sm text-on-s3 mt-1">{t('app.finish.subtitle')}</p>
                        </div>
                        <div className="flex flex-col gap-5 cards-stagger">
                            <ReportCard />
                            {isOffline ? (
                                <div className="flex items-center gap-4 rounded-xl border border-white/[0.13] bg-surface px-5 py-5">
                                    <PlugZap size={20} className="text-primary flex-shrink-0" aria-hidden="true" />
                                    <div className="flex-1 min-w-0">
                                        <div className="text-sm font-semibold text-on-surface">{t('app.offlineTitle')}</div>
                                        <div className="text-[13px] text-on-s2">{t('app.offlineDesc')}</div>
                                    </div>
                                    <Button variant="action" onClick={() => setChangingCredentials(true)}>{t('app.offlineBtn')}</Button>
                                </div>
                            ) : (
                                <PlatformCard onOpenBugModal={setBugModalIdx} />
                            )}
                        </div>
                        <WaitingList onNavigate={forceNavigate} />
                    </div>
                )}

            </div>

            <Toaster toasts={toasts} onDismiss={dismissToast} />
            <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} commands={commands} />

            {bugModalIdx !== null && (
                <Suspense fallback={null}>
                    <BugModal idx={bugModalIdx} onClose={() => setBugModalIdx(null)} />
                </Suspense>
            )}

            {showSetup && (
                <SettingsModal
                    initialConfig={config}
                    onClose={() => setShowSetup(false)}
                    onChangeCredentials={() => setChangingCredentials(true)}
                    onSaved={async () => {
                        const cfg = await loadAndDecrypt();
                        if (cfg) handleLogin(cfg);
                        setShowSetup(false);
                    }}
                />
            )}

            {pendingConfirm && (
                <ConfirmDialog
                    message={pendingConfirm.msg}
                    onConfirm={() => { pendingConfirm.onOk(); setPendingConfirm(null); }}
                    onCancel={() => setPendingConfirm(null)}
                    danger
                />
            )}
        </div>
    );
}

export default function App() {
    return (
        <AppProvider>
            <Inner />
        </AppProvider>
    );
}
