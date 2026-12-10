import { installDemoFetch } from './mockAzure';

const DEMO_KEY = 'qa_demo';

export const DEMO_CONFIG = {
    platform: 'azure',
    org: 'https://dev.azure.com/demo-org',
    project: 'Projeto Demo',
    pat: 'demo-token',
    demo: true,
};

export const isDemoFlagged = () => {
    try { return localStorage.getItem(DEMO_KEY) === '1'; } catch { return false; }
};
export const setDemoFlag = on => {
    try {
        if (on) localStorage.setItem(DEMO_KEY, '1');
        else localStorage.removeItem(DEMO_KEY);
    } catch { return; }
};

export { installDemoFetch };

const TEXT = {
    'pt-BR': {
        explorar: 'Fluxo de checkout com Pix e cartão',
        objetivo: 'Validar o pagamento de ponta a ponta, incluindo cupons, frete e falhas de rede.',
        findings: [
            ['critico', 'Pix confirma o pagamento duas vezes ao tocar em "Já paguei" com a rede lenta.', '03:12'],
            ['alto', 'Cupom expirado ainda aplica desconto quando o carrinho é reaberto.', '08:40'],
            ['medio', 'Erro genérico sem opção de tentar novamente quando o cartão é recusado.', '14:05'],
            ['medio', 'Total não atualiza ao remover um item com cupom aplicado.', '19:27'],
            ['baixo', 'Rótulo do botão "Finalizar compra" cortado em telas de 360px.', '26:51'],
            ['obs', 'O frete é recalculado a cada digitação no CEP; considerar espera antes de consultar.', '31:18'],
            ['improvement', 'Mostrar o resumo do pedido fixo enquanto a pessoa preenche o pagamento.', '38:44'],
        ],
        conclusao: 'O fluxo principal funciona, mas há risco alto de cobrança duplicada no Pix e de desconto indevido com cupom expirado. Recomendo corrigir os dois antes da próxima entrega.',
        proximas: 'Explorar o estorno e o cancelamento de pedidos, além do checkout em redes instáveis no mobile.',
        history: ['Cadastro e login', 'Busca e filtros', 'Perfil do usuário', 'Notificações por e-mail'],
    },
    'en': {
        explorar: 'Checkout flow with Pix and card',
        objetivo: 'Validate payment end to end, including coupons, shipping and network failures.',
        findings: [
            ['critico', 'Pix confirms the payment twice when tapping "I already paid" on a slow network.', '03:12'],
            ['alto', 'Expired coupon still applies a discount when the cart is reopened.', '08:40'],
            ['medio', 'Generic error with no retry option when the card is declined.', '14:05'],
            ['medio', 'Total does not update when removing an item with a coupon applied.', '19:27'],
            ['baixo', 'The "Place order" button label is cut off on 360px screens.', '26:51'],
            ['obs', 'Shipping is recalculated on every keystroke in the ZIP field; consider debouncing.', '31:18'],
            ['improvement', 'Keep the order summary pinned while the payment form is filled in.', '38:44'],
        ],
        conclusao: 'The main flow works, but there is a high risk of double charging on Pix and of discounts applied with expired coupons. I recommend fixing both before the next release.',
        proximas: 'Explore refunds and order cancellation, plus checkout on unstable mobile networks.',
        history: ['Sign-up and login', 'Search and filters', 'User profile', 'Email notifications'],
    },
};

const textFor = lang => TEXT[lang === 'en' ? 'en' : 'pt-BR'];

const today = () => new Date().toISOString().slice(0, 10);
const daysAgo = n => new Date(Date.now() - n * 86400000).toISOString().slice(0, 10);

export function buildDemoSession(lang) {
    const tx = textFor(lang);
    return {
        sessionId: 'demo-session',
        mission: {
            explorar: tx.explorar,
            objetivo: tx.objetivo,
            ambiente: 'Chrome 126 (Linux) - 1440x900',
            versao: 'v2.4.0',
            contexto: '',
            testador: 'Ana Souza',
            dataSessao: today(),
            duracao: '60',
        },
        selScope: ['Checkout', 'Carrinho', 'E-mail / notificações'],
        selRisk: [],
        selHeur: ['Valores-limite', 'Interrupção de fluxo', 'Stress / volume'],
        exploredScope: ['Checkout', 'Carrinho'],
        elapsed: 47 * 60 + 12,
        started: true,
        ended: true,
        curSev: 'alto',
        findings: tx.findings.map(([sev, text, time], i) => ({
            id: `demo-finding-${i + 1}`,
            text,
            title: null,
            details: null,
            sev,
            time,
            evidence: [],
            tags: [],
            duplicateOfId: null,
            issueType: sev === 'improvement' ? 'Improvement' : 'Bug',
        })),
        conclusao: tx.conclusao,
        proximas: tx.proximas,
    };
}

export function buildDemoHistory(lang) {
    const tx = textFor(lang);
    const rows = [
        [daysAgo(21), 52, [0, 1, 2, 1, 0, 0], 4],
        [daysAgo(14), 38, [0, 0, 3, 2, 1, 0], 3],
        [daysAgo(9), 61, [1, 2, 1, 1, 0, 1], 6],
        [daysAgo(4), 44, [0, 1, 2, 0, 1, 0], 4],
    ];
    const label = lang === 'en' ? 'Sample finding' : 'Achado de exemplo';
    return rows.map(([date, minutes, counts, coverage], i) => {
        const [critico, alto, medio, baixo, obs, improvement] = counts;
        const sevs = ['critico', 'alto', 'medio', 'baixo', 'obs', 'improvement'];
        const findings = sevs.flatMap((sev, k) => Array.from({ length: counts[k] }, (_, n) => ({
            id: `demo-h${i}-${sev}-${n}`, text: `${label} (${tx.history[i]})`, title: null, details: null,
            sev, time: '00:00', evidence: [], tags: [], duplicateOfId: null, issueType: 'Bug',
        })));
        return {
            sessionId: `demo-history-${i}`,
            date,
            elapsed: minutes * 60,
            total: findings.length,
            critico, alto, medio, baixo, obs, improvement,
            high: alto, med: medio, low: baixo,
            explorar: tx.history[i],
            coverage: Math.round((coverage / 6) * 100),
            findings,
            mission: { explorar: tx.history[i], objetivo: '', ambiente: '', versao: '', contexto: '', testador: 'Ana Souza', dataSessao: date, duracao: '60' },
            selScope: [], selRisk: [], selHeur: [], exploredScope: [],
            started: true,
            ended: true,
            curSev: 'alto',
            conclusao: '',
            proximas: '',
        };
    });
}
