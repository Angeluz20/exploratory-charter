import { describe, it, expect } from 'vitest';
import { buildBugReportText, buildBugReportHtml, buildReportText } from './reportGenerator';

const mission = {
    explorar: 'Checkout', testador: 'QA Tester', dataSessao: '2026-01-01',
    ambiente: 'Homolog', versao: '1.2.3', objetivo: 'Validar fluxo', duracao: '60',
};

describe('buildBugReportText', () => {
    it('lists text-evidence content under Anexos, not just its name', () => {
        const finding = {
            sev: 'alto', text: 'Erro ao salvar', time: '05:00',
            evidence: [{ type: 'text/plain', name: 'Nota de texto', content: 'Stack trace completo', label: 'Log' }],
        };
        const txt = buildBugReportText({ mission, finding, index: 0 });
        expect(txt).toContain('Nota de texto');
        expect(txt).toContain('Stack trace completo');
    });
});

describe('buildBugReportHtml', () => {
    it('escapes HTML in the finding title so it cannot inject markup', () => {
        const finding = { sev: 'alto', title: '<img src=x onerror=alert(1)>', text: 'desc', time: '00:10' };
        const html = buildBugReportHtml({ mission, finding, index: 0 });
        expect(html).not.toContain('<img src=x onerror=alert(1)>');
        expect(html).toContain('&lt;img src=x onerror=alert(1)&gt;');
    });

    it('renders text-evidence content and caption inside the Evidências section', () => {
        const finding = {
            sev: 'medio', text: 'desc', time: '00:10',
            evidence: [{ type: 'text/plain', name: 'Nota', content: 'Conteúdo crítico', label: 'Minha legenda' }],
        };
        const html = buildBugReportHtml({ mission, finding, index: 0 });
        expect(html).toContain('Conteúdo crítico');
        expect(html).toContain('Minha legenda');
    });
});

describe('buildReportText', () => {
    it('groups findings by severity and reports accurate totals', () => {
        const findings = [
            { sev: 'critico', text: 'A', time: '00:01' },
            { sev: 'alto', text: 'B', time: '00:02' },
            { sev: 'alto', text: 'C', time: '00:03' },
        ];
        const txt = buildReportText({
            mission, findings, elapsed: 125, conclusao: 'ok', proximas: 'nada',
            selScope: ['Login'], selRisk: ['Alto'], selHeur: ['Valores-limite'],
        });
        expect(txt).toContain('Total            : 3');
        expect(txt).toContain('Crítico          : 1');
        expect(txt).toContain('Alta severidade  : 2');
    });

    it('reports zero findings without crashing', () => {
        const txt = buildReportText({
            mission, findings: [], elapsed: 0, conclusao: '', proximas: '',
            selScope: [], selRisk: [], selHeur: [],
        });
        expect(txt).toContain('Nenhum achado registrado.');
    });
});

describe('report language', () => {
    const findings = [{ sev: 'alto', text: 'Erro', time: '01:00' }];

    it('renders the session report in English when lang is en', () => {
        const txt = buildReportText({ mission, findings, elapsed: 60, selScope: [], selRisk: [], selHeur: [], lang: 'en' });
        expect(txt).toContain('SESSION REPORT');
        expect(txt).toContain('High severity    : 1');
        expect(txt).not.toContain('Testador');
    });

    it('sets the html lang attribute and translated labels on the bug report', () => {
        const html = buildBugReportHtml({ mission, finding: findings[0], index: 0, lang: 'en' });
        expect(html).toContain('<html lang="en-US">');
        expect(html).toContain('Actual Result');
    });
});
