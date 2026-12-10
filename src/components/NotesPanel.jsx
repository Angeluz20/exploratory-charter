import { useState, useEffect, useRef, useCallback } from 'react';
import { StickyNote, ChevronLeft, ChevronRight, Plus, Trash2, Check, X, Pencil, ArrowRightCircle, Send } from 'lucide-react';
import { useT } from '../i18n/index.jsx';
import { useApp, SEV_CSS } from '../contexts/AppContext';
import { genId } from '../utils/id';
import { Button } from './ui/button';
import { Textarea } from './ui/textarea';
import { safeSetItem } from '../utils/storage';

const NOTE_DRAG_TYPE = 'application/x-qa-note';
const STORAGE_NOTES = 'qa_notes_v2';
const STORAGE_WIDTH = 'qa_notes_width';
const MIN_W = 200;
const MAX_W = 560;
const DEFAULT_W = 240;

const NOTE_TYPES = ['critico', 'alto', 'medio', 'baixo', 'obs', 'improvement'];

function loadNotes() {
    try { return JSON.parse(localStorage.getItem(STORAGE_NOTES) || '[]'); } catch { return []; }
}

function pad(n) { return String(n).padStart(2, '0'); }

export function NotesPanel() {
    const { t, lang } = useT();
    const { setFindings, curSev, elapsed, showToast } = useApp();
    const [notes, setNotes] = useState(loadNotes);
    const [width, setWidth] = useState(() => parseInt(localStorage.getItem(STORAGE_WIDTH)) || DEFAULT_W);
    const [collapsed, setCollapsed] = useState(false);
    const [editingId, setEditingId] = useState(null);
    const [draft, setDraft] = useState({ title: '', content: '', type: null });
    const dragging = useRef(false);
    const [isDragging, setIsDragging] = useState(false);
    const startX = useRef(0);
    const startW = useRef(0);
    const titleRef = useRef(null);

    useEffect(() => { safeSetItem(STORAGE_NOTES, JSON.stringify(notes)); }, [notes]);
    useEffect(() => {
        safeSetItem(STORAGE_WIDTH, width);
        document.documentElement.style.setProperty('--notes-w', collapsed ? '28px' : `${width}px`);
    }, [width, collapsed]);

    useEffect(() => {
        if (editingId && titleRef.current) titleRef.current.focus();
    }, [editingId]);


    const onMouseDown = useCallback((e) => {
        e.preventDefault();
        dragging.current = true;
        setIsDragging(true);
        startX.current = e.clientX;
        startW.current = width;
        const onMove = (ev) => {
            if (!dragging.current) return;
            const delta = startX.current - ev.clientX;
            setWidth(Math.min(MAX_W, Math.max(MIN_W, startW.current + delta)));
        };
        const onUp = () => {
            dragging.current = false;
            setIsDragging(false);
            window.removeEventListener('mousemove', onMove);
            window.removeEventListener('mouseup', onUp);
        };
        window.addEventListener('mousemove', onMove);
        window.addEventListener('mouseup', onUp);
    }, [width]);

    const startNew = () => {
        setDraft({ title: '', content: '', type: null });
        setEditingId('new');
    };

    const startEdit = (note) => {
        setDraft({ title: note.title, content: note.content, type: note.type || null });
        setEditingId(note.id);
    };

    const cancelEdit = () => {
        setEditingId(null);
        setDraft({ title: '', content: '', type: null });
    };

    const saveNote = () => {
        const title = draft.title.trim() || t('notes.noTitle');
        const content = draft.content.trim();
        const type = draft.type || null;
        if (editingId === 'new') {
            setNotes(prev => [{ id: Date.now(), title, content, type, createdAt: new Date().toISOString() }, ...prev]);
        } else {
            setNotes(prev => prev.map(n => n.id === editingId ? { ...n, title, content, type } : n));
        }
        cancelEdit();
    };

    const deleteNote = (id, e) => {
        e.stopPropagation();
        setNotes(prev => prev.filter(n => n.id !== id));
        if (editingId === id) cancelEdit();
    };

    const canPromote = (note) => {
        const hasContent = !!(note.content && note.content.trim());
        const hasRealTitle = !!(note.title && note.title !== t('notes.noTitle') && note.title.trim());
        return hasContent || hasRealTitle;
    };

    const promoteNote = (note, e) => {
        e.stopPropagation();
        const hasContent = !!(note.content && note.content.trim());
        const hasRealTitle = !!(note.title && note.title !== t('notes.noTitle') && note.title.trim());
        if (!hasContent && !hasRealTitle) return;
        const text = hasContent ? note.content.trim() : note.title.trim();
        const title = hasContent && hasRealTitle ? note.title.trim() : null;
        const m = Math.floor(elapsed / 60), s = elapsed % 60;
        setFindings(prev => [...prev, {
            id: genId(),
            text,
            title,
            details: null,
            sev: note.type || curSev,
            time: `${pad(m)}:${pad(s)}`,
            evidence: [],
            tags: [],
            duplicateOfId: null,
            issueType: 'Bug',
        }]);
        setNotes(prev => prev.filter(n => n.id !== note.id));
        if (editingId === note.id) cancelEdit();
        showToast(t('notes.promoted'));
    };

    const handleNoteDragStart = (e, note) => {
        if (!canPromote(note)) { e.preventDefault(); return; }
        const hasRealTitle = !!(note.title && note.title !== t('notes.noTitle') && note.title.trim());
        const payload = { title: hasRealTitle ? note.title.trim() : null, content: (note.content || '').trim(), type: note.type || null };
        e.dataTransfer.setData(NOTE_DRAG_TYPE, JSON.stringify(payload));
        e.dataTransfer.setData('text/plain', payload.content || payload.title || '');
        e.dataTransfer.effectAllowed = 'copy';
    };

    const handleDraftDragStart = (e) => {
        const title = draft.title.trim() || t('notes.noTitle');
        const content = draft.content.trim();
        const type = draft.type || null;
        const hasRealTitle = !!draft.title.trim();
        if (!content && !hasRealTitle) { e.preventDefault(); return; }
        if (editingId === 'new') {
            setNotes(prev => [{ id: Date.now(), title, content, type, createdAt: new Date().toISOString() }, ...prev]);
        } else {
            setNotes(prev => prev.map(n => n.id === editingId ? { ...n, title, content, type } : n));
        }
        cancelEdit();
        const payload = { title: hasRealTitle ? title : null, content, type };
        e.dataTransfer.setData(NOTE_DRAG_TYPE, JSON.stringify(payload));
        e.dataTransfer.setData('text/plain', payload.content || payload.title || '');
        e.dataTransfer.effectAllowed = 'copy';
    };

    const moveDraftToField = () => {
        const title = draft.title.trim() || t('notes.noTitle');
        const content = draft.content.trim();
        const type = draft.type || null;
        const hasRealTitle = !!draft.title.trim();
        if (!content && !hasRealTitle) return;
        if (editingId === 'new') {
            setNotes(prev => [{ id: Date.now(), title, content, type, createdAt: new Date().toISOString() }, ...prev]);
        } else {
            setNotes(prev => prev.map(n => n.id === editingId ? { ...n, title, content, type } : n));
        }
        window.dispatchEvent(new CustomEvent('qa-move-to-finding', {
            detail: { title: hasRealTitle ? title : null, content, type },
        }));
        cancelEdit();
        showToast(t('notes.movedToField'));
    };

    const fmt = (iso) => {
        try {
            return new Date(iso).toLocaleDateString(lang === 'en' ? 'en-US' : 'pt-BR', { day: '2-digit', month: '2-digit' });
        } catch { return ''; }
    };

    const panelWidth = collapsed ? 28 : width;

    return (
        <div data-notes-panel style={{
            position: 'fixed',
            top: 'calc(var(--topbar-h) + var(--shell-gap) * 2)',
            right: 'var(--shell-gap)',
            bottom: 'var(--shell-gap)',
            width: panelWidth,
            background: 'linear-gradient(175deg, rgba(255,255,255,0.04) 0%, rgba(16,16,18,0.60) 55%)',
            border: '1px solid rgba(255,255,255,0.10)',
            borderRadius: 20,
            display: 'flex',
            flexDirection: 'column',
            zIndex: 80,
            pointerEvents: 'auto',
            backdropFilter: 'blur(22px)',
            WebkitBackdropFilter: 'blur(22px)',
            boxShadow: '0 4px 14px rgba(0,0,0,0.35)',
            transition: isDragging ? 'none' : 'width 0.2s ease',
            overflow: 'hidden',
        }}>

            {!collapsed && (
                <div onMouseDown={onMouseDown} style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: 6, cursor: 'ew-resize', zIndex: 10 }}>
                    <div style={{ position: 'absolute', left: 2, top: '50%', transform: 'translateY(-50%)', width: 2, height: 32, borderRadius: 2, background: 'rgba(255,255,255,0.12)' }} />
                </div>
            )}

            <div className={`flex items-center border-b border-white/[0.13] flex-shrink-0 ${collapsed ? 'justify-center py-1.5' : 'justify-between py-[5px] pl-2.5 pr-1.5'}`}>
                {!collapsed && (
                    <>
                        <div className="flex items-center gap-1.5 text-[11px] font-bold tracking-[0.06em] uppercase text-on-s3">
                            <StickyNote size={12} className="text-primary" />
                            {t('notes.title')}
                            <span className="text-[11px] text-on-s3 font-normal">({notes.length})</span>
                        </div>
                        <div className="flex gap-0.5">
                            <Button
                                variant="outline"
                                title={t('notes.newNote')}
                                onClick={startNew}
                                className="h-auto w-auto rounded-[5px] border-white/[0.14] bg-white/[0.07] p-1"
                            >
                                <Plus size={12} />
                            </Button>
                            <Button
                                variant="ghost"
                                title={t('notes.collapse')}
                                onClick={() => setCollapsed(true)}
                                className="h-auto w-auto rounded p-[3px]"
                            >
                                <ChevronRight size={14} />
                            </Button>
                        </div>
                    </>
                )}
                {collapsed && (
                    <Button
                        variant="ghost"
                        title={t('notes.expand')}
                        onClick={() => setCollapsed(false)}
                        className="h-auto w-auto rounded p-1 text-primary hover:text-primary"
                    >
                        <ChevronLeft size={14} />
                    </Button>
                )}
            </div>

            {!collapsed && (
                <div className="flex-1 overflow-y-auto py-2 pr-2 pl-2.5 flex flex-col gap-1.5">

                    {editingId && (
                        <div
                            draggable
                            onDragStart={handleDraftDragStart}
                            title={t('notes.dragHint')}
                            className="bg-white/[0.04] border border-white/[0.16] rounded-lg py-2 px-2.5 flex-shrink-0 cursor-grab active:cursor-grabbing"
                        >
                            <input
                                ref={titleRef}
                                value={draft.title}
                                onChange={e => setDraft(p => ({ ...p, title: e.target.value }))}
                                placeholder={t('notes.titlePh')}
                                className="w-full box-border bg-surface-low border-none outline-none text-on-surface text-xs font-bold mb-1.5"
                                onKeyDown={e => { if (e.key === 'Escape') cancelEdit(); }}
                            />
                            <div className="flex items-center gap-1 mb-1.5" onMouseDown={e => e.stopPropagation()}>
                                {NOTE_TYPES.map(key => (
                                    <button
                                        key={key}
                                        type="button"
                                        draggable={false}
                                        onClick={() => setDraft(p => ({ ...p, type: p.type === key ? null : key }))}
                                        title={t(`sev.${key}`)}
                                        aria-pressed={draft.type === key}
                                        className={`sev-dot ${SEV_CSS[key]} w-3.5 h-3.5 rounded-full flex-shrink-0 transition-all ${
                                            draft.type === key ? 'ring-2 ring-offset-1 ring-offset-surface-high ring-white/70 scale-110' : 'opacity-45 hover:opacity-80'
                                        }`}
                                    />
                                ))}
                                {draft.type && (
                                    <span className="text-[9px] font-bold uppercase tracking-[0.05em] text-on-s3 ml-0.5">
                                        {t(`sev.${draft.type}`)}
                                    </span>
                                )}
                            </div>
                            <Textarea
                                value={draft.content}
                                onChange={e => setDraft(p => ({ ...p, content: e.target.value }))}
                                placeholder={t('notes.contentPh')}
                                rows={5}
                                className="min-h-0 text-[11px] leading-[1.55] font-mono py-1.5 px-2"
                            />
                            <div className="flex gap-1.5 mt-[7px]">
                                <Button variant="action" size="sm" onClick={saveNote} className="flex-1 h-auto py-[5px] text-[11px]">
                                    <Check size={11} /> {t('common.save')}
                                </Button>
                                <Button
                                    variant="outline" size="sm" onClick={moveDraftToField}
                                    disabled={!draft.content.trim() && !draft.title.trim()}
                                    title={t('notes.moveToField')}
                                    className="h-auto py-[5px] px-2 text-[11px] border-primary/40 text-primary hover:bg-primary-action/10"
                                >
                                    <Send size={11} />
                                </Button>
                                <Button variant="outline" size="sm" onClick={cancelEdit} className="h-auto py-[5px] px-2 text-[11px]">
                                    <X size={11} />
                                </Button>
                            </div>
                        </div>
                    )}

                    {notes.length === 0 && !editingId && (
                        <div className="text-center text-on-s3 text-[11px] mt-6 whitespace-pre-line">
                            {t('notes.empty')}
                        </div>
                    )}

                    {notes.map(note => (
                        <div
                            key={note.id}
                            draggable={canPromote(note)}
                            onDragStart={e => handleNoteDragStart(e, note)}
                            title={canPromote(note) ? t('notes.dragHint') : undefined}
                            className={`rounded-lg transition-colors duration-150 ${editingId === note.id
                                ? 'hidden bg-surface-low border border-transparent p-0 cursor-default'
                                : 'block bg-white/[0.03] border border-white/[0.13] py-2 px-2.5 cursor-pointer'
                                }`}
                            onClick={() => {
                                if (editingId !== null) return;
                                if (window.getSelection()?.toString()) return;
                                startEdit(note);
                            }}
                        >
                            <div className="flex items-start justify-between gap-1.5 mb-[3px]">
                                <span className="flex items-center gap-1.5 overflow-hidden flex-1">
                                    {note.type && (
                                        <span
                                            title={t(`sev.${note.type}`)}
                                            className={`sev-dot ${SEV_CSS[note.type]} w-2 h-2 flex-shrink-0`}
                                        />
                                    )}
                                    <span className="text-xs font-bold text-on-surface overflow-hidden text-ellipsis whitespace-nowrap">
                                        {note.title || t('notes.noTitle')}
                                    </span>
                                </span>
                                <div className="flex gap-0.5 flex-shrink-0">
                                    {canPromote(note) && (
                                        <Button
                                            variant="ghost"
                                            title={t('notes.promoteToFinding')}
                                            onClick={e => promoteNote(note, e)}
                                            className="h-auto w-auto rounded p-0.5 text-primary opacity-60 hover:text-primary hover:opacity-100"
                                        >
                                            <ArrowRightCircle size={10} />
                                        </Button>
                                    )}
                                    <Button
                                        variant="ghost"
                                        title={t('common.edit')}
                                        onClick={e => { e.stopPropagation(); startEdit(note); }}
                                        className="h-auto w-auto rounded p-0.5"
                                    >
                                        <Pencil size={10} />
                                    </Button>
                                    <Button
                                        variant="ghost"
                                        title={t('common.delete')}
                                        onClick={e => deleteNote(note.id, e)}
                                        className="h-auto w-auto rounded p-0.5 text-sev-high opacity-60 hover:text-sev-high hover:opacity-100"
                                    >
                                        <Trash2 size={10} />
                                    </Button>
                                </div>
                            </div>
                            {note.content && (
                                <div className="text-[11px] text-on-s3 leading-[1.5] overflow-hidden line-clamp-2">
                                    {note.content}
                                </div>
                            )}
                            <div className="text-[11px] text-on-s3 mt-[5px]">{fmt(note.createdAt)}</div>
                        </div>
                    ))}
                </div>
            )}

            {collapsed && (
                <div className="flex-1 flex items-center justify-center">
                    <span className="text-[9px] font-bold tracking-[0.12em] uppercase text-on-s3 [writing-mode:vertical-rl] rotate-180">
                        {t('notes.title')} {notes.length > 0 ? `(${notes.length})` : ''}
                    </span>
                </div>
            )}
        </div>
    );
}
