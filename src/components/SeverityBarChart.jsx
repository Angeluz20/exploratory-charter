import { useApp } from '../contexts/AppContext';
import { useT } from '../i18n/index.jsx';

const SEV_KEYS = ['critico', 'alto', 'medio', 'baixo', 'obs', 'improvement'];
const SEV_HEX = { critico: '#dc2626', alto: '#f87171', medio: '#fb923c', baixo: '#4ade80', obs: '#818cf8', improvement: '#38bdf8' };

export function SeverityBarChart() {
    const { findings } = useApp();
    const { t } = useT();

    const data = SEV_KEYS.map(key => ({
        key, name: t(`sev.${key}`), value: findings.filter(f => f.sev === key).length,
    }));
    const total = data.reduce((sum, d) => sum + d.value, 0);

    return (
        <section
            aria-label={t('findings.bySeverity')}
            className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-lg border border-white/[0.13] bg-white/[0.015] px-3 py-2"
        >
            <span className="text-[11px] font-semibold uppercase tracking-[0.06em] text-on-s3">
                {t('findings.bySeverity')}
                <span className="ml-1.5 font-mono text-on-s2">{total}</span>
            </span>

            <div className="flex h-1.5 min-w-[80px] flex-1 overflow-hidden rounded-full bg-white/[0.06]" aria-hidden="true">
                {total > 0 && data.filter(d => d.value).map(d => (
                    <div
                        key={d.key}
                        className="h-full transition-[width] duration-300"
                        style={{ width: `${(d.value / total) * 100}%`, background: SEV_HEX[d.key], opacity: 0.8 }}
                    />
                ))}
            </div>

            <ul className="flex flex-wrap items-center gap-x-3 gap-y-1">
                {data.map(d => (
                    <li
                        key={d.key}
                        className={`flex items-center gap-1 text-[11px] ${d.value ? 'text-on-s2' : 'text-on-s3 opacity-60'}`}
                    >
                        <span className="h-1.5 w-1.5 rounded-full" style={{ background: SEV_HEX[d.key] }} aria-hidden="true" />
                        {d.name}
                        <span className="font-mono font-semibold">{d.value}</span>
                    </li>
                ))}
            </ul>
        </section>
    );
}
