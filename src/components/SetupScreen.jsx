import { useState, useEffect, useRef } from 'react';
import { encryptAndSave, isPersistentSession } from '../utils/crypto';
import { azListProjects, jiraListProjects } from '../hooks/usePlatformApi';
import { useT } from '../i18n/index.jsx';
import {
    Cloud, Eye, EyeOff, Loader2, ShieldCheck, Lock, Server, Globe, Key, Mail, SearchCheck, Languages,
    ArrowLeft, HelpCircle, CheckCircle2, FolderGit2, PencilLine, KeyRound, Sparkles, ChevronDown, AlertCircle, Check,
} from 'lucide-react';
import { Input } from './ui/input';
import { Label } from './ui/label';
import { Select } from './ui/select';
import { Button } from './ui/button';
import { AiModelField } from './AiModelField';

const PAT_DOCS_URL = 'https://learn.microsoft.com/en-us/azure/devops/organizations/accounts/use-personal-access-tokens-to-authenticate';
const JIRA_TOKEN_DOCS_URL = 'https://support.atlassian.com/atlassian-account/docs/manage-api-tokens-for-your-atlassian-account/';

export const AI_PRESETS = {
    openai:     { baseUrl: 'https://api.openai.com/v1/chat/completions', modelPh: 'gpt-4o-mini' },
    anthropic:  { baseUrl: 'https://api.anthropic.com/v1/chat/completions', modelPh: 'claude-3-5-haiku-20241022' },
    gemini:     { baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions', modelPh: 'gemini-1.5-flash' },
    groq:       { baseUrl: 'https://api.groq.com/openai/v1/chat/completions', modelPh: 'llama-3.1-8b-instant' },
    openrouter: { baseUrl: 'https://openrouter.ai/api/v1/chat/completions', modelPh: 'openai/gpt-4o-mini' },
    custom:     { baseUrl: '', modelPh: 'nome-do-modelo' },
};

export function SetupScreen({ onDone, onCancel, onSkip, onDemo, initialConfig, forceCredentialsStep = false }) {
    const { t, lang, toggle: toggleLang } = useT();
    const isEditingExisting = !!initialConfig;
    const startAtCredentials = !isEditingExisting || forceCredentialsStep;

    const [platform, setPlatform] = useState(initialConfig?.platform || 'azure');
    const [form, setForm] = useState({
        pat: initialConfig?.pat || '',
        org: initialConfig?.org || 'https://dev.azure.com/',
        jiraUrl: initialConfig?.jiraUrl || 'https://',
        jiraToken: initialConfig?.jiraToken || '',
        jiraUser: initialConfig?.jiraUser || '',
        project: initialConfig?.project || '',
        azureAreaPath: initialConfig?.azureAreaPath || '',
        aiProvider: initialConfig?.aiProvider || 'openai',
        aiBaseUrl: initialConfig?.aiBaseUrl || AI_PRESETS[initialConfig?.aiProvider || 'openai'].baseUrl,
        aiModel: initialConfig?.aiModel || '',
        aiKey: initialConfig?.aiKey || '',
        aiDirectCors: initialConfig?.aiDirectCors || false,
    });
    const [showAiSection, setShowAiSection] = useState(() => !!initialConfig?.aiKey);
    const [showAiKey, setShowAiKey] = useState(false);

    const [step, setStep] = useState(startAtCredentials ? 'credentials' : 'reauth');
    const [persist, setPersist] = useState(() => isEditingExisting && isPersistentSession());
    const [errors, setErrors] = useState({});
    const [testing, setTesting] = useState(!startAtCredentials);
    const [saving, setSaving] = useState(false);
    const [showPat, setShowPat] = useState(false);
    const [showJiraToken, setShowJiraToken] = useState(false);
    const [projects, setProjects] = useState([]);
    const [manualProject, setManualProject] = useState(false);
    const ranInitialCheck = useRef(false);

    const set = (field, value) => {
        setForm(p => ({ ...p, [field]: value }));
        if (errors[field]) setErrors(p => ({ ...p, [field]: '' }));
    };

    const setAiProvider = (id) => {
        setForm(p => ({ ...p, aiProvider: id, aiBaseUrl: AI_PRESETS[id].baseUrl }));
    };

    const validateCredentials = () => {
        const e = {};
        if (platform === 'azure') {
            if (!form.pat) e.pat = t('setup.err.patRequired');
            if (!form.org.startsWith('https://')) e.org = t('setup.err.orgInvalid');
        } else {
            if (!form.jiraToken) e.jiraToken = t('setup.err.jiraTokenRequired');
            if (!form.jiraUser) e.jiraUser = t('setup.err.jiraUserRequired');
            if (!form.jiraUrl.startsWith('https://')) e.jiraUrl = t('setup.err.orgInvalid');
        }
        setErrors(e);
        return Object.keys(e).length === 0;
    };

    const runConnectionTest = async (creds, plat) => {
        setTesting(true);
        setErrors({});
        try {
            const list = plat === 'azure'
                ? await azListProjects(creds.pat.trim(), creds.org)
                : await jiraListProjects(creds.jiraUrl, creds.jiraUser, creds.jiraToken.trim());
            setProjects(list);
            setManualProject(list.length === 0);
            const stillValid = list.some(p => (plat === 'azure' ? p.name : p.key) === creds.project);
            if (stillValid) {
                set('project', creds.project);
            } else if (list.length === 1) {
                set('project', plat === 'azure' ? list[0].name : list[0].key);
            } else {
                set('project', '');
            }
            setStep('project');
            return true;
        } catch (err) {
            setErrors({
                global: isEditingExisting
                    ? `${t('setup.err.sessionExpired')} ${err.message}`
                    : `${t('setup.err.connectionFailed')} ${err.message}`,
            });
            setStep('credentials');
            return false;
        } finally {
            setTesting(false);
        }
    };

    useEffect(() => {
        if (!onCancel) return undefined;
        const onKey = (e) => { if (e.key === 'Escape') onCancel(); };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [onCancel]);

    useEffect(() => {
        if (!onCancel) return undefined;
        const onKey = (e) => { if (e.key === 'Escape') onCancel(); };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [onCancel]);

    useEffect(() => {
        if (isEditingExisting && !startAtCredentials && !ranInitialCheck.current) {
            ranInitialCheck.current = true;
            runConnectionTest(initialConfig, initialConfig.platform);
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    const testConnection = () => {
        if (!validateCredentials()) return;
        runConnectionTest(form, platform);
    };

    const handleSave = async () => {
        if (!form.project.trim()) {
            setErrors({ project: t('setup.err.projectRequired') });
            return;
        }
        setSaving(true);
        try {
            const data = {
                ...form, platform,
                pat: form.pat.trim(), jiraToken: form.jiraToken.trim(),
                aiBaseUrl: form.aiBaseUrl.trim(), aiKey: form.aiKey.trim(), aiModel: form.aiModel.trim(),
                azureAreaPath: form.azureAreaPath.trim(),
            };
            await encryptAndSave(data, persist);
            onDone();
        } catch (err) {
            setErrors({ global: err.message });
        } finally {
            setSaving(false);
        }
    };

    const changeCredentials = () => {
        setStep('credentials');
        setErrors({});
    };

    const tokenDocsUrl = platform === 'azure' ? PAT_DOCS_URL : JIRA_TOKEN_DOCS_URL;

    const stepNum = step === 'credentials' ? 1 : 2;
    const STEP_LIST = [
        { n: 1, label: t('setup.stepCredentials') },
        { n: 2, label: t('setup.stepProject') },
    ];
    const ASIDE_STEPS = [
        { title: t('setup.aside.s1'), desc: t('setup.aside.s1d') },
        { title: t('setup.aside.s2'), desc: t('setup.aside.s2d') },
        { title: t('setup.aside.s3'), desc: t('setup.aside.s3d') },
    ];

    return (
        <div className="min-h-screen bg-bg flex flex-col">
            <header className="flex items-center justify-between px-6 sm:px-10 h-16 flex-shrink-0">
                <div className="flex items-center gap-4">
                    <div className="flex items-center gap-2.5">
                        <div className="w-8 h-8 rounded-lg flex items-center justify-center bg-primary-action/12 border border-primary-action/25">
                            <SearchCheck size={17} strokeWidth={2.2} className="text-primary" />
                        </div>
                        <span className="font-display font-bold text-on-surface tracking-tight">{t('app.name')}</span>
                    </div>
                    {onCancel && (
                        <Button variant="outline" size="sm" onClick={onCancel}>
                            <ArrowLeft size={14} /> {t('setup.backToApp')}
                        </Button>
                    )}
                </div>
                <button
                    type="button"
                    onClick={toggleLang}
                    title={lang === 'pt-BR' ? 'Switch to English' : 'Mudar para Português'}
                    className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-white/[0.13] text-[11px] font-bold text-on-s3 hover:text-on-surface hover:border-white/25 transition-colors tracking-wider"
                >
                    <Languages size={13} /> {lang === 'pt-BR' ? 'PT' : 'EN'}
                </button>
            </header>

            <main className="flex-1 flex items-center justify-center px-6 sm:px-10 pb-12">
                <div className="w-full max-w-[980px] grid lg:grid-cols-[1fr_440px] gap-12 lg:gap-16 items-center">

                    <section className="hidden lg:block" aria-label={t('setup.aside.title')}>
                        <h1 className="font-display font-bold text-on-surface tracking-tight leading-[1.1] text-[38px]">
                            {t('setup.aside.title')}
                        </h1>
                        <p className="text-[15px] text-on-s2 mt-4 max-w-[400px] leading-relaxed">{t('setup.aside.lead')}</p>

                        <ol className="mt-9 flex flex-col gap-5">
                            {ASIDE_STEPS.map((st, i) => (
                                <li key={st.title} className="flex gap-3.5">
                                    <span className="w-7 h-7 rounded-full border border-white/15 flex items-center justify-center text-xs font-semibold text-on-s2 flex-shrink-0 font-mono">
                                        {i + 1}
                                    </span>
                                    <div>
                                        <div className="text-sm font-semibold text-on-surface">{st.title}</div>
                                        <div className="text-[13px] text-on-s3 mt-0.5 leading-relaxed">{st.desc}</div>
                                    </div>
                                </li>
                            ))}
                        </ol>

                        <div className="mt-10 flex items-start gap-2.5 max-w-[400px] text-xs text-on-s3 leading-relaxed">
                            <Lock size={14} className="flex-shrink-0 mt-0.5 text-on-s2" aria-hidden="true" />
                            <span><strong className="text-on-s2 font-semibold">{t('setup.secureTitle')}.</strong> {t('setup.secureDesc')}</span>
                        </div>
                    </section>

                    <div className="relative w-full rounded-lg border border-white/[0.15] bg-surface p-7 sm:p-8">
                        {(onCancel || (step === 'project' && !isEditingExisting)) && (
                            <Button
                                variant="ghost" size="sm"
                                onClick={(step === 'project' && !isEditingExisting) ? changeCredentials : onCancel}
                                className="-ml-2 mb-4"
                            >
                                <ArrowLeft size={14} /> {(step === 'project' || !isEditingExisting) ? t('common.back') : t('common.cancel')}
                            </Button>
                        )}

                        <div className="mb-6">
                            <h2 className="text-xl font-display font-bold text-on-surface tracking-tight">{t('setup.title')}</h2>
                            <p className="text-sm text-on-s3 mt-1">
                                {step === 'credentials' ? t('setup.subtitle') : step === 'reauth' ? t('setup.stepReauthSubtitle') : t('setup.stepProjectSubtitle')}
                            </p>

                            <ol className="flex items-center gap-2 mt-4" aria-label={t('setup.aside.progress')}>
                                {STEP_LIST.map(({ n, label }, i) => {
                                    const done = stepNum > n;
                                    const current = stepNum === n;
                                    return (
                                        <li key={n} className="flex items-center gap-2" aria-current={current ? 'step' : undefined}>
                                            <span className={`w-5 h-5 rounded-full flex items-center justify-center text-[11px] font-semibold font-mono border ${
                                                done ? 'bg-primary-action border-primary-action text-white'
                                                    : current ? 'border-primary text-primary'
                                                        : 'border-white/15 text-on-s3'
                                            }`}>
                                                {done ? <Check size={11} strokeWidth={3} /> : n}
                                            </span>
                                            <span className={`text-xs font-medium ${current ? 'text-on-surface' : 'text-on-s3'}`}>{label}</span>
                                            {i < STEP_LIST.length - 1 && <span className="w-6 h-px bg-white/15 mx-1" aria-hidden="true" />}
                                        </li>
                                    );
                                })}
                            </ol>
                        </div>

                {step === 'reauth' && (
                    <div className="flex flex-col items-center justify-center gap-3 py-10">
                        <Loader2 size={28} className="spin text-primary" />
                        <div className="text-sm text-on-s3">{t('setup.verifyingConnection')}</div>
                    </div>
                )}

                {step === 'credentials' && (
                    <div
                        className="flex flex-col gap-4"
                        onKeyDown={e => {
                            if (e.key === 'Enter' && e.target.tagName === 'INPUT' && !testing) { e.preventDefault(); testConnection(); }
                        }}
                    >
                        <div role="radiogroup" aria-label={t('setup.platform')} className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-bg border border-white/[0.13]">
                            {[
                                { id: 'azure', icon: <Cloud size={14} />, label: t('setup.azure') },
                                { id: 'jira',  icon: <Globe size={14} />, label: t('setup.jira')  },
                            ].map(({ id, icon, label }) => (
                                <Button
                                    key={id}
                                    type="button"
                                    role="radio"
                                    aria-checked={platform === id}
                                    variant="ghost"
                                    onClick={() => { setPlatform(id); setErrors({}); }}
                                    className={`h-auto py-2 px-3 rounded-md text-sm font-semibold ${
                                        platform === id
                                            ? 'bg-surface-bright text-on-surface hover:bg-surface-bright hover:text-on-surface'
                                            : 'text-on-s3 hover:text-on-s2'
                                    }`}
                                >
                                    {icon} {label}
                                </Button>
                            ))}
                        </div>

                        {platform === 'azure' ? (
                            <>
                                <div className="flex flex-col gap-1.5">
                                    <Label><Server size={12} /> {t('setup.orgUrl')}</Label>
                                    <Input
                                        autoFocus
                                        value={form.org}
                                        onChange={e => set('org', e.target.value)}
                                        placeholder={t('setup.orgPh')}
                                        className={errors.org ? 'border-sev-high/60' : ''}
                                    />
                                    {errors.org && <div className="text-sev-high text-[11px]">{errors.org}</div>}
                                </div>
                                <div className="flex flex-col gap-1.5">
                                    <div className="flex items-center justify-between">
                                        <Label className="mb-0"><Key size={12} /> {t('setup.pat')}</Label>
                                        <a
                                            href={tokenDocsUrl} target="_blank" rel="noopener noreferrer"
                                            className="flex items-center gap-1 text-[11px] text-primary hover:underline"
                                        >
                                            <HelpCircle size={11} /> {t('setup.howToGenerate')}
                                        </a>
                                    </div>
                                    <div className="relative">
                                        <Input
                                            type={showPat ? 'text' : 'password'}
                                            value={form.pat}
                                            onChange={e => set('pat', e.target.value)}
                                            placeholder={t('setup.patPh')}
                                            className={`pr-10 ${errors.pat ? 'border-sev-high/60' : ''}`}
                                        />
                                        <Button
                                            type="button"
                                            variant="ghost"
                                            size="icon"
                                            title={showPat ? t('common.hide') : t('common.show')}
                                            aria-label={showPat ? t('common.hide') : t('common.show')}
                                            onClick={() => setShowPat(!showPat)}
                                            className="absolute right-2.5 top-1/2 -translate-y-1/2 h-7 w-7 p-1"
                                        >
                                            {showPat ? <EyeOff size={16} /> : <Eye size={16} />}
                                        </Button>
                                    </div>
                                    <div className="text-[11px] text-on-s3">{t('setup.patScopeHint')}</div>
                                    {errors.pat && <div className="text-sev-high text-[11px]">{errors.pat}</div>}
                                </div>
                            </>
                        ) : (
                            <>
                                <div className="flex flex-col gap-1.5">
                                    <Label><Globe size={12} /> {t('setup.jiraUrl')}</Label>
                                    <Input
                                        autoFocus
                                        value={form.jiraUrl}
                                        onChange={e => set('jiraUrl', e.target.value)}
                                        placeholder={t('setup.jiraUrlPh')}
                                        className={errors.jiraUrl ? 'border-sev-high/60' : ''}
                                    />
                                    {errors.jiraUrl && <div className="text-sev-high text-[11px]">{errors.jiraUrl}</div>}
                                </div>
                                <div className="flex flex-col gap-1.5">
                                    <Label><Mail size={12} /> {t('setup.jiraUser')}</Label>
                                    <Input
                                        type="email"
                                        value={form.jiraUser}
                                        onChange={e => set('jiraUser', e.target.value)}
                                        placeholder={t('setup.jiraUserPh')}
                                        className={errors.jiraUser ? 'border-sev-high/60' : ''}
                                    />
                                    {errors.jiraUser && <div className="text-sev-high text-[11px]">{errors.jiraUser}</div>}
                                </div>
                                <div className="flex flex-col gap-1.5">
                                    <div className="flex items-center justify-between">
                                        <Label className="mb-0"><Key size={12} /> {t('setup.jiraToken')}</Label>
                                        <a
                                            href={tokenDocsUrl} target="_blank" rel="noopener noreferrer"
                                            className="flex items-center gap-1 text-[11px] text-primary hover:underline"
                                        >
                                            <HelpCircle size={11} /> {t('setup.howToGenerate')}
                                        </a>
                                    </div>
                                    <div className="relative">
                                        <Input
                                            type={showJiraToken ? 'text' : 'password'}
                                            value={form.jiraToken}
                                            onChange={e => set('jiraToken', e.target.value)}
                                            placeholder={t('setup.jiraTokenPh')}
                                            className={`pr-10 ${errors.jiraToken ? 'border-sev-high/60' : ''}`}
                                        />
                                        <Button
                                            type="button"
                                            variant="ghost"
                                            size="icon"
                                            title={showJiraToken ? t('common.hide') : t('common.show')}
                                            aria-label={showJiraToken ? t('common.hide') : t('common.show')}
                                            onClick={() => setShowJiraToken(!showJiraToken)}
                                            className="absolute right-2.5 top-1/2 -translate-y-1/2 h-7 w-7 p-1"
                                        >
                                            {showJiraToken ? <EyeOff size={16} /> : <Eye size={16} />}
                                        </Button>
                                    </div>
                                    {errors.jiraToken && <div className="text-sev-high text-[11px]">{errors.jiraToken}</div>}
                                </div>
                            </>
                        )}

                        <p className="flex items-start gap-2 text-xs text-on-s3 leading-relaxed lg:hidden">
                            <Lock size={13} className="flex-shrink-0 mt-0.5" aria-hidden="true" />
                            {t('setup.secureDesc')}
                        </p>

                        <Button variant="action" className="w-full h-11 text-base" onClick={testConnection} disabled={testing}>
                            {testing ? <><Loader2 size={18} className="spin" /> {t('setup.testing')}</> : <>{t('setup.testConnectionBtn')}</>}
                        </Button>

                        {errors.global && (
                            <div role="alert" className="flex items-start gap-2 rounded-lg border border-sev-high/35 bg-sev-high/10 p-3 text-[13px] text-sev-high">
                                <AlertCircle size={15} className="flex-shrink-0 mt-0.5" aria-hidden="true" />
                                <span>{errors.global}</span>
                            </div>
                        )}

                        {(onSkip || onDemo) && (
                            <div className="flex flex-col items-center gap-3 pt-2 border-t border-white/[0.13]">
                                {onDemo && (
                                    <div className="flex flex-col items-center gap-1 pt-3">
                                        <Button variant="outline" size="sm" onClick={onDemo}>{t('setup.demoBtn')}</Button>
                                        <span className="text-[11px] text-on-s3">{t('setup.demoHint')}</span>
                                    </div>
                                )}
                                {onSkip && (
                                    <div className="flex flex-col items-center gap-1">
                                        <Button variant="ghost" size="sm" onClick={onSkip}>{t('setup.skipBtn')}</Button>
                                        <span className="text-[11px] text-on-s3">{t('setup.skipHint')}</span>
                                    </div>
                                )}
                            </div>
                        )}
                    </div>
                )}

                {step === 'project' && (
                    <div className="flex flex-col gap-4">
                        <div className="rounded-lg border border-sev-low/30 bg-sev-low/8 p-3 flex items-center justify-between gap-2.5">
                            <div className="flex items-center gap-2.5">
                                <CheckCircle2 size={16} className="text-sev-low flex-shrink-0" />
                                <div className="text-xs text-on-s2">{t('setup.connectionOk')}</div>
                            </div>
                            {isEditingExisting && (
                                <button
                                    onClick={changeCredentials}
                                    className="flex items-center gap-1 text-[11px] text-primary hover:underline flex-shrink-0"
                                >
                                    <KeyRound size={11} /> {t('setup.changeCredentials')}
                                </button>
                            )}
                        </div>

                        {!manualProject ? (
                            <div className="flex flex-col gap-1.5">
                                <div className="flex items-center justify-between">
                                    <Label className="mb-0"><FolderGit2 size={12} /> {t('setup.project')}</Label>
                                    <button
                                        onClick={() => setManualProject(true)}
                                        className="flex items-center gap-1 text-[11px] text-primary hover:underline"
                                    >
                                        <PencilLine size={11} /> {t('setup.enterManually')}
                                    </button>
                                </div>
                                <Select
                                    value={form.project}
                                    onChange={e => set('project', e.target.value)}
                                    className={errors.project ? 'border-sev-high/60' : ''}
                                >
                                    <option value="">{t('setup.selectProjectPh')}</option>
                                    {projects.map(p => (
                                        <option key={p.id} value={platform === 'azure' ? p.name : p.key}>
                                            {platform === 'azure' ? p.name : `${p.name} (${p.key})`}
                                        </option>
                                    ))}
                                </Select>
                                {errors.project && <div className="text-sev-high text-[11px]">{errors.project}</div>}
                            </div>
                        ) : (
                            <div className="flex flex-col gap-1.5">
                                <div className="flex items-center justify-between">
                                    <Label className="mb-0"><ShieldCheck size={12} /> {t('setup.project')}</Label>
                                    {projects.length > 0 && (
                                        <button
                                            onClick={() => setManualProject(false)}
                                            className="flex items-center gap-1 text-[11px] text-primary hover:underline"
                                        >
                                            <FolderGit2 size={11} /> {t('setup.chooseFromList')}
                                        </button>
                                    )}
                                </div>
                                <Input
                                    value={form.project}
                                    onChange={e => set('project', e.target.value)}
                                    placeholder={platform === 'azure' ? t('setup.azureProjPh') : t('setup.jiraProjPh')}
                                    className={errors.project ? 'border-sev-high/60' : ''}
                                />
                                {projects.length === 0 && (
                                    <div className="text-[11px] text-on-s3">{t('setup.noProjectsFound')}</div>
                                )}
                                {errors.project && <div className="text-sev-high text-[11px]">{errors.project}</div>}
                            </div>
                        )}

                        {platform === 'azure' && (
                            <div className="flex flex-col gap-1.5">
                                <Label>{t('setup.azureAreaPath')}</Label>
                                <Input
                                    value={form.azureAreaPath}
                                    onChange={e => set('azureAreaPath', e.target.value)}
                                    placeholder={t('setup.azureAreaPathPh')}
                                />
                                <div className="text-[11px] text-on-s3">{t('setup.azureAreaPathHint')}</div>
                            </div>
                        )}

                        <div className="rounded-lg border border-white/[0.13] overflow-hidden">
                            <Button
                                type="button"
                                variant="ghost"
                                onClick={() => setShowAiSection(o => !o)}
                                className="w-full h-auto justify-start gap-2.5 px-4 py-3 rounded-none text-left"
                            >
                                <div className="w-8 h-8 rounded-lg bg-primary-action/12 border border-primary-action/25 flex items-center justify-center flex-shrink-0">
                                    <Sparkles size={14} className="text-primary" />
                                </div>
                                <div className="flex-1 min-w-0">
                                    <div className="text-[13px] font-semibold text-on-surface">{t('setup.aiTitle')}</div>
                                    <div className="text-[11px] text-on-s3 whitespace-normal leading-snug">{t('setup.aiSubtitle')}</div>
                                </div>
                                <ChevronDown size={14} className={`text-on-s3 flex-shrink-0 transition-transform ${showAiSection ? 'rotate-180' : ''}`} />
                            </Button>

                            {showAiSection && (
                                <div className="px-4 pb-4 flex flex-col gap-3 border-t border-white/[0.13] pt-3">
                                    <div className="flex flex-col gap-1.5">
                                        <Label>{t('setup.aiProvider')}</Label>
                                        <Select value={form.aiProvider} onChange={e => setAiProvider(e.target.value)}>
                                            <option value="openai">{t('setup.aiProviderOpenai')}</option>
                                            <option value="anthropic">{t('setup.aiProviderAnthropic')}</option>
                                            <option value="gemini">{t('setup.aiProviderGemini')}</option>
                                            <option value="groq">{t('setup.aiProviderGroq')}</option>
                                            <option value="openrouter">{t('setup.aiProviderOpenrouter')}</option>
                                            <option value="custom">{t('setup.aiProviderCustom')}</option>
                                        </Select>
                                    </div>

                                    {form.aiProvider === 'custom' && (
                                        <div className="flex flex-col gap-1.5">
                                            <Label>{t('setup.aiBaseUrl')}</Label>
                                            <Input value={form.aiBaseUrl} onChange={e => set('aiBaseUrl', e.target.value)} placeholder="https://..." />
                                        </div>
                                    )}

                                    <AiModelField
                                        provider={form.aiProvider}
                                        baseUrl={form.aiBaseUrl}
                                        apiKey={form.aiKey}
                                        directCors={form.aiDirectCors}
                                        value={form.aiModel}
                                        onChange={v => set('aiModel', v)}
                                        placeholder={AI_PRESETS[form.aiProvider].modelPh}
                                    />

                                    <div className="flex flex-col gap-1.5">
                                        <Label>{t('setup.aiKey')}</Label>
                                        <div className="relative">
                                            <Input
                                                type={showAiKey ? 'text' : 'password'}
                                                value={form.aiKey}
                                                onChange={e => set('aiKey', e.target.value)}
                                                placeholder={t('setup.aiKeyPh')}
                                                className="pr-10"
                                            />
                                            <Button
                                                type="button"
                                                variant="ghost"
                                                size="icon"
                                                title={showAiKey ? t('common.hide') : t('common.show')}
                                                aria-label={showAiKey ? t('common.hide') : t('common.show')}
                                                onClick={() => setShowAiKey(!showAiKey)}
                                                className="absolute right-2.5 top-1/2 -translate-y-1/2 h-7 w-7 p-1"
                                            >
                                                {showAiKey ? <EyeOff size={16} /> : <Eye size={16} />}
                                            </Button>
                                        </div>
                                    </div>

                                    {form.aiProvider === 'custom' && (
                                        <label className="flex items-center gap-2 cursor-pointer">
                                            <input
                                                type="checkbox"
                                                checked={form.aiDirectCors}
                                                onChange={e => set('aiDirectCors', e.target.checked)}
                                                className="w-4 h-4 cursor-pointer accent-primary"
                                            />
                                            <span className="text-[12px] text-on-s2">{t('setup.aiDirectCors')}</span>
                                        </label>
                                    )}
                                </div>
                            )}
                        </div>

                        <label className="flex items-center gap-2.5 cursor-pointer">
                            <input
                                type="checkbox"
                                id="persist"
                                checked={persist}
                                onChange={e => setPersist(e.target.checked)}
                                className="w-4 h-4 cursor-pointer accent-primary"
                            />
                            <span className="text-[13px] text-on-s2">{t('setup.remember')}</span>
                            <span className="text-[11px] text-on-s3">— {t('setup.rememberTtl')}</span>
                        </label>

                        <Button variant="action" className="w-full h-11 text-base" onClick={handleSave} disabled={saving}>
                            {saving ? <><Loader2 size={18} className="spin" /> {t('setup.saving')}</> : t('setup.saveBtn')}
                        </Button>

                        {errors.global && (
                            <div role="alert" className="flex items-start gap-2 rounded-lg border border-sev-high/35 bg-sev-high/10 p-3 text-[13px] text-sev-high">
                                <AlertCircle size={15} className="flex-shrink-0 mt-0.5" aria-hidden="true" />
                                <span>{errors.global}</span>
                            </div>
                        )}
                    </div>
                )}

                    </div>
                </div>
            </main>
        </div>
    );
}
