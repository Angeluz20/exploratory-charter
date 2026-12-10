import { useState } from 'react';
import { Search, Zap, Loader2, CheckCircle2, AlertTriangle } from 'lucide-react';
import { useT } from '../i18n/index.jsx';
import { Label } from './ui/label';
import { Input } from './ui/input';
import { Button } from './ui/button';
import { fetchAiModels, testAiModel, friendlyAiError } from '../utils/aiExtract';

export function AiModelField({ provider, baseUrl, apiKey, directCors, value, onChange, placeholder }) {
    const { t } = useT();
    const [models, setModels] = useState(null);
    const [modelsLoading, setModelsLoading] = useState(false);
    const [modelsError, setModelsError] = useState('');
    const [testState, setTestState] = useState('idle');
    const [testError, setTestError] = useState('');

    const config = { aiProvider: provider, aiBaseUrl: baseUrl, aiKey: apiKey, aiModel: value, aiDirectCors: directCors };
    const canCall = !!(apiKey?.trim() && baseUrl?.trim());

    const handleFetchModels = async () => {
        setModelsLoading(true);
        setModelsError('');
        setModels(null);
        try {
            const list = await fetchAiModels({ config });
            setModels(list);
            if (!list.length) setModelsError(t('setup.aiModelsEmpty'));
        } catch (err) {
            setModelsError(friendlyAiError(err, t));
        } finally {
            setModelsLoading(false);
        }
    };

    const handleTest = async () => {
        setTestState('loading');
        setTestError('');
        try {
            await testAiModel({ config });
            setTestState('ok');
        } catch (err) {
            setTestState('error');
            setTestError(friendlyAiError(err, t));
        }
    };

    return (
        <div className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between gap-2">
                <Label className="mb-0">{t('setup.aiModel')}</Label>
                <div className="flex items-center gap-1 flex-shrink-0">
                    <Button
                        type="button" variant="ghost" size="xs"
                        onClick={handleFetchModels} disabled={!canCall || modelsLoading}
                        className="h-auto px-1.5 py-0.5 text-[11px] text-on-s3 hover:text-on-surface"
                    >
                        {modelsLoading ? <Loader2 size={11} className="spin" /> : <Search size={11} />}
                        {t('setup.aiFetchModels')}
                    </Button>
                    <Button
                        type="button" variant="ghost" size="xs"
                        onClick={handleTest} disabled={!canCall || !value?.trim() || testState === 'loading'}
                        className="h-auto px-1.5 py-0.5 text-[11px] text-on-s3 hover:text-on-surface"
                    >
                        {testState === 'loading' ? <Loader2 size={11} className="spin" /> : <Zap size={11} />}
                        {t('setup.aiTestModel')}
                    </Button>
                </div>
            </div>

            <Input
                value={value}
                onChange={e => { onChange(e.target.value); setTestState('idle'); }}
                placeholder={placeholder}
            />

            {testState === 'ok' && (
                <div className="flex items-center gap-1.5 text-[11px] text-sev-low">
                    <CheckCircle2 size={12} className="flex-shrink-0" /> {t('setup.aiTestOk')}
                </div>
            )}
            {testState === 'error' && (
                <div className="flex items-center gap-1.5 text-[11px] text-sev-high">
                    <AlertTriangle size={12} className="flex-shrink-0" /> {testError}
                </div>
            )}
            {modelsError && (
                <div className="flex items-center gap-1.5 text-[11px] text-sev-high">
                    <AlertTriangle size={12} className="flex-shrink-0" /> {modelsError}
                </div>
            )}
            {models?.length > 0 && (
                <div className="flex flex-wrap gap-1.5 mt-0.5 max-h-32 overflow-y-auto p-1.5 rounded-lg border border-white/[0.13] bg-surface-low">
                    {models.map(m => (
                        <button
                            key={m}
                            type="button"
                            onClick={() => { onChange(m); setTestState('idle'); setModels(null); }}
                            className={`text-[11px] font-mono px-2 py-1 rounded-md border transition-colors ${
                                m === value
                                    ? 'border-primary text-primary bg-primary-action/10'
                                    : 'border-white/[0.13] text-on-s2 hover:border-white/25 hover:text-on-surface'
                            }`}
                        >
                            {m}
                        </button>
                    ))}
                </div>
            )}
        </div>
    );
}
