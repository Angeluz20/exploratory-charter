import { useEffect, useState } from 'react';
import { motion, useMotionValue, useSpring } from 'framer-motion';
import { cn } from '../../lib/utils';

export function BentoLabel({ children, icon: Icon, className }) {
    return (
        <div className={cn('flex items-center gap-1.5 font-plex text-[10.5px] tracking-[0.09em] uppercase text-on-s3', className)}>
            {Icon && <Icon size={11.5} strokeWidth={2} />}
            {children}
        </div>
    );
}

export function LiveDot({ color = 'var(--sev-low)', size = 7 }) {
    return (
        <span style={{ width: size, height: size }} className="relative inline-flex flex-shrink-0">
            <motion.span
                className="absolute inset-0 rounded-full"
                style={{ background: color }}
                animate={{ scale: [1, 1.45, 1], opacity: [0.35, 0, 0.35] }}
                transition={{ duration: 2.4, repeat: Infinity, ease: 'easeOut' }}
            />
            <span className="absolute inset-[1px] rounded-full" style={{ background: color }} />
        </span>
    );
}

export function AnimatedNumber({ value, formatter = (n) => n.toLocaleString() }) {
    const motionValue = useMotionValue(value);
    const spring = useSpring(motionValue, { damping: 28, stiffness: 100, mass: 0.8 });
    const [display, setDisplay] = useState(value);

    useEffect(() => { motionValue.set(value); }, [value, motionValue]);
    useEffect(() => spring.on('change', (latest) => setDisplay(Math.round(latest))), [spring]);

    return <>{formatter(display)}</>;
}

export function Sparkline({ points, color = 'var(--primary)' }) {
    if (!points?.length) return null;
    const w = 100, h = 100;
    const max = Math.max(...points), min = Math.min(...points);
    const range = max - min || 1;
    const step = w / (points.length - 1 || 1);

    const coords = points.map((p, i) => [i * step, h - ((p - min) / range) * (h - 14) - 4]);
    const line = coords.map(([x, y], i) => `${i === 0 ? 'M' : 'L'}${x},${y}`).join(' ');
    const area = `${line} L${w},${h} L0,${h} Z`;
    const [lastX, lastY] = coords[coords.length - 1];

    return (
        <svg viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" className="w-full h-full overflow-visible">
            <motion.path d={area} fill={color} initial={{ opacity: 0 }} animate={{ opacity: 0.09 }} transition={{ duration: 1, delay: 0.3 }} />
            <motion.path
                d={line} fill="none" stroke={color} strokeWidth="1.6" vectorEffect="non-scaling-stroke"
                strokeLinecap="round" strokeLinejoin="round"
                initial={{ pathLength: 0, opacity: 0 }} animate={{ pathLength: 1, opacity: 1 }}
                transition={{ pathLength: { duration: 1.1, ease: [0.22, 1, 0.36, 1] }, opacity: { duration: 0.3 } }}
            />
            <motion.circle
                cx={lastX} cy={lastY} r="2.6" fill={color}
                animate={{ scale: [1, 1.7, 1], opacity: [1, 0.55, 1] }}
                transition={{ duration: 2.8, repeat: Infinity, ease: 'easeInOut', delay: 1.1 }}
            />
        </svg>
    );
}

export function RingProgress({ pct = 0, color = 'var(--sev-low)', caption = 'ONLINE', size = 88 }) {
    const r = size * 0.386;
    const circumference = 2 * Math.PI * r;
    const c = size / 2;

    return (
        <motion.div whileHover={{ scale: 1.025 }} transition={{ type: 'spring', stiffness: 280, damping: 20 }}>
            <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
                <circle cx={c} cy={c} r={r} fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="5" />
                <motion.circle
                    cx={c} cy={c} r={r} fill="none" stroke={color} strokeWidth="5" strokeLinecap="round"
                    strokeDasharray={circumference} transform={`rotate(-90 ${c} ${c})`}
                    initial={{ strokeDashoffset: circumference }}
                    animate={{ strokeDashoffset: circumference - (pct / 100) * circumference }}
                    transition={{ duration: 1.1, delay: 0.2, ease: [0.22, 1, 0.36, 1] }}
                />
                <text x="50%" y="46%" textAnchor="middle" fill="#f2f2f5" fontSize={size * 0.17} className="font-plex font-semibold">
                    {pct}%
                </text>
                <text x="50%" y="63%" textAnchor="middle" fill="#8f8f9c" fontSize={size * 0.085} letterSpacing="0.5" className="font-plex">
                    {caption}
                </text>
            </svg>
        </motion.div>
    );
}

export function TiltCard({ children, className, style }) {
    const rotateX = useMotionValue(0);
    const rotateY = useMotionValue(0);
    const springRotateX = useSpring(rotateX, { stiffness: 250, damping: 28 });
    const springRotateY = useSpring(rotateY, { stiffness: 250, damping: 28 });

    const handleMouseMove = (e) => {
        const rect = e.currentTarget.getBoundingClientRect();
        const x = e.clientX - rect.left, y = e.clientY - rect.top;
        rotateY.set(((x - rect.width / 2) / (rect.width / 2)) * 0.8);
        rotateX.set(-((y - rect.height / 2) / (rect.height / 2)) * 0.8);
    };
    const handleMouseLeave = () => { rotateX.set(0); rotateY.set(0); };

    return (
        <motion.div
            onMouseMove={handleMouseMove}
            onMouseLeave={handleMouseLeave}
            whileHover={{ y: -2 }}
            transition={{ type: 'spring', stiffness: 300, damping: 24 }}
            className={cn('rounded-lg border border-white/[0.13] bg-white/[0.02] p-4', className)}
            style={{ rotateX: springRotateX, rotateY: springRotateY, transformPerspective: 900, transformStyle: 'preserve-3d', ...style }}
        >
            {children}
        </motion.div>
    );
}
