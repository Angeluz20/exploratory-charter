import { describe, it, expect } from 'vitest';
import { parseSessionImport } from './sessionIO';
import { escapeHtml, safeDataUrl } from './reportGenerator';

describe('parseSessionImport', () => {
    it('rejects files without mission/findings', () => {
        expect(() => parseSessionImport('{"findings":[]}')).toThrow();
    });

    it('normalizes malformed findings instead of passing them through', () => {
        const raw = JSON.stringify({
            mission: { explorar: 'x' },
            findings: [
                { sev: 'bogus', text: 1, evidence: [{ name: 'a.png' }, { type: 'image/png', name: 'b.png', dataUrl: 'data:image/png;base64,AA==' }] },
                null,
            ],
        });
        const { findings } = parseSessionImport(raw);
        expect(findings).toHaveLength(1);
        expect(findings[0].sev).toBe('obs');
        expect(findings[0].text).toBe('');
        expect(findings[0].id).toBeTruthy();
        expect(findings[0].evidence).toHaveLength(1);
        expect(findings[0].evidence[0].name).toBe('b.png');
    });
});

describe('report HTML escaping', () => {
    it('escapes quotes so values are safe inside attributes', () => {
        expect(escapeHtml('a" onmouseover="x\'')).toBe('a&quot; onmouseover=&quot;x&#039;');
    });

    it('only accepts base64 image/video data URLs', () => {
        expect(safeDataUrl('data:image/png;base64,iVBORw0KGgo=')).toBeTruthy();
        expect(safeDataUrl('data:video/webm;codecs=vp9;base64,GkXf')).toBeTruthy();
        expect(safeDataUrl('x" onerror="alert(1)')).toBe('');
        expect(safeDataUrl('javascript:alert(1)')).toBe('');
        expect(safeDataUrl('data:text/html;base64,PHNjcmlwdD4=')).toBe('');
    });
});
