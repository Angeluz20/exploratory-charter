import { useState, useRef, useEffect } from 'react';
import { useApp, SEV_CSS } from '../contexts/AppContext';
import { useT } from '../i18n/index.jsx';
import { azGetTeamMembers, azGetRecentWorkItems, azGetCurrentSprint } from '../hooks/usePlatformApi';
import { Save, X, Info, Users, Briefcase, Check, Loader2, ChevronDown, FileText, Globe, Share2, ExternalLink, CheckCircle2, AlertTriangle, Calendar, RefreshCw, Tag, CopyCheck, List, UploadCloud } from 'lucide-react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogBody, DialogFooter, DialogCloseButton } from './ui/dialog';
import { Input } from './ui/input';
import { Textarea } from './ui/textarea';
import { Label } from './ui/label';
import { Button } from './ui/button';
import { Select } from './ui/select';
import { buildBugReportText, buildBugReportHtml } from '../utils/reportGenerator';
import { syncFindingToPlatform, syncedFieldsFrom, buildBugTitle, friendlyError, getSyncedStatus, getNextBugSeq, checkRemoteChanges, buildUpdatedTitle, updateSyncedFinding } from '../utils/platformSync';
import { useEvidenceEditor, EvidenceDropzone, EvidenceGrid, EvidenceLightbox } from './EvidenceEditor';

const AVATAR_COLORS = ['#2dd4bf', '#60a5fa', '#34d399', '#f472b6', '#fb923c', '#facc15', '#38bdf8', '#4ade80'];
function avatarColor(name) {
    let h = 0;
    for (const c of (name || '')) h = (h * 31 + c.charCodeAt(0)) & 0xffffffff;
    return AVATAR_COLORS[Math.abs(h) % AVATAR_COLORS.length];
}
function initials(name) {
    return (name || '?').split(' ').filter(Boolean).slice(0, 2).map(w => w[0].toUpperCase()).join('');
}

function DevAvatar({ name, avatarUrl, size = 26 }) {
    const [imgFailed, setImgFailed] = useState(false);
    const bg = avatarColor(name);
    if (avatarUrl && !imgFailed) {
        return (
            <img
                src={avatarUrl}
                alt={name}
                onError={() => setImgFailed(true)}
                style={{ width: size, height: size, borderRadius: '50%', flexShrink: 0, objectFit: 'cover', boxShadow: '0 0 0 1.5px rgba(255,255,255,0.15)' }}
            />
        );
    }
    return (
        <div style={{
            width: size, height: size, borderRadius: '50%', flexShrink: 0,
            background: bg, display: 'flex', alignItems: 'center', justifyContent: 'center',
            fontSize: size * 0.38, fontWeight: 700, color: '#fff',
            boxShadow: '0 0 0 1.5px rgba(255,255,255,0.15)',
            letterSpacing: '-0.01em',
        }}>
            {initials(name)}
        </div>
    );
}

export function BugModal({ idx, onClose }) {
    const { findings, setFindings, showToast, config, isOffline, mission, platformContext, savePlatformContext, scopeOpts, notifyBugsChanged } = useApp();
    const { t, lang } = useT();
    const finding = findings[idx];
    const findingId = finding?.id;
    const updateFinding = (patch) => setFindings(prev => prev.map((f, i) =>
        (findingId ? f.id === findingId : i === idx) ? { ...f, ...patch } : f
    ));

    const isAzure = config?.platform === 'azure';
    const platformName = isAzure ? 'Azure DevOps' : 'Jira';
    const [reporting, setReporting] = useState(false);
    const [reportPreviewOpen, setReportPreviewOpen] = useState(false);
    const [updatePreview, setUpdatePreview] = useState(null);
    const [checkingRemote, setCheckingRemote] = useState(false);
    const [updating, setUpdating] = useState(false);
    const updatePanelRef = useRef(null);
    useEffect(() => {
        if (updatePreview) updatePanelRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }, [updatePreview]);
    const [sprintLoading, setSprintLoading] = useState(false);
    const [statusLoading, setStatusLoading] = useState(false);
    const [bugSeq, setBugSeq] = useState(null);
    const [seqLoading, setSeqLoading] = useState(false);

    const [title, setTitle] = useState(finding?.title || finding?.text?.slice(0, 70) || '');
    const [sev, setSev] = useState(finding?.sev || 'alto');
    const [details, setDetails] = useState(finding?.details || {
        pre: '',
        steps: '',
        current: finding?.text || '',
        expected: '',
        additional: ''
    });
    const [evidence, setEvidence] = useState(finding?.evidence || []);
    const evidenceEditor = useEvidenceEditor({ evidence, onChange: setEvidence, showToast, t });
    const [tags, setTags] = useState(finding?.tags || []);
    const [tagInput, setTagInput] = useState('');
    const [duplicateOf, setDuplicateOf] = useState(finding?.duplicateOfId || '');
    const [issueType, setIssueType] = useState(finding?.issueType || 'Bug');
    const [errors, setErrors] = useState({});

    const [assignee, setAssignee] = useState(finding?.assignee || '');
    const [assigneeName, setAssigneeName] = useState(finding?.assigneeName || '');
    const [devs, setDevs] = useState([]);
    const [loadingDevs, setLoadingDevs] = useState(false);
    const [devsError, setDevsError] = useState(false);
    const [devItems, setDevItems] = useState([]);
    const [loadingItems, setLoadingItems] = useState(false);
    const [linkedItems, setLinkedItems] = useState(new Set(finding?.linkedItems || []));
    const [devDropOpen, setDevDropOpen] = useState(false);
    const [devSearch, setDevSearch] = useState('');
    const devDropRef = useRef(null);

    useEffect(() => {
        if (isAzure && config?.pat && config?.org && config?.project) {
            // eslint-disable-next-line react-hooks/set-state-in-effect
            setLoadingDevs(true);
            setDevsError(false);
            azGetTeamMembers(config.pat, config.org, config.project)
                .then(list => { setDevs(list); if (list.length === 0) setDevsError(true); })
                .catch(() => setDevsError(true))
                .finally(() => setLoadingDevs(false));
        }
    }, [isAzure, config]);

    useEffect(() => {
        if (isAzure && assignee && config?.pat) {
            // eslint-disable-next-line react-hooks/set-state-in-effect -- see above
            setLoadingItems(true);
            azGetRecentWorkItems(config.pat, config.org, config.project, assignee)
                .then(items => setDevItems(items))
                .catch(() => {})
                .finally(() => setLoadingItems(false));
        } else {
            setDevItems([]);
        }
    }, [assignee, isAzure, config]);

    useEffect(() => {
        if (!devDropOpen) return;
        const handler = (e) => { if (devDropRef.current && !devDropRef.current.contains(e.target)) setDevDropOpen(false); };
        document.addEventListener('mousedown', handler);
        return () => document.removeEventListener('mousedown', handler);
    }, [devDropOpen]);

    const addTag = () => {
        const val = tagInput.trim();
        if (!val || tags.includes(val)) { setTagInput(''); return; }
        setTags(prev => [...prev, val]);
        setTagInput('');
    };
    const removeTag = (tag) => setTags(prev => prev.filter(t2 => t2 !== tag));

    const toggleItem = (id) => {
        setLinkedItems(prev => {
            const next = new Set(prev);
            if (next.has(id)) next.delete(id); else next.add(id);
            return next;
        });
    };

    const validate = () => {
        const errs = {};
        if (!title.trim()) errs.title = t('bug.titleRequired');
        if (!details.current.trim()) errs.current = t('bug.currentRequired');
        setErrors(errs);
        return !Object.keys(errs).length;
    };

    const handleSave = () => {
        if (!validate()) return;
        updateFinding({
            title, sev, text: details.current, details: { ...details }, evidence,
            assignee, assigneeName, linkedItems: [...linkedItems], tags, duplicateOfId: duplicateOf || null,
            issueType,
        });
        showToast(t('bug.saved'));
        onClose();
    };

    const css = SEV_CSS[sev];

    const currentFinding = {
        title, sev, text: details.current, details, evidence,
        assignee, assigneeName, linkedItems: [...linkedItems], time: finding?.time,
        tags, duplicateOfId: duplicateOf || null, issueType,
    };

    const titleFormatPreview = finding?.syncedSeq
        ? buildBugTitle({ mission, platformContext: { sprint: finding.syncedSprint ?? '' }, finding: currentFinding, bugSeq: finding.syncedSeq })
        : buildBugTitle({ mission, platformContext, finding: currentFinding, bugSeq: 'B0XX' });

    const downloadFile = (content, mime, ext) => {
        const blob = new Blob([content], { type: mime });
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = `bug_${String(idx + 1).padStart(3, '0')}_${mission.dataSessao || 'sessao'}.${ext}`;
        a.click();
        showToast(t('platform.bugDownloaded'));
    };

    const downloadBugTxt = () => downloadFile(
        buildBugReportText({ mission, finding: currentFinding, index: idx, lang }),
        'text/plain;charset=utf-8', 'txt'
    );

    const downloadBugHtml = () => downloadFile(
        buildBugReportHtml({ mission, finding: currentFinding, index: idx, lang }),
        'text/html;charset=utf-8', 'html'
    );

    const previewTitle = bugSeq ? buildBugTitle({ mission, platformContext, finding: currentFinding, bugSeq }) : '';

    const openReportPreview = async () => {
        if (!validate()) return;
        setSeqLoading(true);
        const { seq, usedFallback } = await getNextBugSeq({ config, sprint: platformContext.sprint, fallbackIndex: idx });
        setBugSeq(seq);
        setSeqLoading(false);
        if (usedFallback) showToast(t('platform.seqFallback'));
        setReportPreviewOpen(true);
    };

    const refreshSyncedStatus = async () => {
        if (!finding?.syncedRef) return;
        setStatusLoading(true);
        try {
            const { state } = await getSyncedStatus({ config, finding });
            updateFinding({ syncedStatus: state, syncedStatusAt: Date.now() });
            if (state) showToast(t('platform.statusUpdated', { status: state }));
        } catch (err) {
            showToast(friendlyError(err, t), 'error');
        } finally {
            setStatusLoading(false);
        }
    };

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

    const confirmReport = async () => {
        setReporting(true);
        try {
            const onLog = (msg, type) => { if (type === 'error') showToast(msg, 'warning'); };
            const result = await syncFindingToPlatform({ config, mission, platformContext, finding: currentFinding, bugSeq, onLog });
            updateFinding({ ...currentFinding, ...syncedFieldsFrom(result) });
            setEvidence(result.evidence);
            showToast(t('bug.reportSuccess'));
            notifyBugsChanged();
            setReportPreviewOpen(false);
        } catch (err) {
            showToast(friendlyError(err, t), 'error');
        } finally {
            setReporting(false);
        }
    };

    const findingForUpdate = () => ({ ...finding, ...currentFinding });
    const newEvidenceCount = evidence.filter(ev =>
        (ev.type?.startsWith('image/') || ev.type?.startsWith('video/')) && ev.dataUrl && !ev.remoteUrl && !ev.remoteUploaded
    ).length;

    const openUpdatePreview = async () => {
        if (!validate()) return;
        setCheckingRemote(true);
        try {
            const check = await checkRemoteChanges({ config, finding: findingForUpdate() });
            const newTitle = buildUpdatedTitle({ mission, finding: findingForUpdate(), remoteTitle: check.remoteTitle });
            setUpdatePreview({ ...check, newTitle });
        } catch (err) {
            showToast(friendlyError(err, t), 'error');
        } finally {
            setCheckingRemote(false);
        }
    };

    const confirmUpdate = async () => {
        if (!updatePreview) return;
        setUpdating(true);
        try {
            const onLog = (msg, type) => { if (type === 'error') showToast(msg, 'warning'); };
            const result = await updateSyncedFinding({
                config, mission, finding: findingForUpdate(),
                remoteTitle: updatePreview.remoteTitle, expected: updatePreview.remote, onLog,
            });
            updateFinding({
                ...currentFinding, evidence: result.evidence,
                syncedBaseline: result.baseline, syncedUpdatedAt: Date.now(),
            });
            setEvidence(result.evidence);
            showToast(t('bug.updateSuccess', { platform: platformName }), 'success');
            notifyBugsChanged();
            setUpdatePreview(null);
        } catch (err) {
            if (err.message === 'REMOTE_CHANGED') {
                showToast(t('bug.updateConflict', { platform: platformName }), 'warning');
                setUpdatePreview(null);
                openUpdatePreview();
            } else {
                showToast(friendlyError(err, t), 'error');
            }
        } finally {
            setUpdating(false);
        }
    };

    const changedWho = updatePreview?.changed
        ? [
            updatePreview.changedBy ? t('bug.updateChangedBy', { name: updatePreview.changedBy }) : '',
            updatePreview.changedDate ? t('bug.updateChangedAt', { date: new Date(updatePreview.changedDate).toLocaleString(lang === 'en' ? 'en-US' : 'pt-BR') }) : '',
        ].join('')
        : '';
    const syncedRefLabel = finding?.syncedRef == null ? '' : /^\d+$/.test(String(finding.syncedRef)) ? `#${finding.syncedRef}` : String(finding.syncedRef);

    return (
        <>
            <Dialog open modal={false} onOpenChange={open => !open && onClose()}>
                <DialogContent
                    className="max-w-[740px]"
                    onPaste={evidenceEditor.handlePaste}
                    onPointerDownOutside={e => { if (evidenceEditor.lightboxIdx !== null) e.preventDefault(); }}
                    onInteractOutside={e => { if (evidenceEditor.lightboxIdx !== null) e.preventDefault(); }}
                    onEscapeKeyDown={e => { if (evidenceEditor.lightboxIdx !== null) e.preventDefault(); }}
                >
                    <DialogHeader>
                        <div className="flex items-center gap-3">
                            <div className={`finding-sev-icon ${css}`}>
                                <Info size={16} />
                            </div>
                            <DialogTitle>{t('bug.titleLabel', { num: String(idx + 1).padStart(2, '0') })}</DialogTitle>
                        </div>
                        <DialogCloseButton />
                    </DialogHeader>

                    <DialogBody>
                        <div className="flex flex-col gap-1.5">
                            <Label>{t('bug.fieldTitle')} <span className="text-sev-high">*</span></Label>
                            <Input
                                value={title}
                                onChange={e => setTitle(e.target.value)}
                                placeholder={t('bug.titlePh')}
                                className={errors.title ? 'border-sev-high/60' : ''}
                            />
                            {errors.title && <div className="text-sev-high text-[11px]">{errors.title}</div>}
                            <div className="text-[11px] text-on-s3 font-mono truncate">
                                {t('bug.titleFormatHint')} <span className="opacity-70">{titleFormatPreview}</span>
                            </div>
                        </div>

                        <div>
                            <Label>{t('bug.severity')}</Label>
                            <div className="flex gap-2 mt-1">
                                {['critico', 'alto', 'medio', 'baixo', 'obs', 'improvement'].map(s => (
                                    <button
                                        key={s}
                                        className={`sev-btn ${SEV_CSS[s]}${sev === s ? ' active' : ''}`}
                                        onClick={() => setSev(s)}
                                    >
                                        <span className={`sev-dot ${SEV_CSS[s]}`} />
                                        {t(`sev.${s}`)}
                                    </button>
                                ))}
                            </div>
                        </div>

                        <div className="grid grid-cols-2 gap-3">
                            <div className="flex flex-col gap-1.5">
                                <Label>{t('bug.preconditions')}</Label>
                                <Textarea value={details.pre}
                                    onChange={e => setDetails({ ...details, pre: e.target.value })}
                                    placeholder={t('bug.preconditionsPh')} rows={2} />
                            </div>
                            <div className="flex flex-col gap-1.5">
                                <Label>{t('bug.steps')}</Label>
                                <Textarea value={details.steps}
                                    onChange={e => setDetails({ ...details, steps: e.target.value })}
                                    placeholder={t('bug.stepsPh')} rows={2} />
                            </div>
                        </div>

                        <div className="grid grid-cols-2 gap-3">
                            <div className="flex flex-col gap-1.5">
                                <Label>{t('bug.actual')} <span className="text-sev-high">*</span></Label>
                                <Textarea value={details.current}
                                    onChange={e => setDetails({ ...details, current: e.target.value })}
                                    placeholder={t('bug.actualPh')} rows={3}
                                    className={errors.current ? 'border-sev-high/60' : ''} />
                                {errors.current && <div className="text-sev-high text-[11px]">{errors.current}</div>}
                            </div>
                            <div className="flex flex-col gap-1.5">
                                <Label>{t('bug.expected')}</Label>
                                <Textarea value={details.expected}
                                    onChange={e => setDetails({ ...details, expected: e.target.value })}
                                    placeholder={t('bug.expectedPh')} rows={3} />
                            </div>
                        </div>

                        <div className="flex flex-col gap-1.5">
                            <Label>{t('bug.additional')}</Label>
                            <Textarea value={details.additional}
                                onChange={e => setDetails({ ...details, additional: e.target.value })}
                                placeholder={t('bug.additionalPh')} rows={2} />
                        </div>

                        <div>
                            <Label><Users size={12} /> {t('bug.assignee')}</Label>
                            {isAzure && !devsError ? (
                                <div ref={devDropRef} className="relative mt-1.5">
                                    <button
                                        type="button"
                                        onClick={() => { if (!loadingDevs) { setDevDropOpen(o => !o); setDevSearch(''); } }}
                                        className={`w-full flex items-center gap-2.5 rounded-lg border px-3 py-1.5 transition-all text-left cursor-pointer ${
                                            devDropOpen ? 'border-white/40' : 'border-white/[0.13]'
                                        } bg-surface-low ${loadingDevs ? 'cursor-not-allowed opacity-60' : ''}`}
                                    >
                                        {loadingDevs ? (
                                            <Loader2 size={13} className="spin text-on-s3" />
                                        ) : assignee ? (
                                            <DevAvatar name={assigneeName} avatarUrl={devs.find(d => d.identity.uniqueName === assignee)?.identity.avatarUrl} size={24} />
                                        ) : (
                                            <div className="w-6 h-6 rounded-full bg-white/[0.08] border border-dashed border-white/20 flex-shrink-0" />
                                        )}
                                        <span className={`flex-1 text-[13px] ${assignee ? 'text-on-surface' : 'text-on-s3'}`}>
                                            {loadingDevs ? t('common.loading') : assigneeName || t('common.noAssign')}
                                        </span>
                                        {assignee && (
                                            <button type="button" onClick={e => { e.stopPropagation(); setAssignee(''); setAssigneeName(''); setLinkedItems(new Set()); }}
                                                title={t('common.remove')} aria-label={t('common.remove')}
                                                className="text-on-s3 hover:text-on-surface p-0.5 flex items-center">
                                                <X size={12} />
                                            </button>
                                        )}
                                        <ChevronDown size={13} className={`text-on-s3 flex-shrink-0 transition-transform duration-150 ${devDropOpen ? 'rotate-180' : ''}`} />
                                    </button>

                                    {devDropOpen && (
                                        <div className="absolute top-[calc(100%+4px)] left-0 right-0 z-[200] rounded-[10px] overflow-hidden border border-white/[0.16] shadow-[0_8px_32px_rgba(0,0,0,0.55)] bg-[linear-gradient(160deg,rgba(255,255,255,0.06)_0%,rgba(23,23,27,0.97)_60%)] backdrop-blur-[20px]">
                                            <div className="p-2 pb-1">
                                                <Input
                                                    autoFocus
                                                    type="text"
                                                    value={devSearch}
                                                    onChange={e => setDevSearch(e.target.value)}
                                                    placeholder={t('common.search')}
                                                    className="text-xs px-2.5 py-1.5 rounded-md bg-black/25"
                                                />
                                            </div>
                                            <div className="max-h-52 overflow-y-auto px-1.5 pb-1.5">
                                                <div
                                                    onClick={() => { setAssignee(''); setAssigneeName(''); setLinkedItems(new Set()); setDevDropOpen(false); }}
                                                    className={`flex items-center gap-2.5 px-2 py-1.5 rounded-lg cursor-pointer mb-0.5 ${!assignee ? 'bg-primary-action/12' : 'hover:bg-white/[0.05]'}`}
                                                >
                                                    <div className="w-[26px] h-[26px] rounded-full bg-white/[0.07] border border-dashed border-white/18 flex-shrink-0" />
                                                    <span className="text-xs text-on-s3">{t('bug.noAssign')}</span>
                                                </div>
                                                {devs
                                                    .filter(d => !devSearch || d.identity.displayName.toLowerCase().includes(devSearch.toLowerCase()))
                                                    .map(d => {
                                                        const isSelected = assignee === d.identity.uniqueName;
                                                        return (
                                                            <div
                                                                key={d.identity.id}
                                                                onClick={() => { setAssignee(d.identity.uniqueName); setAssigneeName(d.identity.displayName); setLinkedItems(new Set()); setDevDropOpen(false); }}
                                                                className={`flex items-center gap-2.5 px-2 py-1.5 rounded-lg cursor-pointer mb-0.5 ${isSelected ? 'bg-primary-action/15' : 'hover:bg-white/[0.05]'}`}
                                                            >
                                                                <DevAvatar name={d.identity.displayName} avatarUrl={d.identity.avatarUrl} size={26} />
                                                                <div className="flex-1 min-w-0">
                                                                    <div className="text-[13px] font-medium text-on-surface truncate">{d.identity.displayName}</div>
                                                                    <div className="text-[11px] text-on-s3 truncate">{d.identity.uniqueName}</div>
                                                                </div>
                                                                {isSelected && <Check size={13} className="text-primary flex-shrink-0" />}
                                                            </div>
                                                        );
                                                    })
                                                }
                                            </div>
                                        </div>
                                    )}
                                </div>
                            ) : (
                                <>
                                    {isAzure && devsError && (
                                        <div className="text-[11px] text-amber-400/70 mt-1 mb-1">
                                            {t('bug.devsLoadError')}
                                        </div>
                                    )}
                                    <Input
                                        className="mt-1.5"
                                        placeholder={t('bug.assigneePh')}
                                        value={assignee}
                                        onChange={e => { setAssignee(e.target.value); setAssigneeName(e.target.value); }}
                                    />
                                </>
                            )}
                        </div>

                        {isAzure && assignee && (
                            <div>
                                <div className="flex items-center gap-1.5 text-[11px] text-on-s3 mb-2">
                                    <Briefcase size={11} />
                                    {t('bug.linkWorkItem')} {assigneeName || assignee.split('@')[0]}
                                    {loadingItems && <Loader2 size={11} className="spin" />}
                                </div>
                                <div className="max-h-28 overflow-y-auto rounded-lg bg-black/15 p-1.5 border border-white/[0.13]">
                                    {devItems.length === 0 && !loadingItems ? (
                                        <div className="py-2.5 px-3 text-[11px] text-on-s3 text-center">{t('bug.noWorkItems')}</div>
                                    ) : (
                                        devItems.map(item => (
                                            <div
                                                key={item.id}
                                                onClick={() => toggleItem(item.id)}
                                                className={`flex items-center gap-2 px-2 py-1.5 rounded-md cursor-pointer mb-0.5 transition-colors ${linkedItems.has(item.id) ? 'bg-primary-action/10' : 'hover:bg-white/[0.04]'}`}
                                            >
                                                <div className={`w-3.5 h-3.5 rounded border flex items-center justify-center flex-shrink-0 transition-all ${linkedItems.has(item.id) ? 'bg-primary border-primary' : 'border-white/20'}`}>
                                                    {linkedItems.has(item.id) && <Check size={9} strokeWidth={3} className="text-white" />}
                                                </div>
                                                <div className="min-w-0">
                                                    <div className="text-[11px] font-semibold truncate">#{item.id} — {item.fields['System.Title']}</div>
                                                    <div className="text-[9px] opacity-50">{item.fields['System.WorkItemType']} · {item.fields['System.State']}</div>
                                                </div>
                                            </div>
                                        ))
                                    )}
                                </div>
                            </div>
                        )}

                        <div className="grid grid-cols-3 gap-3">
                            <div className="flex flex-col gap-1.5">
                                <Label><List size={12} /> {t('platform.issueType')}</Label>
                                <Select value={issueType} onChange={e => setIssueType(e.target.value)}>
                                    <option value="Bug">{t('platform.defect')}</option>
                                    <option value="Task">{t('platform.task')}</option>
                                    <option value="Improvement">{t('platform.improvement')}</option>
                                </Select>
                            </div>
                            <div className="flex flex-col gap-1.5">
                                <Label><Tag size={12} /> {t('bug.tags')}</Label>
                                <Input
                                    list="tag-suggestions-modal"
                                    value={tagInput}
                                    onChange={e => setTagInput(e.target.value)}
                                    onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); addTag(); } }}
                                    placeholder={t('bug.tagsPh')}
                                />
                                <datalist id="tag-suggestions-modal">
                                    {scopeOpts.map(o => <option key={o} value={o} />)}
                                </datalist>
                                {tags.length > 0 && (
                                    <div className="flex flex-wrap gap-1.5 mt-0.5">
                                        {tags.map(tagVal => (
                                            <span key={tagVal} className="inline-flex items-center gap-1 text-[11px] font-medium text-primary bg-primary-action/10 border border-primary-action/25 rounded-full pl-2 pr-1 py-0.5">
                                                {tagVal}
                                                <button type="button" onClick={() => removeTag(tagVal)} title={t('common.remove')} aria-label={t('common.remove')} className="hover:text-sev-high transition-colors">
                                                    <X size={10} />
                                                </button>
                                            </span>
                                        ))}
                                    </div>
                                )}
                            </div>
                            <div className="flex flex-col gap-1.5">
                                <Label><CopyCheck size={12} /> {t('bug.duplicateOf')}</Label>
                                <Select value={duplicateOf} onChange={e => setDuplicateOf(e.target.value)}>
                                    <option value="">{t('bug.duplicateOfNone')}</option>
                                    {findings.filter(f => f.id && f.id !== finding?.id).map((f, i) => (
                                        <option key={f.id} value={f.id}>#{i + 1} — {(f.title || f.text).split('\n')[0].slice(0, 40)}</option>
                                    ))}
                                </Select>
                            </div>
                        </div>

                        <div>
                            <Label>{t('bug.evidence')} {evidence.length > 0 && <span className="opacity-45 font-normal">({evidence.length})</span>}</Label>
                            <div className="mt-1.5">
                                <EvidenceDropzone editor={evidenceEditor} t={t} />
                                <EvidenceGrid editor={evidenceEditor} evidence={evidence} t={t} />
                            </div>
                        </div>

                        {reportPreviewOpen && (
                            <div className="flex flex-col gap-3 rounded-lg border border-primary/25 bg-primary-action/[0.04] p-4">
                                <div className="text-[11px] font-bold tracking-[0.07em] uppercase text-primary">
                                    {t('bug.previewTitle', { platform: platformName })}
                                </div>

                                {!currentFinding.assignee && (
                                    <div className="flex items-start gap-2 rounded-lg border border-sev-med/40 bg-sev-med/10 text-sev-med text-xs p-3">
                                        <AlertTriangle size={14} className="flex-shrink-0 mt-0.5" />
                                        {t('bug.noAssigneeWarning')}
                                    </div>
                                )}

                                {finding?.synced && (
                                    <div className="flex items-start gap-2 rounded-lg border border-sev-med/40 bg-sev-med/10 text-sev-med text-xs p-3">
                                        <AlertTriangle size={14} className="flex-shrink-0 mt-0.5" />
                                        {t('platform.duplicateWarning')}
                                    </div>
                                )}

                                <div className="flex flex-col gap-1.5">
                                    <Label>{t('bug.finalTitle')}</Label>
                                    <div className="text-[13px] font-mono bg-black/20 border border-white/[0.13] rounded-lg px-3 py-2 break-words leading-relaxed">
                                        {previewTitle}
                                    </div>
                                </div>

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
                            </div>
                        )}

                        {updatePreview && (
                            <div ref={updatePanelRef} className="flex flex-col gap-3 rounded-lg border border-primary/25 bg-primary-action/[0.04] p-4">
                                <div className="text-[11px] font-bold tracking-[0.07em] uppercase text-primary">
                                    {t('bug.updatePreviewTitle', { ref: syncedRefLabel, platform: platformName })}
                                </div>

                                {updatePreview.changed === true && (
                                    <div role="alert" className="flex items-start gap-2 rounded-lg border border-sev-high/40 bg-sev-high/10 text-sev-high text-xs p-3">
                                        <AlertTriangle size={14} className="flex-shrink-0 mt-0.5" aria-hidden="true" />
                                        {t('bug.updateChanged', { platform: platformName, who: changedWho })}
                                    </div>
                                )}
                                {updatePreview.changed === null && (
                                    <div className="flex items-start gap-2 rounded-lg border border-sev-med/40 bg-sev-med/10 text-sev-med text-xs p-3">
                                        <AlertTriangle size={14} className="flex-shrink-0 mt-0.5" aria-hidden="true" />
                                        {t('bug.updateUnknown', { platform: platformName })}
                                    </div>
                                )}

                                <p className="text-xs text-on-s2 m-0">{t('bug.updateScope')}</p>
                                <p className="text-xs text-on-s2 m-0 flex items-center gap-1.5">
                                    <UploadCloud size={13} aria-hidden="true" />
                                    {newEvidenceCount
                                        ? t('bug.updateNewEvidence', { count: newEvidenceCount })
                                        : t('bug.updateNoNewEvidence')}
                                </p>

                                <div className="flex flex-col gap-1.5">
                                    <Label>{t('bug.updateFinalTitle')}</Label>
                                    <div className="text-[13px] font-mono bg-black/20 border border-white/[0.13] rounded-lg px-3 py-2 break-words leading-relaxed">
                                        {updatePreview.newTitle || updatePreview.remoteTitle}
                                    </div>
                                    {!updatePreview.newTitle && <span className="text-[11px] text-on-s3">{t('bug.updateTitleKept')}</span>}
                                </div>
                            </div>
                        )}
                    </DialogBody>

                    <DialogFooter>
                        {updatePreview ? (
                            <>
                                <Button variant="outline" onClick={() => setUpdatePreview(null)} disabled={updating}>
                                    {t('common.cancel')}
                                </Button>
                                <Button variant={updatePreview.changed === true ? 'destructive' : 'action'} onClick={confirmUpdate} disabled={updating}>
                                    {updating
                                        ? <><Loader2 size={16} className="spin" /> {t('bug.updating')}</>
                                        : <><UploadCloud size={16} /> {updatePreview.changed === true ? t('bug.updateOverwrite') : t('bug.updateBtn', { platform: platformName })}</>
                                    }
                                </Button>
                            </>
                        ) : reportPreviewOpen ? (
                            <>
                                <Button variant="outline" onClick={() => setReportPreviewOpen(false)} disabled={reporting}>
                                    {t('common.cancel')}
                                </Button>
                                <Button variant="action" onClick={confirmReport} disabled={reporting}>
                                    {reporting
                                        ? <><Loader2 size={16} className="spin" /> {t('bug.reporting')}</>
                                        : <><Share2 size={16} /> {t('bug.reportBtn', { platform: platformName })}</>
                                    }
                                </Button>
                            </>
                        ) : (
                            <>
                                <div className="flex items-center gap-1 mr-auto">
                                    <Button variant="ghost" size="icon" onClick={downloadBugHtml} title={t('platform.downloadBug') + ' (HTML)'}>
                                        <Globe size={16} />
                                    </Button>
                                    <Button variant="ghost" size="icon" onClick={downloadBugTxt} title={t('platform.downloadBug') + ' (TXT)'}>
                                        <FileText size={16} />
                                    </Button>
                                    {finding?.synced && (
                                        <div className="flex items-center gap-1 ml-1">
                                            <a
                                                href={finding.syncedUrl} target="_blank" rel="noopener noreferrer"
                                                className="inline-flex items-center gap-1 text-[11px] font-bold px-1.5 py-1 rounded border border-sev-low/40 text-sev-low bg-sev-low/10 hover:bg-sev-low/20 transition-colors"
                                            >
                                                <CheckCircle2 size={11} /> {t('platform.synced')}
                                                {finding.syncedStatus && <span className="opacity-70 font-normal">· {finding.syncedStatus}</span>}
                                                <ExternalLink size={9} />
                                            </a>
                                            <Button
                                                type="button"
                                                variant="ghost"
                                                size="icon"
                                                onClick={refreshSyncedStatus}
                                                disabled={statusLoading}
                                                title={t('platform.refreshStatus')}
                                                className="h-6 w-6 p-1"
                                            >
                                                {statusLoading ? <Loader2 size={11} className="spin" /> : <RefreshCw size={11} />}
                                            </Button>
                                        </div>
                                    )}
                                </div>
                                {finding?.synced ? (
                                    <Button
                                        variant="outline"
                                        onClick={openUpdatePreview}
                                        disabled={checkingRemote}
                                        
                                    >
                                        {checkingRemote
                                            ? <><Loader2 size={16} className="spin" /> {t('bug.checkingRemote')}</>
                                            : <><UploadCloud size={16} /> {t('bug.updateBtn', { platform: platformName })}</>}
                                    </Button>
                                ) : isOffline ? null : (
                                    <Button
                                        variant="outline"
                                        onClick={openReportPreview}
                                        disabled={seqLoading}
                                        
                                    >
                                        {seqLoading ? <Loader2 size={16} className="spin" /> : <Share2 size={16} />} {t('bug.reportBtn', { platform: platformName })}
                                    </Button>
                                )}
                                <Button variant="outline" onClick={onClose}>{t('common.cancel')}</Button>
                                <Button variant="action" onClick={handleSave}>
                                    <Save size={16} /> {t('common.save')}
                                </Button>
                            </>
                        )}
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            <EvidenceLightbox editor={evidenceEditor} evidence={evidence} t={t} />
        </>
    );
}
