import { useState } from 'react';
import { useApp } from '../contexts/AppContext';
import { useT } from '../i18n/index.jsx';
import { Trash2, ChevronRight, History, Clock } from 'lucide-react';
import { Card, CardHeader, CardHeaderIcon, CardTitle, CardContent } from './ui/card';
import { Button } from './ui/button';
import { ConfirmDialog } from './ConfirmDialog';

export function WaitingList({ onNavigate }) {
    const { waitingList, setWaitingList, loadQueuedSession, hasSessionContent, showToast } = useApp();
    const { t } = useT();
    const [openIdx, setOpenIdx] = useState(null);
    const [confirmIdx, setConfirmIdx] = useState(null);

    const toggle = (i) => setOpenIdx(openIdx === i ? null : i);

    const removeItem = (i) => {
        setWaitingList(prev => prev.filter((_, idx) => idx !== i));
        if (openIdx === i) setOpenIdx(null);
        setConfirmIdx(null);
        showToast(t('queue.removed'));
    };

    const loadItem = (item) => {
        const swapped = hasSessionContent();
        if (!loadQueuedSession(item.sessionId)) return;
        showToast(swapped ? t('queue.swapped') : t('queue.loaded'));
        setOpenIdx(null);
        onNavigate?.(item.started ? 'execute' : 'plan');
    };

    if (!waitingList.length) return null;

    const SEV_CLASSES = {
        critico: 'border-sev-critical/40 text-sev-critical bg-sev-critical/10',
        improvement: 'border-sev-improvement/40 text-sev-improvement bg-sev-improvement/10',
        alto: 'border-sev-high/40 text-sev-high bg-sev-high/10',
        medio: 'border-sev-med/40 text-sev-med bg-sev-med/10',
        baixo: 'border-sev-low/40 text-sev-low bg-sev-low/10',
        obs: 'border-sev-obs/40 text-sev-obs bg-sev-obs/10',
    };

    return (
        <>
            <Card className="mt-8">
                <CardHeader>
                    <CardHeaderIcon><History size={16} /></CardHeaderIcon>
                    <CardTitle className="flex-1">{t('queue.title')}</CardTitle>
                    <span className="px-2.5 py-0.5 rounded-full text-xs font-bold border border-sev-obs/40 text-sev-obs bg-sev-obs/10">
                        {waitingList.length}
                    </span>
                </CardHeader>
                <CardContent className="p-0">
                    {waitingList.map((item, i) => (
                        <div key={item.sessionId || i} className="border-b border-white/[0.13] last:border-0 px-5 py-4">
                            <div className="flex items-center gap-4 cursor-pointer" onClick={() => toggle(i)}>
                                <div className="text-[11px] font-mono font-bold text-on-s3 flex-shrink-0">
                                    #{String(i + 1).padStart(2, '0')}
                                </div>
                                <div className="flex-1 min-w-0">
                                    <div className="text-sm font-semibold text-on-surface truncate">
                                        {item.mission?.explorar || t('queue.noTitle')}
                                    </div>
                                    <div className="flex gap-3 mt-1">
                                        <span className="text-[11px] text-on-s3 flex items-center gap-1">
                                            <Clock size={10} /> {item.mission?.dataSessao}
                                        </span>
                                        <span className="text-[11px] text-on-s3">
                                            {item.mission?.testador && `${t('queue.tester')} ${item.mission.testador}`}
                                        </span>
                                        <span className="text-[11px] text-primary font-semibold">
                                            {t('queue.findings', { count: item.findings?.length || 0 })}
                                        </span>
                                    </div>
                                </div>
                                <div className="flex items-center gap-2 flex-shrink-0">
                                    <Button
                                        variant="ghost" size="sm"
                                        onClick={e => { e.stopPropagation(); loadItem(item); }}
                                    >
                                        {t('common.load')}
                                    </Button>
                                    <Button
                                        variant="destructive" size="icon"
                                        title={t('common.remove')}
                                        aria-label={t('common.remove')}
                                        onClick={e => { e.stopPropagation(); setConfirmIdx(i); }}
                                    >
                                        <Trash2 size={14} />
                                    </Button>
                                    <ChevronRight
                                        size={16}
                                        className="text-on-s3 transition-transform duration-200"
                                        style={{ transform: openIdx === i ? 'rotate(90deg)' : 'none' }}
                                    />
                                </div>
                            </div>

                            {openIdx === i && (
                                <div className="mt-4 pl-9 border-l-2 border-white/[0.13] ml-2.5">
                                    {item.findings?.length > 0 && (
                                        <div className="mb-3">
                                            <div className="text-[11px] font-bold tracking-[0.08em] uppercase text-on-s3 mb-2">{t('queue.findingsSummary')}</div>
                                            <div className="flex flex-wrap gap-1.5">
                                                {['critico', 'alto', 'medio', 'baixo', 'obs', 'improvement'].map(sev => {
                                                    const n = item.findings.filter(f => f.sev === sev).length;
                                                    return n > 0 ? (
                                                        <span key={sev} className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${SEV_CLASSES[sev]}`}>
                                                            {n} {t(`sev.${sev}`)}
                                                        </span>
                                                    ) : null;
                                                })}
                                            </div>
                                        </div>
                                    )}
                                    {item.conclusao && (
                                        <div>
                                            <div className="text-[11px] font-bold tracking-[0.08em] uppercase text-on-s3 mb-1">{t('queue.conclusion')}</div>
                                            <div className="text-xs text-on-s2 leading-relaxed">{item.conclusao}</div>
                                        </div>
                                    )}
                                </div>
                            )}
                        </div>
                    ))}
                </CardContent>
            </Card>

            {confirmIdx !== null && (
                <ConfirmDialog
                    message={t('queue.removeConfirm')}
                    onConfirm={() => removeItem(confirmIdx)}
                    onCancel={() => setConfirmIdx(null)}
                    danger
                />
            )}
        </>
    );
}
