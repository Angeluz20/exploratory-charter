import { useState, useEffect } from 'react';
import { useT } from '../i18n/index.jsx';
import { azListProjects, jiraListProjects } from '../hooks/usePlatformApi';
import { encryptAndSave, isPersistentSession } from '../utils/crypto';
import { AI_PRESETS } from './SetupScreen';
import {
    FolderGit2, Sparkles, ShieldCheck, KeyRound, Loader2, Eye, EyeOff,
    PencilLine, AlertTriangle, CheckCircle2, Cloud, Globe,
} from 'lucide-react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogBody, DialogFooter, DialogCloseButton } from './ui/dialog';
import { Input } from './ui/input';
import { Label } from './ui/label';
import { Select } from './ui/select';
import { Button } from './ui/button';
import { AiModelField } from './AiModelField';

const TABS = [
    { id: 'project', icon: FolderGit2, labelKey: 'setup.tabProject' },
    { id: 'ai', icon: Sparkles, labelKey: 'setup.tabAi' },
    { id: 'session', icon: ShieldCheck, labelKey: 'setup.tabSession' },
];

export function SettingsModal({ initialConfig, onClose, onChangeCredentials, onSaved }) {
    const { t } = useT();
    const isAzure = initialConfig.platform === 'azure';

    const [tab, setTab] = useState('project');
    const [form, setForm] = useState({
        project: initialConfig.project || '',
        azureAreaPath: initialConfig.azureAreaPath || '',
        aiProvider: initialConfig.aiProvider || 'openai',
        aiBaseUrl: initialConfig.aiBaseUrl || AI_PRESETS[initialConfig.aiProvider || 'openai'].baseUrl,
        aiModel: initialConfig.aiModel || '',
        aiKey: initialConfig.aiKey || '',
        aiDirectCors: initialConfig.aiDirectCors || false,
    });
    const [persist, setPersist] = useState(() => isPersistentSession());
    const [showAiKey, setShowAiKey] = useState(false);

    const [projects, setProjects] = useState([]);
    const [manualProject, setManualProject] = useState(false);
    const [loadingProjects, setLoadingProjects] = useState(true);
    const [projectsError, setProjectsError] = useState('');

    const [saving, setSaving] = useState(false);
    const [errors, setErrors] = useState({});

    useEffect(() => {
        let cancelled = false;
        (async () => {
            try {
                const list = isAzure
                    ? await azListProjects(initialConfig.pat, initialConfig.org)
                    : await jiraListProjects(initialConfig.jiraUrl, initialConfig.jiraUser, initialConfig.jiraToken);
                if (cancelled) return;
                setProjects(list);
                setManualProject(list.length === 0);
            } catch (err) {
                if (!cancelled) setProjectsError(err.message);
            } finally {
                if (!cancelled) setLoadingProjects(false);
            }
        })();
        return () => { cancelled = true; };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    const set = (field, value) => {
        setForm(p => ({ ...p, [field]: value }));
        if (errors[field]) setErrors(p => ({ ...p, [field]: '' }));
    };

    const setAiProvider = (id) => {
        setForm(p => ({ ...p, aiProvider: id, aiBaseUrl: AI_PRESETS[id].baseUrl }));
    };

    const handleSave = async () => {
        if (!form.project.trim()) {
            setErrors({ project: t('setup.err.projectRequired') });
            setTab('project');
            return;
        }
        setSaving(true);
        try {
            const data = {
                ...initialConfig,
                project: form.project.trim(),
                azureAreaPath: form.azureAreaPath.trim(),
                aiProvider: form.aiProvider,
                aiBaseUrl: form.aiBaseUrl.trim(),
                aiModel: form.aiModel.trim(),
                aiKey: form.aiKey.trim(),
                aiDirectCors: form.aiDirectCors,
            };
            await encryptAndSave(data, persist);
            onSaved();
        } catch (err) {
            setErrors({ global: err.message });
        } finally {
            setSaving(false);
        }
    };

    return (
        <Dialog open modal={false} onOpenChange={open => !open && onClose()}>
            <DialogContent className="max-w-[680px]">
                <DialogHeader>
                    <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded-lg bg-primary-action/12 border border-primary-action/25 flex items-center justify-center text-primary">
                            <ShieldCheck size={15} />
                        </div>
                        <DialogTitle>{t('topbar.settings')}</DialogTitle>
                    </div>
                    <DialogCloseButton />
                </DialogHeader>

                <div className="flex items-center justify-between gap-3 px-6 py-3 border-b border-white/[0.13] bg-white/[0.02]">
                    <div className="flex items-center gap-2 text-[12px] text-on-s2 min-w-0">
                        {isAzure ? <Cloud size={13} className="text-primary flex-shrink-0" /> : <Globe size={13} className="text-primary flex-shrink-0" />}
                        <span className="font-semibold flex-shrink-0">{isAzure ? t('setup.azure') : t('setup.jira')}</span>
                        <span className="opacity-40 flex-shrink-0">·</span>
                        <span className="truncate">{initialConfig.project || '—'}</span>
                    </div>
                    <button
                        onClick={onChangeCredentials}
                        className="flex items-center gap-1 text-[11px] text-primary hover:underline flex-shrink-0"
                    >
                        <KeyRound size={11} /> {t('setup.changeCredentials')}
                    </button>
                </div>

                <DialogBody className="p-0 flex-row gap-0 overflow-hidden">
                    <nav className="w-[170px] flex-shrink-0 border-r border-white/[0.13] p-2 flex flex-col gap-1">
                        {TABS.map(({ id, icon: Icon, labelKey }) => (
                            <Button
                                key={id}
                                variant="ghost"
                                onClick={() => setTab(id)}
                                className={`w-full justify-start h-auto gap-2.5 px-3 py-2 rounded-lg text-[13px] font-medium text-left ${
                                    tab === id ? 'bg-primary-action/12 text-primary hover:bg-primary-action/12 hover:text-primary' : 'text-on-s2 hover:bg-white/[0.05]'
                                }`}
                            >
                                <Icon size={14} className="flex-shrink-0" />
                                {t(labelKey)}
                            </Button>
                        ))}
                    </nav>

                    <div className="flex-1 min-w-0 p-5 flex flex-col gap-3.5 overflow-y-auto max-h-[420px]">
                        {tab === 'project' && (
                            <>
                                {loadingProjects ? (
                                    <div className="flex items-center gap-2 text-[13px] text-on-s3 py-4">
                                        <Loader2 size={14} className="spin" /> {t('setup.refreshingProjects')}
                                    </div>
                                ) : projectsError ? (
                                    <div className="rounded-lg border border-sev-med/30 bg-sev-med/8 p-3 flex items-start gap-2.5 text-[12px] text-on-s2">
                                        <AlertTriangle size={14} className="text-sev-med flex-shrink-0 mt-0.5" />
                                        <div>{t('setup.projectsLoadError')}</div>
                                    </div>
                                ) : null}

                                {!loadingProjects && !manualProject && projects.length > 0 && (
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
                                                <option key={p.id} value={isAzure ? p.name : p.key}>
                                                    {isAzure ? p.name : `${p.name} (${p.key})`}
                                                </option>
                                            ))}
                                        </Select>
                                        {errors.project && <div className="text-sev-high text-[11px]">{errors.project}</div>}
                                    </div>
                                )}

                                {(manualProject || (!loadingProjects && projects.length === 0)) && (
                                    <div className="flex flex-col gap-1.5">
                                        <div className="flex items-center justify-between">
                                            <Label className="mb-0"><CheckCircle2 size={12} /> {t('setup.project')}</Label>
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
                                            placeholder={isAzure ? t('setup.azureProjPh') : t('setup.jiraProjPh')}
                                            className={errors.project ? 'border-sev-high/60' : ''}
                                        />
                                        {errors.project && <div className="text-sev-high text-[11px]">{errors.project}</div>}
                                    </div>
                                )}

                                {isAzure && (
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
                            </>
                        )}

                        {tab === 'ai' && (
                            <>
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
                            </>
                        )}

                        {tab === 'session' && (
                            <label className="flex items-center gap-2.5 cursor-pointer">
                                <input
                                    type="checkbox"
                                    checked={persist}
                                    onChange={e => setPersist(e.target.checked)}
                                    className="w-4 h-4 cursor-pointer accent-primary"
                                />
                                <span className="text-[13px] text-on-s2">{t('setup.remember')}</span>
                                <span className="text-[11px] text-on-s3">— {t('setup.rememberTtl')}</span>
                            </label>
                        )}
                    </div>
                </DialogBody>

                <DialogFooter>
                    {errors.global && <div className="text-sev-high text-[12px] mr-auto self-center">{errors.global}</div>}
                    <Button variant="outline" onClick={onClose} disabled={saving}>{t('common.cancel')}</Button>
                    <Button variant="action" onClick={handleSave} disabled={saving}>
                        {saving ? <><Loader2 size={16} className="spin" /> {t('setup.saving')}</> : t('setup.saveBtn')}
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
