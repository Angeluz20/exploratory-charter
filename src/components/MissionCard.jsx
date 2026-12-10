import { useCallback, useState } from 'react';
import { useApp } from '../contexts/AppContext';
import { useT } from '../i18n/index.jsx';
import { Compass, Zap, LayoutTemplate, BookmarkPlus, ChevronDown } from 'lucide-react';
import { Card, CardHeader, CardHeaderIcon, CardTitle, CardContent } from './ui/card';
import { Input } from './ui/input';
import { Textarea } from './ui/textarea';
import { Select } from './ui/select';
import { Label } from './ui/label';
import { Button } from './ui/button';
import { CharterTemplates } from './CharterTemplates';
import { safeSetItem } from '../utils/storage';

export function MissionCard() {
    const { mission, setMission, selScope, selHeur, showToast } = useApp();
    const { t } = useT();
    const [showTemplates, setShowTemplates] = useState(false);
    const [moreOpen, setMoreOpen] = useState(() => !!(mission.versao || mission.ambiente));

    const set = useCallback((field, value) => {
        setMission(prev => ({ ...prev, [field]: value }));
    }, [setMission]);

    const saveAsTemplate = () => {
        if (!mission.explorar.trim()) { showToast(t('templates.saveNeedsMission')); return; }
        const name = window.prompt(t('templates.savePrompt'));
        if (!name || !name.trim()) return;
        let custom;
        try { custom = JSON.parse(localStorage.getItem('qa_custom_templates') || '[]'); } catch { custom = []; }
        custom.push({
            id: `custom-${Date.now()}`, custom: true, icon: 'star', name: name.trim(),
            desc: t('templates.customDesc'),
            explorar: mission.explorar, objetivo: mission.objetivo, duracao: mission.duracao,
            scope: [...selScope], heur: [...selHeur],
        });
        safeSetItem('qa_custom_templates', JSON.stringify(custom));
        showToast(t('templates.saved'));
    };

    const handleAutoDetect = () => {
        const ua = navigator.userAgent;
        let browser = 'Unknown';
        if (ua.indexOf('Chrome') > -1) browser = 'Chrome';
        else if (ua.indexOf('Firefox') > -1) browser = 'Firefox';
        else if (ua.indexOf('Safari') > -1) browser = 'Safari';
        else if (ua.indexOf('Edge') > -1) browser = 'Edge';
        set('ambiente', `${browser} (${navigator.platform}) - ${window.screen.width}x${window.screen.height}`);
    };

    const durOptions = ['30', '45', '60', '75', '90', '105', '120'];

    return (
        <>
        <Card>
            <CardHeader>
                <CardHeaderIcon><Compass size={16} /></CardHeaderIcon>
                <CardTitle className="flex-1 max-md:basis-[calc(100%-3rem)]">{t("mission.title")}</CardTitle>
                <Button variant="ghost" size="xs" onClick={saveAsTemplate}>
                    <BookmarkPlus size={12} /> {t('templates.saveBtn')}
                </Button>
                <Button variant="ghost" size="xs" onClick={() => setShowTemplates(true)}>
                    <LayoutTemplate size={12} /> {t('templates.hint')}
                </Button>
            </CardHeader>
            <CardContent className="flex flex-col gap-4">
                <div className="flex flex-col gap-1.5">
                    <Label htmlFor="mission-explorar">{t('mission.explorar')} <span className="text-sev-high" aria-hidden="true">*</span></Label>
                    <Input
                        id="mission-explorar"
                        aria-required="true"
                        value={mission.explorar}
                        onChange={e => set('explorar', e.target.value)}
                        placeholder={t('mission.explorarPh')}
                    />
                </div>

                <div className="flex flex-col gap-1.5">
                    <Label htmlFor="mission-objetivo">{t('mission.objetivo')} <span className="text-sev-high" aria-hidden="true">*</span></Label>
                    <Textarea
                        id="mission-objetivo"
                        aria-required="true"
                        value={mission.objetivo}
                        onChange={e => set('objetivo', e.target.value)}
                        placeholder={t('mission.objetivoPh')}
                        rows={4}
                    />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="flex flex-col gap-1.5">
                        <Label htmlFor="mission-testador">{t('mission.testador')} <span className="text-sev-high" aria-hidden="true">*</span></Label>
                        <Input
                            id="mission-testador"
                            aria-required="true"
                            value={mission.testador}
                            onChange={e => set('testador', e.target.value)}
                            placeholder={t('mission.testadorPh')}
                        />
                    </div>
                    <div className="flex flex-col gap-1.5">
                        <Label htmlFor="mission-duracao">{t('mission.duracao')}</Label>
                        <Select id="mission-duracao" value={mission.duracao} onChange={e => set('duracao', e.target.value)}>
                            {durOptions.map(v => (
                                <option key={v} value={v}>{t(`mission.dur.${v}`)}</option>
                            ))}
                        </Select>
                    </div>
                </div>

                <button
                    type="button"
                    onClick={() => setMoreOpen(o => !o)}
                    aria-expanded={moreOpen}
                    aria-controls="mission-more"
                    className="self-start inline-flex items-center gap-1.5 text-xs font-medium text-on-s2 hover:text-on-surface transition-colors"
                >
                    <ChevronDown size={14} className={`transition-transform ${moreOpen ? 'rotate-180' : ''}`} />
                    {moreOpen ? t('mission.lessDetails') : t('mission.moreDetails')}
                </button>

                {moreOpen && (
                    <div id="mission-more" className="flex flex-col gap-4">
                        <div className="flex flex-col gap-1.5">
                            <Label htmlFor="mission-versao">{t('mission.versao')}</Label>
                            <Input
                                id="mission-versao"
                                value={mission.versao}
                                onChange={e => set('versao', e.target.value)}
                                placeholder={t('mission.versaoPh')}
                            />
                        </div>
                        <div className="flex flex-col gap-1.5">
                            <div className="flex items-center justify-between mb-0">
                                <Label htmlFor="mission-ambiente" className="mb-0">{t('mission.ambiente')}</Label>
                                <Button type="button" variant="ghost" size="xs" onClick={handleAutoDetect}>
                                    <Zap size={11} /> {t('mission.autoDetect')}
                                </Button>
                            </div>
                            <Input
                                id="mission-ambiente"
                                value={mission.ambiente}
                                onChange={e => set('ambiente', e.target.value)}
                                placeholder={t('mission.ambientePh')}
                            />
                        </div>
                    </div>
                )}
            </CardContent>
        </Card>
        {showTemplates && <CharterTemplates onClose={() => setShowTemplates(false)} />}
        </>
    );
}
