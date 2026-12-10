import { createContext, useContext, useState, useCallback, useEffect, useRef } from 'react';
import { loadAndDecrypt, clearStoredConfig } from '../utils/crypto';
import { saveSnapshot, loadSnapshot, clearSnapshot } from '../utils/sessionStore';
import { genId } from '../utils/id';
import { safeSetItem } from '../utils/storage';
import { loadHistory, buildHistoryEntry, appendHistory, clearStoredHistory } from '../utils/sessionHistory';
import { persistEvidenceMedia, pruneEvidenceMedia, mediaKeysOf } from '../utils/evidenceStore';
import { azGetCurrentSprint } from '../hooks/usePlatformApi';
import { DEMO_CONFIG, isDemoFlagged, setDemoFlag, installDemoFetch, buildDemoSession, buildDemoHistory } from '../demo';

const OFFLINE_KEY = 'qa_offline';

export const DEFAULT_SCOPE_OPTS = [
    'Login / autenticação', 'Cadastro de usuário', 'Checkout', 'Carrinho',
    'Busca', 'Filtros / ordenação', 'Upload de arquivo', 'Formulários',
    'API / integrações', 'Permissões', 'Mobile / responsivo', 'Acessibilidade',
    'E-mail / notificações', 'Relatórios',
];
export const DEFAULT_RISK_OPTS = [
    'Alto — feature nova', 'Alto — dados sensíveis', 'Médio — refactoring recente',
    'Médio — fluxo crítico', 'Baixo — ajuste visual', 'Baixo — texto / copy',
];
export const DEFAULT_HEUR_OPTS = [
    'Valores-limite', 'Campos vazios / nulos', 'Caracteres especiais',
    'Stress / volume', 'Ações fora de ordem', 'Interrupção de fluxo',
    'Multi-plataforma', 'Permissões / roles', 'Estado intermediário',
    'Concorrência / race condition',
];

export const SEV_LABEL = { critico: 'Crítico', alto: 'Alta', medio: 'Média', baixo: 'Baixa', obs: 'Observação', improvement: 'Melhoria' };
export const SEV_CSS   = { critico: 'critical', alto: 'high', medio: 'med', baixo: 'low', obs: 'obs', improvement: 'improvement' };

const AppContext = createContext(null);

export function AppProvider({ children }) {
    const [config, setConfig] = useState(null);
    const [authLoading, setAuthLoading] = useState(true);
    const startDemoRef = useRef(() => {});

    useEffect(() => {
        loadAndDecrypt().then(cfg => {
            if (cfg) setConfig(cfg);
            else if (isDemoFlagged() || new URLSearchParams(window.location.search).get('demo') === '1') {
                startDemoRef.current();
                if (window.location.search) window.history.replaceState(null, '', window.location.pathname);
            }
            else if (localStorage.getItem(OFFLINE_KEY) === '1') setConfig({ platform: 'offline' });
            setAuthLoading(false);
        });
    }, []);

    const handleLogin = useCallback((cfg) => {
        try { localStorage.removeItem(OFFLINE_KEY); } catch {  }
        setDemoFlag(false);
        setConfig(cfg);
    }, []);

    const enterOffline = useCallback(() => {
        safeSetItem(OFFLINE_KEY, '1');
        setConfig({ platform: 'offline' });
    }, []);

    const [mission, setMission] = useState({
        explorar: '', objetivo: '', ambiente: '', versao: '',
        contexto: '', testador: '',
        dataSessao: new Date().toISOString().slice(0, 10),
        duracao: '60',
    });

    const [scopeOpts, setScopeOpts] = useState([...DEFAULT_SCOPE_OPTS]);
    const [riskOpts, setRiskOpts] = useState([...DEFAULT_RISK_OPTS]);
    const [heurOpts, setHeurOpts] = useState([...DEFAULT_HEUR_OPTS]);
    const [selScope, setSelScope] = useState([]);
    const [selRisk, setSelRisk] = useState([]);
    const [selHeur, setSelHeur] = useState([]);
    const [exploredScope, setExploredScope] = useState([]);
    const [sessionId, setSessionId] = useState(genId);

    const [elapsed, setElapsed] = useState(0);
    const [running, setRunning] = useState(false);
    const [started, setStarted] = useState(false);
    const [ended, setEnded] = useState(false);

    const [findings, setFindings] = useState([]);
    const [curSev, setCurSev] = useState('alto');

    const [conclusao, setConclusao] = useState('');
    const [proximas, setProximas] = useState('');

    const [platformContext, setPlatformContext] = useState(() => ({
        sprint: localStorage.getItem('app_sprint') || '',
        taskId: localStorage.getItem('app_task_id') || '',
        area: localStorage.getItem('app_area') || '',
    }));

    const savePlatformContext = useCallback((ctx) => {
        setPlatformContext(ctx);
        safeSetItem('app_sprint', ctx.sprint);
        safeSetItem('app_task_id', ctx.taskId);
        safeSetItem('app_area', ctx.area);
    }, []);

    const refreshCurrentSprint = useCallback(async () => {
        if (config?.platform !== 'azure') return null;
        const { name } = await azGetCurrentSprint(config.pat, config.org, config.project, config.azureAreaPath);
        const previous = localStorage.getItem('app_sprint') || '';
        setPlatformContext(prev => ({ ...prev, sprint: name }));
        safeSetItem('app_sprint', name);
        return { name, previous };
    }, [config]);

    const [waitingList, setWaitingList] = useState([]);
    const [bugsVersion, setBugsVersion] = useState(0);
    const notifyBugsChanged = useCallback(() => setBugsVersion(v => v + 1), []);
    const [toasts, setToasts] = useState([]);

    const showToast = useCallback((msg, type = 'info', action = null) => {
        setToasts(prev => [...prev, { id: genId(), msg, type, action }]);
    }, []);
    const dismissToast = useCallback((id) => {
        setToasts(prev => prev.filter(t => t.id !== id));
    }, []);

    const sessionRef = useRef(null);
    useEffect(() => {
        sessionRef.current = {
            sessionId, mission, selScope, selRisk, selHeur, exploredScope,
            elapsed, started, ended, findings, curSev, conclusao, proximas,
        };
    });
    const getSessionData = useCallback(() => ({ ...sessionRef.current }), []);

    const loadSession = useCallback((data) => {
        setSessionId(data.sessionId || genId());
        setMission(data.mission);
        setSelScope(data.selScope || []);
        setSelRisk(data.selRisk || []);
        setSelHeur(data.selHeur || []);
        setExploredScope(data.exploredScope || []);
        setElapsed(data.elapsed || 0);
        setRunning(false);
        setStarted(!!data.started);
        setEnded(!!data.ended);
        setFindings(data.findings || []);
        setCurSev(data.curSev || 'alto');
        setConclusao(data.conclusao || '');
        setProximas(data.proximas || '');
    }, []);

    const [history, setHistory] = useState(loadHistory);
    const historyRef = useRef(history);
    useEffect(() => { historyRef.current = history; });
    const saveCurrentToHistory = useCallback(async (overrides = {}) => {
        const session = { ...sessionRef.current, ...overrides };
        const { findings, failed } = await persistEvidenceMedia(session.findings, genId);
        const entry = buildHistoryEntry({ ...session, findings });
        const demo = isDemoFlagged();
        const next = demo ? [...historyRef.current, entry] : appendHistory(historyRef.current, entry);
        historyRef.current = next;
        setHistory(next);
        if (!demo) pruneEvidenceMedia(mediaKeysOf(next));
        return failed;
    }, []);
    const clearHistory = useCallback(() => {
        if (!isDemoFlagged()) {
            clearStoredHistory();
            pruneEvidenceMedia([]);
        }
        historyRef.current = [];
        setHistory([]);
    }, []);

    const startDemo = useCallback((lang) => {
        installDemoFetch();
        setDemoFlag(true);
        const l = lang || localStorage.getItem('qa_lang') || 'pt-BR';
        loadSession(buildDemoSession(l));
        const demoHistory = buildDemoHistory(l);
        historyRef.current = demoHistory;
        setHistory(demoHistory);
        setConfig(DEMO_CONFIG);
    }, [loadSession]);
    useEffect(() => { startDemoRef.current = startDemo; }, [startDemo]);

    const [pendingSnapshot, setPendingSnapshot] = useState(null);
    const snapshotChecked = useRef(false);

    useEffect(() => {
        loadSnapshot().then(snap => {
            snapshotChecked.current = true;
            if (snap && (snap.started || snap.findings?.length > 0 || snap.waitingList?.length > 0)) {
                setPendingSnapshot(snap);
            }
        });
    }, []);

    const snapshotRef = useRef(null);
    useEffect(() => {
        snapshotRef.current = { ...sessionRef.current, running, waitingList };
    });

    const [lastSavedAt, setLastSavedAt] = useState(null);
    const persistSnapshot = useCallback(() => {
        if (isDemoFlagged()) { setLastSavedAt(Date.now()); return; }
        saveSnapshot(snapshotRef.current, () => setLastSavedAt(Date.now()));
    }, []);

    useEffect(() => {
        if (!snapshotChecked.current || pendingSnapshot) return;
        persistSnapshot();
    }, [mission, selScope, selRisk, selHeur, exploredScope, findings, curSev, conclusao, proximas, started, ended, waitingList, pendingSnapshot, persistSnapshot]);

    useEffect(() => {
        if (pendingSnapshot || !running) return;
        const id = setInterval(persistSnapshot, 15000);
        return () => clearInterval(id);
    }, [pendingSnapshot, running, persistSnapshot]);

    const restoreSnapshot = useCallback(() => {
        setPendingSnapshot(snap => {
            if (!snap) return null;
            loadSession(snap);
            setWaitingList(snap.waitingList || []);
            return null;
        });
    }, [loadSession]);

    const discardSnapshot = useCallback(() => {
        clearSnapshot();
        setPendingSnapshot(null);
    }, []);

    const doReset = useCallback(() => {
        setSessionId(genId());
        setMission({
            explorar: '', objetivo: '', ambiente: '', versao: '',
            contexto: '', testador: '',
            dataSessao: new Date().toISOString().slice(0, 10),
            duracao: '60',
        });
        setSelScope([]); setSelRisk([]); setSelHeur([]); setExploredScope([]);
        setElapsed(0); setRunning(false); setStarted(false); setEnded(false);
        setFindings([]); setCurSev('alto'); setConclusao(''); setProximas('');
        clearSnapshot();
    }, []);

    const hasSessionContent = useCallback(() => {
        const cur = sessionRef.current;
        return !!(cur.mission.explorar.trim() || cur.started || cur.findings.length);
    }, []);

    const queueCurrentSession = useCallback(() => {
        const cur = getSessionData();
        setWaitingList(prev => [...prev.filter(item => item.sessionId !== cur.sessionId), cur]);
        doReset();
    }, [getSessionData, doReset]);

    const waitingListRef = useRef(waitingList);
    useEffect(() => { waitingListRef.current = waitingList; });
    const loadQueuedSession = useCallback((sessionIdToLoad) => {
        const item = waitingListRef.current.find(q => q.sessionId === sessionIdToLoad);
        if (!item) return null;
        const cur = getSessionData();
        const keepCurrent = hasSessionContent();
        setWaitingList(prev => {
            const rest = prev.filter(q => q.sessionId !== sessionIdToLoad);
            return keepCurrent ? [...rest, cur] : rest;
        });
        loadSession(item);
        return item;
    }, [getSessionData, hasSessionContent, loadSession]);

    const handleLogout = useCallback(() => {
        clearStoredConfig();
        try { localStorage.removeItem(OFFLINE_KEY); } catch {  }
        setDemoFlag(false);
        doReset();
        setPendingSnapshot(null);
        setWaitingList([]);
        setConfig(null);
    }, [doReset]);

    return (
        <AppContext.Provider value={{
            config, authLoading, handleLogin, handleLogout, enterOffline, startDemo,
            isOffline: config?.platform === 'offline',
            isDemo: !!config?.demo,
            mission, setMission,
            scopeOpts, setScopeOpts, riskOpts, setRiskOpts, heurOpts, setHeurOpts,
            selScope, setSelScope, selRisk, setSelRisk, selHeur, setSelHeur,
            exploredScope, setExploredScope, sessionId,
            getSessionData, loadSession, hasSessionContent,
            history, saveCurrentToHistory, clearHistory,
            elapsed, setElapsed, running, setRunning, started, setStarted, ended, setEnded,
            findings, setFindings, curSev, setCurSev,
            conclusao, setConclusao, proximas, setProximas,
            platformContext, savePlatformContext, refreshCurrentSprint,
            waitingList, setWaitingList, queueCurrentSession, loadQueuedSession,
            bugsVersion, notifyBugsChanged,
            toasts, showToast, dismissToast, doReset, lastSavedAt,
            pendingSnapshot, restoreSnapshot, discardSnapshot,
            azConfig: config,
            azContext: platformContext,
            saveAzContext: savePlatformContext,
        }}>
            {children}
        </AppContext.Provider>
    );
}

export function useApp() {
    const ctx = useContext(AppContext);
    if (!ctx) throw new Error('useApp must be used within AppProvider');
    return ctx;
}
