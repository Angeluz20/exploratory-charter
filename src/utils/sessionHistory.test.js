import { describe, it, expect } from 'vitest';
import { scopeCoverage, buildHistoryEntry } from './sessionHistory';

describe('scopeCoverage', () => {
    it('is explored / planned, not planned / all options', () => {
        expect(scopeCoverage(['Login', 'Checkout', 'Busca', 'Carrinho'], ['Login'])).toBe(25);
    });

    it('starts at 0% even when every option was planned', () => {
        expect(scopeCoverage(['Login', 'Checkout'], [])).toBe(0);
    });

    it('ignores explored areas that were later removed from the plan', () => {
        expect(scopeCoverage(['Login'], ['Login', 'Checkout'])).toBe(100);
    });

    it('is null when nothing was planned', () => {
        expect(scopeCoverage([], ['Login'])).toBeNull();
    });
});

describe('buildHistoryEntry', () => {
    const session = {
        mission: { explorar: 'Checkout' }, elapsed: 600, selScope: ['A', 'B'], exploredScope: ['A'],
        findings: [
            { sev: 'critico', evidence: [{ type: 'image/png', name: 'a.png', dataUrl: 'data:image/png;base64,AA==' }] },
            { sev: 'improvement', evidence: [{ type: 'text/plain', content: 'nota' }] },
        ],
    };

    it('drops evidence media bytes but keeps metadata and text notes', () => {
        const entry = buildHistoryEntry(session);
        expect(entry.findings[0].evidence[0]).toEqual({ type: 'image/png', name: 'a.png' });
        expect(entry.findings[1].evidence[0].content).toBe('nota');
    });

    it('counts every severity and stores coverage at save time', () => {
        const entry = buildHistoryEntry(session);
        expect(entry.critico).toBe(1);
        expect(entry.improvement).toBe(1);
        expect(entry.coverage).toBe(50);
    });
});
