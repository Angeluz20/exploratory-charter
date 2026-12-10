import { useState, useRef, useEffect, useCallback } from 'react';
import { useApp, SEV_CSS } from '../contexts/AppContext';
import { useT } from '../i18n/index.jsx';
import {
    Plus, PenTool, Layout, FileText, History,
    Camera, Trash2, FileSearch, AlertCircle, AlertTriangle, CheckCircle2, MessageSquare, Mic, MicOff, Flame, Lightbulb,
    Search, Copy, Globe, ChevronDown, Sparkles, Loader2, Share2, Tag, X, CopyCheck, List, ExternalLink,
} from 'lucide-react';
import { Card, CardHeader, CardHeaderIcon, CardTitle, CardContent } from './ui/card';
import { Input } from './ui/input';
import { Textarea } from './ui/textarea';
import { SkeletonField } from './ui/skeleton';
import { Label } from './ui/label';
import { Button } from './ui/button';
import { Select } from './ui/select';
import { Separator } from './ui/separator';
import { buildBugReportText, buildBugReportHtml } from '../utils/reportGenerator';
import { buildBugTitle } from '../utils/platformSync';
import { extractFindingDetails, friendlyAiError } from '../utils/aiExtract';
import { useEvidenceEditor, EvidenceDropzone, EvidenceGrid, EvidenceLightbox } from './EvidenceEditor';
import { genId } from '../utils/id';

function pad(n) { return String(n).padStart(2, '0'); }

const SEV_KEYS = ['critico', 'alto', 'medio', 'baixo', 'obs', 'improvement'];
const SEV_CSS_KEY = { critico: 'critical', alto: 'high', medio: 'med', baixo: 'low', obs: 'obs', improvement: 'improvement' };

const SEV_ICON = {
    critico: <Flame        size={13} />,
    alto: <AlertCircle  size={13} />,
    medio: <AlertTriangle size={13} />,
    baixo: <CheckCircle2  size={13} />,
    obs: <MessageSquare size={13} />,
    improvement: <Lightbulb    size={13} />,
};

export function FindingsCard({ isCompact, onEditFinding }) {
    const {
        findings, setFindings, curSev, setCurSev, elapsed, showToast, mission, config, isOffline, scopeOpts, platformContext,
    } = useApp();
    const { t, lang } = useT();

    const [desc, setDesc] = useState('');
    const [findingError, setFindingError] = useState('');
    const [search, setSearch] = useState('');
    const [listening, setListening] = useState(false);
    const recRef = useRef(null);
    const shouldListenRef = useRef(false);
    const [sevFilter, setSevFilter] = useState(null);

    const [showDetails, setShowDetails] = useState(false);
    const [detailTitle, setDetailTitle] = useState('');
    const [detailPre, setDetailPre] = useState('');
    const [detailSteps, setDetailSteps] = useState('');
    const [detailExpected, setDetailExpected] = useState('');
    const [detailAdditional, setDetailAdditional] = useState('');
    const [detailEvidence, setDetailEvidence] = useState([]);
    const [detailTags, setDetailTags] = useState([]);
    const [tagInput, setTagInput] = useState('');
    const [detailDuplicateOf, setDetailDuplicateOf] = useState('');
    const [detailIssueType, setDetailIssueType] = useState('Bug');
    const [aiLoading, setAiLoading] = useState(false);
    const aiConfigured = !!(config?.aiBaseUrl && config?.aiKey);
    const [dragOverField, setDragOverField] = useState(false);

    const applyNoteType = useCallback((type) => {
        if (type && SEV_KEYS.includes(type)) setCurSev(type);
    }, [setCurSev]);

    useEffect(() => {
        const handler = (e) => {
            const { title, content, type } = e.detail || {};
            if (!content && !title) return;
            setDesc(d => d.trim() ? `${d}\n${content || title}` : (content || title));
            if (title && content && !detailTitle.trim()) { setDetailTitle(title); setShowDetails(true); }
            applyNoteType(type);
            document.getElementById('finding-input')?.focus();
        };
        window.addEventListener('qa-move-to-finding', handler);
        return () => window.removeEventListener('qa-move-to-finding', handler);
    }, [detailTitle, applyNoteType]);

    const handleFieldDragOver = (e) => {
        if (!e.dataTransfer.types.includes('application/x-qa-note')) return;
        e.preventDefault();
        e.dataTransfer.dropEffect = 'copy';
        setDragOverField(true);
    };
    const handleFieldDragLeave = () => setDragOverField(false);
    const handleFieldDrop = (e) => {
        const raw = e.dataTransfer.getData('application/x-qa-note');
        setDragOverField(false);
        if (!raw) return;
        e.preventDefault();
        let note;
        try { note = JSON.parse(raw); } catch { return; }
        const content = note.content || note.title || '';
        if (!content) return;
        setDesc(d => d.trim() ? `${d}\n${content}` : content);
        if (note.title && note.content && !detailTitle.trim()) { setDetailTitle(note.title); setShowDetails(true); }
        applyNoteType(note.type);
        showToast(t('notes.movedToField'));
    };

    const fillWithAi = async () => {
        if (!desc.trim() || aiLoading) return;
        const wasOpen = showDetails;
        setShowDetails(true);
        setAiLoading(true);
        try {
            const result = await extractFindingDetails({ config, description: desc.trim() });
            const gotSomething = result.title || result.pre || result.steps || result.expected || result.additional;
            if (!gotSomething) { setShowDetails(wasOpen); showToast(t('findings.aiFillEmpty')); return; }
            if (result.title && !detailTitle.trim()) setDetailTitle(result.title);
            if (result.pre && !detailPre.trim()) setDetailPre(result.pre);
            if (result.steps && !detailSteps.trim()) setDetailSteps(result.steps);
            if (result.expected && !detailExpected.trim()) setDetailExpected(result.expected);
            if (result.additional && !detailAdditional.trim()) setDetailAdditional(result.additional);
            showToast(t('findings.aiFillSuccess'));
        } catch (err) {
            setShowDetails(wasOpen);
            showToast(friendlyAiError(err, t), 'error');
        } finally {
            setAiLoading(false);
        }
    };

    const addTag = () => {
        const val = tagInput.trim();
        if (!val || detailTags.includes(val)) { setTagInput(''); return; }
        setDetailTags(prev => [...prev, val]);
        setTagInput('');
    };
    const removeTag = (tag) => setDetailTags(prev => prev.filter(t2 => t2 !== tag));

    const evidenceEditor = useEvidenceEditor({ evidence: detailEvidence, onChange: setDetailEvidence, showToast, t });
    const handlePaste = (e) => {
        const hadImage = Array.from(e.clipboardData?.items || []).some(item => item.kind === 'file' && item.type.startsWith('image/'));
        evidenceEditor.handlePaste(e);
        if (hadImage) {
            setShowDetails(true);
        }
    };

    useEffect(() => () => {
        shouldListenRef.current = false;
        recRef.current?.abort();
        recRef.current = null;
    }, []);

    const toggleVoice = () => {
        const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
        if (!SR) {
            const isFirefox = navigator.userAgent.toLowerCase().includes('firefox');
            const msg = isFirefox
                ? (lang === 'en' ? 'Firefox does not support voice recognition. Use Chrome or Edge.' : 'Firefox não suporta voz. Use Chrome ou Edge.')
                : t('voice.noSupport');
            showToast(msg);
            return;
        }

        if (shouldListenRef.current) {
            shouldListenRef.current = false;
            recRef.current?.stop();
            setListening(false);
            return;
        }

        const rec = new SR();
        rec.continuous = true;
        rec.interimResults = false;
        rec.lang = lang === 'en' ? 'en-US' : 'pt-BR';

        rec.onresult = (e) => {
            const text = Array.from(e.results)
                .filter(r => r.isFinal)
                .map(r => r[0].transcript)
                .join(' ')
                .trim();
            if (text) {
                setDesc(d => d ? d + ' ' + text : text);
                setFindingError('');
            }
        };

        rec.onerror = (e) => {
            if (e.error === 'no-speech') return;
            shouldListenRef.current = false;
            setListening(false);
            recRef.current = null;
            const msg = e.error === 'not-allowed'
                ? (lang === 'en' ? 'Microphone permission denied' : 'Permissão do microfone negada')
                : `${t('voice.noSupport')}: ${e.error}`;
            showToast(msg);
        };

        rec.onend = () => {
            if (shouldListenRef.current) {
                try { rec.start(); } catch { shouldListenRef.current = false; setListening(false); }
            } else {
                setListening(false);
            }
        };

        try {
            rec.start();
            recRef.current = rec;
            shouldListenRef.current = true;
            setListening(true);
        } catch {
            showToast(t('voice.noSupport'));
        }
    };

    const commitFinding = () => {
        if (!desc.trim()) { setFindingError(t('findings.required')); return null; }
        const m = Math.floor(elapsed / 60);
        const s = elapsed % 60;
        const hasDetails = detailPre.trim() || detailSteps.trim() || detailExpected.trim() || detailAdditional.trim();
        const newIndex = findings.length;
        setFindings(prev => [...prev, {
            id: genId(),
            text: desc.trim(),
            title: detailTitle.trim() || null,
            details: hasDetails ? {
                pre: detailPre.trim(), steps: detailSteps.trim(),
                current: desc.trim(), expected: detailExpected.trim(), additional: detailAdditional.trim(),
            } : null,
            sev: curSev,
            time: `${pad(m)}:${pad(s)}`,
            evidence: detailEvidence,
            tags: detailTags,
            duplicateOfId: detailDuplicateOf || null,
            issueType: detailIssueType,
        }]);
        setDesc('');
        setDetailTitle(''); setDetailPre(''); setDetailSteps(''); setDetailExpected(''); setDetailAdditional('');
        setDetailEvidence([]);
        setDetailTags([]); setTagInput(''); setDetailDuplicateOf(''); setDetailIssueType('Bug');
        setShowDetails(false);
        setFindingError('');
        return newIndex;
    };

    const addFinding = () => {
        const idx = commitFinding();
        if (idx === null) return;
        showToast(t('findings.registered'));
        document.getElementById('finding-input')?.focus();
    };

    const registerAndReport = () => {
        const idx = commitFinding();
        if (idx === null) return;
        onEditFinding?.(idx);
    };

    const applyTemplate = (type) => {
        setDesc(type === 'ui' ? t('findings.uiTemplate') : t('findings.flowTemplate'));
        showToast(t('findings.templateApplied'));
    };

    const removeFinding = (idx) => {
        const removed = findings[idx];
        if (!removed) return;
        setFindings(prev => prev.filter((_, i) => i !== idx));
        showToast(t('findings.removedUndo'), 'info', {
            label: t('findings.undo'),
            onClick: () => setFindings(prev => {
                if (prev.some(f => f.id === removed.id)) return prev;
                const next = [...prev];
                next.splice(Math.min(idx, next.length), 0, removed);
                return next;
            }),
        });
    };

    const duplicateFinding = (idx) => {
        const original = findings[idx];
        if (!original) return;
        const m = Math.floor(elapsed / 60);
        const s = elapsed % 60;
        setFindings(prev => [...prev, {
            ...original, id: genId(), time: `${pad(m)}:${pad(s)}`,
            synced: false, syncedRef: undefined, syncedAt: undefined, syncedStatus: undefined, syncedStatusAt: undefined,
        }]);
        showToast(t('findings.duplicated'));
    };

    const downloadFindingReport = (realIdx, format) => {
        const f = findings[realIdx];
        if (!f) return;
        const content = format === 'html'
            ? buildBugReportHtml({ mission, finding: f, index: realIdx, lang })
            : buildBugReportText({ mission, finding: f, index: realIdx, lang });
        const mime = format === 'html' ? 'text/html;charset=utf-8' : 'text/plain;charset=utf-8';
        const blob = new Blob([content], { type: mime });
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = `bug_${String(realIdx + 1).padStart(3, '0')}_${mission.dataSessao || 'sessao'}.${format}`;
        a.click();
        showToast(t('platform.bugDownloaded'));
    };

    const filteredFindings = findings
        .map((f, idx) => ({ f, idx }))
        .filter(({ f }) => !sevFilter || f.sev === sevFilter)
        .filter(({ f }) => !search.trim() || (f.title || f.text || '').toLowerCase().includes(search.trim().toLowerCase()));

    const sevCounts = findings.reduce((acc, f) => { acc[f.sev] = (acc[f.sev] || 0) + 1; return acc; }, {});

    const titleFormatPreview = buildBugTitle({
        mission, platformContext,
        finding: { title: detailTitle, text: desc || '' },
        bugSeq: 'B0XX',
    });

    return (
        <div className={isCompact ? 'compact-notepad' : ''}>

            <Card className="mb-6 overflow-visible" onPaste={handlePaste}>
                <CardHeader className={isCompact ? 'px-4 py-2.5' : ''}>
                    <CardHeaderIcon style={isCompact ? { width: 28, height: 28 } : {}}>
                        <PenTool size={isCompact ? 13 : 14} />
                    </CardHeaderIcon>
                    <CardTitle className={`flex-1 ${isCompact ? 'text-[13px]' : ''}`}>
                        {isCompact ? t('findings.notesTitle') : t('findings.newTitle')}
                    </CardTitle>
                    {isCompact && (
                        <div className="flex gap-1.5">
                            <Button variant="ghost" size="icon" className="h-7 w-7" title={t('findings.templateUi')} onClick={() => applyTemplate('ui')}>
                                <Layout size={12} />
                            </Button>
                            <Button variant="ghost" size="icon" className="h-7 w-7" title={t('findings.templateFlow')} onClick={() => applyTemplate('fluxo')}>
                                <FileText size={12} />
                            </Button>
                        </div>
                    )}
                </CardHeader>
                <CardContent className={isCompact ? 'p-4' : ''}>
                    <div
                        role="radiogroup"
                        aria-label={t('bug.severity')}
                        className={`grid gap-1.5 mb-1.5 ${isCompact ? 'grid-cols-3 max-sm:grid-cols-2' : 'grid-cols-3 sm:grid-cols-6'}`}
                    >
                        {SEV_KEYS.map((s, i) => (
                            <button
                                key={s}
                                type="button"
                                role="radio"
                                aria-checked={curSev === s}
                                onClick={() => setCurSev(s)}
                                title={`${t(`sev.${s}`)} · Alt+${i + 1}`}
                                className={`sev-btn ${SEV_CSS[s]}${curSev === s ? ' active' : ''} justify-start`}
                                style={{
                                    padding: isCompact ? '5px 8px' : '7px 10px',
                                    fontSize: isCompact ? 11 : 12,
                                    borderColor: curSev === s ? undefined : 'rgba(255,255,255,0.08)',
                                    opacity: curSev === s ? 1 : 0.75,
                                }}
                            >
                                <span className={`sev-dot ${SEV_CSS[s]}`} />
                                <span className="truncate">{t(`sev.${s}`)}</span>
                                <kbd className="kbd ml-auto">{i + 1}</kbd>
                            </button>
                        ))}
                    </div>
                    <p className="text-[11px] text-on-s3 mb-3">
                        {t('findings.kbdSeverity')} · {t('findings.kbdRegister')}
                    </p>

                    <div
                        style={{ position: 'relative' }}
                        onDragOver={handleFieldDragOver}
                        onDragLeave={handleFieldDragLeave}
                        onDrop={handleFieldDrop}
                    >
                        <Textarea
                            id="finding-input"
                            value={desc}
                            onChange={e => { setDesc(e.target.value); setFindingError(''); }}
                            placeholder={t('findings.placeholder')}
                            rows={isCompact ? 3 : 4}
                            onKeyDown={e => {
                                if (e.key === 'Enter' && e.ctrlKey) { addFinding(); return; }
                                const digit = /^Digit([1-6])$/.exec(e.code);
                                if (digit && e.altKey) {
                                    e.preventDefault();
                                    setCurSev(SEV_KEYS[Number(digit[1]) - 1]);
                                }
                            }}
                            className={`font-mono text-[13px] ${findingError ? 'border-sev-high/60 focus:border-sev-high' : ''} ${isCompact ? 'bg-black/20' : ''} ${dragOverField ? 'border-white/50 bg-white/[0.04]' : ''}`}
                            style={{ paddingRight: 36 }}
                        />
                        <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            onClick={toggleVoice}
                            title={listening ? t('voice.stop') : t('voice.start')}
                            className={`absolute top-2 right-2 h-[26px] w-[26px] rounded-md border ${listening ? 'bg-sev-high/15 border-sev-high/40 text-sev-high animate-[led-pulse_1.4s_infinite]' : 'bg-white/5 border-white/[0.13] text-on-s3'}`}
                        >
                            {listening ? <MicOff size={12} /> : <Mic size={12} />}
                        </Button>
                        {dragOverField && (
                            <div className="absolute inset-0 rounded-lg bg-primary-action/10 border-2 border-dashed border-primary/60 flex items-center justify-center pointer-events-none">
                                <span className="text-[11px] font-semibold text-primary bg-surface-high/90 px-2.5 py-1 rounded-md">
                                    {t('notes.dropHint')}
                                </span>
                            </div>
                        )}
                    </div>
                    {findingError && <div className="text-sev-high text-[11px] mt-1">{findingError}</div>}

                    <div className="flex items-center justify-between gap-2 mt-2.5">
                        <Button
                            type="button"
                            variant="ghost"
                            size="xs"
                            onClick={() => setShowDetails(o => !o)}
                            className="h-auto px-0 py-0 text-[11px] text-on-s3 hover:text-on-surface hover:bg-surface-low"
                        >
                            <ChevronDown size={12} className={`transition-transform ${showDetails ? 'rotate-180' : ''}`} />
                            {showDetails ? t('findings.hideDetails') : t('findings.addDetails')}
                            {!showDetails && detailEvidence.length > 0 && (
                                <span className="inline-flex items-center gap-1 text-primary">
                                    <Camera size={10} /> {detailEvidence.length}
                                </span>
                            )}
                        </Button>

                        {aiConfigured && (
                            <Button
                                type="button"
                                variant="ghost"
                                size="xs"
                                onClick={fillWithAi}
                                disabled={!desc.trim() || aiLoading}
                                className="h-auto px-0 py-0 text-[11px] font-semibold text-primary hover:text-primary/80 hover:bg-surface-low"
                            >
                                {aiLoading ? <Loader2 size={12} className="spin" /> : <Sparkles size={12} />}
                                {aiLoading ? t('findings.aiFilling') : t('findings.aiFillBtn')}
                            </Button>
                        )}
                    </div>

                    {showDetails && (
                        <div className="flex flex-col gap-3 mt-3 pt-3 border-t border-white/[0.13]">
                            <div className="flex flex-col gap-1.5">
                                <Label>{t('bug.fieldTitle')}</Label>
                                <SkeletonField active={aiLoading && !detailTitle.trim()} lines={1}>
                                    <Input value={detailTitle} onChange={e => setDetailTitle(e.target.value)} placeholder={t('bug.titlePh')} readOnly={aiLoading && !detailTitle.trim()} />
                                </SkeletonField>
                                <div className="text-[11px] text-on-s3 font-mono truncate">
                                    {t('bug.titleFormatHint')} <span className="opacity-70">{titleFormatPreview}</span>
                                </div>
                            </div>
                            <div className="grid grid-cols-2 gap-3">
                                <div className="flex flex-col gap-1.5">
                                    <Label>{t('bug.preconditions')}</Label>
                                    <SkeletonField active={aiLoading && !detailPre.trim()}>
                                        <Textarea value={detailPre} onChange={e => setDetailPre(e.target.value)} placeholder={t('bug.preconditionsPh')} rows={2} readOnly={aiLoading && !detailPre.trim()} />
                                    </SkeletonField>
                                </div>
                                <div className="flex flex-col gap-1.5">
                                    <Label>{t('bug.steps')}</Label>
                                    <SkeletonField active={aiLoading && !detailSteps.trim()}>
                                        <Textarea value={detailSteps} onChange={e => setDetailSteps(e.target.value)} placeholder={t('bug.stepsPh')} rows={2} readOnly={aiLoading && !detailSteps.trim()} />
                                    </SkeletonField>
                                </div>
                            </div>
                            <div className="flex flex-col gap-1.5">
                                <Label>{t('bug.expected')}</Label>
                                <SkeletonField active={aiLoading && !detailExpected.trim()}>
                                        <Textarea value={detailExpected} onChange={e => setDetailExpected(e.target.value)} placeholder={t('bug.expectedPh')} rows={2} readOnly={aiLoading && !detailExpected.trim()} />
                                    </SkeletonField>
                            </div>
                            <div className="flex flex-col gap-1.5">
                                <Label>{t('bug.additional')}</Label>
                                <SkeletonField active={aiLoading && !detailAdditional.trim()}>
                                        <Textarea value={detailAdditional} onChange={e => setDetailAdditional(e.target.value)} placeholder={t('bug.additionalPh')} rows={2} readOnly={aiLoading && !detailAdditional.trim()} />
                                    </SkeletonField>
                            </div>

                            <div className="grid grid-cols-3 gap-3">
                                <div className="flex flex-col gap-1.5">
                                    <Label><List size={12} /> {t('platform.issueType')}</Label>
                                    <Select value={detailIssueType} onChange={e => setDetailIssueType(e.target.value)}>
                                        <option value="Bug">{t('platform.defect')}</option>
                                        <option value="Task">{t('platform.task')}</option>
                                        <option value="Improvement">{t('platform.improvement')}</option>
                                    </Select>
                                </div>
                                <div className="flex flex-col gap-1.5">
                                    <Label><Tag size={12} /> {t('bug.tags')}</Label>
                                    <Input
                                        list="tag-suggestions"
                                        value={tagInput}
                                        onChange={e => setTagInput(e.target.value)}
                                        onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); addTag(); } }}
                                        placeholder={t('bug.tagsPh')}
                                    />
                                    <datalist id="tag-suggestions">
                                        {scopeOpts.map(o => <option key={o} value={o} />)}
                                    </datalist>
                                    {detailTags.length > 0 && (
                                        <div className="flex flex-wrap gap-1.5 mt-0.5">
                                            {detailTags.map(tagVal => (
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
                                    <Select value={detailDuplicateOf} onChange={e => setDetailDuplicateOf(e.target.value)}>
                                        <option value="">{t('bug.duplicateOfNone')}</option>
                                        {findings.filter(f => f.id).map((f, i) => (
                                            <option key={f.id} value={f.id}>#{i + 1} — {(f.title || f.text).split('\n')[0].slice(0, 40)}</option>
                                        ))}
                                    </Select>
                                    <div className="text-[11px] text-on-s3">{t('bug.duplicateOfHint')}</div>
                                </div>
                            </div>

                            <div className="flex flex-col gap-1.5">
                                <Label>{t('bug.evidence')} {detailEvidence.length > 0 && <span className="opacity-45 font-normal">({detailEvidence.length})</span>}</Label>
                                <EvidenceDropzone editor={evidenceEditor} t={t} />
                                <EvidenceGrid editor={evidenceEditor} evidence={detailEvidence} t={t} />
                            </div>
                        </div>
                    )}

                    <div className="flex gap-2 mt-3 max-md:flex-col">
                        <Button variant="action" className="flex-1" onClick={addFinding}>
                            <Plus size={16} /> {t('findings.registerBtn')}
                        </Button>
                        {!isOffline && (
                            <Button variant="outline" className="flex-1" onClick={registerAndReport} title={t('findings.registerAndReportHint')}>
                                <Share2 size={16} /> {t('findings.registerAndReportBtn')}
                            </Button>
                        )}
                    </div>
                </CardContent>
            </Card>

            <div>
                <div className="flex items-center gap-2 mb-3">
                    <History size={14} className="text-on-s3" />
                    <span className={`font-semibold text-on-s2 ${isCompact ? 'text-xs' : 'text-sm'}`}>
                        {t('findings.logTitle')} ({findings.length})
                    </span>
                </div>

                {findings.length > 1 && (
                    <div className="flex flex-wrap gap-1.5 mb-2" role="group" aria-label={t('findings.logTitle')}>
                        <button
                            type="button"
                            onClick={() => setSevFilter(null)}
                            aria-pressed={sevFilter === null}
                            className={`chip${sevFilter === null ? ' active' : ''}`}
                        >
                            {t('findings.filterAll')} <span className="font-mono">{findings.length}</span>
                        </button>
                        {SEV_KEYS.filter(k => sevCounts[k]).map(k => (
                            <button
                                key={k}
                                type="button"
                                onClick={() => setSevFilter(sevFilter === k ? null : k)}
                                aria-pressed={sevFilter === k}
                                className={`chip${sevFilter === k ? ' active' : ''}`}
                            >
                                <span className={`sev-dot ${SEV_CSS[k]}`} style={{ width: 6, height: 6 }} />
                                {t(`sev.${k}`)} <span className="font-mono">{sevCounts[k]}</span>
                            </button>
                        ))}
                    </div>
                )}

                {findings.length > 5 && (
                    <div className="relative mb-2">
                        <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-on-s3" />
                        <Input
                            value={search}
                            onChange={e => setSearch(e.target.value)}
                            placeholder={t('common.search')}
                            className="bg-black/20 text-xs pl-8 pr-2.5 py-1.5"
                        />
                    </div>
                )}

                <div
                    className="flex flex-col gap-2"
                    style={{ maxHeight: isCompact ? '300px' : 'auto', overflowY: isCompact ? 'auto' : 'visible' }}
                >
                    {findings.length === 0 ? (
                        <div className="flex flex-col items-center text-center gap-2 py-8 px-4 rounded-lg border border-dashed border-white/[0.15]">
                            <PenTool size={18} className="text-on-s3" aria-hidden="true" />
                            <div className="text-[13px] font-semibold text-on-s2">{t('findings.emptyTitle')}</div>
                            <p className="text-xs text-on-s3 max-w-[340px] leading-relaxed">{t('findings.emptyHint')}</p>
                        </div>
                    ) : filteredFindings.length === 0 ? (
                        <div className="text-center text-on-s3 text-xs py-5">{t('findings.noMatch')}</div>
                    ) : (
                        [...filteredFindings].reverse().map(({ f, idx: realIdx }) => {
                            const css = SEV_CSS[f.sev];
                            const cssKey = SEV_CSS_KEY[f.sev];
                            const duplicateOfIdx = f.duplicateOfId ? findings.findIndex(o => o.id === f.duplicateOfId) : -1;
                            return (
                                <div
                                    key={realIdx}
                                    className="flex w-full rounded-[10px] border border-white/[0.13] overflow-hidden bg-surface transition-colors"
                                >
                                    <div className="w-1 flex-shrink-0 rounded-l-[10px]" style={{
                                        background: `var(--sev-${cssKey})`
                                    }} />
                                    <div className="flex-1 p-3 min-w-0 overflow-hidden">
                                        <div className="flex items-center justify-between mb-1.5 max-md:flex-wrap max-md:gap-y-2">
                                            <div className="flex items-center gap-1.5 min-w-0 overflow-hidden">
                                                <span className={`finding-sev-icon ${css}`} style={{ width: 20, height: 20, borderRadius: 4, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 10, flexShrink: 0 }}>
                                                    {SEV_ICON[f.sev]}
                                                </span>
                                                <span className="text-[11px] font-bold tracking-[0.04em] flex-shrink-0" style={{ color: `var(--sev-${cssKey})` }}>
                                                    {t(`sev.${f.sev}`).toUpperCase()}
                                                </span>
                                                <span className="text-[11px] text-on-s3 flex-shrink-0" aria-hidden="true">·</span>
                                                <span className="text-[11px] text-on-s3 font-mono flex-shrink-0">{f.time}</span>
                                            </div>
                                            <div className="flex items-center gap-0.5 flex-shrink-0 bg-white/[0.04] border border-white/[0.13] rounded-md p-0.5">
                                                {onEditFinding && (
                                                    <Button
                                                        type="button"
                                                        variant="ghost"
                                                        size="xs"
                                                        className="h-auto gap-1 px-1.5 py-0.5 text-[11px] text-on-s2 hover:bg-white/[0.08] hover:text-on-surface"
                                                        title={t('findings.detail')}
                                                        onClick={() => onEditFinding(realIdx)}
                                                    >
                                                        <FileSearch size={12} />
                                                        {!isCompact && <span className="max-md:hidden">{t('findings.detail')}</span>}
                                                    </Button>
                                                )}
                                                <Button
                                                    type="button"
                                                    variant="ghost"
                                                    size="icon"
                                                    className="h-auto w-auto px-1.5 py-0.5 text-on-s2 opacity-80 hover:opacity-100 hover:bg-white/[0.08]"
                                                    title={t('findings.duplicate')}
                                                    onClick={() => duplicateFinding(realIdx)}
                                                >
                                                    <Copy size={12} />
                                                </Button>
                                                <Button
                                                    type="button"
                                                    variant="ghost"
                                                    size="icon"
                                                    className="h-auto w-auto px-1.5 py-0.5 text-on-s2 opacity-80 hover:opacity-100 hover:bg-white/[0.08]"
                                                    title={t('platform.downloadBug') + ' (HTML)'}
                                                    onClick={() => downloadFindingReport(realIdx, 'html')}
                                                >
                                                    <Globe size={12} />
                                                </Button>
                                                <Button
                                                    type="button"
                                                    variant="ghost"
                                                    size="icon"
                                                    className="h-auto w-auto px-1.5 py-0.5 text-on-s2 opacity-80 hover:opacity-100 hover:bg-white/[0.08]"
                                                    title={t('platform.downloadBug') + ' (TXT)'}
                                                    onClick={() => downloadFindingReport(realIdx, 'txt')}
                                                >
                                                    <FileText size={12} />
                                                </Button>
                                                <Separator orientation="vertical" className="h-3.5 flex-shrink-0" />
                                                <Button
                                                    type="button"
                                                    variant="ghost"
                                                    size="icon"
                                                    className="h-auto w-auto px-1.5 py-0.5 text-sev-high opacity-80 hover:opacity-100 hover:bg-sev-high/10"
                                                    title={t('common.remove')}
                                                    onClick={() => removeFinding(realIdx)}
                                                >
                                                    <Trash2 size={12} />
                                                </Button>
                                            </div>
                                        </div>

                                        <div className="text-[13px] font-semibold text-on-surface truncate leading-snug">
                                            {(f.title || f.text).split('\n')[0]}
                                        </div>

                                        {(f.evidence?.length > 0 || f.synced || f.tags?.length > 0 || duplicateOfIdx !== -1) && (
                                            <div className="flex items-center gap-1.5 mt-1.5 flex-wrap">
                                                {f.evidence?.length > 0 && (
                                                    <div className="inline-flex items-center gap-1 text-[11px] font-semibold text-primary bg-primary-action/8 border border-primary-action/20 rounded px-1.5 py-0.5">
                                                        <Camera size={9} />
                                                        {f.evidence.length} evidência{f.evidence.length !== 1 ? 's' : ''}
                                                    </div>
                                                )}
                                                {f.synced && (() => {
                                                    const refLabel = f.syncedRef == null ? '' : /^\d+$/.test(String(f.syncedRef)) ? `#${f.syncedRef}` : String(f.syncedRef);
                                                    const content = (
                                                        <>
                                                            <CheckCircle2 size={9} aria-hidden="true" />
                                                            {t('platform.synced')}{refLabel ? ` · ${refLabel}` : ''}{f.syncedStatus ? ` · ${f.syncedStatus}` : ''}
                                                            {f.syncedUrl && <ExternalLink size={9} aria-hidden="true" />}
                                                        </>
                                                    );
                                                    const badgeClass = 'inline-flex items-center gap-1 text-[11px] font-semibold text-sev-low bg-sev-low/8 border border-sev-low/20 rounded px-1.5 py-0.5';
                                                    return f.syncedUrl ? (
                                                        <a
                                                            href={f.syncedUrl}
                                                            target="_blank"
                                                            rel="noopener noreferrer"
                                                            onClick={e => e.stopPropagation()}
                                                            title={`${t('platform.openLink')} ${refLabel}`.trim()}
                                                            className={`${badgeClass} hover:bg-sev-low/20 hover:border-sev-low/40 transition-colors`}
                                                        >
                                                            {content}
                                                        </a>
                                                    ) : (
                                                        <div className={badgeClass}>{content}</div>
                                                    );
                                                })()}
                                                {duplicateOfIdx !== -1 && (
                                                    <div className="inline-flex items-center gap-1 text-[11px] font-semibold text-on-s3 bg-white/[0.04] border border-white/[0.13] rounded px-1.5 py-0.5">
                                                        <CopyCheck size={9} />
                                                        {t('bug.duplicateOf')} #{duplicateOfIdx + 1}
                                                    </div>
                                                )}
                                                {f.tags?.map(tagVal => (
                                                    <div key={tagVal} className="inline-flex items-center gap-1 text-[11px] font-medium text-on-s2 bg-white/[0.04] border border-white/[0.13] rounded-full px-1.5 py-0.5">
                                                        <Tag size={9} />
                                                        {tagVal}
                                                    </div>
                                                ))}
                                            </div>
                                        )}
                                    </div>
                                </div>
                            );
                        })
                    )}
                </div>
            </div>

            <EvidenceLightbox editor={evidenceEditor} evidence={detailEvidence} t={t} />
        </div>
    );
}
