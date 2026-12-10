import { AlertTriangle } from 'lucide-react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogBody, DialogFooter, DialogCloseButton } from './ui/dialog';
import { Button } from './ui/button';
import { useT } from '../i18n/index.jsx';

export function ConfirmDialog({ message, onConfirm, onCancel, confirmLabel, danger = false }) {
    const { t } = useT();
    const label = confirmLabel ?? t('common.confirm');

    return (
        <Dialog open onOpenChange={open => !open && onCancel()}>
            <DialogContent style={{ maxWidth: 380 }}>
                <DialogHeader>
                    <div className="flex items-center gap-2.5">
                        <AlertTriangle size={18} className={danger ? 'text-sev-high' : 'text-sev-med'} />
                        <DialogTitle>{t('confirmDialog.title')}</DialogTitle>
                    </div>
                    <DialogCloseButton />
                </DialogHeader>
                <DialogBody>
                    <p className="text-sm text-on-s2 leading-relaxed m-0">{message}</p>
                </DialogBody>
                <DialogFooter>
                    <Button variant="outline" onClick={onCancel}>{t('common.cancel')}</Button>
                    <Button variant={danger ? 'destructive' : 'action'} onClick={onConfirm}>
                        {label}
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
