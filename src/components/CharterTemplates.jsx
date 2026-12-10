import { useState } from 'react';
import { useApp } from '../contexts/AppContext';
import { useT } from '../i18n/index.jsx';
import { Trash2, Rocket, RefreshCw, Shield, User, Smartphone, Link2, Star } from 'lucide-react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogBody, DialogCloseButton } from './ui/dialog';
import { Badge } from './ui/badge';
import { safeSetItem } from '../utils/storage';

const CUSTOM_KEY = 'qa_custom_templates';

const TEMPLATE_ICONS = {
    rocket: Rocket, refresh: RefreshCw, shield: Shield,
    user: User, smartphone: Smartphone, link: Link2, star: Star,
};

function TemplateIcon({ icon, size = 22 }) {
    const Icon = TEMPLATE_ICONS[icon] || Star;
    return <Icon size={size} className="text-primary" />;
}

function loadCustomTemplates() {
    try { return JSON.parse(localStorage.getItem(CUSTOM_KEY) || '[]'); } catch { return []; }
}

const TEMPLATES = {
    'pt-BR': [
        {
            id: 'smoke', icon: 'rocket', name: 'Smoke Test',
            desc: 'Verificação rápida após deploy',
            explorar: 'Funcionalidades críticas do sistema após deploy',
            objetivo: 'Verificar se os principais fluxos estão operacionais e sem erros críticos visíveis.',
            duracao: '30',
            scope: ['Login / autenticação', 'Checkout', 'Busca'],
            heur: ['Valores-limite', 'Campos vazios / nulos'],
        },
        {
            id: 'regression', icon: 'refresh', name: 'Regressão',
            desc: 'Validação após mudança ou refactoring',
            explorar: 'Área impactada pela mudança recente',
            objetivo: 'Garantir que a alteração não introduziu quebras em funcionalidades adjacentes.',
            duracao: '60',
            scope: ['Formulários', 'API / integrações'],
            heur: ['Ações fora de ordem', 'Interrupção de fluxo', 'Estado intermediário'],
        },
        {
            id: 'security', icon: 'shield', name: 'Segurança',
            desc: 'Autenticação, permissões e dados sensíveis',
            explorar: 'Fluxos de autenticação e controle de acesso',
            objetivo: 'Identificar vulnerabilidades de acesso, exposição de dados e falhas de autorização.',
            duracao: '90',
            scope: ['Login / autenticação', 'Permissões'],
            heur: ['Permissões / roles', 'Caracteres especiais', 'Concorrência / race condition'],
        },
        {
            id: 'usability', icon: 'user', name: 'Usabilidade',
            desc: 'Fluxos do usuário e feedback visual',
            explorar: 'Experiência do usuário nos principais fluxos',
            objetivo: 'Avaliar clareza das mensagens, consistência visual e facilidade de uso.',
            duracao: '60',
            scope: ['Formulários', 'Busca', 'Filtros / ordenação'],
            heur: ['Campos vazios / nulos', 'Ações fora de ordem'],
        },
        {
            id: 'mobile', icon: 'smartphone', name: 'Mobile / Responsivo',
            desc: 'Comportamento em diferentes resoluções',
            explorar: 'Interface em dispositivos móveis e resoluções variadas',
            objetivo: 'Identificar quebras de layout e problemas de usabilidade mobile.',
            duracao: '45',
            scope: ['Mobile / responsivo', 'Formulários'],
            heur: ['Multi-plataforma', 'Valores-limite'],
        },
        {
            id: 'integration', icon: 'link', name: 'Integração',
            desc: 'APIs e integrações externas',
            explorar: 'Pontos de integração com serviços externos',
            objetivo: 'Verificar contratos de API, tratamento de erros e comportamento com falhas de rede.',
            duracao: '60',
            scope: ['API / integrações', 'Upload de arquivo'],
            heur: ['Interrupção de fluxo', 'Concorrência / race condition'],
        },
    ],
    en: [
        {
            id: 'smoke', icon: 'rocket', name: 'Smoke Test',
            desc: 'Quick check after deploy',
            explorar: 'Critical system functionalities after deploy',
            objetivo: 'Verify that the main flows are operational and free of visible critical errors.',
            duracao: '30',
            scope: ['Login / autenticação', 'Checkout', 'Busca'],
            heur: ['Valores-limite', 'Campos vazios / nulos'],
        },
        {
            id: 'regression', icon: 'refresh', name: 'Regression',
            desc: 'Validation after change or refactoring',
            explorar: 'Area impacted by the recent change',
            objetivo: 'Ensure the change did not introduce breaks in adjacent functionalities.',
            duracao: '60',
            scope: ['Formulários', 'API / integrações'],
            heur: ['Ações fora de ordem', 'Interrupção de fluxo', 'Estado intermediário'],
        },
        {
            id: 'security', icon: 'shield', name: 'Security',
            desc: 'Authentication, permissions and sensitive data',
            explorar: 'Authentication flows and access control',
            objetivo: 'Identify access vulnerabilities, data exposure and authorization failures.',
            duracao: '90',
            scope: ['Login / autenticação', 'Permissões'],
            heur: ['Permissões / roles', 'Caracteres especiais', 'Concorrência / race condition'],
        },
        {
            id: 'usability', icon: 'user', name: 'Usability',
            desc: 'User flows and visual feedback',
            explorar: 'User experience in the main flows',
            objetivo: 'Evaluate message clarity, visual consistency and ease of use.',
            duracao: '60',
            scope: ['Formulários', 'Busca', 'Filtros / ordenação'],
            heur: ['Campos vazios / nulos', 'Ações fora de ordem'],
        },
        {
            id: 'mobile', icon: 'smartphone', name: 'Mobile / Responsive',
            desc: 'Behavior across different resolutions',
            explorar: 'Interface on mobile devices and varying resolutions',
            objetivo: 'Identify layout breaks and mobile usability issues.',
            duracao: '45',
            scope: ['Mobile / responsivo', 'Formulários'],
            heur: ['Multi-plataforma', 'Valores-limite'],
        },
        {
            id: 'integration', icon: 'link', name: 'Integration',
            desc: 'APIs and external integrations',
            explorar: 'Integration points with external services',
            objetivo: 'Verify API contracts, error handling and behavior with network failures.',
            duracao: '60',
            scope: ['API / integrações', 'Upload de arquivo'],
            heur: ['Interrupção de fluxo', 'Concorrência / race condition'],
        },
    ],
};

export function CharterTemplates({ onClose }) {
    const { setMission, setSelScope, setSelHeur, setScopeOpts, setHeurOpts, showToast } = useApp();
    const { t, lang } = useT();
    const [customTemplates, setCustomTemplates] = useState(loadCustomTemplates);

    const templates = TEMPLATES[lang] || TEMPLATES['pt-BR'];

    const deleteCustom = (e, id) => {
        e.stopPropagation();
        const next = customTemplates.filter(c => c.id !== id);
        setCustomTemplates(next);
        safeSetItem(CUSTOM_KEY, JSON.stringify(next));
        showToast(t('templates.deleted'));
    };

    const apply = (tpl) => {
        setMission(prev => ({
            ...prev,
            explorar: tpl.explorar,
            objetivo: tpl.objetivo,
            duracao: tpl.duracao,
        }));

        setScopeOpts(prev => {
            const missing = tpl.scope.filter(s => !prev.includes(s));
            return missing.length ? [...prev, ...missing] : prev;
        });
        setHeurOpts(prev => {
            const missing = tpl.heur.filter(h => !prev.includes(h));
            return missing.length ? [...prev, ...missing] : prev;
        });
        setSelScope(tpl.scope);
        setSelHeur(tpl.heur);

        showToast(t('templates.applied', { name: tpl.name }));
        onClose();
    };

    return (
        <Dialog open modal={false} onOpenChange={open => !open && onClose()}>
            <DialogContent className="max-w-[580px] max-h-[85vh]">
                <DialogHeader>
                    <div>
                        <DialogTitle>{t('templates.title')}</DialogTitle>
                        <div className="text-xs text-on-s3 mt-0.5">
                            {lang === 'en' ? 'Select a template to pre-fill the session' : 'Selecione um template para pré-preencher a sessão'}
                        </div>
                    </div>
                    <DialogCloseButton />
                </DialogHeader>
                <DialogBody>
                    {customTemplates.length > 0 && (
                        <>
                            <div className="text-[11px] font-bold tracking-[0.06em] uppercase text-on-s3">
                                {t('templates.myTemplates')}
                            </div>
                            <div className="grid grid-cols-2 gap-2.5">
                                {customTemplates.map(tpl => (
                                    <button
                                        key={tpl.id}
                                        onClick={() => apply(tpl)}
                                        className="relative bg-white/[0.03] border border-white/[0.13] rounded-lg py-3.5 px-4 cursor-pointer text-left transition-colors duration-150 hover:bg-primary-action/[0.12] hover:border-primary-action/30"
                                    >
                                        <span
                                            onClick={e => deleteCustom(e, tpl.id)}
                                            title={t('common.remove')}
                                            className="absolute top-2 right-2 text-sev-high opacity-60 p-1 flex rounded"
                                        >
                                            <Trash2 size={12} />
                                        </span>
                                        <div className="mb-2"><TemplateIcon icon={tpl.icon} /></div>
                                        <div className="text-[13px] font-bold text-on-surface mb-[3px]">{tpl.name}</div>
                                        <div className="text-[11px] text-on-s3 leading-[1.4]">{tpl.desc}</div>
                                        <div className="mt-2.5 flex gap-1 flex-wrap">
                                            <Badge variant="selected" className="cursor-default py-0.5 px-1.5 text-[11px]">
                                                {tpl.duracao}min
                                            </Badge>
                                            <Badge variant="selected" className="cursor-default py-0.5 px-1.5 text-[11px]">
                                                {tpl.scope.length} {lang === 'en' ? 'areas' : 'áreas'}
                                            </Badge>
                                        </div>
                                    </button>
                                ))}
                            </div>
                            <div className="text-[11px] font-bold tracking-[0.06em] uppercase text-on-s3">
                                {t('templates.builtIn')}
                            </div>
                        </>
                    )}

                    <div className="grid grid-cols-2 gap-2.5">
                        {templates.map(tpl => (
                            <button
                                key={tpl.id}
                                onClick={() => apply(tpl)}
                                className="bg-white/[0.03] border border-white/[0.13] rounded-lg py-3.5 px-4 cursor-pointer text-left transition-colors duration-150 hover:bg-primary-action/[0.12] hover:border-primary-action/30"
                            >
                                <div className="mb-2"><TemplateIcon icon={tpl.icon} /></div>
                                <div className="text-[13px] font-bold text-on-surface mb-[3px]">{tpl.name}</div>
                                <div className="text-[11px] text-on-s3 leading-[1.4]">{tpl.desc}</div>
                                <div className="mt-2.5 flex gap-1 flex-wrap">
                                    <Badge variant="selected" className="cursor-default py-0.5 px-1.5 text-[11px]">
                                        {tpl.duracao}min
                                    </Badge>
                                    <Badge variant="selected" className="cursor-default py-0.5 px-1.5 text-[11px]">
                                        {tpl.scope.length} {lang === 'en' ? 'areas' : 'áreas'}
                                    </Badge>
                                </div>
                            </button>
                        ))}
                    </div>
                </DialogBody>
            </DialogContent>
        </Dialog>
    );
}
