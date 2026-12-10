import { useState } from 'react';
import { useApp } from '../contexts/AppContext';
import { useT } from '../i18n/index.jsx';
import { FileText, Globe, Layout, Sparkles, Loader2 } from 'lucide-react';
import { buildReportText, buildReportHtml } from '../utils/reportGenerator';
import { scopeCoverage } from '../utils/sessionHistory';
import { extractSessionDebrief, friendlyAiError } from '../utils/aiExtract';
import { Card, CardHeader, CardHeaderIcon, CardTitle, CardContent } from './ui/card';
import { Textarea } from './ui/textarea';
import { SkeletonField } from './ui/skeleton';
import { Label } from './ui/label';
import { Button } from './ui/button';

export function ReportCard() {
    const {
        mission, findings, selScope, selRisk, selHeur, exploredScope,
        elapsed, conclusao, setConclusao, proximas, setProximas, showToast, config,
    } = useApp();
    const { t, lang } = useT();
    const [showPreview, setShowPreview] = useState(false);
    const [aiLoading, setAiLoading] = useState(false);
    const aiConfigured = !!(config?.aiBaseUrl && config?.aiKey);

    const fillDebriefWithAi = async () => {
        if (aiLoading) return;
        if (!findings.length) { showToast(t('report.aiDebriefEmpty')); return; }
        setAiLoading(true);
        try {
            const result = await extractSessionDebrief({ config, mission, findings });
            if (result.conclusao && !conclusao.trim()) setConclusao(result.conclusao);
            if (result.proximas && !proximas.trim()) setProximas(result.proximas);
            showToast(t('report.aiDebriefSuccess'));
        } catch (err) {
            showToast(friendlyAiError(err, t), 'error');
        } finally {
            setAiLoading(false);
        }
    };

    const elapsed_m = Math.floor(elapsed / 60);
    const durMin = parseInt(mission.duracao) || 60;
    const statsAlto = findings.filter(f => f.sev === 'alto').length;
    const coveragePct = scopeCoverage(selScope, exploredScope);
    const exploredCount = selScope.filter(a => exploredScope.includes(a)).length;

    const buildText = () => buildReportText({
        mission, findings, elapsed, conclusao, proximas, selScope, selRisk, selHeur, lang,
    });

    const downloadTxt = () => {
        const blob = new Blob([buildText()], { type: 'text/plain;charset=utf-8' });
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = `charter_${new Date().toISOString().slice(0, 10)}.txt`;
        a.click();
        showToast(t('report.txtDownloaded'));
    };

    const downloadHtml = () => {
        const html = buildReportHtml({
            mission, findings, elapsed, conclusao, proximas, selScope, coveragePct, exploredCount, lang,
        });

        const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = `relatorio_${new Date().toISOString().slice(0, 10)}.html`;
        a.click();
        showToast(t('report.htmlDownloaded'));
    };

    const STAT_CELLS = [
        { label: t('report.duration'), value: <>{elapsed_m}m <span className="text-sm text-on-s3 font-normal">/ {durMin}m</span></> },
        { label: t('report.findings'), value: findings.length, danger: statsAlto > 0 },
        { label: t('report.coverage'), value: coveragePct === null ? '—' : `${coveragePct}%`, cover: true },
    ];

    return (
        <Card>
            <CardHeader>
                <CardHeaderIcon><FileText size={16} /></CardHeaderIcon>
                <CardTitle className="flex-1">{t('report.title')}</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-4">
                <div className="grid grid-cols-3 gap-3">
                    {STAT_CELLS.map(({ label, value, danger, cover }) => (
                        <div
                            key={label}
                            className="rounded-lg border border-white/[0.13] p-4 text-center bg-surface-low"
                        >
                            <div className="text-[11px] font-bold tracking-[0.07em] uppercase text-on-s3 mb-1.5">{label}</div>
                            <div className={`text-xl font-bold font-display ${danger ? 'text-sev-high' : cover ? 'text-sev-low' : 'text-on-surface'}`}>
                                {value}
                            </div>
                        </div>
                    ))}
                </div>

                {aiConfigured && (
                    <Button
                        type="button"
                        variant="ghost"
                        size="xs"
                        onClick={fillDebriefWithAi}
                        disabled={aiLoading}
                        className="h-auto self-start px-0 py-0 font-semibold text-primary hover:text-primary/80 hover:bg-surface-low"
                    >
                        {aiLoading ? <Loader2 size={12} className="spin" /> : <Sparkles size={12} />}
                        {aiLoading ? t('report.aiDebriefFilling') : t('report.aiDebriefBtn')}
                    </Button>
                )}

                <div className="flex flex-col gap-1.5">
                    <Label>{t('report.conclusion')}</Label>
                    <SkeletonField active={aiLoading && !conclusao.trim()} lines={3}>
                        <Textarea
                            value={conclusao}
                            onChange={e => setConclusao(e.target.value)}
                            placeholder={t('report.conclusionPh')}
                            rows={3}
                            readOnly={aiLoading && !conclusao.trim()}
                        />
                    </SkeletonField>
                </div>

                <div className="flex flex-col gap-1.5">
                    <Label>{t('report.nextSessions')}</Label>
                    <SkeletonField active={aiLoading && !proximas.trim()} lines={2}>
                        <Textarea
                            value={proximas}
                            onChange={e => setProximas(e.target.value)}
                            placeholder={t('report.nextPh')}
                            rows={2}
                            readOnly={aiLoading && !proximas.trim()}
                        />
                    </SkeletonField>
                </div>

                <div className="flex gap-2.5 max-md:flex-col">
                    <Button variant="action" className="flex-1" onClick={downloadHtml}>
                        <Globe size={14} /> {t('report.generateBtn')}
                    </Button>
                    <Button variant="outline" onClick={downloadTxt} title={t('report.exportTxt')}>
                        <FileText size={14} /> {t('report.exportTxt')}
                    </Button>
                </div>

                <Button
                    type="button"
                    variant="ghost"
                    size="xs"
                    onClick={() => setShowPreview(!showPreview)}
                    className="h-auto self-start px-0 py-0 text-xs text-on-s3 hover:text-on-surface hover:bg-surface-low"
                >
                    <Layout size={13} /> {showPreview ? t('report.hidePreview') : t('report.showPreview')}
                </Button>

                {showPreview && (
                    <div className="rounded-lg border border-primary/20 p-4 bg-surface-low font-mono text-xs text-on-s2 whitespace-pre-wrap leading-relaxed max-h-64 overflow-y-auto">
                        <div className="text-[11px] font-bold tracking-[0.08em] uppercase text-primary mb-3">{t('report.previewTitle')}</div>
                        {buildText()}
                    </div>
                )}
            </CardContent>
        </Card>
    );
}
