import React, { useEffect, useRef, useState } from 'react';
import {
  AlignCenter,
  AlignJustify,
  AlignLeft,
  AlignRight,
  Bold,
  Heading2,
  Italic,
  List,
  ListOrdered,
  Pilcrow,
  Quote,
  Redo2,
  RemoveFormatting,
  Underline,
  Undo2,
} from 'lucide-react';
import { sanitizeRichHtml, stripHtml } from '../../utils/security';

interface RichTextEditorProps {
  value: string;
  onChange: (html: string) => void;
  placeholder?: string;
}

interface ActiveFormats {
  bold: boolean;
  italic: boolean;
  underline: boolean;
  unorderedList: boolean;
  orderedList: boolean;
  justifyLeft: boolean;
  justifyCenter: boolean;
  justifyRight: boolean;
  justifyFull: boolean;
  blockTag: string;
}

const DEFAULT_FORMATS: ActiveFormats = {
  bold: false,
  italic: false,
  underline: false,
  unorderedList: false,
  orderedList: false,
  justifyLeft: false,
  justifyCenter: false,
  justifyRight: false,
  justifyFull: false,
  blockTag: 'p',
};

export function RichTextEditor({
  value,
  onChange,
  placeholder = 'Tulis isi berita secara langsung di sini...',
}: RichTextEditorProps) {
  const editorRef = useRef<HTMLDivElement>(null);
  const lastEmittedRef = useRef<string | null>(null);
  const [formats, setFormats] = useState<ActiveFormats>(DEFAULT_FORMATS);

  const normalizedValue = sanitizeRichHtml(value || '');
  const isEmpty = stripHtml(normalizedValue).length === 0;

  useEffect(() => {
    const el = editorRef.current;
    if (!el) return;
    if (lastEmittedRef.current === normalizedValue && el.innerHTML === normalizedValue) {
      return;
    }
    if (el.innerHTML !== normalizedValue) {
      el.innerHTML = normalizedValue;
    }
    lastEmittedRef.current = normalizedValue;
  }, [normalizedValue]);

  const refreshActiveFormats = () => {
    const el = editorRef.current;
    if (!el || typeof document === 'undefined') return;
    const selection = document.getSelection();
    if (!selection || selection.rangeCount === 0) return;
    if (!el.contains(selection.anchorNode)) return;

    try {
      const rawBlock = String(document.queryCommandValue('formatBlock') || '')
        .toLowerCase()
        .replace(/[<>]/g, '');
      setFormats({
        bold: document.queryCommandState('bold'),
        italic: document.queryCommandState('italic'),
        underline: document.queryCommandState('underline'),
        unorderedList: document.queryCommandState('insertUnorderedList'),
        orderedList: document.queryCommandState('insertOrderedList'),
        justifyLeft: document.queryCommandState('justifyLeft'),
        justifyCenter: document.queryCommandState('justifyCenter'),
        justifyRight: document.queryCommandState('justifyRight'),
        justifyFull: document.queryCommandState('justifyFull'),
        blockTag: rawBlock || 'p',
      });
    } catch {
      // Ignore queryCommand errors in unsupported selections
    }
  };

  useEffect(() => {
    const handleSelectionChange = () => refreshActiveFormats();
    document.addEventListener('selectionchange', handleSelectionChange);
    return () => document.removeEventListener('selectionchange', handleSelectionChange);
  }, []);

  const syncFromDom = () => {
    const el = editorRef.current;
    if (!el) return;
    const sanitized = sanitizeRichHtml(el.innerHTML);
    const nextHtml = stripHtml(sanitized).length === 0 ? '' : sanitized;
    lastEmittedRef.current = nextHtml;
    onChange(nextHtml);
    refreshActiveFormats();
  };

  const ensureParagraphSeparator = () => {
    try {
      document.execCommand('defaultParagraphSeparator', false, 'p');
    } catch {
      // Abaikan jika browser tidak mendukung defaultParagraphSeparator
    }
  };

  const exec = (cmd: string, arg?: string) => {
    const el = editorRef.current;
    if (!el) return;
    el.focus();
    ensureParagraphSeparator();
    document.execCommand(cmd, false, arg);
    syncFromDom();
  };

  const toolbarBtnClass = (active = false) =>
    `p-1.5 rounded transition-colors ${
      active
        ? 'bg-[#0F294A] text-white dark:bg-[#2563EB]'
        : 'text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700'
    }`;

  return (
    <div className="border border-slate-200 dark:border-slate-700 rounded-lg overflow-hidden bg-white dark:bg-slate-900">
      <div
        role="toolbar"
        aria-label="Alat format penulisan berita"
        className="flex flex-wrap items-center gap-1 px-3 py-2 border-b border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70"
      >
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => exec('formatBlock', '<p>')}
          title="Paragraf Normal"
          aria-label="Paragraf Normal"
          className={toolbarBtnClass(formats.blockTag === 'p' || formats.blockTag === 'div')}
        >
          <Pilcrow className="w-4 h-4" />
        </button>
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => exec('formatBlock', formats.blockTag === 'h3' ? '<p>' : '<h3>')}
          title="Subjudul"
          aria-label="Subjudul"
          className={toolbarBtnClass(formats.blockTag === 'h3')}
        >
          <Heading2 className="w-4 h-4" />
        </button>
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => exec('formatBlock', formats.blockTag === 'blockquote' ? '<p>' : '<blockquote>')}
          title="Kutipan"
          aria-label="Kutipan"
          className={toolbarBtnClass(formats.blockTag === 'blockquote')}
        >
          <Quote className="w-4 h-4" />
        </button>

        <span className="h-4 w-px bg-slate-200 dark:bg-slate-700 mx-1" aria-hidden="true" />

        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => exec('bold')}
          title="Tebal (Ctrl+B)"
          aria-label="Tebal"
          className={toolbarBtnClass(formats.bold)}
        >
          <Bold className="w-4 h-4" />
        </button>
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => exec('italic')}
          title="Miring (Ctrl+I)"
          aria-label="Miring"
          className={toolbarBtnClass(formats.italic)}
        >
          <Italic className="w-4 h-4" />
        </button>
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => exec('underline')}
          title="Garis Bawah (Ctrl+U)"
          aria-label="Garis Bawah"
          className={toolbarBtnClass(formats.underline)}
        >
          <Underline className="w-4 h-4" />
        </button>

        <span className="h-4 w-px bg-slate-200 dark:bg-slate-700 mx-1" aria-hidden="true" />

        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => exec('insertUnorderedList')}
          title="Daftar Poin"
          aria-label="Daftar Poin"
          className={toolbarBtnClass(formats.unorderedList)}
        >
          <List className="w-4 h-4" />
        </button>
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => exec('insertOrderedList')}
          title="Daftar Bernomor"
          aria-label="Daftar Bernomor"
          className={toolbarBtnClass(formats.orderedList)}
        >
          <ListOrdered className="w-4 h-4" />
        </button>

        <span className="h-4 w-px bg-slate-200 dark:bg-slate-700 mx-1" aria-hidden="true" />

        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => exec('justifyLeft')}
          title="Rata Kiri"
          aria-label="Rata Kiri"
          className={toolbarBtnClass(formats.justifyLeft)}
        >
          <AlignLeft className="w-4 h-4" />
        </button>
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => exec('justifyCenter')}
          title="Rata Tengah"
          aria-label="Rata Tengah"
          className={toolbarBtnClass(formats.justifyCenter)}
        >
          <AlignCenter className="w-4 h-4" />
        </button>
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => exec('justifyRight')}
          title="Rata Kanan"
          aria-label="Rata Kanan"
          className={toolbarBtnClass(formats.justifyRight)}
        >
          <AlignRight className="w-4 h-4" />
        </button>
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => exec('justifyFull')}
          title="Rata Kanan-Kiri (Justify)"
          aria-label="Rata Kanan-Kiri"
          className={toolbarBtnClass(formats.justifyFull)}
        >
          <AlignJustify className="w-4 h-4" />
        </button>

        <span className="h-4 w-px bg-slate-200 dark:bg-slate-700 mx-1" aria-hidden="true" />

        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => exec('undo')}
          title="Urungkan (Undo)"
          aria-label="Urungkan"
          className={toolbarBtnClass(false)}
        >
          <Undo2 className="w-4 h-4" />
        </button>
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => exec('redo')}
          title="Ulangi (Redo)"
          aria-label="Ulangi"
          className={toolbarBtnClass(false)}
        >
          <Redo2 className="w-4 h-4" />
        </button>
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => exec('removeFormat')}
          title="Bersihkan Format Teks"
          aria-label="Bersihkan Format Teks"
          className={toolbarBtnClass(false)}
        >
          <RemoveFormatting className="w-4 h-4" />
        </button>
      </div>

      <div className="relative">
        {isEmpty && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute top-4 left-4 right-4 text-sm text-slate-400 dark:text-slate-500 select-none"
          >
            {placeholder}
          </div>
        )}
        <div
          ref={editorRef}
          contentEditable
          suppressContentEditableWarning
          role="textbox"
          aria-multiline="true"
          aria-label="Isi Berita"
          onFocus={ensureParagraphSeparator}
          onInput={syncFromDom}
          onKeyUp={refreshActiveFormats}
          onMouseUp={refreshActiveFormats}
          className="min-h-[220px] max-h-[420px] overflow-y-auto p-4 text-sm leading-relaxed text-slate-800 dark:text-slate-100 focus:outline-none [&_h3]:text-base [&_h3]:font-bold [&_h3]:mt-3 [&_h3]:mb-1.5 [&_p]:mb-2 [&_ul]:list-disc [&_ul]:pl-5 [&_ul]:mb-2 [&_ol]:list-decimal [&_ol]:pl-5 [&_ol]:mb-2 [&_blockquote]:border-l-4 [&_blockquote]:border-[#2563EB] [&_blockquote]:pl-3 [&_blockquote]:italic [&_blockquote]:text-slate-600 dark:[&_blockquote]:text-slate-300 [&_blockquote]:my-2"
        />
      </div>
    </div>
  );
}
