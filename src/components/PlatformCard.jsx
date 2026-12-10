import { useState } from 'react';
import { useApp, SEV_LABEL } from '../contexts/AppContext';
import { useT } from '../i18n/index.jsx';
import { azUploadAttachment, azGetCurrentSprint } from '../hooks/usePlatformApi';
import { Share2, Terminal, Check, Loader2, Edit3, Calendar, User, Search, Eye, AlertTriangle, CheckCircle2, ExternalLink, Download, RefreshCw, ListChecks } from 'lucide-react';
import { buildReportText, buildBugReportText } from '../utils/reportGenerator';
import { syncFindingToPlatform, syncedFieldsFrom, friendlyError, getTeamBugCounts, padSeq } from '../utils/platformSync';
import { Card, CardHeader, CardHeaderIcon, CardTitle, CardContent } from './ui/card';
import { Input } from './ui/input';
import { Label } from './ui/label';
import { Button } from './ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogBody, DialogFooter, DialogCloseButton } from './ui/dialog';

const SEV_STYLE = {
    critico: { bg: 'var(--sev-critical-bg)', color: 'var(--sev-critical)', border: 'var(--sev-critical-border)' },
    alto: { bg: 'var(--sev-high-bg)',  color: 'var(--sev-high)',  border: 'var(--sev-high-border)' },
    medio: { bg: 'var(--sev-med-bg)',   color: 'var(--sev-med)',   border: 'var(--sev-med-border)'  },
    baixo: { bg: 'var(--sev-low-bg)',   color: 'var(--sev-low)',   border: 'var(--sev-low-border)'  },
    obs: { bg: 'var(--sev-obs-bg)',   color: 'var(--sev-obs)',   border: 'var(--sev-obs-border)'  },
    improvement: { bg: 'var(--sev-improvement-bg)', color: 'var(--sev-improvement)', border: 'var(--sev-improvement-border)' },
};

export function PlatformCard({ onOpenBugModal }) {
    const {
        config, mission, findings, setFindings, platformContext, savePlatformContext, showToast,
        elapsed, conclusao, proximas, selScope, selRisk, selHeur,
        notifyBugsChanged,
    } = useApp();
    const { t, lang } = useT();

    const [loading, setLoading] = useState(false);
    const [checkedFindings, setCheckedFindings] = useState(new Set());
    const [logLines, setLogLines] = useState([]);
    const [showLog, setShowLog] = useState(false);
    const [search, setSearch] = useState('');
    const [previewOpen, setPreviewOpen] = useState(false);
    const [sprintLoading, setSprintLoading] = useState(false);

    const isAzure = config?.platform === 'azure';

    const fetchCurrentSprint = async () => {
        setSprintLoading(true);
        try {
            const result = await azGetCurrentSprint(config.pat, config.org, config.project, config.azureAreaPath);
            savePlatformContext({ ...platformContext, sprint: result.name });
            showToast(t('platform.sprintFetched', { sprint: result.name }));
        } catch (err) {
            showToast(err.message === 'NO_ACTIVE_ITERATION' ? t('platform.sprintNotFound') : friendlyError(err, t));
        } finally {
            setSprintLoading(false);
        }
    };

    const addLog = (text, type = 'info', url = null) => {
        setLogLines(prev => [...prev, { text, type, url, time: new Date().toLocaleTimeString() }]);
    };

    const runSync = async () => {
        if (!checkedFindings.size) return;
        setLoading(true);
        setLogLines([]);
        setShowLog(true);

        const sessionReport = buildReportText({
            mission, findings, elapsed, conclusao, proximas,
            selScope, selRisk, selHeur, lang,
        });

        const selectedIdxs = [...checkedFindings];
        const selected = selectedIdxs.map(i => findings[i]).filter(Boolean);

        let createdCount = 0;

        let seqBase = null;
        try {
            const { total } = await getTeamBugCounts({ config, sprint: platformContext.sprint });
            seqBase = total;
        } catch {
            addLog(t('platform.seqFallback'), 'error');
        }

        let reportAttachment = null;
        if (isAzure) {
            try {
                const enc = new TextEncoder();
                const reportBytes = enc.encode(sessionReport);
                reportAttachment = await azUploadAttachment(
                    config.pat, config.org, config.project,
                    `relatorio-sessao-${mission.dataSessao || 'session'}.txt`,
                    reportBytes, 'application/octet-stream'
                );
                addLog('Relatório da sessão enviado como anexo', 'success');
            } catch (e) {
                addLog(`Relatório não anexado: ${e.message}`, 'error');
            }
        }

        for (let i = 0; i < selected.length; i++) {
            const f = selected[i];
            const bugTitle = f.title || f.text.slice(0, 70);
            const globalIdx = findings.indexOf(f);
            const bugSeq = seqBase !== null ? padSeq(seqBase + i + 1) : padSeq(globalIdx + 1);

            addLog(`Sincronizando ${i + 1}/${selected.length}: "${bugTitle.slice(0, 40)}..."`);

            try {
                const extraAttachments = (isAzure && reportAttachment)
                    ? [{ url: reportAttachment.url, name: reportAttachment.id + '_relatorio.txt' }]
                    : [];
                const result = await syncFindingToPlatform({
                    config, mission, platformContext, finding: f, bugSeq, extraAttachments, onLog: addLog,
                });
                createdCount++;
                setFindings(prev => prev.map((ff, gi) =>
                    (f.id ? ff.id === f.id : gi === globalIdx) ? { ...ff, ...syncedFieldsFrom(result) } : ff
                ));
            } catch (err) {
                addLog(`Erro: ${friendlyError(err, t)}`, 'error');
            }
        }

        setLoading(false);
        setPreviewOpen(false);
        setCheckedFindings(new Set());
        showToast(t('platform.syncDone', { count: createdCount }));
        if (createdCount) notifyBugsChanged();
    };

    const hasAlreadySynced = [...checkedFindings].some(i => findings[i]?.synced);

    const filteredFindings = findings
        .map((f, i) => ({ f, i }))
        .filter(({ f }) => !search.trim() || (f.title || f.text || '').toLowerCase().includes(search.trim().toLowerCase()));

    const toggleFinding = (idx) => {
        const next = new Set(checkedFindings);
        if (next.has(idx)) next.delete(idx);
        else next.add(idx);
        setCheckedFindings(next);
    };

    const pendingIdx = findings.map((f, i) => (f.synced ? -1 : i)).filter(i => i !== -1);
    const syncedTotal = findings.length - pendingIdx.length;
    const allPendingChecked = pendingIdx.length > 0 && pendingIdx.every(i => checkedFindings.has(i));
    const toggleAllPending = () => setCheckedFindings(allPendingChecked ? new Set() : new Set(pendingIdx));

    const downloadBugReport = (finding, idx) => {
        const text = buildBugReportText({ mission, finding, index: idx, lang });
        const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = `bug_${String(idx + 1).padStart(3, '0')}_${mission.dataSessao || 'sessao'}.txt`;
        a.click();
        showToast(t('platform.bugDownloaded'));
    };

    const platformName = isAzure ? 'Azure DevOps' : 'Jira';

    return (
        <Card>
            <CardHeader>
                <CardHeaderIcon><Share2 size={16} /></CardHeaderIcon>
                <CardTitle>{t('platform.title')}</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-4">

                <div className="flex flex-col gap-1.5">
                    <Label><Calendar size={12} /> {t('platform.sprint')}</Label>
                    <div className="flex gap-1.5">
                        <Input
                            placeholder="Ex: Sprint 42"
                            value={platformContext.sprint || ''}
                            onChange={e => savePlatformContext({ ...platformContext, sprint: e.target.value })}
                            className="flex-1"
                        />
                        {isAzure && (
                            <Button
                                type="button" variant="outline" size="icon"
                                onClick={fetchCurrentSprint}
                                disabled={sprintLoading}
                                title={t('platform.fetchSprint')}
                            >
                                {sprintLoading ? <Loader2 size={14} className="spin" /> : <RefreshCw size={14} />}
                            </Button>
                        )}
                    </div>
                </div>

                <div>
                    <div className="flex items-center justify-between gap-3 mb-3 flex-wrap">
                        <div className="text-[11px] font-bold tracking-[0.07em] uppercase text-on-s3">{t('platform.findingsTitle')}</div>
                        {findings.length > 0 && (
                            <div className="flex items-center gap-3 text-[11px] text-on-s3">
                                <span className="font-mono">
                                    {t('platform.selectedCount', { n: checkedFindings.size })}
                                    {syncedTotal > 0 && ` · ${t('platform.syncedCount', { n: syncedTotal })}`}
                                </span>
                                {pendingIdx.length > 0 && (
                                    <button
                                        type="button"
                                        onClick={toggleAllPending}
                                        className="inline-flex items-center gap-1 font-semibold text-primary hover:underline"
                                    >
                                        <ListChecks size={12} aria-hidden="true" />
                                        {allPendingChecked ? t('platform.clearSelection') : t('platform.selectAllPending')}
                                    </button>
                                )}
                            </div>
                        )}
                    </div>
                    {findings.length > 5 && (
                        <div className="relative mb-2">
                            <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-on-s3" />
                            <Input
                                value={search}
                                onChange={e => setSearch(e.target.value)}
                                placeholder={t('common.search')}
                                className="pl-8 h-8 text-xs"
                            />
                        </div>
                    )}
                    <div className="flex flex-col gap-1.5 max-h-52 overflow-y-auto">
                        {findings.length === 0 ? (
                            <div className="flex flex-col items-center text-center gap-2 py-8 px-4 rounded-lg border border-dashed border-white/[0.15]">
                                <Share2 size={18} className="text-on-s3" aria-hidden="true" />
                                <div className="text-[13px] font-semibold text-on-s2">{t('platform.noFindings')}</div>
                                <p className="text-xs text-on-s3 max-w-[320px] leading-relaxed">{t('platform.emptyHint')}</p>
                            </div>
                        ) : filteredFindings.length === 0 ? (
                            <div className="text-on-s3 text-sm py-5 text-center">{t('platform.noMatch')}</div>
                        ) : (
                            filteredFindings.map(({ f, i }) => {
                                const st = SEV_STYLE[f.sev];
                                const checked = checkedFindings.has(i);
                                return (
                                    <div
                                        key={i}
                                        onClick={() => toggleFinding(i)}
                                        className={`flex items-center gap-3 p-2.5 rounded-lg border cursor-pointer transition-all ${
                                            checked ? 'bg-primary-action/8 border-primary-action/35' : 'border-white/[0.13] hover:bg-white/[0.04]'
                                        }`}
                                    >
                                        <div className={`w-4 h-4 rounded border flex items-center justify-center flex-shrink-0 transition-all ${
                                            checked ? 'bg-primary-action border-primary-action' : 'border-white/20'
                                        }`}>
                                            {checked && <Check size={10} strokeWidth={3} className="text-white" />}
                                        </div>
                                        <div className="flex-1 min-w-0">
                                            <div className="flex items-center justify-between gap-2 mb-1">
                                                <div className="flex items-center gap-2">
                                                    <span className="text-[11px] font-bold px-1.5 py-0.5 rounded border" style={{ background: st.bg, color: st.color, borderColor: st.border }}>
                                                        {SEV_LABEL[f.sev].toUpperCase()}
                                                    </span>
                                                    <span className="text-[11px] text-on-s3 font-mono">#{String(i).padStart(2, '0')}</span>
                                                    {f.synced && (
                                                        f.syncedUrl ? (
                                                            <a
                                                                href={f.syncedUrl} target="_blank" rel="noopener noreferrer"
                                                                onClick={e => e.stopPropagation()}
                                                                title={t('platform.openLink')}
                                                                className="inline-flex items-center gap-1 text-[11px] font-bold px-1.5 py-0.5 rounded border border-sev-low/40 text-sev-low bg-sev-low/10 hover:bg-sev-low/20 transition-colors"
                                                            >
                                                                <CheckCircle2 size={10} /> {t('platform.synced')} <ExternalLink size={9} />
                                                            </a>
                                                        ) : (
                                                            <span className="inline-flex items-center gap-1 text-[11px] font-bold px-1.5 py-0.5 rounded border border-sev-low/40 text-sev-low bg-sev-low/10">
                                                                <CheckCircle2 size={10} /> {t('platform.synced')}
                                                            </span>
                                                        )
                                                    )}
                                                </div>
                                                <Button
                                                    variant="ghost"
                                                    size="icon"
                                                    className="h-6 w-6 p-1 text-on-s3 hover:text-on-surface"
                                                    title={t('platform.downloadBug')}
                                                    onClick={e => { e.stopPropagation(); downloadBugReport(f, i); }}
                                                >
                                                    <Download size={12} />
                                                </Button>
                                                <Button
                                                    variant="ghost"
                                                    size="icon"
                                                    title={t('common.edit')}
                                                    aria-label={t('common.edit')}
                                                    className="h-6 w-6 p-1 text-on-s3 hover:text-on-surface"
                                                    onClick={e => { e.stopPropagation(); onOpenBugModal(i); }}
                                                >
                                                    <Edit3 size={12} />
                                                </Button>
                                            </div>
                                            <div className="text-[13px] font-medium text-on-surface truncate">{f.text.split('\n')[0]}</div>
                                            <div className="text-[11px] text-on-s3 mt-0.5">
                                                {f.time}
                                                {f.assigneeName && (
                                                    <span className="ml-1.5 text-on-s2">
                                                        · <User size={9} className="inline -mt-0.5" /> {f.assigneeName}
                                                    </span>
                                                )}
                                            </div>
                                        </div>
                                    </div>
                                );
                            })
                        )}
                    </div>
                </div>

                <Button
                    variant="action"
                    className="w-full"
                    disabled={loading || checkedFindings.size === 0}
                    onClick={() => setPreviewOpen(true)}
                >
                    {loading ? (
                        <><Loader2 size={14} className="spin" /> {t('platform.syncing')}</>
                    ) : (
                        <><Eye size={14} /> {t('platform.previewBtn', { platform: platformName })}{checkedFindings.size > 0 && ` (${checkedFindings.size})`}</>
                    )}
                </Button>

                {showLog && (
                    <div className="sync-log">
                        <div className="flex items-center gap-1.5 text-[11px] font-bold tracking-[0.07em] uppercase text-on-s3 mb-2.5">
                            <Terminal size={12} /> {t('platform.console')}
                        </div>
                        <div className="max-h-36 overflow-y-auto">
                            {logLines.map((l, i) => (
                                <div key={i} className={`sync-log-line ${l.type} flex items-center gap-2`}>
                                    <span className="text-on-s3 flex-shrink-0">[{l.time}]</span>
                                    {l.type === 'success' && <CheckCircle2 size={11} className="text-sev-low flex-shrink-0" />}
                                    {l.type === 'error' && <AlertTriangle size={11} className="text-sev-high flex-shrink-0" />}
                                    <span className="sync-log-text">{l.text}</span>
                                    {l.url && (
                                        <a
                                            href={l.url} target="_blank" rel="noopener noreferrer"
                                            className="inline-flex items-center gap-1 text-primary hover:underline flex-shrink-0"
                                            onClick={e => e.stopPropagation()}
                                        >
                                            <ExternalLink size={10} /> {t('platform.openLink')}
                                        </a>
                                    )}
                                </div>
                            ))}
                        </div>
                    </div>
                )}
            </CardContent>

            {previewOpen && (
                <Dialog open modal={false} onOpenChange={open => !open && !loading && setPreviewOpen(false)}>
                    <DialogContent style={{ maxWidth: 560 }}>
                        <DialogHeader>
                            <DialogTitle>{t('platform.previewTitle', { platform: platformName })}</DialogTitle>
                            {!loading && <DialogCloseButton onClick={() => setPreviewOpen(false)} />}
                        </DialogHeader>
                        <DialogBody>
                            {hasAlreadySynced && (
                                <div className="flex items-start gap-2 rounded-lg border border-sev-med/40 bg-sev-med/10 text-sev-med text-xs p-3 mb-3">
                                    <AlertTriangle size={14} className="flex-shrink-0 mt-0.5" />
                                    {t('platform.duplicateWarning')}
                                </div>
                            )}
                            <div className="flex flex-col gap-2 max-h-72 overflow-y-auto">
                                {[...checkedFindings].map(i => {
                                    const f = findings[i];
                                    if (!f) return null;
                                    const st = SEV_STYLE[f.sev];
                                    return (
                                        <div key={i} className="flex items-start gap-2.5 p-2.5 rounded-lg border border-white/[0.13]">
                                            <span className="text-[11px] font-bold px-1.5 py-0.5 rounded border flex-shrink-0" style={{ background: st.bg, color: st.color, borderColor: st.border }}>
                                                {SEV_LABEL[f.sev].toUpperCase()}
                                            </span>
                                            <div className="flex-1 min-w-0">
                                                <div className="text-[13px] text-on-surface truncate">{f.title || f.text.split('\n')[0]}</div>
                                                {f.synced && (
                                                    <div className="text-[11px] text-sev-med mt-0.5 flex items-center gap-1.5">
                                                        {t('platform.alreadySyncedAs', { ref: f.syncedRef })}
                                                        {f.syncedUrl && (
                                                            <a
                                                                href={f.syncedUrl} target="_blank" rel="noopener noreferrer"
                                                                className="inline-flex items-center gap-1 text-primary hover:underline"
                                                            >
                                                                <ExternalLink size={10} /> {t('platform.openLink')}
                                                            </a>
                                                        )}
                                                    </div>
                                                )}
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        </DialogBody>
                        <DialogFooter>
                            <Button variant="outline" onClick={() => setPreviewOpen(false)} disabled={loading}>{t('common.cancel')}</Button>
                            <Button variant="action" onClick={runSync} disabled={loading}>
                                {loading ? <><Loader2 size={14} className="spin" /> {t('platform.syncing')}</> : t('platform.syncBtn', { platform: platformName })}
                            </Button>
                        </DialogFooter>
                    </DialogContent>
                </Dialog>
            )}
        </Card>
    );
}
