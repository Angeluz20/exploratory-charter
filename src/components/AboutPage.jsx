import { useT } from '../i18n/index.jsx';
import {
    Compass, Map, ClipboardList, Flag, BarChart3, SearchCheck,
    Sparkles, Camera, Share2, History, Languages, Timer, ShieldCheck,
} from 'lucide-react';
import { Card, CardHeader, CardHeaderIcon, CardTitle, CardContent } from './ui/card';

const JOURNEY = [
    { id: 'plan', icon: ClipboardList },
    { id: 'execute', icon: Compass },
    { id: 'report', icon: Flag },
    { id: 'metrics', icon: BarChart3 },
];

const FEATURES = [
    { key: 'ai', icon: Sparkles },
    { key: 'evidence', icon: Camera },
    { key: 'sync', icon: Share2 },
    { key: 'teamMetrics', icon: BarChart3 },
    { key: 'history', icon: History },
    { key: 'i18n', icon: Languages },
    { key: 'shortcuts', icon: Timer },
    { key: 'security', icon: ShieldCheck },
];

export function AboutPage() {
    const { t } = useT();

    return (
        <div className="page page-enter">
            <div className="mb-6">
                <h1 className="text-2xl font-display font-bold text-on-surface tracking-tight">{t('about.title')}</h1>
                <p className="text-sm text-on-s3 mt-1">{t('about.subtitle')}</p>
            </div>

            <div className="flex flex-col gap-5 cards-stagger">

                <Card className="relative overflow-hidden">
                    <div
                        className="absolute -top-16 -right-16 w-64 h-64 rounded-full pointer-events-none"
                        style={{ background: 'radial-gradient(circle, rgba(15, 118, 110,0.16) 0%, transparent 70%)' }}
                    />
                    <CardContent className="relative p-8">
                        <div className="w-14 h-14 rounded-lg flex items-center justify-center bg-primary-action/12 border border-primary-action/25 mb-5">
                            <SearchCheck size={28} strokeWidth={2.1} className="text-primary" />
                        </div>
                        <h2 className="text-3xl font-display font-bold text-on-surface tracking-tight">{t('app.name')}</h2>
                        <p className="text-sm font-semibold text-primary mt-1.5">{t('about.tagline')}</p>
                        <p className="text-[13px] text-on-s2 leading-relaxed mt-3 max-w-2xl">{t('about.heroBody')}</p>
                    </CardContent>
                </Card>

                <Card>
                    <CardHeader>
                        <CardHeaderIcon><Map size={14} /></CardHeaderIcon>
                        <CardTitle>{t('about.journeyTitle')}</CardTitle>
                    </CardHeader>
                    <CardContent>
                        <div className="grid grid-cols-4 gap-3">
                            {JOURNEY.map(({ id, icon: Icon }, idx) => (
                                <div key={id} className="relative rounded-lg border border-white/[0.13] bg-white/[0.02] p-4 flex flex-col gap-2.5">
                                    <div className="flex items-center justify-between">
                                        <div className="w-8 h-8 rounded-lg flex items-center justify-center bg-primary-action/12 border border-primary-action/25 text-primary">
                                            <Icon size={15} />
                                        </div>
                                        <span className="text-[11px] font-bold text-on-s3 font-mono opacity-50">{String(idx + 1).padStart(2, '0')}</span>
                                    </div>
                                    <div className="text-[13px] font-semibold text-on-surface">{t(`about.journey.${id}.title`)}</div>
                                    <div className="text-[11px] text-on-s3 leading-relaxed">{t(`about.journey.${id}.desc`)}</div>
                                </div>
                            ))}
                        </div>
                    </CardContent>
                </Card>

                <Card>
                    <CardHeader>
                        <CardHeaderIcon><Sparkles size={14} /></CardHeaderIcon>
                        <CardTitle>{t('about.featuresTitle')}</CardTitle>
                    </CardHeader>
                    <CardContent>
                        <div className="grid grid-cols-2 gap-3">
                            {FEATURES.map(({ key, icon: Icon }) => (
                                <div key={key} className="flex items-start gap-3 rounded-lg border border-white/[0.13] p-3.5">
                                    <div className="w-8 h-8 rounded-lg flex items-center justify-center bg-primary-action/12 border border-primary-action/25 text-primary flex-shrink-0">
                                        <Icon size={15} />
                                    </div>
                                    <div>
                                        <div className="text-[13px] font-semibold text-on-surface">{t(`about.features.${key}.title`)}</div>
                                        <div className="text-[12px] text-on-s3 leading-relaxed mt-0.5">{t(`about.features.${key}.desc`)}</div>
                                    </div>
                                </div>
                            ))}
                        </div>
                    </CardContent>
                </Card>

                <div className="text-center py-4">
                    <p className="text-[13px] text-on-s3 italic">{t('about.closing')}</p>
                </div>
            </div>
        </div>
    );
}
