import { useEffect, useMemo, useRef, useState, useCallback } from 'react';
import { toPng } from 'html-to-image';
import { useApp } from '../contexts/AppContext';
import { useT } from '../i18n/index.jsx';
import {
    PieChart, Pie, Cell, Tooltip as ReTooltip,
    AreaChart, Area, Line, XAxis, YAxis, CartesianGrid, ResponsiveContainer,
    BarChart, Bar, LabelList,
} from 'recharts';
import {
    Zap, Clock, Target,
    AlertCircle, AlertTriangle, CheckCircle2, MessageSquare, Flame, Lightbulb,
    TrendingUp, BarChart2, ImageDown, Loader2, Users, RefreshCw, AlertOctagon, ChevronDown,
} from 'lucide-react';
import { Card, CardHeader, CardHeaderIcon, CardTitle, CardContent } from './ui/card';
import { Button } from './ui/button';
import { MultiSelect } from './ui/multiselect';
import { Select } from './ui/select';
import { getTeamBugCounts, friendlyError, normalizeTeamSeverity, extractSprintTag, itemInSprint, normalizeSprint, azureWorkItemUrl, jiraIssueUrl } from '../utils/platformSync';
import { scopeCoverage } from '../utils/sessionHistory';
import { TiltCard, LiveDot, RingProgress, Sparkline } from './ui/bento';

function ChartTooltip({ active, payload, label }) {
    if (!active || !payload?.length) return null;
    return (
        <div style={{
            background: 'rgba(18,18,20,0.96)',
            border: '1px solid rgba(255,255,255,0.12)',
            borderRadius: 8,
            padding: '8px 12px',
            fontSize: 12,
            color: '#f2f2f5',
            backdropFilter: 'blur(12px)',
        }}>
            {label && <div style={{ color: '#8f8f9c', marginBottom: 4, fontSize: 11 }}>{label}</div>}
            {payload.map((p, i) => (
                <div key={i} style={{ color: p.color || '#14b8a6', fontWeight: 600 }}>
                    {p.name && <span style={{ color: '#8f8f9c', fontWeight: 400, marginRight: 4 }}>{p.name}:</span>}
                    {p.value}
                </div>
            ))}
        </div>
    );
}

const PRIMARY_TEXT = 'var(--primary-text)';
const textTone = (color) => (color === '#14b8a6' ? PRIMARY_TEXT : color);

function KpiCard({ icon: Icon, label, value, sub, color = '#14b8a6', dim = false, sparkline, ring }) {
    return (
        <TiltCard className="flex flex-col gap-2">
            <div className="flex items-center gap-2 text-[11px] font-bold tracking-[0.07em] uppercase text-on-s3">
                <Icon size={12} style={{ color }} />
                {label}
            </div>
            {ring ? (
                <div className="flex-1 flex items-center justify-center py-1">
                    <RingProgress pct={ring} color={dim ? '#565660' : color} caption="" size={64} />
                </div>
            ) : (
                <div className="text-3xl font-bold font-display leading-none" style={{ color: dim ? '#8f8f9c' : textTone(color) }}>
                    {value}
                </div>
            )}
            {sparkline?.length > 1 && (
                <div className="h-6 -mb-1">
                    <Sparkline points={sparkline} color={color} />
                </div>
            )}
            {sub && <div className="text-[11px] text-on-s3 leading-snug">{sub}</div>}
        </TiltCard>
    );
}

function Empty({ label }) {
    return (
        <div className="flex flex-col items-center justify-center h-full gap-2 opacity-25 py-8">
            <BarChart2 size={28} />
            <span className="text-xs">{label}</span>
        </div>
    );
}

function QaAvatar({ name, avatarUrl, color, size = 22 }) {
    const [failed, setFailed] = useState(false);
    const initials = (name || '?').split(' ').filter(Boolean).slice(0, 2).map(w => w[0].toUpperCase()).join('');
    const ring = { width: size, height: size, boxShadow: `0 0 0 2px ${color}` };
    if (avatarUrl && !failed) {
        return (
            <img
                src={avatarUrl}
                alt=""
                aria-hidden="true"
                onError={() => setFailed(true)}
                className="rounded-full flex-shrink-0 object-cover"
                style={ring}
            />
        );
    }
    return (
        <span
            aria-hidden="true"
            className="rounded-full flex-shrink-0 flex items-center justify-center text-[9px] font-bold text-white"
            style={{ ...ring, background: color }}
        >
            {initials}
        </span>
    );
}

function LegendItem({ color, label, value, total, avatarUrl, showAvatar = false }) {
    const pct = total ? Math.round(value / total * 100) : 0;
    return (
        <div className="flex items-center gap-2">
            {showAvatar
                ? <QaAvatar name={label} avatarUrl={avatarUrl} color={color} />
                : <span className="w-2.5 h-2.5 rounded-full flex-shrink-0" style={{ background: color }} />}
            <span className="text-[12px] text-on-s2 flex-1">{label}</span>
            <span className="text-[12px] font-bold text-on-surface">{value}</span>
            <span className="text-[11px] text-on-s3 w-8 text-right">{pct}%</span>
        </div>
    );
}

const shortName = name => String(name || '').trim().split(/\s+/).slice(0, 2).join(' ');

function QaAxisTick({ x, y, payload }) {
    return (
        <text x={x} y={y} dy={4} textAnchor="end" fill="#8f8f9c" fontSize={11}>
            {shortName(payload?.value)}
        </text>
    );
}

const SEV_COLORS = { critico: '#dc2626', alto: '#f87171', medio: '#fb923c', baixo: '#4ade80', obs: '#818cf8', improvement: '#38bdf8' };
const TYPE_UNKNOWN = '__unknown';
const typeKey = it => it.issueType || TYPE_UNKNOWN;
const QA_COLORS = ['#14b8a6', '#38bdf8', '#4ade80', '#f472b6', '#a78bfa', '#fb923c', '#e879f9', '#facc15'];

function findingSec(time) {
    const [m, s] = String(time || '').split(':').map(Number);
    return (Number.isFinite(m) ? m : 0) * 60 + (Number.isFinite(s) ? s : 0);
}

export function MetricsPage() {
    const { findings, elapsed, mission, selScope, exploredScope, showToast, config, platformContext, refreshCurrentSprint, running, ended, bugsVersion } = useApp();
    const { t, lang } = useT();
    const panelRef = useRef(null);
    const [exporting, setExporting] = useState(false);
    const teamBugsRef = useRef(null);
    const [teamExporting, setTeamExporting] = useState(false);

    const [teamData, setTeamData] = useState(null);
    const [teamLoading, setTeamLoading] = useState(false);
    const [teamError, setTeamError] = useState('');
    const [qaFilter, setQaFilter] = useState(null);
    const [typeFilter, setTypeFilter] = useState(null);
    const [teamBreakdownTab, setTeamBreakdownTab] = useState('sev');

    const currentSprint = platformContext?.sprint?.trim() || '';
    const areaPath = config?.azureAreaPath?.trim() || '';
    const [sprintPick, setSprintPick] = useState(null);
    const sprint = sprintPick ?? currentSprint;

    const lastLoadRef = useRef(0);
    const [teamUpdatedAt, setTeamUpdatedAt] = useState(null);
    const [showTeamItems, setShowTeamItems] = useState(false);
    const teamItemUrl = ref => (config?.platform === 'azure'
        ? azureWorkItemUrl(config.org, config.project, ref)
        : jiraIssueUrl(config.jiraUrl, ref));
    const loadTeamBugs = useCallback(async ({ resetFilters = false, silent = false } = {}) => {
        if (!config || config.platform === 'offline') return;
        lastLoadRef.current = Date.now();
        if (!silent) { setTeamLoading(true); setTeamError(''); }
        try {
            const data = await getTeamBugCounts({ config, sprint: '' });
            setTeamData(data);
            setTeamUpdatedAt(new Date());
            setTeamError('');
            if (resetFilters) { setQaFilter(null); setTypeFilter(null); }
        } catch (err) {
            if (!silent) setTeamError(friendlyError(err, t));
        } finally {
            if (!silent) setTeamLoading(false);
        }
    }, [config, t]);

    const refreshTeamBugs = () => {
        loadTeamBugs();
        refreshCurrentSprint()
            .then(result => {
                if (result?.previous && result.previous !== result.name) {
                    showToast(t('platform.sprintChanged', { from: result.previous, sprint: result.name }));
                }
            })
            .catch(() => {});
    };

    // eslint-disable-next-line react-hooks/set-state-in-effect
    useEffect(() => { loadTeamBugs({ resetFilters: true }); }, [loadTeamBugs]);

    const firstBugsVersion = useRef(bugsVersion);
    useEffect(() => {
        if (bugsVersion !== firstBugsVersion.current) loadTeamBugs({ silent: true });
    }, [bugsVersion, loadTeamBugs]);

    useEffect(() => {
        const MIN_GAP_MS = 30 * 1000;
        const refreshIfStale = () => {
            if (document.visibilityState === 'visible' && Date.now() - lastLoadRef.current > MIN_GAP_MS) {
                loadTeamBugs({ silent: true });
            }
        };
        const id = setInterval(refreshIfStale, 2 * 60 * 1000);
        document.addEventListener('visibilitychange', refreshIfStale);
        window.addEventListener('focus', refreshIfStale);
        return () => {
            clearInterval(id);
            document.removeEventListener('visibilitychange', refreshIfStale);
            window.removeEventListener('focus', refreshIfStale);
        };
    }, [loadTeamBugs]);

    const sprintOpts = useMemo(() => {
        const byKey = new Map();
        if (currentSprint) byKey.set(normalizeSprint(currentSprint), currentSprint);
        (teamData?.items || []).forEach(it => {
            [extractSprintTag(it.title), it.iteration].filter(Boolean).forEach(name => {
                const key = normalizeSprint(name);
                if (!byKey.has(key)) byKey.set(key, name);
            });
        });
        const num = s => parseInt(s.match(/\d+/)?.[0] ?? '-1', 10);
        return Array.from(byKey.values()).sort((a, b) => num(b) - num(a) || b.localeCompare(a));
    }, [teamData, currentSprint]);

    const sprintItems = useMemo(() => {
        const items = teamData?.items || [];
        return sprint ? items.filter(it => itemInSprint(it, sprint)) : items;
    }, [teamData, sprint]);

    const qaOpts = useMemo(() => Array.from(new Set(sprintItems.map(it => it.name))), [sprintItems]);

    const changeSprint = (value) => {
        setSprintPick(value);
        setQaFilter(null);
        setTypeFilter(null);
    };

    const typeLabel = useCallback(key => ({
        Bug: t('metrics.typeBug'), Task: t('metrics.typeTask'), Improvement: t('metrics.typeImprovement'),
        [TYPE_UNKNOWN]: t('metrics.typeUnknown'),
    }[key] || key), [t]);
    const typeCounts = useMemo(() => {
        const counts = {};
        sprintItems.forEach(it => { const k = typeKey(it); counts[k] = (counts[k] || 0) + 1; });
        return counts;
    }, [sprintItems]);
    const typeOpts = useMemo(() => {
        const order = ['Bug', 'Task', 'Improvement'];
        return Array.from(new Set(['Bug', 'Improvement', ...Object.keys(typeCounts)]))
            .sort((a, b) => (order.indexOf(a) + 1 || 99) - (order.indexOf(b) + 1 || 99) || a.localeCompare(b));
    }, [typeCounts]);
    const typeOptionLabel = key => `${typeLabel(key)} (${typeCounts[key] || 0})`;
    const toggleTypeFilter = (key) => {
        setTypeFilter(prev => {
            const cur = prev ?? typeOpts;
            return cur.includes(key) ? cur.filter(k => k !== key) : [...cur, key];
        });
    };

    const toggleQaFilter = (name) => {
        setQaFilter(prev => {
            const cur = prev ?? qaOpts;
            return cur.includes(name) ? cur.filter(n => n !== name) : [...cur, name];
        });
    };

    const visibleItems = useMemo(() => {
        return sprintItems.filter(it =>
            (!qaFilter || qaFilter.includes(it.name)) &&
            (!typeFilter || typeFilter.includes(typeKey(it))));
    }, [sprintItems, qaFilter, typeFilter]);

    const visibleTotal = visibleItems.length;
    const qaChartData = useMemo(() => {
        const counts = new Map();
        visibleItems.forEach(it => counts.set(it.name, (counts.get(it.name) || 0) + 1));
        return Array.from(counts.entries())
            .map(([name, value], i) => ({ name, value, color: QA_COLORS[i % QA_COLORS.length] }))
            .sort((a, b) => b.value - a.value);
    }, [visibleItems]);

    const downloadPanelImage = async () => {
        if (!panelRef.current || exporting) return;
        setExporting(true);
        try {
            const bg = getComputedStyle(document.body).backgroundColor || '#0a0a0c';
            const dataUrl = await toPng(panelRef.current, {
                backgroundColor: bg, pixelRatio: 2, cacheBust: true,
                filter: node => node.dataset?.captureIgnore !== 'true',
            });
            const a = document.createElement('a');
            a.href = dataUrl;
            a.download = `metricas_${mission.dataSessao || new Date().toISOString().slice(0, 10)}.png`;
            a.click();
            showToast(t('metrics.imageDownloaded'));
        } catch {
            showToast(t('metrics.imageError'), 'error');
        } finally {
            setExporting(false);
        }
    };

    const downloadTeamBugsImage = async () => {
        if (!teamBugsRef.current || teamExporting) return;
        setTeamExporting(true);
        try {
            const bg = getComputedStyle(document.body).backgroundColor || '#0a0a0c';
            const dataUrl = await toPng(teamBugsRef.current, {
                backgroundColor: bg, pixelRatio: 2, cacheBust: true,
                filter: node => node.dataset?.captureIgnore !== 'true' && node.dataset?.teamCaptureIgnore !== 'true',
                imagePlaceholder: 'data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==',
            });
            const a = document.createElement('a');
            a.href = dataUrl;
            a.download = `bugs_equipe_${mission.dataSessao || new Date().toISOString().slice(0, 10)}.png`;
            a.click();
            showToast(t('metrics.imageDownloaded'));
        } catch {
            showToast(t('metrics.imageError'), 'error');
        } finally {
            setTeamExporting(false);
        }
    };

    const renderPieValueLabel = ({ cx, cy, midAngle, innerRadius, outerRadius, value }) => {
        const RADIAN = Math.PI / 180;
        const radius = innerRadius + (outerRadius - innerRadius) / 2;
        const x = cx + radius * Math.cos(-midAngle * RADIAN);
        const y = cy + radius * Math.sin(-midAngle * RADIAN);
        return (
            <text x={x} y={y} fill="#fff" textAnchor="middle" dominantBaseline="central" fontSize={11} fontWeight={700}>
                {value}
            </text>
        );
    };

    const AXIS_STYLE = { fill: '#8f8f9c', fontSize: 11 };
    const GRID_COLOR = 'rgba(255,255,255,0.05)';

    const metrics = useMemo(() => {
        const hours = elapsed / 3600;
        const findingRate = hours > 0.01 ? (findings.length / hours).toFixed(1) : '—';
        const plannedSec = (parseInt(mission.duracao) || 60) * 60;
        const efficiency = Math.min(100, Math.round((elapsed / plannedSec) * 100));
        const coverage = scopeCoverage(selScope, exploredScope) ?? 0;
        const explored = selScope.filter(a => exploredScope.includes(a)).length;
        return { findingRate, efficiency, coverage, explored };
    }, [findings, elapsed, mission, selScope, exploredScope]);

    const sevData = useMemo(() => [
        { name: t('sev.critico'),     key: 'critico',     value: findings.filter(f => f.sev === 'critico').length,     color: SEV_COLORS.critico     },
        { name: t('sev.alto'),        key: 'alto',        value: findings.filter(f => f.sev === 'alto').length,        color: SEV_COLORS.alto        },
        { name: t('sev.medio'),       key: 'medio',       value: findings.filter(f => f.sev === 'medio').length,       color: SEV_COLORS.medio       },
        { name: t('sev.baixo'),       key: 'baixo',       value: findings.filter(f => f.sev === 'baixo').length,       color: SEV_COLORS.baixo       },
        { name: t('sev.obs'),         key: 'obs',         value: findings.filter(f => f.sev === 'obs').length,         color: SEV_COLORS.obs         },
        { name: t('sev.improvement'), key: 'improvement', value: findings.filter(f => f.sev === 'improvement').length, color: SEV_COLORS.improvement },
    ], [findings, t]);

    const sevTotal = sevData.reduce((s, d) => s + d.value, 0);
    const coverageWarning = selScope.length > 0 && metrics.efficiency > 70 && metrics.coverage < 50;

    const isAzurePlatform = config?.platform === 'azure';
    const teamSevData = useMemo(() => {
        const counts = { critico: 0, alto: 0, medio: 0, baixo: 0 };
        visibleItems.forEach(it => {
            const key = normalizeTeamSeverity(it.severity, isAzurePlatform);
            if (key && key in counts) counts[key] += 1;
        });
        return [
            { name: t('sev.critico'), key: 'critico', value: counts.critico, color: SEV_COLORS.critico },
            { name: t('sev.alto'),    key: 'alto',    value: counts.alto,    color: SEV_COLORS.alto    },
            { name: t('sev.medio'),   key: 'medio',   value: counts.medio,   color: SEV_COLORS.medio   },
            { name: t('sev.baixo'),   key: 'baixo',   value: counts.baixo,   color: SEV_COLORS.baixo   },
        ];
    }, [visibleItems, isAzurePlatform, t]);

    const teamTypeData = useMemo(() => {
        const counts = {};
        visibleItems.forEach(it => {
            const key = typeKey(it);
            counts[key] = (counts[key] || 0) + 1;
        });
        return Object.entries(counts)
            .sort((a, b) => b[1] - a[1])
            .map(([key, value], i) => ({ key, name: typeLabel(key), value, color: QA_COLORS[i % QA_COLORS.length] }));
    }, [visibleItems, typeLabel]);

    const teamStatusData = useMemo(() => {
        const counts = {};
        visibleItems.forEach(it => {
            const key = it.status || t('metrics.statusUnknown');
            counts[key] = (counts[key] || 0) + 1;
        });
        return Object.entries(counts)
            .sort((a, b) => b[1] - a[1])
            .map(([key, value], i) => ({ key, name: key, value, color: QA_COLORS[i % QA_COLORS.length] }));
    }, [visibleItems, t]);

    const timelineData = useMemo(() => {
        const elapsedMin = Math.ceil(elapsed / 60);
        const findingSecs = findings.map(f => findingSec(f.time));
        const lastFindingMin = Math.ceil(Math.max(0, ...findingSecs) / 60);
        const steps = Math.max(elapsedMin, lastFindingMin, 1);
        const interval = Math.max(1, Math.round(steps / 16));

        const points = [];
        for (let min = 0; min <= steps; min += interval) {
            const sec = min * 60;
            points.push({
                time: `${min}m`,
                total: findingSecs.filter(s => s <= sec).length,
            });
        }
        if (points[points.length - 1]?.time !== `${steps}m`) {
            points.push({ time: `${steps}m`, total: findings.length });
        }
        return points;
    }, [findings, elapsed]);

    const renderTimelineLabel = (props) => {
        const { x, y, index, value } = props;
        const isLast = index === timelineData.length - 1;
        const prevValue = index > 0 ? timelineData[index - 1].total : 0;
        if (!isLast && value === prevValue) return null;
        return (
            <text x={x} y={y - 8} textAnchor="middle" fontSize={10} fontWeight={700} fill="#e4e4e7">
                {value}
            </text>
        );
    };


    const SEV_ICON = {
        critico: <Flame        size={12} />,
        alto: <AlertCircle  size={12} />,
        medio: <AlertTriangle size={12} />,
        baixo: <CheckCircle2  size={12} />,
        obs: <MessageSquare size={12} />,
        improvement: <Lightbulb    size={12} />,
    };

    return (
        <div className="page page-enter" ref={panelRef}>
            <div className="mb-6 flex items-start justify-between gap-6 max-md:flex-col max-md:gap-4">
                <div>
                    <div className="flex items-center gap-2.5">
                        <h1 className="text-2xl font-display font-bold text-on-surface tracking-tight">
                            {t('metrics.title')}
                        </h1>
                        {running && !ended && (
                            <span className="flex items-center gap-1.5 font-plex text-[11px] uppercase tracking-[0.08em] text-sev-low">
                                <LiveDot />
                                {t('metrics.live')}
                            </span>
                        )}
                    </div>
                    <p className="text-sm text-on-s3 mt-1">{t('metrics.subtitle')}</p>
                </div>
                <Button variant="outline" className="flex-shrink-0" onClick={downloadPanelImage} disabled={exporting} data-capture-ignore="true">
                    {exporting ? <><Loader2 size={14} className="spin" /> {t('metrics.exporting')}</> : <><ImageDown size={14} /> {t('metrics.downloadImage')}</>}
                </Button>
            </div>

            <div className="flex flex-col gap-5 cards-stagger">

                <div className="grid grid-cols-3 gap-3">
                    <KpiCard
                        icon={Zap}
                        label={t('metrics.findingRate')}
                        value={metrics.findingRate}
                        sub={t('metrics.findingRateSub')}
                        color="#14b8a6"
                        dim={metrics.findingRate === '—'}
                        sparkline={timelineData.map(p => p.total)}
                    />
                    <KpiCard
                        icon={Clock}
                        label={t('metrics.sessionProgress')}
                        value={`${metrics.efficiency}%`}
                        sub={`${Math.floor(elapsed / 60)}m / ${mission.duracao}m ${t('metrics.planned')}`}
                        color={metrics.efficiency >= 100 ? '#f87171' : metrics.efficiency >= 75 ? '#fb923c' : '#14b8a6'}
                    />
                    <KpiCard
                        icon={Target}
                        label={t('metrics.scopeCoverage')}
                        sub={coverageWarning ? t('metrics.coverageWarning') : `${metrics.explored} / ${selScope.length} ${t('metrics.areasExplored')}`}
                        color={coverageWarning ? '#fb923c' : '#4ade80'}
                        dim={selScope.length === 0}
                        ring={metrics.coverage}
                    />
                </div>

                <Card ref={teamBugsRef}>
                    <CardHeader>
                        <CardHeaderIcon><Users size={14} /></CardHeaderIcon>
                        <CardTitle className="flex-1">{t('metrics.teamBugs')}</CardTitle>
                        <Button
                            variant="ghost" size="icon" onClick={downloadTeamBugsImage} disabled={teamExporting}
                            title={t('metrics.downloadSectionImage')} data-capture-ignore="true"
                        >
                            {teamExporting ? <Loader2 size={14} className="spin" /> : <ImageDown size={14} />}
                        </Button>
                        <Button
                            variant="ghost" size="icon" onClick={refreshTeamBugs} disabled={teamLoading}
                            title={t('metrics.refresh')} data-capture-ignore="true"
                        >
                            {teamLoading ? <Loader2 size={14} className="spin" /> : <RefreshCw size={14} />}
                        </Button>
                    </CardHeader>
                    <CardContent>
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5 text-[11px] text-on-s3 -mt-1 mb-3">
                            <span>{t('metrics.teamBugsSub')}</span>
                            {sprintOpts.length > 0 && (
                                <label className="flex items-center gap-1.5 text-primary font-semibold">
                                    · {t('metrics.sprintLabel')}
                                    <Select
                                        value={sprint}
                                        onChange={e => changeSprint(e.target.value)}
                                        className="w-auto py-1 pl-2 text-[11px] text-primary font-semibold"
                                        style={{ backgroundPosition: 'right 6px center', backgroundSize: '12px 12px' }}
                                        aria-label={t('metrics.sprintLabel')}
                                    >
                                        <option value="">{t('metrics.allSprints')}</option>
                                        {sprintOpts.map(s => (
                                            <option key={s} value={s}>
                                                {s === currentSprint ? t('metrics.sprintCurrent', { sprint: s }) : s}
                                            </option>
                                        ))}
                                    </Select>
                                </label>
                            )}
                            {areaPath && <span className="text-primary font-semibold">· {t('metrics.areaFilter', { area: areaPath })}</span>}
                            {teamUpdatedAt && (
                                <span className="text-on-s3">· {t('metrics.updatedAt', { time: teamUpdatedAt.toLocaleTimeString(lang === 'en' ? 'en-US' : 'pt-BR', { hour: '2-digit', minute: '2-digit' }) })}</span>
                            )}
                        </div>

                        {teamError ? (
                            <div className="flex items-center gap-2 text-sev-high text-xs py-4">
                                <AlertOctagon size={14} className="flex-shrink-0" /> {teamError}
                            </div>
                        ) : teamLoading && !teamData ? (
                            <div className="flex items-center gap-2 text-on-s3 text-xs py-4">
                                <Loader2 size={14} className="spin" /> {t('metrics.teamLoading')}
                            </div>
                        ) : !teamData || sprintItems.length === 0 ? (
                            <Empty label={t('metrics.teamEmpty')} />
                        ) : (
                            <div className="flex flex-col gap-3">
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                    <MultiSelect
                                        label={t('metrics.filterQas')}
                                        opts={qaOpts}
                                        sel={qaFilter ?? qaOpts}
                                        onToggle={toggleQaFilter}
                                    />
                                    <MultiSelect
                                        label={t('metrics.filterTypes')}
                                        opts={typeOpts}
                                        sel={typeFilter ?? typeOpts}
                                        onToggle={toggleTypeFilter}
                                        getLabel={typeOptionLabel}
                                    />
                                </div>
                                <div className="flex items-center gap-4 max-md:flex-col max-md:items-stretch">
                                    <div className="flex flex-col gap-2 flex-1">
                                        {qaChartData.length === 0 ? (
                                            <Empty label={t('metrics.teamFilteredEmpty')} />
                                        ) : (
                                            qaChartData.map(({ name, value, color }) => (
                                                <LegendItem
                                                    key={name} color={color} label={name} value={value} total={visibleTotal}
                                                    showAvatar avatarUrl={teamData.avatars?.[name]}
                                                />
                                            ))
                                        )}
                                    </div>
                                    <div className="flex flex-col gap-3 flex-shrink-0 border-l border-white/[0.13] pl-4 max-md:border-l-0 max-md:border-t max-md:pl-0 max-md:pt-3 md:min-w-[140px]">
                                        <div>
                                            <div className="text-[11px] font-bold tracking-[0.07em] uppercase text-on-s3">{t('metrics.teamTotal')}</div>
                                            <div className="text-2xl font-bold font-display text-primary">{visibleTotal}</div>
                                        </div>
                                        <div data-team-capture-ignore="true">
                                            <div className="text-[11px] font-bold tracking-[0.07em] uppercase text-on-s3">{t('metrics.yourSession')}</div>
                                            <div className="text-2xl font-bold font-display text-on-surface">{findings.length}</div>
                                        </div>
                                    </div>
                                </div>

                                {(() => {
                                    const breakdownTabs = [
                                        { key: 'sev', label: t('metrics.teamSevLabel'), data: teamSevData },
                                        { key: 'type', label: t('metrics.teamTypeLabel'), data: teamTypeData },
                                        { key: 'status', label: t('metrics.teamStatusLabel'), data: teamStatusData },
                                    ].filter(tab => tab.data.length > 0);
                                    const active = breakdownTabs.find(tab => tab.key === teamBreakdownTab) || breakdownTabs[0];
                                    if (!active) return null;
                                    return (
                                        <div className="pt-2 border-t border-white/[0.13]">
                                            <div className="flex items-center gap-1 mb-1.5">
                                                {breakdownTabs.map(tab => (
                                                    <button
                                                        key={tab.key}
                                                        type="button"
                                                        onClick={() => setTeamBreakdownTab(tab.key)}
                                                        className={`text-[11px] font-bold tracking-[0.07em] uppercase px-2 py-1 rounded-md transition-colors ${
                                                            tab.key === active.key
                                                                ? 'bg-primary-action/15 text-primary'
                                                                : 'text-on-s3 hover:text-on-surface'
                                                        }`}
                                                    >
                                                        {tab.label}
                                                    </button>
                                                ))}
                                            </div>
                                            <div className="flex flex-wrap gap-x-4 gap-y-1.5">
                                                {active.data.map(d => (
                                                    <div key={d.key} className="flex items-center gap-1.5 text-[12px]">
                                                        <span className="w-2 h-2 rounded-full flex-shrink-0" style={{ background: d.color }} />
                                                        <span className="text-on-s2">{d.name}</span>
                                                        <span className="font-bold text-on-surface">{d.value}</span>
                                                    </div>
                                                ))}
                                            </div>
                                        </div>
                                    );
                                })()}

                                {qaChartData.length > 0 && (
                                    <div className="grid grid-cols-2 gap-4 pt-2 border-t border-white/[0.13]">
                                        <div style={{ height: Math.max(160, qaChartData.length * 34) }}>
                                            <ResponsiveContainer width="100%" height="100%">
                                                <BarChart data={qaChartData} layout="vertical" margin={{ top: 4, right: 24, left: 0, bottom: 4 }} barSize={16}>
                                                    <XAxis type="number" hide allowDecimals={false} />
                                                    <YAxis
                                                        type="category" dataKey="name" tick={<QaAxisTick />} axisLine={false} tickLine={false}
                                                        width={Math.min(170, Math.max(80, ...qaChartData.map(d => shortName(d.name).length * 6.6 + 12)))}
                                                    />
                                                    <ReTooltip content={<ChartTooltip />} />
                                                    <Bar dataKey="value" radius={[0, 4, 4, 0]} isAnimationActive={false}>
                                                        {qaChartData.map(d => <Cell key={d.name} fill={d.color} opacity={0.9} />)}
                                                        <LabelList dataKey="value" position="right" fill="#e4e4e7" fontSize={12} fontWeight={700} />
                                                    </Bar>
                                                </BarChart>
                                            </ResponsiveContainer>
                                        </div>
                                        <div style={{ height: 160 }}>
                                            <ResponsiveContainer width="100%" height="100%">
                                                <PieChart>
                                                    <Pie
                                                        data={teamSevData.filter(d => d.value > 0)}
                                                        dataKey="value"
                                                        nameKey="name"
                                                        cx="50%"
                                                        cy="50%"
                                                        innerRadius={38}
                                                        outerRadius={58}
                                                        paddingAngle={3}
                                                        strokeWidth={0}
                                                        label={renderPieValueLabel}
                                                        labelLine={false}
                                                        isAnimationActive={false}
                                                    >
                                                        {teamSevData.filter(d => d.value > 0).map(d => <Cell key={d.key} fill={d.color} opacity={0.9} />)}
                                                    </Pie>
                                                    <ReTooltip content={<ChartTooltip />} />
                                                </PieChart>
                                            </ResponsiveContainer>
                                        </div>
                                    </div>
                                )}

                                <div className="pt-2 border-t border-white/[0.13]" data-team-capture-ignore="true">
                                    <button
                                        type="button"
                                        onClick={() => setShowTeamItems(o => !o)}
                                        aria-expanded={showTeamItems}
                                        className="flex items-center gap-1.5 text-[11px] font-semibold text-on-s2 hover:text-on-surface"
                                    >
                                        <ChevronDown size={12} className={`transition-transform ${showTeamItems ? 'rotate-180' : ''}`} aria-hidden="true" />
                                        {showTeamItems ? t('metrics.hideItems') : t('metrics.showItems', { count: visibleItems.length })}
                                    </button>
                                    {showTeamItems && (
                                        <ul className="mt-2 flex flex-col divide-y divide-white/[0.06] max-h-80 overflow-y-auto">
                                            {[...visibleItems].sort((a, b) => String(b.ref).localeCompare(String(a.ref), undefined, { numeric: true })).map(it => (
                                                <li key={it.ref ?? it.title} className="flex items-start gap-3 py-1.5 text-[12px]">
                                                    {it.ref != null ? (
                                                        <a
                                                            href={teamItemUrl(it.ref)} target="_blank" rel="noopener noreferrer"
                                                            className="font-mono text-primary hover:underline flex-shrink-0 w-16"
                                                        >
                                                            {typeof it.ref === 'number' ? `#${it.ref}` : it.ref}
                                                        </a>
                                                    ) : <span className="w-16 flex-shrink-0" />}
                                                    <span className="text-on-s2 flex-1 min-w-0 break-words">{it.title}</span>
                                                    <span className="text-on-s3 flex-shrink-0 hidden sm:inline">{shortName(it.name)}</span>
                                                    <span className="text-on-s3 flex-shrink-0 w-20 text-right">{it.status || '—'}</span>
                                                </li>
                                            ))}
                                        </ul>
                                    )}
                                </div>
                            </div>
                        )}
                    </CardContent>
                </Card>

                <div className="grid grid-cols-1 md:grid-cols-[1fr_1.8fr] gap-4">

                    <Card>
                        <CardHeader>
                            <CardHeaderIcon><AlertCircle size={14} /></CardHeaderIcon>
                            <CardTitle>{t('metrics.sevDist')}</CardTitle>
                        </CardHeader>
                        <CardContent>
                            {sevTotal === 0 ? (
                                <Empty label={t('metrics.noData')} />
                            ) : (
                                <div className="flex items-center gap-4">
                                    <div style={{ width: 130, height: 130, flexShrink: 0 }}>
                                        <ResponsiveContainer width="100%" height="100%">
                                            <PieChart>
                                                <Pie
                                                    data={sevData.filter(d => d.value > 0)}
                                                    dataKey="value"
                                                    nameKey="name"
                                                    cx="50%"
                                                    cy="50%"
                                                    innerRadius={38}
                                                    outerRadius={58}
                                                    paddingAngle={3}
                                                    strokeWidth={0}
                                                >
                                                    {sevData.filter(d => d.value > 0).map((d, i) => (
                                                        <Cell key={i} fill={d.color} opacity={0.9} />
                                                    ))}
                                                </Pie>
                                                <ReTooltip content={<ChartTooltip />} />
                                            </PieChart>
                                        </ResponsiveContainer>
                                    </div>
                                    <div className="flex flex-col gap-2 flex-1">
                                        {sevData.map(d => (
                                            <LegendItem key={d.key} color={d.color} label={d.name} value={d.value} total={sevTotal} />
                                        ))}
                                        <div className="mt-1 pt-2 border-t border-white/[0.13] text-[11px] text-on-s3 flex justify-between">
                                            <span>{t('metrics.total')}</span>
                                            <span className="font-bold text-on-surface">{sevTotal}</span>
                                        </div>
                                    </div>
                                </div>
                            )}
                        </CardContent>
                    </Card>

                    <Card>
                        <CardHeader>
                            <CardHeaderIcon><TrendingUp size={14} /></CardHeaderIcon>
                            <CardTitle>{t('metrics.timeline')}</CardTitle>
                        </CardHeader>
                        <CardContent>
                            {findings.length === 0 ? (
                                <Empty label={t('metrics.noData')} />
                            ) : (
                                <div style={{ height: 140 }}>
                                    <ResponsiveContainer width="100%" height="100%">
                                        <AreaChart data={timelineData} margin={{ top: 4, right: 4, left: -20, bottom: 0 }}>
                                            <defs>
                                                <linearGradient id="areaGrad" x1="0" y1="0" x2="0" y2="1">
                                                    <stop offset="5%"  stopColor="#0f766e" stopOpacity={0.35} />
                                                    <stop offset="95%" stopColor="#0f766e" stopOpacity={0.02} />
                                                </linearGradient>
                                            </defs>
                                            <CartesianGrid stroke={GRID_COLOR} strokeDasharray="3 3" vertical={false} />
                                            <XAxis dataKey="time" tick={AXIS_STYLE} axisLine={false} tickLine={false} interval="preserveStartEnd" />
                                            <YAxis tick={AXIS_STYLE} axisLine={false} tickLine={false} allowDecimals={false} width={28} />
                                            <ReTooltip content={<ChartTooltip />} />
                                            <Area
                                                type="monotone"
                                                dataKey="total"
                                                name={t('metrics.findings')}
                                                stroke="#14b8a6"
                                                strokeWidth={2}
                                                fill="url(#areaGrad)"
                                                dot={{ r: 3, fill: '#14b8a6', strokeWidth: 0 }}
                                                activeDot={{ r: 4, fill: '#14b8a6', strokeWidth: 0 }}
                                            />
                                            <Line
                                                type="monotone"
                                                dataKey="total"
                                                stroke="transparent"
                                                dot={false}
                                                activeDot={false}
                                                isAnimationActive={false}
                                                legendType="none"
                                                label={renderTimelineLabel}
                                            />
                                        </AreaChart>
                                    </ResponsiveContainer>
                                </div>
                            )}
                        </CardContent>
                    </Card>
                </div>

                {findings.length > 0 && (
                    <Card>
                        <CardHeader>
                            <CardHeaderIcon><BarChart2 size={14} /></CardHeaderIcon>
                            <CardTitle>{t('metrics.breakdown')}</CardTitle>
                        </CardHeader>
                        <CardContent className="p-0">
                            <div className="divide-y divide-white/[0.05]">
                                {findings.map((f, i) => {
                                    const color = SEV_COLORS[f.sev];
                                    return (
                                        <div key={i} className="flex items-center gap-3 px-5 py-2.5">
                                            <span className="text-[11px] font-mono text-on-s3 w-5 flex-shrink-0">#{i + 1}</span>
                                            <span className="flex items-center gap-1 flex-shrink-0" style={{ color }}>
                                                {SEV_ICON[f.sev]}
                                            </span>
                                            <span className="flex-1 text-[13px] text-on-s2 truncate">
                                                {(f.title || f.text).split('\n')[0]}
                                            </span>
                                            <span className="text-[11px] font-mono text-on-s3 flex-shrink-0">{f.time}</span>
                                            {f.evidence?.length > 0 && (
                                                <span className="text-[11px] text-primary bg-primary-action/10 border border-primary-action/20 rounded px-1.5 py-0.5 flex-shrink-0">
                                                    {f.evidence.length} ev.
                                                </span>
                                            )}
                                        </div>
                                    );
                                })}
                            </div>
                        </CardContent>
                    </Card>
                )}
            </div>
        </div>
    );
}
