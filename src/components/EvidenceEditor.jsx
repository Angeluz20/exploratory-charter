import { useState, useRef, useEffect } from 'react';
import { Upload, Type, Eye, Trash2, X, FileText, Play, ChevronLeft, ChevronRight, Video, ImageOff } from 'lucide-react';
import { Button } from './ui/button';
import { Textarea } from './ui/textarea';
import { Input } from './ui/input';

const MAX_FILE_SIZE = 20 * 1024 * 1024;

export function useEvidenceEditor({ evidence, onChange, showToast, t }) {
    const [isDragging, setIsDragging] = useState(false);
    const [lightboxIdx, setLightboxIdx] = useState(null);
    const [showTextInput, setShowTextInput] = useState(false);
    const [textNoteDraft, setTextNoteDraft] = useState('');
    const [isRecording, setIsRecording] = useState(false);
    const [recordingSeconds, setRecordingSeconds] = useState(0);
    const fileRef = useRef(null);
    const mediaRecorderRef = useRef(null);
    const mediaStreamRef = useRef(null);
    const recordingChunksRef = useRef([]);
    const recordingTimerRef = useRef(null);

    const processFiles = (files) => {
        files.forEach(file => {
            if (!file.type.startsWith('image/') && !file.type.startsWith('video/')) return;
            if (file.size > MAX_FILE_SIZE) { showToast?.(`${file.name} excede 20 MB`); return; }
            const reader = new FileReader();
            reader.onload = (ev) => {
                onChange(prev => [...prev, { name: file.name, type: file.type, dataUrl: ev.target.result, size: file.size, label: '' }]);
            };
            reader.readAsDataURL(file);
        });
    };

    const handleFileInput = (e) => { processFiles(Array.from(e.target.files)); e.target.value = ''; };
    const handleDragOver  = (e) => { e.preventDefault(); setIsDragging(true); };
    const handleDragLeave = ()  => setIsDragging(false);
    const handleDrop      = (e) => { e.preventDefault(); setIsDragging(false); processFiles(Array.from(e.dataTransfer.files)); };

    const handlePaste = (e) => {
        const items = Array.from(e.clipboardData?.items || []);
        const files = items
            .filter(item => item.kind === 'file' && item.type.startsWith('image/'))
            .map(item => item.getAsFile())
            .filter(Boolean);
        if (files.length) {
            e.preventDefault();
            processFiles(files);
            showToast?.(t('bug.pasted', { count: files.length }));
        }
    };

    const addTextNote = (content) => {
        if (!content.trim()) return;
        onChange(prev => [...prev, { type: 'text/plain', name: t('bug.textNoteName'), content: content.trim(), label: '' }]);
        setTextNoteDraft('');
        setShowTextInput(false);
    };
    const cancelTextNote = () => { setTextNoteDraft(''); setShowTextInput(false); };

    const updateCaption  = (i, label) => onChange(prev => prev.map((ev, k) => k === i ? { ...ev, label } : ev));
    const removeEvidence = (i) => {
        onChange(prev => prev.filter((_, k) => k !== i));
        setLightboxIdx(cur => cur === null ? null : (i === cur ? null : (i < cur ? cur - 1 : cur)));
    };

    const openLightbox  = (i) => setLightboxIdx(i);
    const closeLightbox = () => setLightboxIdx(null);
    const gotoPrev = () => setLightboxIdx(i => (i === null || !evidence.length) ? null : (i - 1 + evidence.length) % evidence.length);
    const gotoNext = () => setLightboxIdx(i => (i === null || !evidence.length) ? null : (i + 1) % evidence.length);

    const stopScreenRecording = () => {
        if (recordingTimerRef.current) { clearInterval(recordingTimerRef.current); recordingTimerRef.current = null; }
        if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
            mediaRecorderRef.current.stop();
        }
    };

    const startScreenRecording = async () => {
        if (!navigator.mediaDevices?.getDisplayMedia) { showToast?.(t('bug.recordingNotSupported')); return; }
        try {
            const stream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: false });
            const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp9') ? 'video/webm;codecs=vp9' : 'video/webm';
            const recorder = new MediaRecorder(stream, { mimeType });
            recordingChunksRef.current = [];
            recorder.ondataavailable = (e) => { if (e.data.size > 0) recordingChunksRef.current.push(e.data); };
            recorder.onstop = () => {
                stream.getTracks().forEach(tr => tr.stop());
                const blob = new Blob(recordingChunksRef.current, { type: mimeType });
                recordingChunksRef.current = [];
                mediaStreamRef.current = null;
                mediaRecorderRef.current = null;
                setIsRecording(false);
                setRecordingSeconds(0);
                if (blob.size > MAX_FILE_SIZE) { showToast?.(t('bug.recordingTooLarge')); return; }
                const reader = new FileReader();
                reader.onload = (ev) => {
                    onChange(prev => [...prev, {
                        name: `gravacao-${Date.now()}.webm`,
                        type: mimeType.split(';')[0],
                        dataUrl: ev.target.result,
                        size: blob.size,
                        label: '',
                    }]);
                };
                reader.readAsDataURL(blob);
            };
            stream.getVideoTracks()[0]?.addEventListener('ended', () => {
                if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') stopScreenRecording();
            });
            mediaStreamRef.current = stream;
            mediaRecorderRef.current = recorder;
            recorder.start();
            setIsRecording(true);
            setRecordingSeconds(0);
            recordingTimerRef.current = setInterval(() => setRecordingSeconds(s => s + 1), 1000);
        } catch (err) {
            if (err?.name !== 'NotAllowedError') showToast?.(t('bug.recordingError'));
        }
    };

    useEffect(() => {
        return () => {
            if (recordingTimerRef.current) clearInterval(recordingTimerRef.current);
            if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
                try { mediaRecorderRef.current.stop(); } catch {  }
            }
            mediaStreamRef.current?.getTracks().forEach(tr => tr.stop());
        };
    }, []);

    return {
        isDragging, fileRef, handleFileInput, handleDragOver, handleDragLeave, handleDrop, handlePaste,
        showTextInput, setShowTextInput, textNoteDraft, setTextNoteDraft, addTextNote, cancelTextNote,
        updateCaption, removeEvidence, lightboxIdx, openLightbox, closeLightbox, gotoPrev, gotoNext,
        isRecording, recordingSeconds, startScreenRecording, stopScreenRecording,
    };
}

export function EvidenceDropzone({ editor, t }) {
    const {
        fileRef, handleFileInput, handleDragOver, handleDragLeave, handleDrop, isDragging,
        showTextInput, setShowTextInput, textNoteDraft, setTextNoteDraft, addTextNote, cancelTextNote,
        isRecording, recordingSeconds, startScreenRecording, stopScreenRecording,
    } = editor;

    const recTime = `${String(Math.floor(recordingSeconds / 60)).padStart(2, '0')}:${String(recordingSeconds % 60).padStart(2, '0')}`;

    return (
        <div className="flex flex-col gap-2">
            <input ref={fileRef} type="file" accept="image/*,video/*" multiple hidden onChange={handleFileInput} />
            <div className="flex flex-wrap gap-2">
                <Button type="button" variant="outline" className="flex-1 min-w-[120px]" onClick={() => fileRef.current?.click()}>
                    <Upload size={14} /> {t('bug.upload')}
                </Button>
                <Button type="button" variant="outline" className="flex-1 min-w-[120px]" onClick={() => setShowTextInput(o => !o)}>
                    <Type size={14} /> {t('bug.addTextNote')}
                </Button>
                {isRecording ? (
                    <Button type="button" variant="destructive" className="flex-1 min-w-[120px]" onClick={stopScreenRecording}>
                        <span className="w-2 h-2 rounded-full bg-sev-high animate-pulse flex-shrink-0" />
                        {t('bug.stopRecording', { time: recTime })}
                    </Button>
                ) : (
                    <Button type="button" variant="outline" className="flex-1 min-w-[120px]" onClick={startScreenRecording}>
                        <Video size={14} /> {t('bug.recordScreen')}
                    </Button>
                )}
            </div>

            {showTextInput && (
                <div className="flex flex-col gap-1.5 rounded-lg border border-white/[0.13] bg-black/20 p-2.5">
                    <Textarea
                        autoFocus
                        value={textNoteDraft}
                        onChange={e => setTextNoteDraft(e.target.value)}
                        placeholder={t('bug.textNotePh')}
                        rows={3}
                        className="min-h-0 border-none bg-surface-low p-0 text-[12px] resize-y focus:shadow-none"
                    />
                    <div className="flex justify-end gap-1.5">
                        <Button type="button" variant="ghost" size="xs" onClick={cancelTextNote} className="h-auto px-2 py-1 text-on-s3 hover:text-on-surface">
                            {t('bug.cancelNote')}
                        </Button>
                        <Button
                            type="button"
                            variant="ghost"
                            size="xs"
                            onClick={() => addTextNote(textNoteDraft)}
                            disabled={!textNoteDraft.trim()}
                            className="h-auto px-2.5 py-1 font-semibold bg-primary-action/20 text-primary hover:bg-primary-action/30"
                        >
                            {t('bug.addNote')}
                        </Button>
                    </div>
                </div>
            )}

            <div
                onDragOver={handleDragOver}
                onDragLeave={handleDragLeave}
                onDrop={handleDrop}
                className={`rounded-lg border border-dashed p-3 text-center transition-colors ${isDragging ? 'border-primary-action/70 bg-primary-action/[0.08]' : 'border-white/[0.13] bg-surface/50'}`}
            >
                <div className="text-[11px] text-on-s3">{t('bug.dropHint')}</div>
            </div>
        </div>
    );
}

export function EvidenceGrid({ editor, evidence, t }) {
    const { updateCaption, removeEvidence, openLightbox } = editor;
    if (!evidence?.length) return null;

    return (
        <div className="flex flex-wrap gap-3 mt-3">
            {evidence.map((ev, i) => {
                const isMissing = (ev.type?.startsWith('image/') || ev.type?.startsWith('video/')) && !ev.dataUrl;
                const isImage = ev.type?.startsWith('image/') && !isMissing;
                const isVideo = ev.type?.startsWith('video/') && !isMissing;
                const isText = ev.type === 'text/plain';
                return (
                    <div key={i} className="flex flex-col gap-1.5" style={{ width: 160 }}>
                        <div
                            role="button"
                            tabIndex={0}
                            aria-label={`${t('bug.zoom')}: ${ev.label || ev.name}`}
                            className="group relative rounded-lg overflow-hidden border border-white/[0.13] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60"
                            style={{ width: 160, height: 120, background: 'rgba(0,0,0,0.35)' }}
                            onClick={() => openLightbox(i)}
                            onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openLightbox(i); } }}
                        >
                            {isImage && (
                                <img src={ev.dataUrl} alt={ev.name} className="w-full h-full object-cover" />
                            )}
                            {isVideo && (
                                <>
                                    <video src={ev.dataUrl} className="w-full h-full object-cover" muted />
                                    <div className="absolute inset-0 flex items-center justify-center bg-black/25">
                                        <div className="w-9 h-9 rounded-full bg-black/55 flex items-center justify-center">
                                            <Play size={16} className="text-white ml-0.5" fill="white" />
                                        </div>
                                    </div>
                                </>
                            )}
                            {isMissing && (
                                <div className="w-full h-full flex flex-col items-center justify-center gap-1.5 p-2 text-center text-on-s3">
                                    <ImageOff size={20} aria-hidden="true" />
                                    <span className="text-[11px] leading-tight">{t('bug.mediaUnavailable')}</span>
                                </div>
                            )}
                            {isText && (
                                <div className="w-full h-full flex flex-col p-2.5 gap-1.5">
                                    <FileText size={14} className="opacity-50 flex-shrink-0" />
                                    <div
                                        className="text-[11px] leading-snug opacity-60 overflow-hidden"
                                        style={{ display: '-webkit-box', WebkitLineClamp: 5, WebkitBoxOrient: 'vertical' }}
                                    >
                                        {ev.content}
                                    </div>
                                </div>
                            )}

                            <div className="absolute inset-0 bg-black/0 group-hover:bg-black/30 group-focus-within:bg-black/30 transition-colors" />
                            <div className="absolute top-1.5 right-1.5 flex gap-1 opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 transition-opacity">
                                <Button
                                    type="button"
                                    variant="ghost"
                                    size="icon"
                                    title={t('bug.zoom')}
                                    onClick={e => { e.stopPropagation(); openLightbox(i); }}
                                    className="h-6 w-6 bg-black/65 rounded-md text-white hover:bg-black/80 focus-visible:ring-2 focus-visible:ring-primary/60"
                                >
                                    <Eye size={12} />
                                </Button>
                                <Button
                                    type="button"
                                    variant="ghost"
                                    size="icon"
                                    title={t('common.remove')}
                                    onClick={e => { e.stopPropagation(); removeEvidence(i); }}
                                    className="h-6 w-6 bg-sev-high/85 rounded-md text-white hover:bg-sev-high focus-visible:ring-2 focus-visible:ring-primary/60"
                                >
                                    <Trash2 size={12} />
                                </Button>
                            </div>
                            {!isText && (
                                <div
                                    className="absolute bottom-1 left-1.5 right-1.5 text-[9px] text-white/75 truncate"
                                    style={{ textShadow: '0 1px 3px rgba(0,0,0,0.8)' }}
                                >
                                    {ev.name}
                                </div>
                            )}
                        </div>
                        <Input
                            type="text"
                            value={ev.label || ''}
                            onChange={e => updateCaption(i, e.target.value)}
                            placeholder={t('bug.caption')}
                            className="text-[11px] px-2 py-1.5 bg-white/[0.06]"
                        />
                    </div>
                );
            })}
        </div>
    );
}

export function EvidenceLightbox({ editor, evidence, t }) {
    const { lightboxIdx, closeLightbox, gotoPrev, gotoNext } = editor;

    useEffect(() => {
        if (lightboxIdx === null) return undefined;
        const onKeyDown = (e) => {
            if (e.key === 'Escape') { e.preventDefault(); closeLightbox(); }
            else if (e.key === 'ArrowLeft') { e.preventDefault(); gotoPrev(); }
            else if (e.key === 'ArrowRight') { e.preventDefault(); gotoNext(); }
        };
        document.addEventListener('keydown', onKeyDown);
        return () => document.removeEventListener('keydown', onKeyDown);
    }, [lightboxIdx, closeLightbox, gotoPrev, gotoNext]);

    if (lightboxIdx === null) return null;
    const ev = evidence?.[lightboxIdx];
    if (!ev) return null;

    const isMissing = (ev.type?.startsWith('image/') || ev.type?.startsWith('video/')) && !ev.dataUrl;
    const isImage = ev.type?.startsWith('image/') && !isMissing;
    const isVideo = ev.type?.startsWith('video/') && !isMissing;
    const isText = ev.type === 'text/plain';
    const multi = evidence.length > 1;

    return (
        <div onClick={closeLightbox} role="dialog" aria-modal="true" aria-label={t('bug.evidence')} className="fixed inset-0 bg-black/85 z-[9999] flex items-center justify-center p-6">
            <div className="flex flex-col items-center gap-3" style={{ maxWidth: 'min(90vw, 880px)' }} onClick={e => e.stopPropagation()}>
                <div className="flex items-center gap-3">
                    {multi && (
                        <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            title={t('bug.prevEvidence')}
                            aria-label={t('bug.prevEvidence')}
                            onClick={gotoPrev}
                            className="h-9 w-9 bg-white/10 rounded-full text-white hover:bg-white/20 focus-visible:ring-2 focus-visible:ring-primary/60 flex-shrink-0"
                        >
                            <ChevronLeft size={18} />
                        </Button>
                    )}

                    <div className="flex items-center justify-center rounded-lg overflow-hidden shadow-[0_0_60px_rgba(0,0,0,0.8)]" style={{ maxHeight: '70vh' }}>
                        {isImage && (
                            <img src={ev.dataUrl} alt={ev.name} className="max-w-full object-contain" style={{ maxHeight: '70vh' }} />
                        )}
                        {isVideo && (
                            <video src={ev.dataUrl} controls autoPlay className="max-w-full" style={{ maxHeight: '70vh' }} />
                        )}
                        {isMissing && (
                            <div className="bg-surface-high rounded-lg p-8 flex flex-col items-center gap-2 text-on-s3 text-center" style={{ minWidth: 320 }}>
                                <ImageOff size={32} aria-hidden="true" />
                                <span className="text-sm">{t('bug.mediaUnavailable')}</span>
                                <span className="text-xs font-mono">{ev.name}</span>
                            </div>
                        )}
                        {isText && (
                            <div
                                className="bg-surface-high rounded-lg p-6 text-[13px] leading-relaxed whitespace-pre-wrap overflow-y-auto"
                                style={{ maxHeight: '70vh', minWidth: 320, maxWidth: 700 }}
                            >
                                {ev.content}
                            </div>
                        )}
                    </div>

                    {multi && (
                        <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            title={t('bug.nextEvidence')}
                            aria-label={t('bug.nextEvidence')}
                            onClick={gotoNext}
                            className="h-9 w-9 bg-white/10 rounded-full text-white hover:bg-white/20 focus-visible:ring-2 focus-visible:ring-primary/60 flex-shrink-0"
                        >
                            <ChevronRight size={18} />
                        </Button>
                    )}
                </div>

                <div className="flex items-center gap-2 text-white/70 text-[11px]">
                    {ev.label && <span className="font-medium text-white/90">{ev.label}</span>}
                    {ev.label && multi && <span className="opacity-40">·</span>}
                    {multi && <span>{lightboxIdx + 1} {t('bug.of')} {evidence.length}</span>}
                </div>
            </div>

            <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={closeLightbox}
                title={t('common.close')}
                aria-label={t('common.close')}
                className="fixed top-4 right-4 h-9 w-9 bg-white/10 rounded-full text-white hover:bg-white/20 focus-visible:ring-2 focus-visible:ring-primary/60"
            >
                <X size={18} />
            </Button>
        </div>
    );
}
