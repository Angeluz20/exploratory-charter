import { Component } from 'react';
import { AlertTriangle, RefreshCw, Trash2 } from 'lucide-react';
import { useT } from '../i18n/index.jsx';
import { clearSnapshot } from '../utils/sessionStore';
import { Button } from './ui/button';

function ErrorFallback() {
    const { t } = useT();

    const reload = () => window.location.reload();
    const clearAndReload = async () => {
        await clearSnapshot();
        window.location.reload();
    };

    return (
        <div className="min-h-screen flex flex-col items-center justify-center gap-4 bg-bg p-6 text-center">
            <div className="w-14 h-14 rounded-lg flex items-center justify-center bg-sev-high/12 border border-sev-high/30 text-sev-high">
                <AlertTriangle size={26} />
            </div>
            <h1 className="text-xl font-display font-bold text-on-surface">{t('errorBoundary.title')}</h1>
            <p className="text-sm text-on-s3 max-w-md leading-relaxed">{t('errorBoundary.body')}</p>
            <div className="flex gap-2.5 mt-2">
                <Button variant="action" onClick={reload}>
                    <RefreshCw size={14} /> {t('errorBoundary.reload')}
                </Button>
                <Button variant="outline" onClick={clearAndReload}>
                    <Trash2 size={14} /> {t('errorBoundary.clearAndReload')}
                </Button>
            </div>
        </div>
    );
}

export class ErrorBoundary extends Component {
    constructor(props) {
        super(props);
        this.state = { hasError: false };
    }

    static getDerivedStateFromError() {
        return { hasError: true };
    }

    componentDidCatch(error, info) {
        console.error('Unhandled error in app tree:', error, info);
    }

    render() {
        if (this.state.hasError) return <ErrorFallback />;
        return this.props.children;
    }
}
