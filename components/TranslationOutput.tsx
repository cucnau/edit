
import React, { useState, useEffect, useLayoutEffect, useRef, useMemo, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { TranslationResponse, TranslationSegment, VocabItem, CustomTerm, Character, TextShortcut } from '../types';
import { Copy, TableProperties, FileText, Check, Info, X, Users, ClipboardList, CheckCircle2, FileDown, BookOpen, Undo2, Redo2, Search, Maximize2, Minimize2, ChevronLeft, ChevronRight, Loader2, Pencil, Trash2, Plus, UserPlus, SlidersHorizontal, MoreVertical, RefreshCw, ListFilter, ArrowDown, ScrollText, History } from 'lucide-react';
import { vietphraseEngine, LacVietLookupResult } from '../services/vietphraseService';
import { checkAndApplyShortcut, formatWithCaseMatch, getStoredShortcuts, isShortcutsEnabled } from '../services/shortcutService';
import { convertToSmartQuotes, cleanTextArtifacts, formatDictionaryDefinition, cleanMeaningForVocab } from '../services/textUtils';
import { deleteFirestoreDoc } from '../services/firestoreService';
import { db } from '../services/db';

interface TranslationOutputProps {
  data: TranslationResponse;
  chapterTitle?: string;
  customTerms?: CustomTerm[];
  characters?: Character[];
  completedSegments?: number[];
  onUpdateSegment?: (index: number, newNatural: string) => void;
  onUpdateAllSegments?: (newNaturals: string[]) => void;
  onUpdateSegmentData?: (index: number, updated: Partial<TranslationSegment>) => void;
  onDeleteSegment?: (index: number) => void;
  onToggleComplete?: (index: number) => void;
  onSaveChapter?: (name: string) => void;
  existingChapterNames?: string[];
  onUndo?: () => void;
  onRedo?: () => void;
  canUndo?: boolean;
  canRedo?: boolean;
  isFocusMode?: boolean;
  onToggleFocusMode?: () => void;
  onUpdateTerms?: (terms: CustomTerm[]) => void;
  onUpdateCharacters?: (characters: Character[]) => void;
  currentNovelId?: string;
  onOpenDictionary?: () => void;
  onOpenWorldInfo?: () => void;
  onOpenQuickContext?: () => void;
  onOpenVersionHistory?: () => void;
  versionCount?: number;
}

const escapeRegExp = (string: string) => {
  return string.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

const DIACRITIC_CLASSES_LOWER: Record<string, string> = {
  'a': '[aàáảãạăằắẳẵặâầấẩẫậ]',
  'e': '[eèéẻẽẹêềếểễệ]',
  'i': '[iìíỉĩị]',
  'o': '[oòóỏõọôồốổỗộơờớởỡợ]',
  'u': '[uùúủũụưừứửữự]',
  'y': '[yỳýỷỹỵ]',
  'd': '[dđ]'
};

const DIACRITIC_CLASSES_UPPER: Record<string, string> = {
  'A': '[AÀÁẢÃẠĂẰẮ|ẲẴẶÂẦẤẨẪẬ]',
  'E': '[EÈÉẺẼẸÊỀẾỂỄỆ]',
  'I': '[IÌÍỈĨỊ]',
  'O': '[OÒÓỎÕỌÔỒỐỔỖỘƠỜỚỞỠỢ]',
  'U': '[UÙÚỦŨỤƯỪỨỬỮỰ]',
  'Y': '[YỲÝỶỸỴ]',
  'D': '[DĐ]'
};

const toBaseVietnamese = (str: string): string => {
  return str
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D');
};

const getDiacriticRegexClass = (char: string, matchCase: boolean): string => {
  if (!matchCase) {
    const lower = char.toLowerCase();
    return DIACRITIC_CLASSES_LOWER[lower] || escapeRegExp(char);
  } else {
    if (DIACRITIC_CLASSES_UPPER[char]) {
      return DIACRITIC_CLASSES_UPPER[char];
    }
    if (DIACRITIC_CLASSES_LOWER[char]) {
      return DIACRITIC_CLASSES_LOWER[char];
    }
    return escapeRegExp(char);
  }
};

const buildSearchRegex = (findText: string, matchCase: boolean, matchDiacritics: boolean): RegExp | null => {
  if (!findText) return null;
  try {
    if (matchDiacritics) {
      return new RegExp(escapeRegExp(findText), matchCase ? 'g' : 'gi');
    } else {
      const baseText = toBaseVietnamese(findText);
      let regexPattern = '';
      for (let i = 0; i < baseText.length; i++) {
        regexPattern += getDiacriticRegexClass(baseText[i], matchCase);
      }
      return new RegExp(regexPattern, matchCase ? 'g' : 'gi');
    }
  } catch (e) {
    console.error("Failed to build regex", e);
    return null;
  }
};

const EditableSegment = React.memo(({ 
    text, 
    onUpdate,
    isFocusMode,
    fontSize = 15,
    findText,
    matchCase,
    matchDiacritics,
    shortcuts,
    layoutTick,
    segmentIndex,
    onEnterNext
}: { 
    text: string; 
    onUpdate: (val: string) => void;
    isFocusMode?: boolean;
    fontSize?: number;
    findText?: string;
    matchCase?: boolean;
    matchDiacritics?: boolean;
    shortcuts: TextShortcut[];
    layoutTick: number;
    segmentIndex?: number;
    onEnterNext?: () => void;
}) => {
    const [localText, setLocalText] = useState(text);
    const [isFocused, setIsFocused] = useState(false);
    const textareaRef = useRef<HTMLTextAreaElement>(null);
    const debounceTimeout = useRef<NodeJS.Timeout | null>(null);
    const isFocusedRef = useRef(false);
    const hasPendingRef = useRef(false);
    const lastCommittedRef = useRef(text);
    
    useEffect(() => {
        if (isFocusedRef.current) {
            if (hasPendingRef.current) return;
            if (text === lastCommittedRef.current) return;
        }
        lastCommittedRef.current = text;
        setLocalText(text);
    }, [text]);

    const adjustHeight = useCallback(() => {
        const el = textareaRef.current;
        if (el) {
            el.style.height = '0px';
            el.style.height = `${el.scrollHeight}px`;
        }
    }, []);

    useLayoutEffect(() => {
        adjustHeight();
    }, [localText, isFocusMode, fontSize, isFocused, layoutTick, adjustHeight]);

    const commitUpdate = (val: string) => {
        hasPendingRef.current = false;
        lastCommittedRef.current = val.replace(/\n+$/, "");
        onUpdate(val);
    };

    const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
        // Phím tắt ngầm: Nhấn Enter (không kèm Shift) để lưu, đánh dấu hoàn thành và nhảy sang đoạn tiếp theo
        if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            let currentVal = e.currentTarget.value;
            const { replaced, newText } = checkAndApplyShortcut(e.currentTarget, shortcuts, '\n');
            if (replaced) {
                currentVal = newText;
                setLocalText(newText);
                adjustHeight();
            }
            if (debounceTimeout.current) {
                clearTimeout(debounceTimeout.current);
            }
            commitUpdate(currentVal);
            if (onEnterNext) {
                onEnterNext();
            }
            return;
        }

        const triggerKeys = [' ', 'Enter', 'Tab', ',', '.', '?', '!', ';', ':'];
        if (triggerKeys.includes(e.key)) {
            const triggerChar = e.key === 'Tab' ? '\t' : (e.key === 'Enter' ? '\n' : e.key);
            const { replaced, newText } = checkAndApplyShortcut(e.currentTarget, shortcuts, triggerChar);
            if (replaced) {
                e.preventDefault();
                setLocalText(newText);
                adjustHeight();
                hasPendingRef.current = true;
                if (debounceTimeout.current) {
                    clearTimeout(debounceTimeout.current);
                }
                debounceTimeout.current = setTimeout(() => {
                    commitUpdate(newText);
                }, 200);
            }
        }
    };

    const handleChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
        const val = e.target.value;
        const converted = convertToSmartQuotes(val);
        setLocalText(converted);
        hasPendingRef.current = true;

        if (debounceTimeout.current) {
            clearTimeout(debounceTimeout.current);
        }
        debounceTimeout.current = setTimeout(() => {
            commitUpdate(converted);
        }, 450);
    };

    const handleBlur = (e: React.FocusEvent<HTMLTextAreaElement>) => {
        isFocusedRef.current = false;
        setIsFocused(false);
        if (debounceTimeout.current) {
            clearTimeout(debounceTimeout.current);
        }
        commitUpdate(convertToSmartQuotes(e.target.value));
    };

    const handleFocus = () => {
        isFocusedRef.current = true;
        setIsFocused(true);
    };

    const regex = useMemo(
        () => (findText ? buildSearchRegex(findText, matchCase ?? false, matchDiacritics ?? true) : null),
        [findText, matchCase, matchDiacritics]
    );
    const hasSearchMatch = useMemo(() => {
        if (!regex) return false;
        regex.lastIndex = 0;
        return regex.test(localText);
    }, [regex, localText]);

    const renderSearchTextHighlight = (plainText: string) => {
        if (!plainText) return "";
        if (!regex) return plainText;
        const searchRegex = regex;

        const parts = plainText.split(searchRegex);
        const matches = plainText.match(searchRegex) || [];

        let matchIdx = 0;
        return parts.map((part, idx) => {
            if (idx > 0) {
                const matched = matches[matchIdx++];
                return (
                    <React.Fragment key={idx}>
                        <mark className="bg-[#F3D598]/70 text-[#2B1D18] font-medium px-0.5 rounded-xs">
                            {matched}
                        </mark>
                        {part}
                    </React.Fragment>
                );
            }
            return part;
        });
    };

    if (findText && hasSearchMatch && !isFocused) {
        return (
            <div 
                onClick={() => {
                    const sel = window.getSelection();
                    if (sel && !sel.isCollapsed && sel.toString().trim().length > 0) return;
                    setIsFocused(true);
                    setTimeout(() => textareaRef.current?.focus(), 20);
                }}
                className="w-full bg-transparent border-none p-0 text-[#2B1D18] leading-[1.25] m-0 block whitespace-pre-wrap break-words min-h-[1.25em] cursor-text"
                style={{ fontSize: `${fontSize}px`, fontWeight: 400, display: 'block', margin: 0 }}
            >
                {renderSearchTextHighlight(localText)}
            </div>
        );
    }

    return (
        <textarea
            ref={textareaRef}
            data-segment-index={segmentIndex}
            value={localText}
            onChange={handleChange}
            onKeyDown={handleKeyDown}
            onBlur={handleBlur}
            onFocus={handleFocus}
            className="w-full bg-transparent border-none outline-none resize-none overflow-hidden p-0 text-[#2B1D18] leading-[1.25] focus:ring-0 m-0 block whitespace-normal min-h-0"
            style={{ fontSize: `${fontSize}px`, fontWeight: 400, display: 'block', margin: 0 }}
            rows={1}
            spellCheck={false}
        />
    );
});

const EditableRawSegment = React.memo(({
  source,
  segmentIndex,
  onUpdate,
  isFocusMode,
  fontSize = 14.5,
  renderedNode,
  focusSeq,
  layoutTick,
}: {
  source: string;
  segmentIndex?: number;
  onUpdate: (val: string) => void;
  isFocusMode?: boolean;
  fontSize?: number;
  renderedNode: React.ReactNode;
  focusSeq?: number;
  layoutTick: number;
}) => {
  const [localVal, setLocalVal] = useState(source);
  const [isFocused, setIsFocused] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const debounceTimer = useRef<NodeJS.Timeout | null>(null);
  const isFocusedRef = useRef(false);
  const hasPendingRef = useRef(false);

  useEffect(() => {
    if (isFocusedRef.current && hasPendingRef.current) return;
    setLocalVal(source);
  }, [source]);

  const adjustHeight = useCallback(() => {
    const el = textareaRef.current;
    if (el) {
      el.style.height = '0px';
      el.style.height = `${el.scrollHeight}px`;
    }
  }, []);

  useEffect(() => {
    if (!focusSeq) return;
    isFocusedRef.current = true;
    setIsFocused(true);
    const timer = setTimeout(() => {
      if (textareaRef.current) {
        textareaRef.current.focus();
        textareaRef.current.setSelectionRange(textareaRef.current.value.length, textareaRef.current.value.length);
        adjustHeight();
      }
    }, 30);
    return () => clearTimeout(timer);
  }, [focusSeq, adjustHeight]);

  useLayoutEffect(() => {
    if (isFocused) {
      adjustHeight();
    }
  }, [localVal, isFocusMode, fontSize, isFocused, layoutTick, adjustHeight]);

  const handleChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const val = e.target.value;
    setLocalVal(val);
    hasPendingRef.current = true;
    if (debounceTimer.current) clearTimeout(debounceTimer.current);
    debounceTimer.current = setTimeout(() => {
      hasPendingRef.current = false;
      onUpdate(val);
    }, 450);
  };

  const handleBlur = (e: React.FocusEvent<HTMLTextAreaElement>) => {
    isFocusedRef.current = false;
    hasPendingRef.current = false;
    setIsFocused(false);
    if (debounceTimer.current) clearTimeout(debounceTimer.current);
    onUpdate(e.target.value);
  };

  if (!isFocused) {
    return (
      <div
        data-raw-container={segmentIndex}
        className="w-full bg-transparent border-none p-0 text-[#2B1D18] font-serif-sc leading-[1.25] m-0 whitespace-normal break-words select-text min-h-[1.25em]"
        style={{ fontSize: `${fontSize}px` }}
        title="Quét chọn bôi đen để tra từ (Dùng menu 3 chấm hoặc chuột phải để sửa câu gốc)"
      >
        {renderedNode}
      </div>
    );
  }

  return (
    <textarea
      ref={textareaRef}
      data-raw-index={segmentIndex}
      value={localVal}
      onChange={handleChange}
      onKeyDown={(e) => {
        if (e.key === 'Enter' && !e.shiftKey) {
          e.preventDefault();
          e.currentTarget.blur();
        } else if (e.key === 'Escape') {
          e.preventDefault();
          setIsFocused(false);
        }
      }}
      onBlur={handleBlur}
      placeholder="(trống)"
      rows={1}
      spellCheck={false}
      autoFocus
      style={{ fontSize: `${fontSize}px` }}
      className="w-full border border-[#8F5E24]/50 rounded-md outline-none resize-none overflow-hidden p-1 text-[#2B1D18] font-serif-sc leading-[1.25] focus:ring-1 focus:ring-[#8F5E24] m-0 block whitespace-normal min-h-0 bg-[#FFFEFA]"
    />
  );
});

const EditableVpSegment = React.memo(({
  quick,
  segmentIndex,
  onUpdate,
  isFocusMode,
  fontSize = 10,
  focusSeq,
  layoutTick,
}: {
  quick: string;
  segmentIndex?: number;
  onUpdate: (val: string) => void;
  isFocusMode?: boolean;
  fontSize?: number;
  focusSeq?: number;
  layoutTick: number;
}) => {
  const [localVal, setLocalVal] = useState(quick);
  const [isFocused, setIsFocused] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const debounceTimer = useRef<NodeJS.Timeout | null>(null);
  const isFocusedRef = useRef(false);
  const hasPendingRef = useRef(false);

  useEffect(() => {
    if (isFocusedRef.current && hasPendingRef.current) return;
    setLocalVal(quick);
  }, [quick]);

  const adjustHeight = useCallback(() => {
    const el = textareaRef.current;
    if (el) {
      el.style.height = '0px';
      el.style.height = `${el.scrollHeight}px`;
    }
  }, []);

  useEffect(() => {
    if (!focusSeq) return;
    isFocusedRef.current = true;
    setIsFocused(true);
    const timer = setTimeout(() => {
      if (textareaRef.current) {
        textareaRef.current.focus();
        textareaRef.current.setSelectionRange(textareaRef.current.value.length, textareaRef.current.value.length);
        adjustHeight();
      }
    }, 30);
    return () => clearTimeout(timer);
  }, [focusSeq, adjustHeight]);

  useLayoutEffect(() => {
    if (isFocused) {
      adjustHeight();
    }
  }, [localVal, isFocusMode, fontSize, isFocused, layoutTick, adjustHeight]);

  const handleChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const val = e.target.value;
    setLocalVal(val);
    hasPendingRef.current = true;
    if (debounceTimer.current) clearTimeout(debounceTimer.current);
    debounceTimer.current = setTimeout(() => {
      hasPendingRef.current = false;
      onUpdate(val);
    }, 450);
  };

  const handleBlur = (e: React.FocusEvent<HTMLTextAreaElement>) => {
    isFocusedRef.current = false;
    hasPendingRef.current = false;
    setIsFocused(false);
    if (debounceTimer.current) clearTimeout(debounceTimer.current);
    onUpdate(e.target.value);
  };

  if (!isFocused) {
    return (
      <div
        data-vp-container={segmentIndex}
        className="w-full bg-transparent border-none p-0 text-[#7C655A] opacity-85 hover:opacity-100 leading-[1.15] not-italic font-normal m-0 whitespace-normal break-words select-text min-h-[1.15em]"
        style={{ fontStyle: 'normal', fontSize: `${fontSize}px` }}
        title="Vietphrase đối chiếu (Dùng menu 3 chấm hoặc chuột phải để sửa)"
      >
        {localVal || <span className="opacity-40 text-[9px] not-italic font-normal" style={{ fontStyle: 'normal' }}>(Chưa có Vietphrase)</span>}
      </div>
    );
  }

  return (
    <textarea
      ref={textareaRef}
      data-vp-index={segmentIndex}
      value={localVal}
      onChange={handleChange}
      onKeyDown={(e) => {
        if (e.key === 'Enter' && !e.shiftKey) {
          e.preventDefault();
          e.currentTarget.blur();
        } else if (e.key === 'Escape') {
          e.preventDefault();
          setIsFocused(false);
        }
      }}
      onBlur={handleBlur}
      placeholder="(Chưa có Vietphrase)"
      rows={1}
      spellCheck={false}
      autoFocus
      style={{ fontStyle: 'normal', fontSize: `${fontSize}px` }}
      className="w-full border border-[#8F5E24]/50 rounded-md outline-none resize-none overflow-hidden p-1 text-[#5C4338] opacity-100 leading-[1.15] not-italic font-normal focus:ring-1 focus:ring-[#8F5E24] m-0 block whitespace-normal min-h-0 placeholder:opacity-50 bg-[#FFFEFA]"
    />
  );
});

const EditableDeeplSegment = React.memo(({
  deepl,
  segmentIndex,
  onUpdate,
  isFocusMode,
  fontSize = 8.5,
  focusSeq,
  layoutTick,
}: {
  deepl: string;
  segmentIndex?: number;
  onUpdate: (val: string) => void;
  isFocusMode?: boolean;
  fontSize?: number;
  focusSeq?: number;
  layoutTick: number;
}) => {
  const [localVal, setLocalVal] = useState(deepl);
  const [isFocused, setIsFocused] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const debounceTimer = useRef<NodeJS.Timeout | null>(null);
  const isFocusedRef = useRef(false);
  const hasPendingRef = useRef(false);

  useEffect(() => {
    if (isFocusedRef.current && hasPendingRef.current) return;
    setLocalVal(deepl);
  }, [deepl]);

  const adjustHeight = useCallback(() => {
    const el = textareaRef.current;
    if (el) {
      el.style.height = '0px';
      el.style.height = `${el.scrollHeight}px`;
    }
  }, []);

  useEffect(() => {
    if (!focusSeq) return;
    isFocusedRef.current = true;
    setIsFocused(true);
    const timer = setTimeout(() => {
      if (textareaRef.current) {
        textareaRef.current.focus();
        textareaRef.current.setSelectionRange(textareaRef.current.value.length, textareaRef.current.value.length);
        adjustHeight();
      }
    }, 30);
    return () => clearTimeout(timer);
  }, [focusSeq, adjustHeight]);

  useLayoutEffect(() => {
    if (isFocused) {
      adjustHeight();
    }
  }, [localVal, isFocusMode, fontSize, isFocused, layoutTick, adjustHeight]);

  const handleChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const val = e.target.value;
    setLocalVal(val);
    hasPendingRef.current = true;
    if (debounceTimer.current) clearTimeout(debounceTimer.current);
    debounceTimer.current = setTimeout(() => {
      hasPendingRef.current = false;
      onUpdate(val);
    }, 450);
  };

  const handleBlur = (e: React.FocusEvent<HTMLTextAreaElement>) => {
    isFocusedRef.current = false;
    hasPendingRef.current = false;
    setIsFocused(false);
    if (debounceTimer.current) clearTimeout(debounceTimer.current);
    onUpdate(e.target.value);
  };

  if (!isFocused) {
    return (
      <div
        data-deepl-container={segmentIndex}
        className="w-full bg-transparent border-none p-0 text-[#9C8A80] opacity-75 hover:opacity-100 leading-[1.15] not-italic font-normal m-0 whitespace-normal break-words select-text min-h-[1.15em] mt-0.5"
        style={{ fontStyle: 'normal', fontSize: `${fontSize}px` }}
        title="Tham khảo DeepL (Dùng menu 3 chấm hoặc chuột phải để sửa)"
      >
        {localVal || <span className="opacity-40 text-[8.5px] not-italic font-normal" style={{ fontStyle: 'normal' }}>(Chưa có GG/DL)</span>}
      </div>
    );
  }

  return (
    <textarea
      ref={textareaRef}
      data-deepl-index={segmentIndex}
      value={localVal}
      onChange={handleChange}
      onKeyDown={(e) => {
        if (e.key === 'Enter' && !e.shiftKey) {
          e.preventDefault();
          e.currentTarget.blur();
        } else if (e.key === 'Escape') {
          e.preventDefault();
          setIsFocused(false);
        }
      }}
      onBlur={handleBlur}
      placeholder="(Chưa có GG/DL)"
      rows={1}
      spellCheck={false}
      autoFocus
      style={{ fontStyle: 'normal', fontSize: `${fontSize}px` }}
      className="w-full border border-[#8F5E24]/50 rounded-md outline-none resize-none overflow-hidden p-1 text-[#7C655A] opacity-100 leading-[1.15] not-italic font-normal focus:ring-1 focus:ring-[#8F5E24] m-0 block whitespace-normal min-h-0 placeholder:opacity-50 mt-0.5 bg-[#FFFEFA]"
    />
  );
});

const renderHighlightedSourceText = (
  text: string,
  pattern: RegExp | null,
  termMap: Map<string, VocabItem & { type: 'char' | 'custom' | 'ai'; rawItem?: CustomTerm | Character | VocabItem }>,
  findText: string,
  matchCase: boolean,
  matchDiacritics: boolean,
  onVocabClick: (
    event: React.MouseEvent,
    vocab: VocabItem & { rawItem?: CustomTerm | Character | VocabItem },
    type: 'char' | 'custom' | 'ai'
  ) => void
): React.ReactNode => {
  const trimmedText = (text || "").trim();
  if (!trimmedText) return null;

  const searchRegex = findText ? buildSearchRegex(findText, matchCase, matchDiacritics) : null;

  const renderSearchTextHighlight = (plainText: string) => {
    if (!plainText) return "";
    if (!searchRegex) return plainText;

    const parts = plainText.split(searchRegex);
    const matches = plainText.match(searchRegex) || [];

    let matchIdx = 0;
    return parts.map((part, idx) => {
      if (idx > 0) {
        const matched = matches[matchIdx++];
        return (
          <React.Fragment key={idx}>
            <mark className="bg-[#F3D598]/70 text-[#2B1D18] font-semibold px-0.5 rounded-xs">
              {matched}
            </mark>
            {part}
          </React.Fragment>
        );
      }
      return part;
    });
  };

  if (!pattern) {
    if (searchRegex) {
      return <>{renderSearchTextHighlight(trimmedText)}</>;
    }
    return trimmedText;
  }

  return trimmedText.split(pattern).map((part, i) => {
    if (!part) return null;
    const match = termMap.get(part);

    if (match) {
      if (match.type === 'char') {
        return <span key={i} data-vocab-item="true" onClick={(e) => onVocabClick(e, match, 'char')} className="border-b border-dashed border-[#8F5E24] bg-[#EFE9DE] cursor-pointer hover:bg-[#E3DBD0] transition-colors rounded-xs px-0.5 text-[#2B1D18] font-bold leading-none inline-block">{part}</span>;
      } else if (match.type === 'custom') {
        return <span key={i} data-vocab-item="true" onClick={(e) => onVocabClick(e, match, 'custom')} className="border-b border-dashed border-[#8F5E24] bg-[#EFE9DE] cursor-pointer hover:bg-[#E3DBD0] transition-colors rounded-xs px-0.5 text-[#2B1D18] font-bold leading-none inline-block">{part}</span>;
      } else if (match.type === 'ai') {
        return <span key={i} data-vocab-item="true" onClick={(e) => onVocabClick(e, match, 'ai')} className="border-b border-dashed border-[#8F5E24] bg-amber-100/80 cursor-pointer hover:bg-amber-200/80 transition-colors rounded-xs px-0.5 text-[#2B1D18] font-bold leading-none inline-block">{part}</span>;
      }
    }

    if (searchRegex) {
      searchRegex.lastIndex = 0;
      if (searchRegex.test(part)) {
        return <React.Fragment key={i}>{renderSearchTextHighlight(part)}</React.Fragment>;
      }
    }

    return part;
  });
};

interface SegmentRowProps {
  idx: number;
  cleanSource: string;
  cleanNatural: string;
  cleanQuick: string;
  cleanDeepl: string;
  isDone: boolean;
  isFocusMode?: boolean;
  fontSize?: number;
  isHighlightedJump: boolean;
  isActiveSearchMatch: boolean;
  isSearchMatch: boolean;
  findText: string;
  matchCase: boolean;
  matchDiacritics: boolean;
  shortcuts: TextShortcut[];
  layoutTick: number;
  isConfirmDelete: boolean;
  pattern: RegExp | null;
  termMap: Map<string, VocabItem & { type: 'char' | 'custom' | 'ai'; rawItem?: CustomTerm | Character | VocabItem }>;
  rawFocusSeq: number;
  vpFocusSeq: number;
  deeplFocusSeq: number;
  onUpdateSegment: (index: number, val: string) => void;
  onUpdateSegmentData: (index: number, updated: Partial<TranslationSegment>) => void;
  onToggleComplete: (index: number) => void;
  onDeleteSegment: (index: number) => void;
  onSetConfirmDeleteIndex: (index: number | null) => void;
  onOpenRowMenu: (index: number, x: number, y: number) => void;
  onEnterNext: (index: number, isDone: boolean) => void;
  onVocabClick: (
    event: React.MouseEvent,
    vocab: VocabItem & { rawItem?: CustomTerm | Character | VocabItem },
    type: 'char' | 'custom' | 'ai'
  ) => void;
}

const SegmentRow = React.memo<SegmentRowProps>(({
  idx,
  cleanSource,
  cleanNatural,
  cleanQuick,
  cleanDeepl,
  isDone,
  isFocusMode,
  fontSize = 15,
  isHighlightedJump,
  isActiveSearchMatch,
  isSearchMatch,
  findText,
  matchCase,
  matchDiacritics,
  shortcuts,
  layoutTick,
  isConfirmDelete,
  pattern,
  termMap,
  rawFocusSeq,
  vpFocusSeq,
  deeplFocusSeq,
  onUpdateSegment,
  onUpdateSegmentData,
  onToggleComplete,
  onDeleteSegment,
  onSetConfirmDeleteIndex,
  onOpenRowMenu,
  onEnterNext,
  onVocabClick,
}) => {
  const editFontSize = fontSize;
  const rawFontSize = Math.max(11, fontSize - 0.5);
  const indexFontSize = Math.max(9, Math.round(fontSize * 0.63));
  const vpFontSize = Math.max(9, Math.round(fontSize * 0.67));
  const deeplFontSize = Math.max(8, Math.round((fontSize * 0.57) * 2) / 2);

  const renderedSourceNode = useMemo(
    () =>
      renderHighlightedSourceText(
        cleanSource || '(trống)',
        pattern,
        termMap,
        findText,
        matchCase,
        matchDiacritics,
        onVocabClick
      ),
    [cleanSource, pattern, termMap, findText, matchCase, matchDiacritics, onVocabClick]
  );

  const handleUpdateSource = useCallback((val: string) => onUpdateSegmentData(idx, { source: val }), [idx, onUpdateSegmentData]);
  const handleUpdateQuick = useCallback((val: string) => onUpdateSegmentData(idx, { quick: val }), [idx, onUpdateSegmentData]);
  const handleUpdateDeepl = useCallback((val: string) => onUpdateSegmentData(idx, { deepl: val }), [idx, onUpdateSegmentData]);
  const handleUpdateNatural = useCallback((val: string) => onUpdateSegment(idx, val), [idx, onUpdateSegment]);
  const handleEnterNextSelf = useCallback(() => onEnterNext(idx, isDone), [idx, isDone, onEnterNext]);

  return (
    <div
      id={`segment-row-${idx}`}
      onContextMenu={(e) => {
        if ((e.target as HTMLElement)?.tagName === 'TEXTAREA' || (e.target as HTMLElement)?.tagName === 'INPUT') {
          return;
        }
        const isTouchOrMobile = window.matchMedia?.('(pointer: coarse)').matches || window.innerWidth < 1024;
        if (isTouchOrMobile) {
          return;
        }
        e.preventDefault();
        onOpenRowMenu(idx, e.clientX, e.clientY);
      }}
      className={`flex flex-col lg:table-row ${isDone ? 'bg-[#F3EFE7]/75 hover:bg-[#EFE9DE]/85' : 'hover:bg-[#FBF9F4]'} ${
        isHighlightedJump
          ? 'bg-amber-100/80 ring-2 ring-[#8F5E24]/50'
          : isActiveSearchMatch
            ? 'bg-amber-100/70 border-2 border-[#8F5E24]/60 ring-2 ring-[#8F5E24]/30 lg:ring-0 lg:border-none'
            : isSearchMatch
              ? 'bg-amber-50/50'
              : ''
      } transition-colors duration-150 group/row border-b border-[#EFE9DE] lg:border-none pb-2.5 lg:pb-0`}
    >
      <div className={`py-1.5 lg:py-0.5 px-2 align-top lg:border-r border-[#EFE9DE] relative ${isDone ? '' : 'bg-[#FFFEFA]'} block lg:table-cell lg:w-[45%] lg:max-w-0`}>
        <div className="flex flex-col py-0.5">
          {/* Raw text section */}
          <div
            className="flex items-start font-serif-sc leading-[1.25] text-[#2B1D18] m-0 whitespace-normal break-words"
            style={{ fontSize: `${rawFontSize}px` }}
          >
            <span
              className={`w-5 min-w-[20px] flex items-center justify-center lg:justify-start mr-1 select-none shrink-0 font-mono tabular-nums ${isDone ? 'text-[#2B6B4F] font-bold' : 'text-[#B5A89F] font-semibold'} mt-0.5`}
              style={{ fontSize: `${indexFontSize}px` }}
            >
              {idx + 1}.
            </span>
            <div className="flex-1 min-w-0">
              <EditableRawSegment
                source={cleanSource}
                segmentIndex={idx}
                onUpdate={handleUpdateSource}
                isFocusMode={isFocusMode}
                fontSize={rawFontSize}
                renderedNode={renderedSourceNode}
                focusSeq={rawFocusSeq}
                layoutTick={layoutTick}
              />
            </div>
          </div>

          {/* Vietphrase section */}
          <div className="flex items-center pl-[24px] mt-0.5 w-full">
            <EditableVpSegment
              quick={cleanQuick}
              segmentIndex={idx}
              onUpdate={handleUpdateQuick}
              isFocusMode={isFocusMode}
              fontSize={vpFontSize}
              focusSeq={vpFocusSeq}
              layoutTick={layoutTick}
            />
          </div>
        </div>
      </div>

      <div className="py-1 lg:py-0.5 px-2 align-top relative lg:pr-7 border-none block lg:table-cell lg:w-[55%] lg:max-w-0">
        <div className="flex flex-row lg:flex-col py-0.5 items-start lg:items-stretch w-full">
          {/* Mobile action buttons - xếp dọc trong đúng cột w-5 mr-1 (24px) để thẳng hàng tuyệt đối với Raw & Vietphrase */}
          <div className="lg:hidden flex flex-col items-center gap-0.5 w-5 min-w-[20px] mr-1 shrink-0 mt-0.5">
            <button
              onClick={() => onToggleComplete(idx)}
              className={`w-5 h-5 flex items-center justify-center rounded-lg transition-colors shrink-0 ${isDone ? 'text-[#2B6B4F]' : 'text-[#B5A89F] hover:text-[#2B1D18]'}`}
              title={isDone ? "Đã hoàn thành" : "Chưa hoàn thành"}
            >
              <CheckCircle2 size={14} className={isDone ? "fill-emerald-100" : ""} />
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                const rect = e.currentTarget.getBoundingClientRect();
                onOpenRowMenu(idx, Math.max(10, rect.left), rect.bottom + 4);
              }}
              className="w-5 h-5 flex items-center justify-center rounded-lg text-[#7C655A] hover:text-[#2B1D18]"
              title="Tùy chọn hàng"
            >
              <MoreVertical size={13} />
            </button>
          </div>

          <div className="flex-1 min-w-0">
            <EditableSegment
              text={cleanNatural}
              onUpdate={handleUpdateNatural}
              isFocusMode={isFocusMode}
              fontSize={editFontSize}
              findText={findText}
              matchCase={matchCase}
              matchDiacritics={matchDiacritics}
              shortcuts={shortcuts}
              layoutTick={layoutTick}
              segmentIndex={idx}
              onEnterNext={handleEnterNextSelf}
            />

            {/* Deepl Section */}
            <EditableDeeplSegment
              deepl={cleanDeepl}
              segmentIndex={idx}
              onUpdate={handleUpdateDeepl}
              isFocusMode={isFocusMode}
              fontSize={deeplFontSize}
              focusSeq={deeplFocusSeq}
              layoutTick={layoutTick}
            />
          </div>

          {/* Desktop action buttons */}
          <div className="hidden lg:flex flex-col items-center gap-1 absolute top-1 right-1 z-10">
            <button
              type="button"
              onClick={() => onToggleComplete(idx)}
              className={`p-1 rounded-lg transition-colors shadow-2xs border cursor-pointer ${isDone ? 'opacity-100 bg-emerald-50 border-emerald-200 text-[#2B6B4F] hover:bg-emerald-100' : 'opacity-0 group-hover/row:opacity-100 bg-[#FFFEFA] hover:bg-[#F3EEE5] text-[#9C8A80] hover:text-[#2B1D18] border-[#DED5C9]'}`}
              title={isDone ? "Đã đánh dấu hoàn thành (Click để bỏ)" : "Đánh dấu hoàn thành"}
            >
              <CheckCircle2 size={isFocusMode ? 14 : 12} className={isDone ? "fill-emerald-100" : ""} />
            </button>

            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                const rect = e.currentTarget.getBoundingClientRect();
                onOpenRowMenu(idx, Math.max(10, rect.right - 190), rect.bottom + 4);
              }}
              className="p-1 rounded-lg opacity-0 group-hover/row:opacity-100 bg-[#FFFEFA] hover:bg-[#F3EEE5] text-[#7C655A] hover:text-[#2B1D18] border border-[#DED5C9] transition-colors shadow-2xs cursor-pointer"
              title="Tùy chọn hàng (hoặc click chuột phải)"
            >
              <MoreVertical size={isFocusMode ? 13 : 11} />
            </button>
          </div>
        </div>

        {/* Inline delete confirmation banner */}
        {isConfirmDelete && (
          <div className="w-full bg-red-50 border border-red-200 text-red-900 px-2.5 py-1.5 rounded-lg flex items-center justify-between text-xs my-1 shadow-2xs animate-in fade-in">
            <div className="flex items-center gap-1.5">
              <Trash2 size={13} className="text-red-600 shrink-0" />
              <span>Xác nhận xóa <strong>hàng #{idx + 1}</strong>?</span>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  onDeleteSegment(idx);
                  onSetConfirmDeleteIndex(null);
                }}
                className="px-2.5 py-0.5 bg-red-600 hover:bg-red-700 text-white rounded-md font-semibold text-[11px] transition-colors shadow-2xs"
              >
                Xóa
              </button>
              <button
                type="button"
                onClick={() => onSetConfirmDeleteIndex(null)}
                className="px-2 py-0.5 bg-[#FFFEFA] hover:bg-[#EFE9DE] text-[#2B1D18] border border-[#DED5C9] rounded-md text-[11px] transition-colors"
              >
                Hủy
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
});

const OnlyEditDocument: React.FC<{
  segments: TranslationSegment[];
  fallbackText?: string;
  chapterTitle?: string;
  fontSize?: number;
  shortcuts: TextShortcut[];
  shortcutsEnabled: boolean;
  findText?: string;
  matchCase?: boolean;
  matchDiacritics?: boolean;
  onUpdateSegment?: (index: number, newNatural: string) => void;
  onUpdateAllSegments?: (newNaturals: string[]) => void;
}> = ({
  segments,
  fallbackText = '',
  chapterTitle,
  fontSize = 16,
  shortcuts,
  shortcutsEnabled,
  findText,
  matchCase,
  matchDiacritics,
  onUpdateSegment,
  onUpdateAllSegments,
}) => {
  const visibleEntries = useMemo(() => {
    const list: { index: number; text: string }[] = [];
    segments.forEach((seg, idx) => {
      const t = (seg.natural || '').trim();
      if (t) list.push({ index: idx, text: t });
    });
    return list;
  }, [segments]);

  const initialParagraphs = useMemo(() => {
    if (visibleEntries.length > 0) {
      return visibleEntries.map(e => e.text);
    }
    const cleanFallback = (fallbackText || '').trim();
    if (!cleanFallback) return [];
    return cleanFallback
      .split(/\r?\n+/)
      .map(l => l.trim())
      .filter(Boolean);
  }, [visibleEntries, fallbackText]);

  const incomingSignature = useMemo(() => initialParagraphs.join('\n'), [initialParagraphs]);

  const [paragraphsPreview, setParagraphsPreview] = useState<string[]>(initialParagraphs);
  const [isFocused, setIsFocused] = useState(false);

  const editorRef = useRef<HTMLDivElement>(null);
  const debounceTimerRef = useRef<NodeJS.Timeout | null>(null);
  const isFocusedRef = useRef(false);
  const hasPendingRef = useRef(false);
  const latestParagraphsRef = useRef<string[]>(initialParagraphs);
  const lastCommittedSignatureRef = useRef<string>(incomingSignature);
  const latestEntriesRef = useRef(visibleEntries);
  const latestSegmentsRef = useRef(segments);
  const isHydratedRef = useRef(false);

  latestEntriesRef.current = visibleEntries;
  latestSegmentsRef.current = segments;

  const renderParagraphsToDom = (el: HTMLDivElement, paras: string[]) => {
    el.innerHTML = '';
    if (paras.length === 0) {
      const p = document.createElement('p');
      p.appendChild(document.createElement('br'));
      el.appendChild(p);
      return;
    }
    paras.forEach(text => {
      const p = document.createElement('p');
      p.textContent = text;
      el.appendChild(p);
    });
  };

  const extractParagraphsFromDom = (el: HTMLDivElement): string[] => {
    const out: string[] = [];
    el.childNodes.forEach(node => {
      if (node.nodeType === Node.TEXT_NODE) {
        const raw = node.textContent || '';
        raw.split(/\r?\n+/).forEach(part => {
          const clean = part.trim();
          if (clean) out.push(clean);
        });
      } else if (node.nodeType === Node.ELEMENT_NODE) {
        const htmlNode = node as HTMLElement;
        const raw = htmlNode.innerText ?? htmlNode.textContent ?? '';
        raw.split(/\r?\n+/).forEach(part => {
          const clean = part.trim();
          if (clean) out.push(clean);
        });
      }
    });
    return out;
  };

  useEffect(() => {
    const el = editorRef.current;
    if (!el) return;
    if (!isHydratedRef.current) {
      isHydratedRef.current = true;
      renderParagraphsToDom(el, initialParagraphs);
      latestParagraphsRef.current = initialParagraphs;
      setParagraphsPreview(initialParagraphs);
      lastCommittedSignatureRef.current = incomingSignature;
      return;
    }
    if (isFocusedRef.current && hasPendingRef.current) return;
    if (incomingSignature === lastCommittedSignatureRef.current) return;
    lastCommittedSignatureRef.current = incomingSignature;
    latestParagraphsRef.current = initialParagraphs;
    setParagraphsPreview(initialParagraphs);
    renderParagraphsToDom(el, initialParagraphs);
  }, [incomingSignature, initialParagraphs]);

  const commitParagraphs = (rawParas: string[]) => {
    hasPendingRef.current = false;
    const nextParagraphs = rawParas
      .map(p => (/["']/.test(p) ? convertToSmartQuotes(p) : p).trim())
      .filter(Boolean);
    const nextSig = nextParagraphs.join('\n');
    if (nextSig === lastCommittedSignatureRef.current) return;
    lastCommittedSignatureRef.current = nextSig;

    const currentEntries = latestEntriesRef.current;
    if (currentEntries.length > 0 && nextParagraphs.length === currentEntries.length) {
      const changed: { segIndex: number; text: string }[] = [];
      for (let i = 0; i < nextParagraphs.length; i++) {
        if (nextParagraphs[i] !== currentEntries[i].text) {
          changed.push({ segIndex: currentEntries[i].index, text: nextParagraphs[i] });
        }
      }
      if (changed.length === 1 && onUpdateSegment) {
        onUpdateSegment(changed[0].segIndex, changed[0].text);
        return;
      }
      if (changed.length > 0 && onUpdateAllSegments) {
        const allNaturals = latestSegmentsRef.current.map(s => s.natural || '');
        changed.forEach(c => {
          allNaturals[c.segIndex] = c.text;
        });
        onUpdateAllSegments(allNaturals);
        return;
      }
    } else if (onUpdateAllSegments) {
      onUpdateAllSegments(nextParagraphs);
    }
  };

  const commitRef = useRef(commitParagraphs);
  commitRef.current = commitParagraphs;

  useEffect(() => {
    return () => {
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
      }
      if (hasPendingRef.current) {
        commitRef.current(latestParagraphsRef.current);
      }
    };
  }, []);

  const syncFromDomAndSchedule = (delay = 450) => {
    const el = editorRef.current;
    if (!el) return;
    const paras = extractParagraphsFromDom(el);
    latestParagraphsRef.current = paras;
    setParagraphsPreview(paras);
    hasPendingRef.current = true;
    if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);
    debounceTimerRef.current = setTimeout(() => {
      commitRef.current(latestParagraphsRef.current);
    }, delay);
  };

  const handleInput = () => {
    const el = editorRef.current;
    if (el && el.childNodes.length === 0) {
      const p = document.createElement('p');
      p.appendChild(document.createElement('br'));
      el.appendChild(p);
    }
    syncFromDomAndSchedule(450);
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLDivElement>) => {
    e.preventDefault();
    const pasted = e.clipboardData.getData('text/plain') || '';
    const lines = pasted
      .split(/\r?\n+/)
      .map(l => l.trim())
      .filter(Boolean)
      .map(l => (/["']/.test(l) ? convertToSmartQuotes(l) : l));

    if (lines.length === 0) return;
    if (lines.length === 1) {
      document.execCommand('insertText', false, lines[0]);
      syncFromDomAndSchedule(300);
      return;
    }

    const sel = window.getSelection();
    if (sel && sel.rangeCount > 0) {
      const range = sel.getRangeAt(0);
      range.deleteContents();
      const frag = document.createDocumentFragment();
      lines.forEach((line, idx) => {
        if (idx === 0) {
          frag.appendChild(document.createTextNode(line));
        } else {
          const p = document.createElement('p');
          p.textContent = line;
          frag.appendChild(p);
        }
      });
      range.insertNode(frag);
      range.collapse(false);
      sel.removeAllRanges();
      sel.addRange(range);
      syncFromDomAndSchedule(300);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === '"') {
      const sel = window.getSelection();
      if (sel && sel.rangeCount > 0) {
        const range = sel.getRangeAt(0);
        let quoteChar = '“';
        if (!range.collapsed) {
          const selected = sel.toString();
          e.preventDefault();
          document.execCommand('insertText', false, `“${selected}”`);
          syncFromDomAndSchedule(450);
          return;
        }
        if (range.startContainer.nodeType === Node.TEXT_NODE && range.startOffset > 0) {
          const prevChar = (range.startContainer.textContent || '')[range.startOffset - 1];
          quoteChar = /[\s(\[{<«\n\r\t“]/.test(prevChar) ? '“' : '”';
        }
        e.preventDefault();
        document.execCommand('insertText', false, quoteChar);
        syncFromDomAndSchedule(450);
        return;
      }
    }

    const triggerKeys = [' ', 'Enter', 'Tab', ',', '.', '?', '!', ';', ':'];
    if (triggerKeys.includes(e.key) && shortcutsEnabled && shortcuts.length > 0) {
      const sel = window.getSelection();
      if (sel && sel.rangeCount > 0) {
        const range = sel.getRangeAt(0);
        if (range.collapsed && range.startContainer.nodeType === Node.TEXT_NODE) {
          const textNode = range.startContainer as Text;
          const offset = range.startOffset;
          const before = (textNode.textContent || '').substring(0, offset);
          const match = before.match(/([A-Za-z0-9àáảãạăằắẳẵặâầấẩẫậèéẻẽẹêềếểễệìíỉĩịòóỏõọôồốổỗộơờớởỡợùúủũụưừứửữựỳýỷỹỵđĐ_]+)$/);
          if (match) {
            const typedWord = match[1];
            const matched = shortcuts.find(
              s => s.enabled && s.shortcut.trim().toLowerCase() === typedWord.toLowerCase()
            );
            if (matched) {
              e.preventDefault();
              const replaceRange = document.createRange();
              replaceRange.setStart(textNode, offset - typedWord.length);
              replaceRange.setEnd(textNode, offset);
              sel.removeAllRanges();
              sel.addRange(replaceRange);

              const formatted = formatWithCaseMatch(typedWord, matched.expansion);
              if (e.key === 'Enter') {
                document.execCommand('insertText', false, formatted);
                document.execCommand('insertParagraph', false);
              } else {
                const triggerChar = e.key === 'Tab' ? '\t' : e.key;
                document.execCommand('insertText', false, formatted + triggerChar);
              }
              syncFromDomAndSchedule(200);
            }
          }
        }
      }
    }
  };

  const handleFocus = () => {
    isFocusedRef.current = true;
    setIsFocused(true);
    try {
      document.execCommand('defaultParagraphSeparator', false, 'p');
    } catch {}
  };

  const handleBlur = () => {
    isFocusedRef.current = false;
    setIsFocused(false);
    if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);
    const el = editorRef.current;
    if (el) {
      const paras = extractParagraphsFromDom(el);
      latestParagraphsRef.current = paras;
      setParagraphsPreview(paras);
      commitRef.current(paras);
    }
  };

  const paragraphCount = paragraphsPreview.length;
  const joinedForStats = useMemo(() => paragraphsPreview.join('\n'), [paragraphsPreview]);
  const wordCount = useMemo(
    () => (joinedForStats.trim() ? joinedForStats.trim().split(/\s+/).length : 0),
    [joinedForStats]
  );
  const charCount = joinedForStats.length;

  const searchRegex = useMemo(() => {
    if (!findText) return null;
    return buildSearchRegex(findText, matchCase ?? false, matchDiacritics ?? true);
  }, [findText, matchCase, matchDiacritics]);

  const hasSearchMatch = useMemo(() => {
    if (!searchRegex) return false;
    searchRegex.lastIndex = 0;
    return searchRegex.test(joinedForStats);
  }, [searchRegex, joinedForStats]);

  const renderHighlightedParagraph = (plainText: string) => {
    if (!findText || !searchRegex) return plainText;
    const regex = buildSearchRegex(findText, matchCase ?? false, matchDiacritics ?? true);
    if (!regex) return plainText;
    const parts = plainText.split(regex);
    const matches = plainText.match(regex) || [];
    let matchIdx = 0;
    return parts.map((part, idx) => {
      if (idx > 0) {
        const matched = matches[matchIdx++];
        return (
          <React.Fragment key={idx}>
            <mark className="bg-[#F3D598]/70 text-[#2B1D18] font-medium px-0.5 rounded-xs">
              {matched}
            </mark>
            {part}
          </React.Fragment>
        );
      }
      return part;
    });
  };

  const showHighlightPreview = Boolean(findText && hasSearchMatch && !isFocused);

  return (
    <div className="min-h-full bg-[#EFE9DE]/75 py-4 px-2 sm:py-6 sm:px-5 lg:py-8 lg:px-8">
      <div
        onClick={() => {
          if (!isFocused && !showHighlightPreview) {
            editorRef.current?.focus();
          }
        }}
        className="max-w-[820px] w-full mx-auto bg-[#FFFEFA] border border-[#DED5C9] shadow-[0_8px_28px_-12px_rgba(43,29,24,0.12)] rounded-lg px-5 py-6 sm:px-12 sm:py-10 min-h-[calc(100vh-11rem)] flex flex-col cursor-text"
      >
        <div className="border-b border-[#EFE9DE] pb-3.5 mb-5 select-none">
          {chapterTitle && (
            <h2 className="font-editorial text-xl sm:text-2xl font-semibold text-[#2B1D18] tracking-tight mb-1">
              {chapterTitle}
            </h2>
          )}
          <div className="flex flex-wrap items-center gap-2 text-[11px] text-[#7C655A] tabular-nums">
            <span>{paragraphCount} đoạn</span>
            <span aria-hidden="true">·</span>
            <span>{wordCount.toLocaleString('vi-VN')} từ</span>
            <span aria-hidden="true">·</span>
            <span>{charCount.toLocaleString('vi-VN')} ký tự</span>
          </div>
        </div>

        <div className="relative flex-1">
          {!showHighlightPreview && paragraphCount === 0 && !isFocused && (
            <div
              style={{ fontSize: `${fontSize}px` }}
              className="pointer-events-none absolute top-0 left-0 text-[#B5A89F] leading-[1.75]"
            >
              Bắt đầu viết hoặc chỉnh sửa nội dung chương như trong Google Docs...
            </div>
          )}

          {showHighlightPreview && (
            <div
              onClick={() => {
                const sel = window.getSelection();
                if (sel && !sel.isCollapsed && sel.toString().trim().length > 0) return;
                isFocusedRef.current = true;
                setIsFocused(true);
                requestAnimationFrame(() => editorRef.current?.focus());
              }}
              style={{ fontSize: `${fontSize}px` }}
              className="w-full text-[#2B1D18] leading-[1.75] [&>p]:mb-[0.85em] [&>p:last-child]:mb-0 break-words cursor-text"
            >
              {paragraphsPreview.map((para, idx) => (
                <p key={idx}>{renderHighlightedParagraph(para)}</p>
              ))}
            </div>
          )}

          <div
            ref={editorRef}
            contentEditable
            suppressContentEditableWarning
            spellCheck={false}
            onInput={handleInput}
            onPaste={handlePaste}
            onKeyDown={handleKeyDown}
            onFocus={handleFocus}
            onBlur={handleBlur}
            style={{ fontSize: `${fontSize}px` }}
            className={`${showHighlightPreview ? 'hidden' : 'block'} w-full min-h-[460px] outline-none text-[#2B1D18] leading-[1.75] [&>p]:mb-[0.85em] [&>p:last-child]:mb-0 [&>div]:mb-[0.85em] [&>div:last-child]:mb-0 break-words`}
          />
        </div>
      </div>
    </div>
  );
};

export const TranslationOutput: React.FC<TranslationOutputProps> = ({ 
    data, 
    chapterTitle,
    customTerms = [], 
    characters = [],
    completedSegments = [],
    onUpdateSegment,
    onUpdateAllSegments,
    onUpdateSegmentData,
    onDeleteSegment,
    onToggleComplete,
    onSaveChapter,
    existingChapterNames,
    onUndo,
    onRedo,
    canUndo,
    canRedo,
    isFocusMode,
    onToggleFocusMode,
    onUpdateTerms,
    onUpdateCharacters,
    currentNovelId,
    onOpenDictionary,
    onOpenWorldInfo,
    onOpenQuickContext,
    onOpenVersionHistory,
    versionCount = 0
}) => {
  const [editorViewMode, setEditorViewMode] = useState<'table' | 'only-edit'>(() => {
    try {
      const saved = localStorage.getItem('editor_view_mode');
      return saved === 'only-edit' ? 'only-edit' : 'table';
    } catch {
      return 'table';
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem('editor_view_mode', editorViewMode);
    } catch {}
  }, [editorViewMode]);

  const [onlyEditFontSize, setOnlyEditFontSize] = useState<number>(() => {
    try {
      const saved = Number(localStorage.getItem('only_edit_font_size'));
      return Number.isFinite(saved) && saved >= 12 && saved <= 28 ? saved : 16;
    } catch {
      return 16;
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem('only_edit_font_size', String(onlyEditFontSize));
    } catch {}
  }, [onlyEditFontSize]);

  const [tableFontSize, setTableFontSize] = useState<number>(() => {
    try {
      const saved = Number(localStorage.getItem('table_edit_font_size'));
      return Number.isFinite(saved) && saved >= 12 && saved <= 28 ? saved : 15;
    } catch {
      return 15;
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem('table_edit_font_size', String(tableFontSize));
    } catch {}
    setLayoutTick(t => t + 1);
  }, [tableFontSize]);

  const [showNamingModal, setShowNamingModal] = useState(false);
  const [exportFileName, setExportFileName] = useState('');
  const [showSaveArchiveModal, setShowSaveArchiveModal] = useState(false);
  const [archiveChapterName, setArchiveChapterName] = useState('');
  const [vpVersion, setVpVersion] = useState(0);
  const [sharedShortcuts, setSharedShortcuts] = useState<TextShortcut[]>(() => getStoredShortcuts(currentNovelId));
  const [sharedShortcutsEnabled, setSharedShortcutsEnabled] = useState<boolean>(() => isShortcutsEnabled());
  const [layoutTick, setLayoutTick] = useState(0);
  const [fieldFocusRequest, setFieldFocusRequest] = useState<{ type: 'raw' | 'vp' | 'deepl'; index: number; seq: number } | null>(null);

  useEffect(() => {
    setSharedShortcuts(getStoredShortcuts(currentNovelId));
    setSharedShortcutsEnabled(isShortcutsEnabled());
    const handleUpdate = () => {
      setSharedShortcuts(getStoredShortcuts(currentNovelId));
      setSharedShortcutsEnabled(isShortcutsEnabled());
    };
    window.addEventListener('shortcuts_updated', handleUpdate);
    window.addEventListener('shortcuts_toggle', handleUpdate);
    return () => {
      window.removeEventListener('shortcuts_updated', handleUpdate);
      window.removeEventListener('shortcuts_toggle', handleUpdate);
    };
  }, [currentNovelId]);

  useEffect(() => {
    let rafId = 0;
    const scheduleLayoutTick = () => {
      if (rafId) cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(() => {
        setLayoutTick(t => t + 1);
      });
    };
    window.addEventListener('resize', scheduleLayoutTick);
    window.addEventListener('app_font_changed', scheduleLayoutTick);
    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      window.removeEventListener('resize', scheduleLayoutTick);
      window.removeEventListener('app_font_changed', scheduleLayoutTick);
    };
  }, []);

  const [confirmDeleteIndex, setConfirmDeleteIndex] = useState<number | null>(null);
  const [rowMenu, setRowMenu] = useState<{
    index: number;
    x: number;
    y: number;
  } | null>(null);

  useEffect(() => {
    if (!rowMenu) return;
    const handleClose = () => setRowMenu(null);
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setRowMenu(null);
    };
    window.addEventListener('click', handleClose);
    window.addEventListener('contextmenu', handleClose);
    window.addEventListener('scroll', handleClose, true);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('click', handleClose);
      window.removeEventListener('contextmenu', handleClose);
      window.removeEventListener('scroll', handleClose, true);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [rowMenu]);

  // Full row modal edit state
  const [modalEditRow, setModalEditRow] = useState<{
    index: number;
    source: string;
    quick: string;
    deepl: string;
    natural: string;
  } | null>(null);

  const handleSaveModalRow = () => {
    if (!modalEditRow) return;
    onUpdateSegmentData?.(modalEditRow.index, {
      source: modalEditRow.source.trim(),
      quick: modalEditRow.quick.trim(),
      deepl: modalEditRow.deepl.trim(),
      natural: convertToSmartQuotes(modalEditRow.natural.trim())
    });
    setModalEditRow(null);
  };
  const [activeVocab, setActiveVocab] = useState<{ 
    item: VocabItem; 
    position: { x: number; y: number }; 
    side: 'top' | 'bottom';
    type?: 'char' | 'custom' | 'ai';
    rawItem?: CustomTerm | Character | VocabItem;
  } | null>(null);

  const [isEditingVocabPopup, setIsEditingVocabPopup] = useState(false);
  const [popupMeaningInput, setPopupMeaningInput] = useState('');
  const [popupCategoryInput, setPopupCategoryInput] = useState('');
  const [popupPronounsInput, setPopupPronounsInput] = useState('Hắn');
  const [popupDescInput, setPopupDescInput] = useState('');
  const [copiedMode, setCopiedMode] = useState<'all' | 'parallel' | null>(null);
  const popupRef = useRef<HTMLDivElement>(null);

  // Search and replace states
  const [showSearchReplace, setShowSearchReplace] = useState(false);
  const [findText, setFindText] = useState('');
  const [replaceText, setReplaceText] = useState('');
  const [matchCase, setMatchCase] = useState(false);
  const [matchDiacritics, setMatchDiacritics] = useState(true);

  // Calculate search match count
  const matchingSegmentIndices = React.useMemo(() => {
    if (!findText || !data.segments) return [];
    try {
      const regex = buildSearchRegex(findText, matchCase, matchDiacritics);
      if (!regex) return [];
      return data.segments
        .map((seg, idx) => {
          const hasMatch = regex.test(seg.natural || '') || regex.test(seg.source || '');
          return hasMatch ? idx : -1;
        })
        .filter(idx => idx !== -1);
    } catch (e) {
      return [];
    }
  }, [findText, matchCase, matchDiacritics, data.segments]);

  const matchCount = React.useMemo(() => {
    if (!findText || !data.segments) return 0;
    try {
      const regex = buildSearchRegex(findText, matchCase, matchDiacritics);
      if (!regex) return 0;
      let count = 0;
      data.segments.forEach(seg => {
        const matches = (seg.natural || '').match(regex);
        if (matches) count += matches.length;
      });
      return count;
    } catch (e) {
      return 0;
    }
  }, [findText, matchCase, matchDiacritics, data.segments]);

  const [currentMatchIndex, setCurrentMatchIndex] = useState(0);

  useEffect(() => {
    setCurrentMatchIndex(0);
  }, [matchingSegmentIndices.length, findText]);

  useEffect(() => {
    if (matchingSegmentIndices.length > 0 && currentMatchIndex >= 0 && currentMatchIndex < matchingSegmentIndices.length) {
      const targetIdx = matchingSegmentIndices[currentMatchIndex];
      const element = document.getElementById(`segment-row-${targetIdx}`);
      if (element) {
        element.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }
  }, [currentMatchIndex, matchingSegmentIndices]);

  const [filterUntickedOnly, setFilterUntickedOnly] = useState(false);
  const [highlightedJumpIdx, setHighlightedJumpIdx] = useState<number | null>(null);
  const lastJumpedUntickedRef = useRef<number | null>(null);
  const jumpHighlightTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    setFilterUntickedOnly(false);
    lastJumpedUntickedRef.current = null;
    setHighlightedJumpIdx(null);
  }, [chapterTitle]);

  useEffect(() => {
    return () => {
      if (jumpHighlightTimerRef.current) clearTimeout(jumpHighlightTimerRef.current);
    };
  }, []);

  const handleNextMatch = () => {
    if (matchingSegmentIndices.length === 0) return;
    if (filterUntickedOnly) setFilterUntickedOnly(false);
    setCurrentMatchIndex(prev => (prev + 1) % matchingSegmentIndices.length);
  };

  const handlePrevMatch = () => {
    if (matchingSegmentIndices.length === 0) return;
    if (filterUntickedOnly) setFilterUntickedOnly(false);
    setCurrentMatchIndex(prev => (prev - 1 + matchingSegmentIndices.length) % matchingSegmentIndices.length);
  };

  // Execute search and replace
  const handleReplaceAll = () => {
    if (!findText || !data.segments) return;
    try {
      const regex = buildSearchRegex(findText, matchCase, matchDiacritics);
      if (!regex) return;
      const newNaturals = data.segments.map(seg => convertToSmartQuotes((seg.natural || '').replace(regex, replaceText)));
      onUpdateAllSegments?.(newNaturals);
    } catch (e) {
      console.error(e);
    }
  };

  // Subscribe to vietphrase changes to trigger re-renders
  useEffect(() => {
    return vietphraseEngine.subscribe(() => {
      setVpVersion(prev => prev + 1);
    });
  }, []);

  // Filter terms and characters for current novel
  const currentCustomTerms = useMemo(() => {
    const list = Array.isArray(customTerms) ? customTerms : [];
    if (!currentNovelId) return list;
    return list.filter(t => !t.novelId || t.novelId === currentNovelId);
  }, [customTerms, currentNovelId]);

  const currentCharacters = useMemo(() => {
    const list = Array.isArray(characters) ? characters : [];
    if (!currentNovelId) return list;
    return list.filter(c => !c.novelId || c.novelId === currentNovelId);
  }, [characters, currentNovelId]);

  // Combined terms map for Vietphrase translate (customTerms take priority over characters)
  const customMap = React.useMemo(() => {
    const map = new Map<string, string>();
    currentCharacters.forEach(c => {
      if (c.chineseName && c.vietName) {
        map.set(c.chineseName.trim(), c.vietName.trim());
      }
    });
    currentCustomTerms.forEach(t => {
      if (t.term && t.meaning) {
        map.set(t.term.trim(), t.meaning.trim());
      }
    });
    return map;
  }, [currentCustomTerms, currentCharacters]);

  const completedSet = useMemo(() => new Set(completedSegments || []), [completedSegments]);

  const processedSegments = useMemo(() => {
    if (!data.segments || data.segments.length === 0) return [];
    return data.segments.map((seg, idx) => {
      const cleanSource = (seg.source || '').trim();
      const cleanNatural = (seg.natural || '').trim();
      const cleanDeepl = (seg.deepl || '').trim();
      const rawQuick = cleanSource ? vietphraseEngine.translate(cleanSource, customMap) : (seg.quick || '');
      const cleanQuick = vietphraseEngine.cleanOmittedParticleArtifacts(cleanTextArtifacts(rawQuick));
      const isVisible = Boolean(cleanSource || cleanNatural || cleanQuick || cleanDeepl);
      return { index: idx, cleanSource, cleanNatural, cleanQuick, cleanDeepl, isVisible };
    });
  }, [data.segments, customMap, vpVersion]);

  const visibleSegmentIndices = useMemo(() => {
    return processedSegments.filter(s => s.isVisible).map(s => s.index);
  }, [processedSegments]);

  const matchingSegmentSet = useMemo(() => new Set(matchingSegmentIndices), [matchingSegmentIndices]);
  const activeMatchSegmentIdx = matchingSegmentIndices[currentMatchIndex] ?? -1;

  const visibleCompletedCount = useMemo(() => {
    return visibleSegmentIndices.filter(idx => completedSet.has(idx)).length;
  }, [visibleSegmentIndices, completedSet]);

  const untickedIndices = useMemo(() => {
    return visibleSegmentIndices.filter(idx => !completedSet.has(idx));
  }, [visibleSegmentIndices, completedSet]);

  const handleJumpToNextUnticked = () => {
    if (untickedIndices.length === 0) return;

    const activeEl = document.activeElement as HTMLElement | null;
    const activeAttr = activeEl?.getAttribute?.('data-segment-index');
    const activeIdx = activeAttr !== null && activeAttr !== undefined ? parseInt(activeAttr, 10) : NaN;
    const anchorIdx = !isNaN(activeIdx) ? activeIdx : lastJumpedUntickedRef.current;

    let targetIdx = untickedIndices[0];
    if (anchorIdx !== null && anchorIdx !== undefined) {
      const next = untickedIndices.find(idx => idx > anchorIdx);
      if (next !== undefined) {
        targetIdx = next;
      }
    }

    lastJumpedUntickedRef.current = targetIdx;
    setHighlightedJumpIdx(targetIdx);
    if (jumpHighlightTimerRef.current) clearTimeout(jumpHighlightTimerRef.current);
    jumpHighlightTimerRef.current = setTimeout(() => {
      setHighlightedJumpIdx(null);
    }, 1800);

    requestAnimationFrame(() => {
      const rowEl = document.getElementById(`segment-row-${targetIdx}`);
      if (rowEl) {
        rowEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
      const textarea = document.querySelector(`textarea[data-segment-index="${targetIdx}"]`) as HTMLTextAreaElement | null;
      if (textarea) {
        textarea.focus({ preventScroll: true });
      }
    });
  };

  // --- SELECTION POPUP STATE ---
  const [selectionPopup, setSelectionPopup] = useState<{
    text: string;
    vietphrase: string;
    lacviet?: LacVietLookupResult | null;
    rect: { left: number; right: number; top: number; bottom: number; width: number; height: number };
    type: 'idle' | 'vocab' | 'char';
  } | null>(null);

  const popupCoords = useMemo(() => {
    if (!selectionPopup) return { left: 0, top: 0, width: 280 };
    const { rect, type } = selectionPopup;

    const viewportW = typeof window !== 'undefined' ? (window.visualViewport?.width || window.innerWidth) : 375;
    const viewportH = typeof window !== 'undefined' ? (window.visualViewport?.height || window.innerHeight) : 667;
    const isMobileViewport =
      typeof window !== 'undefined' &&
      (viewportW < 768 || window.matchMedia?.('(pointer: coarse)').matches);

    // Horizontal space constraints
    const maxW = type === 'idle' ? 300 : 320;
    const W = Math.min(maxW, viewportW - 24);

    // Approximate popup heights for clamping and placement
    const rawH = type === 'idle' ? 290 : type === 'vocab' ? 240 : 330;
    const H = Math.min(rawH, Math.max(180, viewportH - 24));

    // Horizontal placement: center relative to the selection rect (fixed viewport coords)
    let left = rect.left + rect.width / 2 - W / 2;
    left = Math.max(12, Math.min(left, viewportW - W - 12));

    let top: number;
    if (isMobileViewport) {
      // Trên điện thoại, thanh Copy/Chọn tất cả mặc định thường hiện phía trên vùng tô xanh,
      // nên ưu tiên đặt popup phía dưới vùng chọn để tránh đè lên nhau.
      const belowTop = rect.bottom + 14;
      const aboveTop = rect.top - H - 56;
      if (belowTop + H <= viewportH - 12 || aboveTop < 12) {
        top = belowTop;
      } else {
        top = aboveTop;
      }
    } else {
      top = rect.top - H - 8;
      if (top < 12) {
        top = rect.bottom + 8;
      }
    }

    // Safety clamp vertical position relative to visual viewport height
    top = Math.max(12, Math.min(top, Math.max(12, viewportH - H - 12)));

    return { left, top, width: W };
  }, [selectionPopup]);

  const [vocabMeaning, setVocabMeaning] = useState('');
  const [vocabCategory, setVocabCategory] = useState('');
  const [isCreatingCategory, setIsCreatingCategory] = useState(false);
  const [newCategoryInput, setNewCategoryInput] = useState('');
  const [charVietName, setCharVietName] = useState('');
  const [charPronoun, setCharPronoun] = useState('Hắn');
  const [charDescription, setCharDescription] = useState('');
  const [saveStatus, setSaveStatus] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  const DEFAULT_CATEGORIES = ['Vật phẩm', 'Địa danh', 'Chiêu thức', 'Môn phái', 'Nhân vật', 'Thành thị', 'Vũ khí', 'Trạng thái', 'Hành động', 'Thường dùng', 'Khác'];

  const allCategories = useMemo(() => {
    const unique = Array.from(new Set(currentCustomTerms.map(t => t.category).filter(Boolean))) as string[];
    const categoriesSet = new Set([...DEFAULT_CATEGORIES, ...unique]);
    if (vocabCategory && vocabCategory.trim() && vocabCategory !== '__new__') {
      categoriesSet.add(vocabCategory.trim());
    }
    return Array.from(categoriesSet);
  }, [currentCustomTerms, vocabCategory]);

  const handleSaveSelectedVocab = () => {
    console.log("handleSaveSelectedVocab called", { selectionPopup, vocabMeaning, hasOnUpdateTerms: !!onUpdateTerms });
    
    if (!selectionPopup) {
      setSaveStatus({ type: 'error', message: 'Không tìm thấy vùng chọn!' });
      return;
    }
    if (!vocabMeaning.trim()) {
      setSaveStatus({ type: 'error', message: 'Vui lòng điền nghĩa tiếng Việt!' });
      return;
    }
    if (!onUpdateTerms) {
      setSaveStatus({ type: 'error', message: 'Hệ thống lỗi: thiếu hàm lưu từ vựng!' });
      return;
    }

    try {
      const cleanTerm = selectionPopup.text.trim();
      const cleanMeaning = vocabMeaning.trim();

      const newTerm: CustomTerm = {
        id: Date.now().toString(),
        novelId: currentNovelId || '',
        term: cleanTerm,
        meaning: cleanMeaning,
        category: vocabCategory.trim() || undefined
      };

      const safeTerms = currentCustomTerms;
      
      // Duplicate check (nếu giống cả term lẫn meaning)
      const duplicateExists = safeTerms.some(t => t.term === cleanTerm && t.meaning === cleanMeaning);
      if (duplicateExists) {
        setSaveStatus({ type: 'success', message: 'Từ vựng này đã có sẵn!' });
        setTimeout(() => {
          setSelectionPopup(null);
          setSaveStatus(null);
          setVocabCategory('');
          setIsCreatingCategory(false);
          setNewCategoryInput('');
        }, 800);
        return;
      }

      // Đảm bảo 100% ghi đè vào engine ngay tức khắc
      vietphraseEngine.addCustomTerm(cleanTerm, cleanMeaning);

      // Thay thế từ cũ nếu trùng chữ Hán
      const remainingTerms = safeTerms.filter(t => t.term.trim() !== cleanTerm);
      onUpdateTerms([...remainingTerms, newTerm]);
      setVpVersion(prev => prev + 1);
      vietphraseEngine.notify();
      setSaveStatus({ type: 'success', message: 'Đã thêm từ vựng thành công!' });
      setTimeout(() => {
        setSelectionPopup(null);
        setSaveStatus(null);
        setVocabCategory('');
        setIsCreatingCategory(false);
        setNewCategoryInput('');
      }, 800);
    } catch (err: any) {
      console.error("Save vocab error:", err);
      setSaveStatus({ type: 'error', message: err.message || 'Lỗi khi lưu từ vựng!' });
    }
  };

  const handleSaveSelectedCharacter = () => {
    console.log("handleSaveSelectedCharacter called", { selectionPopup, charVietName, hasOnUpdateCharacters: !!onUpdateCharacters });

    if (!selectionPopup) {
      setSaveStatus({ type: 'error', message: 'Không tìm thấy vùng chọn!' });
      return;
    }
    if (!charVietName.trim()) {
      setSaveStatus({ type: 'error', message: 'Vui lòng điền tên nhân vật!' });
      return;
    }
    if (!onUpdateCharacters) {
      setSaveStatus({ type: 'error', message: 'Hệ thống lỗi: thiếu hàm lưu nhân vật!' });
      return;
    }

    try {
      const cleanChinese = selectionPopup.text.trim();
      const cleanViet = charVietName.trim();

      const newChar: Character = {
        id: Date.now().toString(),
        novelId: currentNovelId || '',
        chineseName: cleanChinese,
        vietName: cleanViet,
        pronouns: charPronoun.trim() || 'Hắn',
        description: charDescription.trim()
      };

      const safeCharacters = currentCharacters;
      
      // Duplicate check (nếu giống cả chineseName lẫn vietName)
      const duplicateExists = safeCharacters.some(c => c.chineseName === cleanChinese && c.vietName === cleanViet);
      if (duplicateExists) {
        setSaveStatus({ type: 'success', message: 'Nhân vật này đã có sẵn!' });
        setTimeout(() => {
          setSelectionPopup(null);
          setSaveStatus(null);
        }, 800);
        return;
      }

      // Đảm bảo 100% ghi đè vào engine ngay tức khắc
      vietphraseEngine.addCustomTerm(cleanChinese, cleanViet);

      // Thay thế nhân vật cũ nếu trùng chữ Hán
      const remainingChars = safeCharacters.filter(c => c.chineseName.trim() !== cleanChinese);
      onUpdateCharacters([...remainingChars, newChar]);
      setVpVersion(prev => prev + 1);
      vietphraseEngine.notify();
      setSaveStatus({ type: 'success', message: 'Đã thêm nhân vật thành công!' });
      setTimeout(() => {
        setSelectionPopup(null);
        setSaveStatus(null);
      }, 800);
    } catch (err: any) {
      console.error("Save character error:", err);
      setSaveStatus({ type: 'error', message: err.message || 'Lỗi khi lưu nhân vật!' });
    }
  };

  // Selection change, touchend, and mouseup listeners (hỗ trợ cả máy tính lẫn điện thoại)
  const lastPopupTextRef = useRef<string>('');
  const isPopupOpenRef = useRef<boolean>(false);
  isPopupOpenRef.current = Boolean(selectionPopup);

  useEffect(() => {
    let selectionTimer: ReturnType<typeof setTimeout> | null = null;
    let isMouseDown = false;
    let isTouchActive = false;
    let isTouchSession = false;
    let lastTouchTime = 0;

    const inspectSelection = (targetEl?: HTMLElement | null) => {
      if (isMouseDown || isTouchActive) return;

      const activeEl = document.activeElement as HTMLElement | null;
      if (targetEl?.closest('.selection-popup-container') || activeEl?.closest('.selection-popup-container')) {
        return;
      }

      // Không hiển thị pop up khi bôi đen trong ô input, textarea hoặc vùng contentEditable
      if (
        (targetEl && (targetEl.tagName === 'INPUT' || targetEl.tagName === 'TEXTAREA' || targetEl.isContentEditable)) ||
        (activeEl && (activeEl.tagName === 'INPUT' || activeEl.tagName === 'TEXTAREA' || activeEl.isContentEditable))
      ) {
        lastPopupTextRef.current = '';
        setSelectionPopup(null);
        return;
      }

      const selection = window.getSelection();
      if (!selection || selection.isCollapsed) {
        lastPopupTextRef.current = '';
        setSelectionPopup(null);
        return;
      }

      const anchorEl = (
        selection.anchorNode?.nodeType === Node.TEXT_NODE
          ? selection.anchorNode.parentElement
          : selection.anchorNode
      ) as HTMLElement | null;
      if (anchorEl?.closest('.selection-popup-container')) {
        return;
      }
      if (anchorEl?.closest('input, textarea, [contenteditable="true"]')) {
        lastPopupTextRef.current = '';
        setSelectionPopup(null);
        return;
      }

      const selectedText = selection.toString().trim();

      // Chỉ hiện pop up khi tô xanh đoạn là Raw (chứa chữ Hán / tiếng Trung và KHÔNG chứa chữ Latin / tiếng Việt)
      const hasChinese = /[\u4e00-\u9fff\u3400-\u4dbf\uf900-\ufaff]/.test(selectedText);
      const hasLatin = /[a-zA-Zà-ỹÀ-Ỹ]/.test(selectedText);

      if (!hasChinese || hasLatin) {
        lastPopupTextRef.current = '';
        setSelectionPopup(null);
        return;
      }

      if (selectedText.length > 0 && selectedText.length < 150) {
        try {
          if (selection.rangeCount === 0) return;
          const range = selection.getRangeAt(0);
          let rect = range.getBoundingClientRect();
          if (rect.width === 0 && rect.height === 0) {
            const firstClientRect = range.getClientRects()[0];
            if (firstClientRect) rect = firstClientRect;
          }
          if (rect.width === 0 && rect.height === 0) return;

          const vpText = vietphraseEngine.translate(selectedText, customMap);
          const lvResult = vietphraseEngine.lookupLacViet(selectedText);
          const isNewText = !isPopupOpenRef.current || lastPopupTextRef.current !== selectedText;
          lastPopupTextRef.current = selectedText;

          setSelectionPopup(prev => ({
            text: selectedText,
            vietphrase: vpText || '',
            lacviet: lvResult,
            rect: {
              left: rect.left,
              right: rect.right,
              top: rect.top,
              bottom: rect.bottom,
              width: rect.width,
              height: rect.height
            },
            type: !isNewText && prev ? prev.type : 'idle'
          }));

          if (isNewText) {
            const defaultMeaning = vpText || (lvResult.found ? (lvResult.charByChar && lvResult.charByChar.length > 0 ? lvResult.charByChar.map(c => c.meaning.split('/')[0].split(' - ')[0]).join(' ') : lvResult.meaning.split('/')[0].split(' - ')[0]) : '');
            setVocabMeaning(defaultMeaning);
            setCharVietName(defaultMeaning);
            setCharPronoun('Hắn');
            setCharDescription('');
          }
        } catch (err) {
          console.warn("Failed to capture range bounding rect:", err);
        }
      } else {
        lastPopupTextRef.current = '';
        setSelectionPopup(null);
      }
    };

    const handleMouseDown = (e: MouseEvent) => {
      if (Date.now() - lastTouchTime < 700) return;
      isTouchSession = false;
      const target = e.target as HTMLElement | null;
      if (target?.closest('.selection-popup-container')) {
        return;
      }
      isMouseDown = true;
      if (selectionTimer) {
        clearTimeout(selectionTimer);
        selectionTimer = null;
      }
      lastPopupTextRef.current = '';
      setSelectionPopup(null);
    };

    const handleMouseUp = (e: MouseEvent) => {
      if (Date.now() - lastTouchTime < 700) return;
      isMouseDown = false;
      isTouchSession = false;
      if (selectionTimer) {
        clearTimeout(selectionTimer);
        selectionTimer = null;
      }
      inspectSelection(e.target as HTMLElement | null);
    };

    const handleTouchStart = (e: TouchEvent) => {
      lastTouchTime = Date.now();
      isTouchSession = true;
      isTouchActive = true;
      isMouseDown = false;
      if (selectionTimer) {
        clearTimeout(selectionTimer);
        selectionTimer = null;
      }
      const target = e.target as HTMLElement | null;
      if (target?.closest('.selection-popup-container')) {
        return;
      }
    };

    const handleTouchEnd = (e: TouchEvent) => {
      lastTouchTime = Date.now();
      isTouchSession = true;
      isTouchActive = false;
      const target = e.target as HTMLElement | null;
      if (target?.closest('.selection-popup-container')) return;
      if (selectionTimer) clearTimeout(selectionTimer);
      selectionTimer = setTimeout(() => {
        inspectSelection(target);
      }, 150);
    };

    const handleTouchCancel = () => {
      isTouchActive = false;
    };

    const handleSelectionChange = () => {
      // Trên máy tính (chuột), chỉ xử lý sau khi mouseup để không hiện popup giữa lúc đang kéo chọn chữ
      if (isMouseDown || isTouchActive || !isTouchSession) {
        return;
      }
      if (selectionTimer) clearTimeout(selectionTimer);
      selectionTimer = setTimeout(() => {
        inspectSelection(null);
      }, 240);
    };

    const handleWindowBlur = () => {
      isMouseDown = false;
      isTouchActive = false;
    };

    window.addEventListener('mousedown', handleMouseDown);
    window.addEventListener('mouseup', handleMouseUp);
    window.addEventListener('blur', handleWindowBlur);
    document.addEventListener('touchstart', handleTouchStart, { passive: true });
    document.addEventListener('touchend', handleTouchEnd, { passive: true });
    document.addEventListener('touchcancel', handleTouchCancel, { passive: true });
    document.addEventListener('selectionchange', handleSelectionChange);
    return () => {
      if (selectionTimer) clearTimeout(selectionTimer);
      window.removeEventListener('mousedown', handleMouseDown);
      window.removeEventListener('mouseup', handleMouseUp);
      window.removeEventListener('blur', handleWindowBlur);
      document.removeEventListener('touchstart', handleTouchStart);
      document.removeEventListener('touchend', handleTouchEnd);
      document.removeEventListener('touchcancel', handleTouchCancel);
      document.removeEventListener('selectionchange', handleSelectionChange);
    };
  }, [customTerms, characters, customMap, onUpdateTerms, onUpdateCharacters, currentNovelId]);

  const copyToClipboard = (text: string, mode: 'all' | 'parallel') => {
    navigator.clipboard.writeText(text.trim());
    setCopiedMode(mode);
    setTimeout(() => setCopiedMode(null), 2000);
  };

  const hasSegments = data.segments && data.segments.length > 0;
  
  // SỬA ĐỔI: Dùng .join('\n') để dính sát nhau
  const getParallelText = () => data.segments.map(seg => `${(seg.source || '').trim()}\n${(seg.natural || '').trim()}`).join('\n');
  const getNaturalText = () => data.segments.map(seg => (seg.natural || '').trim()).join('\n');

  const performWordExport = (fileName: string) => {
    if (!data.segments || data.segments.length === 0) return;

    let tableRowsHtml = "";
    data.segments.forEach((seg, idx) => {
      const cleanSource = (seg.source || '').trim();
      const cleanNatural = (seg.natural || '').trim();
      const cleanDeepl = (seg.deepl || '').trim();
      const rawQuick = cleanSource ? vietphraseEngine.translate(cleanSource, customMap) : (seg.quick || '');
      const cleanQuick = vietphraseEngine.cleanOmittedParticleArtifacts(cleanTextArtifacts(rawQuick));

      if (!cleanSource && !cleanNatural) return;

      tableRowsHtml += `
        <tr>
          <td style="border: 1px solid #D7CCC8; padding: 8px; vertical-align: top; font-family: 'SimSun', serif; font-size: 11pt; background-color: #FFFDF7; width: 22%;">${cleanSource}</td>
          <td style="border: 1px solid #D7CCC8; padding: 8px; vertical-align: top; font-family: 'Times New Roman', serif; font-size: 10.5pt; color: #8D6E63; width: 23%;">${cleanQuick}</td>
          <td style="border: 1px solid #D7CCC8; padding: 8px; vertical-align: top; font-family: 'Times New Roman', serif; font-size: 10.5pt; color: #A1887F; width: 23%;">${cleanDeepl}</td>
          <td style="border: 1px solid #D7CCC8; padding: 8px; vertical-align: top; font-family: 'Times New Roman', serif; font-size: 11pt; color: #3E2723; width: 32%;">${cleanNatural}</td>
        </tr>
      `;
    });

    const htmlContent = `
      <html xmlns:o='urn:schemas-microsoft-com:office:office' xmlns:w='urn:schemas-microsoft-com:office:word' xmlns='http://www.w3.org/TR/REC-html40'>
      <head>
        <meta charset="utf-8">
        <title>${fileName}</title>
        <style>
          body { font-family: "Times New Roman", Times, serif; font-size: 11pt; color: #333333; }
          table { border-collapse: collapse; width: 100%; margin-top: 15px; }
          th { background-color: #EFEBE9; color: #3E2723; border: 1px solid #D7CCC8; padding: 10px 8px; font-weight: bold; text-align: left; font-size: 11pt; }
        </style>
      </head>
      <body>
        <table>
          <thead>
            <tr>
              <th style="width: 22%; background-color: #EFEBE9; color: #3E2723; border: 1px solid #D7CCC8;">Raw</th>
              <th style="width: 23%; background-color: #EFEBE9; color: #3E2723; border: 1px solid #D7CCC8;">Vietphrase</th>
              <th style="width: 23%; background-color: #EFEBE9; color: #3E2723; border: 1px solid #D7CCC8;">DeepL</th>
              <th style="width: 32%; background-color: #EFEBE9; color: #3E2723; border: 1px solid #D7CCC8;">Edit</th>
            </tr>
          </thead>
          <tbody>
            ${tableRowsHtml}
          </tbody>
        </table>
      </body>
      </html>
    `;

    const blob = new Blob(['\ufeff' + htmlContent], { type: 'application/msword' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleConfirmExport = () => {
    let name = exportFileName.trim();
    if (!name) {
      name = `Bang_doi_chieu_${new Date().toISOString().slice(0, 10)}`;
    }
    if (!name.endsWith('.doc') && !name.endsWith('.docx')) {
      name += '.doc';
    }
    performWordExport(name);
    setShowNamingModal(false);
  };

  const exportToWord = () => {
    if (!data.segments || data.segments.length === 0) return;
    const defaultName = `Bang_doi_chieu_${new Date().toISOString().slice(0, 10)}`;
    setExportFileName(defaultName);
    setShowNamingModal(true);
  };

  const isDuplicateChapterName = Boolean(
    archiveChapterName.trim() &&
    existingChapterNames &&
    existingChapterNames.some(n => n.trim().toLowerCase() === archiveChapterName.trim().toLowerCase())
  );

  const handleConfirmSaveArchive = () => {
    let name = archiveChapterName.trim();
    if (!name) return;
    if (isDuplicateChapterName) return;
    onSaveChapter?.(name);
    setShowSaveArchiveModal(false);
  };

  const saveToArchive = () => {
    if (!data.segments || data.segments.length === 0) return;
    const defaultName = `Chương_${new Date().toISOString().slice(0, 10)}`;
    setArchiveChapterName(defaultName);
    setShowSaveArchiveModal(true);
  };

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (popupRef.current && !popupRef.current.contains(event.target as Node)) setActiveVocab(null);
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const handleVocabClick = (
    event: React.MouseEvent, 
    vocab: VocabItem & { rawItem?: CustomTerm | Character | VocabItem }, 
    type: 'char' | 'custom' | 'ai' = 'ai'
  ) => {
     const selection = window.getSelection();
     if (selection && !selection.isCollapsed && selection.toString().trim().length > 0) {
       // Ignore click if the user is currently selecting text
       return;
     }

     event.stopPropagation();
     const rect = event.currentTarget.getBoundingClientRect();
     const viewportHeight = window.innerHeight;
     const spaceBelow = viewportHeight - rect.bottom;
     
     const side = spaceBelow < 260 ? 'top' : 'bottom';
     
     let x = rect.left + rect.width / 2;
     let y = side === 'bottom' 
        ? rect.bottom + 10
        : rect.top - 10;

     if (x < 130) x = 130;
     if (x > window.innerWidth - 130) x = window.innerWidth - 130;
     
     setIsEditingVocabPopup(false);
     setPopupMeaningInput(vocab.meaning || '');

     if (type === 'custom') {
       const raw = vocab.rawItem as CustomTerm;
       setPopupCategoryInput(raw?.category || 'Thường dùng');
     } else if (type === 'char') {
       const raw = vocab.rawItem as Character;
       setPopupMeaningInput(raw?.vietName || vocab.meaning || '');
       setPopupPronounsInput(raw?.pronouns || 'Hắn');
       setPopupDescInput(raw?.description || '');
     } else {
       setPopupCategoryInput('Thường dùng');
       setPopupPronounsInput('Hắn');
       setPopupDescInput(vocab.explanation || '');
     }

      setActiveVocab({ item: vocab, position: { x, y }, side, type, rawItem: vocab.rawItem });
  };

  const callbacksRef = useRef({
    onUpdateSegment,
    onUpdateSegmentData,
    onDeleteSegment,
    onToggleComplete,
    handleVocabClick,
  });
  callbacksRef.current = {
    onUpdateSegment,
    onUpdateSegmentData,
    onDeleteSegment,
    onToggleComplete,
    handleVocabClick,
  };

  const stableUpdateSegment = useCallback((index: number, val: string) => {
    callbacksRef.current.onUpdateSegment?.(index, val);
  }, []);
  const stableUpdateSegmentData = useCallback((index: number, updated: Partial<TranslationSegment>) => {
    callbacksRef.current.onUpdateSegmentData?.(index, updated);
  }, []);
  const stableDeleteSegment = useCallback((index: number) => {
    callbacksRef.current.onDeleteSegment?.(index);
  }, []);
  const stableToggleComplete = useCallback((index: number) => {
    callbacksRef.current.onToggleComplete?.(index);
  }, []);
  const stableOpenRowMenu = useCallback((index: number, x: number, y: number) => {
    setRowMenu({ index, x, y });
  }, []);
  const stableVocabClick = useCallback((
    event: React.MouseEvent,
    vocab: VocabItem & { rawItem?: CustomTerm | Character | VocabItem },
    type: 'char' | 'custom' | 'ai'
  ) => {
    callbacksRef.current.handleVocabClick(event, vocab, type);
  }, []);
  const stableEnterNext = useCallback((idx: number, isDone: boolean) => {
    if (!isDone) {
      callbacksRef.current.onToggleComplete?.(idx);
    }
    setTimeout(() => {
      const allTextareas = Array.from(document.querySelectorAll('textarea[data-segment-index]')) as HTMLTextAreaElement[];
      const currentPos = allTextareas.findIndex(el => el.getAttribute('data-segment-index') === String(idx));
      const nextEl = currentPos >= 0 && currentPos < allTextareas.length - 1 ? allTextareas[currentPos + 1] : null;

      if (nextEl) {
        nextEl.focus({ preventScroll: true });
        nextEl.setSelectionRange(nextEl.value.length, nextEl.value.length);
        const nextRow = (nextEl.closest('[id^="segment-row-"]') || nextEl) as HTMLElement;
        if (nextRow) {
          nextRow.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
      }
    }, 30);
  }, []);

  const handleSaveEditVocabPopup = (vocab: NonNullable<typeof activeVocab>) => {
    if (!vocab) return;
    if (vocab.type === 'custom') {
      const raw = vocab.rawItem as CustomTerm;
      const termToMatch = raw ? raw.term : vocab.item.term;
      const updatedTerms = currentCustomTerms.map(t => {
        if ((raw && t.id === raw.id) || t.term === termToMatch) {
          return {
            ...t,
            meaning: popupMeaningInput.trim(),
            category: popupCategoryInput.trim() || undefined
          };
        }
        return t;
      });
      onUpdateTerms?.(updatedTerms);
    } else if (vocab.type === 'char') {
      const raw = vocab.rawItem as Character;
      const chineseToMatch = raw ? raw.chineseName : vocab.item.term;
      const updatedChars = currentCharacters.map(c => {
        if ((raw && c.id === raw.id) || c.chineseName === chineseToMatch) {
          return {
            ...c,
            vietName: popupMeaningInput.trim(),
            pronouns: popupPronounsInput.trim() || 'Hắn',
            description: popupDescInput.trim()
          };
        }
        return c;
      });
      onUpdateCharacters?.(updatedChars);
    }
    setIsEditingVocabPopup(false);
    setActiveVocab(null);
  };

  const handleDeleteVocabFromPopup = (vocab: NonNullable<typeof activeVocab>) => {
    if (!vocab) return;
    if (vocab.type === 'custom') {
      const raw = vocab.rawItem as CustomTerm;
      const termToMatch = (raw?.term || vocab.item.term || '').trim();
      const idToMatch = raw?.id;

      // Xóa trực tiếp khỏi engine
      if (termToMatch) {
        vietphraseEngine.removeCustomTerm(termToMatch);
      }

      // Xóa trực tiếp khỏi IndexedDB và Firestore
      if (idToMatch) {
        db.deleteCustomTerm(idToMatch).catch(console.error);
      }
      deleteFirestoreDoc('vocab', idToMatch, termToMatch).catch(console.error);

      const updatedTerms = currentCustomTerms.filter(t => {
        if (idToMatch && t.id === idToMatch) return false;
        if (termToMatch && (t.term || '').trim() === termToMatch) return false;
        return true;
      });
      onUpdateTerms?.(updatedTerms);
    } else if (vocab.type === 'char') {
      const raw = vocab.rawItem as Character;
      const chineseToMatch = (raw?.chineseName || vocab.item.term || '').trim();
      const idToMatch = raw?.id;

      // Xóa trực tiếp khỏi engine
      if (chineseToMatch) {
        vietphraseEngine.removeCustomTerm(chineseToMatch);
      }

      // Xóa trực tiếp khỏi Firestore
      deleteFirestoreDoc('char', idToMatch, chineseToMatch).catch(console.error);

      const updatedChars = currentCharacters.filter(c => {
        if (idToMatch && c.id === idToMatch) return false;
        if (chineseToMatch && (c.chineseName || '').trim() === chineseToMatch) return false;
        return true;
      });
      onUpdateCharacters?.(updatedChars);
    }
    setVpVersion(prev => prev + 1);
    setIsEditingVocabPopup(false);
    setActiveVocab(null);
  };

  const handleQuickAddAiVocab = (item: VocabItem, addType: 'term' | 'char') => {
    if (addType === 'term') {
      const newTerm: CustomTerm = {
        id: Date.now().toString(),
        novelId: currentNovelId || '',
        term: item.term.trim(),
        meaning: (popupMeaningInput || item.meaning).trim(),
        category: (popupCategoryInput || 'Thường dùng').trim()
      };
      onUpdateTerms?.([...currentCustomTerms, newTerm]);
    } else {
      const newChar: Character = {
        id: Date.now().toString(),
        novelId: currentNovelId || '',
        chineseName: item.term.trim(),
        vietName: (popupMeaningInput || item.meaning).trim(),
        pronouns: popupPronounsInput || 'Hắn',
        description: popupDescInput || item.explanation || ''
      };
      onUpdateCharacters?.([...currentCharacters, newChar]);
    }
    setActiveVocab(null);
  };

  const { pattern, termMap } = React.useMemo(() => {
    const map = new Map<string, VocabItem & { type: 'char' | 'custom' | 'ai'; rawItem?: CustomTerm | Character | VocabItem }>();
    const aiVocab = data.vocabulary || [];

    const allTerms = [
        ...currentCustomTerms.map(c => ({ term: c.term, item: c, type: 'custom' as const })),
        ...currentCharacters.map(c => ({ term: c.chineseName, item: c, type: 'char' as const })),
        ...aiVocab.map(v => ({ term: v.term, item: v, type: 'ai' as const }))
    ]
    .filter(t => t.term && t.term.trim().length > 0);

    // Sort by length descending, then by type priority (custom > char > ai)
    const typePriority = { custom: 1, char: 2, ai: 3 };
    allTerms.sort((a, b) => {
        if (b.term.length !== a.term.length) {
            return b.term.length - a.term.length;
        }
        return typePriority[a.type] - typePriority[b.type];
    });

    allTerms.forEach(({ term, item, type }) => {
        if (!map.has(term)) {
            let vocabItem: VocabItem;
            if (type === 'char') {
                 const c = item as Character;
                 vocabItem = { term: c.chineseName, pinyin: "Nhân vật", hanViet: c.vietName, meaning: c.vietName, explanation: `(Ngôi 3: ${c.pronouns}) ${c.description || ''}` };
            } else if (type === 'custom') {
                 const c = item as CustomTerm;
                 vocabItem = { term: c.term, pinyin: "Từ điển riêng", hanViet: c.category || "Custom", meaning: c.meaning, explanation: "Từ vựng khớp với danh sách từ điển riêng của bạn." };
            } else {
                 vocabItem = item as VocabItem;
            }
            map.set(term, { ...vocabItem, type, rawItem: item });
        }
    });

    const uniqueTerms = Array.from(map.keys());
    if (uniqueTerms.length === 0) return { pattern: null, termMap: map };
    
    const pattern = new RegExp(`(${uniqueTerms.map(t => escapeRegExp(t)).join('|')})`, 'g');
    
    return { pattern, termMap: map };
  }, [currentCharacters, currentCustomTerms, data.vocabulary]);

  return (
    <div className="bg-[#FFFEFA] flex flex-col h-full overflow-hidden relative border border-[#DED5C9] rounded-xl shadow-[0_4px_20px_-10px_rgba(43,29,24,0.1)]">
      <div className="shrink-0 bg-[#FFFEFA]">
          <div className="flex items-center justify-between gap-2 bg-[#EFE9DE] px-2.5 sm:px-3 py-1.5 border-b border-[#DED5C9] overflow-x-auto no-scrollbar">
             <div className="flex items-center bg-[#E5DEC9]/65 p-0.5 rounded-lg border border-[#DED5C9] shrink-0">
                <button
                  type="button"
                  onClick={() => setEditorViewMode('table')}
                  className={`p-1 rounded-md flex items-center justify-center transition-all cursor-pointer ${
                    editorViewMode === 'table'
                      ? 'bg-[#FFFEFA] text-[#2B1D18] shadow-2xs'
                      : 'text-[#7C655A] hover:text-[#2B1D18]'
                  }`}
                  title="Chế độ Đối chiếu (Raw / Vietphrase / DeepL / Edit)"
                  aria-label="Chế độ Đối chiếu"
                >
                  <TableProperties size={12} />
                </button>
                <button
                  type="button"
                  onClick={() => setEditorViewMode('only-edit')}
                  className={`p-1 rounded-md flex items-center justify-center transition-all cursor-pointer ${
                    editorViewMode === 'only-edit'
                      ? 'bg-[#FFFEFA] text-[#2B1D18] shadow-2xs'
                      : 'text-[#7C655A] hover:text-[#2B1D18]'
                  }`}
                  title="Chế độ Only Edit (Soạn thảo tập trung như Google Docs)"
                  aria-label="Chế độ Only Edit"
                >
                  <FileText size={12} />
                </button>
             </div>

             <div
               className="flex items-center bg-[#FFFEFA] border border-[#DED5C9] rounded-lg px-0.5 py-0.5 shrink-0"
               title={editorViewMode === 'only-edit' ? 'Chỉnh cỡ chữ ở chế độ Only Edit' : 'Chỉnh cỡ chữ ở bảng Edit'}
             >
               <button
                 type="button"
                 onMouseDown={(e) => e.preventDefault()}
                 onClick={() => {
                   if (editorViewMode === 'only-edit') {
                     setOnlyEditFontSize(prev => Math.max(12, prev - 1));
                   } else {
                     setTableFontSize(prev => Math.max(12, prev - 1));
                   }
                 }}
                 disabled={(editorViewMode === 'only-edit' ? onlyEditFontSize : tableFontSize) <= 12}
                 className="w-5 h-4 flex items-center justify-center rounded-md text-[11px] font-bold text-[#5C4338] hover:bg-[#EFE9DE] disabled:opacity-30 cursor-pointer"
                 title="Giảm cỡ chữ"
               >
                 -
               </button>
               <select
                 value={editorViewMode === 'only-edit' ? onlyEditFontSize : tableFontSize}
                 onChange={(e) => {
                   const nextSize = Number(e.target.value);
                   if (editorViewMode === 'only-edit') {
                     setOnlyEditFontSize(nextSize);
                   } else {
                     setTableFontSize(nextSize);
                   }
                 }}
                 className="bg-transparent text-[#2B1D18] text-[10px] font-bold font-mono tabular-nums outline-none cursor-pointer px-1 text-center"
                 title="Chọn cỡ chữ"
               >
                 {[12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28].map(sz => (
                   <option key={sz} value={sz}>{sz}px</option>
                 ))}
               </select>
               <button
                 type="button"
                 onMouseDown={(e) => e.preventDefault()}
                 onClick={() => {
                   if (editorViewMode === 'only-edit') {
                     setOnlyEditFontSize(prev => Math.min(28, prev + 1));
                   } else {
                     setTableFontSize(prev => Math.min(28, prev + 1));
                   }
                 }}
                 disabled={(editorViewMode === 'only-edit' ? onlyEditFontSize : tableFontSize) >= 28}
                 className="w-5 h-4 flex items-center justify-center rounded-md text-[11px] font-bold text-[#5C4338] hover:bg-[#EFE9DE] disabled:opacity-30 cursor-pointer"
                 title="Tăng cỡ chữ"
               >
                 +
               </button>
             </div>

             <div className="flex items-center gap-1 shrink-0">
                {/* Undo / Redo */}
                <div className="flex items-center gap-0.5 border-r border-[#DED5C9] pr-1.5 mr-0.5">
                   <button 
                      onClick={onUndo} onMouseDown={(e) => e.preventDefault()} 
                      disabled={!canUndo} 
                      title="Hoàn tác (Ctrl+Z)"
                      className="p-1 rounded-lg text-[#5C4338] hover:bg-[#E3DBD0] disabled:opacity-30 disabled:hover:bg-transparent transition-colors"
                   >
                      <Undo2 size={11} />
                   </button>
                   <button 
                      onClick={onRedo} onMouseDown={(e) => e.preventDefault()} 
                      disabled={!canRedo} 
                      title="Làm lại (Ctrl+Y)"
                      className="p-1 rounded-lg text-[#5C4338] hover:bg-[#E3DBD0] disabled:opacity-30 disabled:hover:bg-transparent transition-colors"
                   >
                      <Redo2 size={11} />
                   </button>
                </div>

                {/* Khi vào chế độ tập trung: 2 nút kho từ vựng và bảng nvat/xưng hô hiện bên cạnh nút hoàn tác (chỉ hiện icon) */}
                {isFocusMode && (
                   <div className="flex items-center gap-1 border-r border-[#DED5C9] pr-1.5 mr-0.5">
                      <button 
                         type="button"
                         onClick={onOpenDictionary}
                         title="Mở Kho từ vựng (Tra cứu & Thêm từ)"
                         className="p-1 rounded-lg text-[#5C4338] bg-[#FFFEFA] border border-[#DED5C9] hover:bg-[#F3EEE5] hover:text-[#2B1D18] transition-all shadow-2xs cursor-pointer"
                      >
                         <BookOpen size={11} className="text-[#8F5E24]" />
                      </button>
                      <button 
                         type="button"
                         onClick={onOpenWorldInfo}
                         title="Mở Bảng nhân vật & quan hệ xưng hô"
                         className="p-1 rounded-lg text-[#5C4338] bg-[#FFFEFA] border border-[#DED5C9] hover:bg-[#F3EEE5] hover:text-[#2B1D18] transition-all shadow-2xs cursor-pointer"
                      >
                         <Users size={11} className="text-[#8F5E24]" />
                      </button>
                   </div>
                )}

                {/* Lọc đoạn chưa xong & Nhảy nhanh tới đoạn chưa tick */}
                {editorViewMode === 'table' && hasSegments && (
                  <div className="flex items-center gap-1 border-r border-[#DED5C9] pr-1.5 mr-0.5">
                    <button
                      type="button"
                      onClick={() => setFilterUntickedOnly(prev => !prev)}
                      title={
                        untickedIndices.length === 0
                          ? `Đã hoàn thành ${visibleCompletedCount}/${visibleSegmentIndices.length} đoạn`
                          : filterUntickedOnly
                            ? `Đang lọc ${untickedIndices.length} đoạn chưa tick (Bấm để hiện tất cả)`
                            : `Chỉ hiện ${untickedIndices.length} đoạn chưa tick`
                      }
                      aria-label="Lọc đoạn chưa tick"
                      className={`p-1 rounded-lg border flex items-center justify-center transition-colors cursor-pointer ${
                        filterUntickedOnly
                          ? 'bg-[#F3D598]/45 border-[#8F5E24]/50 text-[#2B1D18] shadow-2xs'
                          : untickedIndices.length === 0
                            ? 'bg-emerald-50 border-emerald-200 text-[#2B6B4F] hover:bg-emerald-100'
                            : 'bg-[#FFFEFA] border-[#DED5C9] text-[#5C4338] hover:bg-[#F3EEE5]'
                      }`}
                    >
                      {untickedIndices.length === 0 ? <CheckCircle2 size={11} /> : <ListFilter size={11} />}
                    </button>

                    <button
                      type="button"
                      onClick={handleJumpToNextUnticked}
                      disabled={untickedIndices.length === 0}
                      title={
                        untickedIndices.length === 0
                          ? 'Không còn đoạn nào chưa tick'
                          : `Nhảy tới đoạn chưa tick tiếp theo (còn ${untickedIndices.length})`
                      }
                      aria-label="Nhảy tới đoạn chưa tick tiếp theo"
                      className="p-1 rounded-lg border bg-[#FFFEFA] border-[#DED5C9] text-[#5C4338] hover:bg-[#F3EEE5] disabled:opacity-35 disabled:cursor-not-allowed flex items-center justify-center transition-colors cursor-pointer shadow-2xs"
                    >
                      <ArrowDown size={11} />
                    </button>
                  </div>
                )}

                {/* Batch Search and Replace */}
                <button 
                   onClick={() => setShowSearchReplace(!showSearchReplace)} 
                   title="Tìm kiếm & Thay thế"
                   className={`p-1 rounded-lg border transition-colors mr-0.5 ${showSearchReplace ? 'bg-[#2B1D18] text-[#F3D598] border-[#2B1D18]' : 'bg-[#FFFEFA] border-[#DED5C9] text-[#5C4338] hover:bg-[#F3EEE5]'}`}
                >
                   <Search size={11} />
                </button>

                {/* Focus mode */}
                <button 
                   onClick={onToggleFocusMode} 
                   title={isFocusMode ? "Hủy tập trung (Hiện 2 bên)" : "Tập trung (Mở rộng tối đa)"}
                   className={`p-1 rounded-lg border transition-colors shadow-2xs mr-0.5 ${isFocusMode ? 'bg-[#F3D598]/50 border-[#8F5E24]/50 text-[#2B1D18] hover:bg-[#F3D598]/70' : 'bg-[#FFFEFA] border-[#DED5C9] text-[#5C4338] hover:bg-[#F3EEE5]'}`}
                >
                   {isFocusMode ? <Minimize2 size={11} /> : <Maximize2 size={11} />}
                </button>

                {/* Edit & Raw copy button */}
                <button 
                   onClick={() => copyToClipboard(getParallelText(), 'parallel')} 
                   title="Sao chép Đối chiếu (Gốc & Edit)" 
                   className="p-1 rounded-lg text-[#5C4338] hover:text-[#2B1D18] bg-[#FFFEFA] border border-[#DED5C9] hover:bg-[#F3EEE5] transition-colors shadow-2xs mr-0.5"
                >
                   {copiedMode === 'parallel' ? <Check size={11} className="text-[#2B6B4F] font-bold" /> : <ClipboardList size={11} />}
                </button>

                {/* Edit only copy button */}
                <button 
                   onClick={() => copyToClipboard(getNaturalText(), 'all')} 
                   title="Sao chép Edit" 
                   className="p-1 rounded-lg text-[#5C4338] hover:text-[#2B1D18] bg-[#FFFEFA] border border-[#DED5C9] hover:bg-[#F3EEE5] transition-colors shadow-2xs mr-0.5"
                >
                   {copiedMode === 'all' ? <Check size={11} className="text-[#2B6B4F] font-bold" /> : <Copy size={11} />}
                </button>

                {/* Export to Word button */}
                <button 
                   onClick={exportToWord} 
                   title="Xuất file Word (.docx)" 
                   className="p-1 rounded-lg text-[#2B1D18] hover:text-[#F3D598] hover:bg-[#2B1D18] bg-[#FFFEFA] border border-[#DED5C9] transition-colors shadow-2xs mr-0.5"
                >
                   <FileDown size={11} />
                </button>

                {/* Xem nhanh chương trước */}
                {onOpenQuickContext && (
                   <button
                      type="button"
                      onClick={onOpenQuickContext}
                      title="Xem nhanh chương trước (đối chiếu mạch truyện / xưng hô)"
                      aria-label="Xem nhanh chương trước"
                      className="p-1 rounded-lg text-[#5C4338] hover:text-[#2B1D18] bg-[#FFFEFA] border border-[#DED5C9] hover:bg-[#F3EEE5] transition-colors shadow-2xs mr-0.5 cursor-pointer"
                   >
                      <ScrollText size={11} />
                   </button>
                )}

                {/* Lịch sử phiên bản từng chương */}
                {onOpenVersionHistory && (
                   <button
                      type="button"
                      onClick={onOpenVersionHistory}
                      title={versionCount > 0 ? `Lịch sử phiên bản chương (${versionCount} mốc đã lưu)` : 'Lịch sử phiên bản chương (Lưu mốc / Khôi phục)'}
                      aria-label="Lịch sử phiên bản chương"
                      className="relative p-1 rounded-lg text-[#5C4338] hover:text-[#2B1D18] bg-[#FFFEFA] border border-[#DED5C9] hover:bg-[#F3EEE5] transition-colors shadow-2xs mr-0.5 cursor-pointer"
                   >
                      <History size={11} />
                      {versionCount > 0 && (
                        <span className="absolute -top-1 -right-1 min-w-[12px] h-[12px] px-0.5 rounded-md bg-[#2B1D18] text-[#F3D598] text-[8px] font-bold font-mono tabular-nums leading-[12px] text-center">
                          {versionCount > 9 ? '9+' : versionCount}
                        </span>
                      )}
                   </button>
                )}

                {/* Save chapter button */}
                {onSaveChapter && (
                   <button 
                      onClick={saveToArchive} 
                      title="Lưu vào Kho Lưu trữ Chương" 
                      className="p-1 rounded-lg text-[#2B1D18] hover:text-[#F3D598] hover:bg-[#2B1D18] bg-[#FFFEFA] border border-[#DED5C9] transition-colors shadow-2xs"
                   >
                      <BookOpen size={11} />
                   </button>
                )}
             </div>
          </div>
          {showSearchReplace && (
             <div className="bg-[#FBF9F4] border-b border-[#DED5C9] p-2.5 px-3 flex flex-wrap items-center gap-3 animate-in slide-in-from-top-1 duration-150 shrink-0 select-none">
                <div className="flex items-center gap-1.5">
                   <span className="text-[10px] font-bold text-[#5C4338] uppercase tracking-wide">Tìm:</span>
                   <input 
                     type="text" 
                     value={findText}
                     onChange={(e) => setFindText(e.target.value)}
                     placeholder="Từ cần tìm..." 
                     className="bg-[#FFFEFA] border border-[#DED5C9] rounded-md px-2 py-1 text-[11px] text-[#2B1D18] outline-none focus:border-[#8F5E24] w-36 font-medium"
                   />
                </div>
                <div className="flex items-center gap-1.5">
                   <span className="text-[10px] font-bold text-[#5C4338] uppercase tracking-wide">Thay bằng:</span>
                   <input 
                     type="text" 
                     value={replaceText}
                     onChange={(e) => setReplaceText(e.target.value)}
                     placeholder="Từ thay thế..." 
                     className="bg-[#FFFEFA] border border-[#DED5C9] rounded-md px-2 py-1 text-[11px] text-[#2B1D18] outline-none focus:border-[#8F5E24] w-36 font-medium"
                   />
                </div>
                <div className="flex items-center gap-1.5">
                   <label className="flex items-center gap-1 cursor-pointer text-[10px] text-[#5C4338] font-medium select-none">
                      <input 
                        type="checkbox" 
                        checked={matchCase} 
                        onChange={(e) => setMatchCase(e.target.checked)}
                        className="rounded text-[#2B1D18] focus:ring-[#8F5E24] border-[#DED5C9] h-3 w-3"
                      />
                      <span>Phân biệt hoa thường</span>
                   </label>
                </div>
                <div className="flex items-center gap-1.5">
                   <label className="flex items-center gap-1 cursor-pointer text-[10px] text-[#5C4338] font-medium select-none">
                      <input 
                        type="checkbox" 
                        checked={matchDiacritics} 
                        onChange={(e) => setMatchDiacritics(e.target.checked)}
                        className="rounded text-[#2B1D18] focus:ring-[#8F5E24] border-[#DED5C9] h-3 w-3"
                      />
                      <span>Khớp dấu</span>
                   </label>
                </div>
                {findText && (
                   <div className="flex items-center gap-1 bg-amber-50 px-2 py-0.5 rounded-md border border-amber-200">
                      <span className="text-[10.5px] font-semibold text-[#8F5E24] tabular-nums">
                         Khớp: {matchingSegmentIndices.length > 0 ? `${currentMatchIndex + 1}/${matchingSegmentIndices.length}` : '0'} ({matchCount} từ)
                      </span>
                      {matchingSegmentIndices.length > 0 && (
                         <div className="flex items-center gap-0.5 border-l border-amber-200 pl-1 ml-1">
                            <button
                               onClick={handlePrevMatch}
                               className="p-0.5 rounded hover:bg-amber-100 text-[#8F5E24] transition-colors"
                               title="Khớp trước đó"
                            >
                               <ChevronLeft size={11} />
                            </button>
                            <button
                               onClick={handleNextMatch}
                               className="p-0.5 rounded hover:bg-amber-100 text-[#8F5E24] transition-colors"
                               title="Khớp tiếp theo"
                            >
                               <ChevronRight size={11} />
                            </button>
                         </div>
                      )}
                   </div>
                )}
                <div className="flex items-center gap-1.5 ml-auto">
                   <button 
                     onClick={handleReplaceAll}
                     disabled={!findText || matchCount === 0}
                     className="bg-[#2B1D18] hover:bg-[#3B2821] disabled:bg-[#D6CCC0] disabled:cursor-not-allowed text-[#F3D598] disabled:text-white text-[10px] font-semibold px-2.5 py-1 rounded-md transition-colors shadow-2xs"
                   >
                     Thay thế tất cả
                   </button>
                   <button 
                     onClick={() => {
                       setShowSearchReplace(false);
                       setFindText('');
                       setReplaceText('');
                     }}
                     className="text-[#7C655A] hover:text-[#2B1D18] text-[10px] font-medium px-1.5 py-1"
                   >
                     Hủy
                   </button>
                </div>
             </div>
          )}
          {editorViewMode === 'table' && hasSegments && (
             <div className="hidden lg:flex w-full bg-[#F3EEE5] text-[#5C4338] text-[9.5px] font-bold uppercase tracking-wider border-t border-[#DED5C9]">
                 <div className="w-[45%] py-1 px-2 border-r border-[#DED5C9]">Raw</div>
                 <div className="w-[55%] py-1 px-2">Edit</div>
             </div>
          )}
      </div>

      <div className="flex-1 overflow-y-auto bg-[#FFFEFA] pb-4">
        {editorViewMode === 'only-edit' ? (
          <OnlyEditDocument
            segments={data.segments || []}
            fallbackText={data.naturalTranslation || ''}
            chapterTitle={chapterTitle}
            fontSize={onlyEditFontSize}
            shortcuts={sharedShortcuts}
            shortcutsEnabled={sharedShortcutsEnabled}
            findText={findText}
            matchCase={matchCase}
            matchDiacritics={matchDiacritics}
            onUpdateSegment={onUpdateSegment}
            onUpdateAllSegments={onUpdateAllSegments}
          />
        ) : hasSegments ? (
             filterUntickedOnly && untickedIndices.length === 0 ? (
               <div className="py-12 px-4 text-center flex flex-col items-center gap-2.5 text-[#5C4338]">
                 <CheckCircle2 size={24} className="text-[#2B6B4F]" />
                 <div className="text-sm font-semibold text-[#2B1D18]">
                   Đã đánh dấu hoàn thành tất cả {visibleSegmentIndices.length}/{visibleSegmentIndices.length} đoạn!
                 </div>
                 <button
                   type="button"
                   onClick={() => setFilterUntickedOnly(false)}
                   className="px-3.5 py-1.5 rounded-lg bg-[#2B1D18] hover:bg-[#3B2821] text-[#F3D598] text-xs font-semibold transition-colors cursor-pointer"
                 >
                   Hiện lại toàn bộ bảng
                 </button>
               </div>
             ) : (
             <div className="w-full text-left m-0 p-0 border-none block lg:table lg:table-fixed border-collapse">
                <div className="divide-y divide-[#EFE9DE] block lg:table-row-group">
                   {processedSegments.map((item) => {
                      if (!item.isVisible) return null;
                      const idx = item.index;
                      const isDone = completedSet.has(idx);
                      if (filterUntickedOnly && isDone) return null;

                      return (
                        <SegmentRow
                          key={idx}
                          idx={idx}
                          cleanSource={item.cleanSource}
                          cleanNatural={item.cleanNatural}
                          cleanQuick={item.cleanQuick}
                          cleanDeepl={item.cleanDeepl}
                          isDone={isDone}
                          isFocusMode={isFocusMode}
                          fontSize={tableFontSize}
                          isHighlightedJump={highlightedJumpIdx === idx}
                          isActiveSearchMatch={Boolean(findText && activeMatchSegmentIdx === idx)}
                          isSearchMatch={Boolean(findText && matchingSegmentSet.has(idx))}
                          findText={findText}
                          matchCase={matchCase}
                          matchDiacritics={matchDiacritics}
                          shortcuts={sharedShortcuts}
                          layoutTick={layoutTick}
                          isConfirmDelete={confirmDeleteIndex === idx}
                          pattern={pattern}
                          termMap={termMap}
                          rawFocusSeq={fieldFocusRequest?.type === 'raw' && fieldFocusRequest.index === idx ? fieldFocusRequest.seq : 0}
                          vpFocusSeq={fieldFocusRequest?.type === 'vp' && fieldFocusRequest.index === idx ? fieldFocusRequest.seq : 0}
                          deeplFocusSeq={fieldFocusRequest?.type === 'deepl' && fieldFocusRequest.index === idx ? fieldFocusRequest.seq : 0}
                          onUpdateSegment={stableUpdateSegment}
                          onUpdateSegmentData={stableUpdateSegmentData}
                          onToggleComplete={stableToggleComplete}
                          onDeleteSegment={stableDeleteSegment}
                          onSetConfirmDeleteIndex={setConfirmDeleteIndex}
                          onOpenRowMenu={stableOpenRowMenu}
                          onEnterNext={stableEnterNext}
                          onVocabClick={stableVocabClick}
                        />
                      );
                   })}
                </div>
             </div>
             )
        ) : (
             <div className="p-3"><p className="leading-[1.25] text-[#2B1D18] whitespace-normal" style={{ fontSize: `${tableFontSize}px` }}>{data.naturalTranslation.trim()}</p></div>
        )}
      </div>

      {activeVocab && createPortal(
        <div 
          ref={popupRef} 
          style={{ 
            left: activeVocab.position.x, 
            top: activeVocab.position.y, 
            transform: activeVocab.side === 'bottom' ? 'translate(-50%, 0)' : 'translate(-50%, -100%)' 
          }} 
          className="fixed z-50 w-[275px] bg-[#FFFEFA] rounded-xl shadow-[0_14px_34px_rgba(43,29,24,0.22)] border border-[#DED5C9] animate-in fade-in zoom-in-95 duration-200 overflow-hidden"
        >
            {activeVocab.side === 'bottom' ? (
                <div className="absolute -top-1.5 left-1/2 -translate-x-1/2 w-3 h-3 bg-[#FFFEFA] border-l border-t border-[#DED5C9] rotate-45"></div>
            ) : (
                <div className="absolute -bottom-1.5 left-1/2 -translate-x-1/2 w-3 h-3 bg-[#FFFEFA] border-r border-b border-[#DED5C9] rotate-45"></div>
            )}
            <div className="p-3">
                {/* Header */}
                <div className="flex justify-between items-start mb-2 pb-1.5 border-b border-[#EFE9DE]">
                    <div>
                        <h3 className="text-base font-serif-sc font-bold text-[#2B1D18] leading-none mb-1 flex items-center gap-1.5">
                            {activeVocab.type === 'char' && <Users size={12} className="text-[#8F5E24]" />}
                            {activeVocab.item.term}
                        </h3>
                        <div className="flex items-center gap-1">
                            <span className="bg-[#EFE9DE] text-[#5C4338] px-1.5 py-0.5 rounded text-[8.5px] font-mono border border-[#DED5C9]">
                                {activeVocab.type === 'char' ? 'Nhân vật' : activeVocab.type === 'custom' ? 'Từ điển riêng' : activeVocab.item.pinyin || 'Gợi ý AI'}
                            </span>
                            {activeVocab.item.hanViet && activeVocab.type === 'ai' && (
                              <span className="text-[10px] text-[#7C655A] font-medium ml-1">
                                {activeVocab.item.hanViet}
                              </span>
                            )}
                        </div>
                    </div>
                    <div className="flex items-center gap-1">
                        {(activeVocab.type === 'custom' || activeVocab.type === 'char') && !isEditingVocabPopup && (
                            <>
                            <button 
                                onClick={() => setIsEditingVocabPopup(true)} 
                                className="text-[#5C4338] hover:text-[#2B1D18] px-1.5 py-0.5 rounded-md hover:bg-[#EFE9DE] transition-colors flex items-center gap-1 text-[10px] font-semibold border border-[#DED5C9] bg-[#FFFEFA]"
                                title="Sửa từ này"
                            >
                                <Pencil size={11} />
                                <span>Sửa</span>
                            </button>
                            <button 
                                onClick={() => handleDeleteVocabFromPopup(activeVocab)} 
                                className="text-red-700 hover:text-red-800 px-1.5 py-0.5 rounded-md hover:bg-red-50 transition-colors flex items-center gap-1 text-[10px] font-semibold border border-red-200 bg-[#FFFEFA]"
                                title="Xóa từ này"
                            >
                                <Trash2 size={11} />
                                <span>Xóa</span>
                            </button>
                            </>
                        )}
                        <button 
                            onClick={() => { setActiveVocab(null); setIsEditingVocabPopup(false); }} 
                            className="text-[#7C655A] hover:text-[#2B1D18] p-1 rounded-lg hover:bg-[#EFE9DE]"
                        >
                            <X size={12} />
                        </button>
                    </div>
                </div>

                {/* Content Body */}
                {isEditingVocabPopup && (activeVocab.type === 'custom' || activeVocab.type === 'char') ? (
                    <div className="space-y-2">
                        <div className="text-[10px] font-bold text-[#5C4338] uppercase tracking-wider flex items-center gap-1">
                            <Pencil size={10} /> Chỉnh sửa {activeVocab.type === 'char' ? 'nhân vật' : 'từ vựng'}
                        </div>
                        {activeVocab.type === 'custom' ? (
                            <>
                                <div>
                                    <label className="block text-[8px] font-bold text-[#7C655A] uppercase mb-0.5">Nghĩa / Tiếng Việt</label>
                                    <input 
                                        type="text" 
                                        value={popupMeaningInput} 
                                        onChange={(e) => setPopupMeaningInput(e.target.value)}
                                        className="w-full bg-[#FBF9F4] border border-[#DED5C9] rounded-md px-2 py-1 text-xs text-[#2B1D18] font-bold outline-none focus:border-[#8F5E24]" 
                                        autoFocus
                                    />
                                </div>
                                <div>
                                    <label className="block text-[8px] font-bold text-[#7C655A] uppercase mb-0.5">Phân loại</label>
                                    <input 
                                        type="text" 
                                        placeholder="VD: Vật phẩm, Địa danh..." 
                                        value={popupCategoryInput} 
                                        onChange={(e) => setPopupCategoryInput(e.target.value)}
                                        className="w-full bg-[#FBF9F4] border border-[#DED5C9] rounded-md px-2 py-1 text-xs text-[#2B1D18] outline-none focus:border-[#8F5E24]" 
                                    />
                                </div>
                            </>
                        ) : (
                            <>
                                <div>
                                    <label className="block text-[8px] font-bold text-[#7C655A] uppercase mb-0.5">Tên Việt hiển thị</label>
                                    <input 
                                        type="text" 
                                        value={popupMeaningInput} 
                                        onChange={(e) => setPopupMeaningInput(e.target.value)}
                                        className="w-full bg-[#FBF9F4] border border-[#DED5C9] rounded-md px-2 py-1 text-xs text-[#2B1D18] font-bold outline-none focus:border-[#8F5E24]" 
                                        autoFocus
                                    />
                                </div>
                                <div className="grid grid-cols-2 gap-1.5">
                                    <div>
                                        <label className="block text-[8px] font-bold text-[#7C655A] uppercase mb-0.5">Xưng hô (ngôi 3)</label>
                                        <input 
                                            type="text" 
                                            value={popupPronounsInput} 
                                            onChange={(e) => setPopupPronounsInput(e.target.value)}
                                            className="w-full bg-[#FBF9F4] border border-[#DED5C9] rounded-md px-2 py-1 text-xs text-[#2B1D18] outline-none focus:border-[#8F5E24]" 
                                        />
                                    </div>
                                    <div>
                                        <label className="block text-[8px] font-bold text-[#7C655A] uppercase mb-0.5">Mô tả</label>
                                        <input 
                                            type="text" 
                                            value={popupDescInput} 
                                            onChange={(e) => setPopupDescInput(e.target.value)}
                                            className="w-full bg-[#FBF9F4] border border-[#DED5C9] rounded-md px-2 py-1 text-xs text-[#2B1D18] outline-none focus:border-[#8F5E24]" 
                                        />
                                    </div>
                                </div>
                            </>
                        )}
                        <div className="flex items-center justify-between pt-1">
                            <button 
                                type="button"
                                onClick={() => handleDeleteVocabFromPopup(activeVocab)}
                                className="px-2 py-1 bg-red-50 text-red-700 hover:bg-red-100 rounded-md border border-red-200 text-[10px] font-semibold flex items-center gap-0.5"
                            >
                                <Trash2 size={10} /> Xóa
                            </button>
                            <div className="flex gap-1">
                                <button 
                                    type="button"
                                    onClick={() => setIsEditingVocabPopup(false)} 
                                    className="px-2 py-1 bg-[#EFE9DE] text-[#5C4338] hover:bg-[#E3DBD0] rounded-md text-[10px] font-semibold"
                                >
                                    Hủy
                                </button>
                                <button 
                                    type="button"
                                    onClick={() => handleSaveEditVocabPopup(activeVocab)} 
                                    className="px-2.5 py-1 bg-[#2B1D18] text-[#F3D598] hover:bg-[#3B2821] rounded-md text-[10px] font-semibold"
                                >
                                    Lưu
                                </button>
                            </div>
                        </div>
                    </div>
                ) : (
                    <div className="space-y-1.5">
                        <div className="flex justify-between items-baseline border-b border-[#EFE9DE] pb-0.5">
                            <span className="text-[8px] font-bold text-[#7C655A] uppercase tracking-wider">
                                {activeVocab.type === 'char' ? 'Tên Việt' : 'Hán Việt'}
                            </span>
                            <span className="text-xs text-[#2B1D18] font-medium">
                                {activeVocab.item.hanViet}
                            </span>
                        </div>
                        <div>
                            <div className="text-[8px] font-bold text-[#7C655A] uppercase tracking-wider mb-0.5">
                                {activeVocab.type === 'char' ? 'Tên hiển thị' : 'Nghĩa'}
                            </div>
                            <div className="text-xs font-bold text-[#2B1D18] bg-[#F6F2EA] px-2 py-1 rounded-md border border-[#E3DBD0]">
                                {activeVocab.item.meaning}
                            </div>
                        </div>
                        {activeVocab.item.explanation && (
                            <div>
                                <div className="text-[8px] font-bold text-[#7C655A] uppercase tracking-wider mb-0.5 flex items-center gap-1">
                                    <Info size={8} /> Chi tiết
                                </div>
                                <div className="text-[10.5px] text-[#5C4338] italic leading-tight bg-[#FFFEFA] border border-[#EFE9DE] p-1.5 rounded-md">
                                    {activeVocab.item.explanation}
                                </div>
                            </div>
                        )}

                        {/* Nút Thêm Nhanh dành cho Từ AI (Chưa có trong kho từ vựng) */}
                        {activeVocab.type === 'ai' && (
                            <div className="pt-2 border-t border-[#EFE9DE] space-y-1">
                                <div className="text-[8.5px] font-bold text-[#7C655A] uppercase tracking-wider">Thêm nhanh vào kho:</div>
                                <div className="grid grid-cols-2 gap-1.5">
                                    <button
                                        type="button"
                                        onClick={() => handleQuickAddAiVocab(activeVocab.item, 'term')}
                                        className="px-2 py-1.5 bg-[#2B1D18] text-[#F3D598] hover:bg-[#3B2821] rounded-lg text-[10px] font-semibold flex items-center justify-center gap-1 shadow-2xs transition-colors cursor-pointer"
                                    >
                                        <Plus size={11} /> + Từ vựng
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => handleQuickAddAiVocab(activeVocab.item, 'char')}
                                        className="px-2 py-1.5 bg-[#EFE9DE] text-[#2B1D18] hover:bg-[#E3DBD0] border border-[#DED5C9] rounded-lg text-[10px] font-semibold flex items-center justify-center gap-1 shadow-2xs transition-colors cursor-pointer"
                                    >
                                        <UserPlus size={11} /> + Nhân vật
                                    </button>
                                </div>
                            </div>
                        )}
                    </div>
                )}
            </div>
        </div>,
        document.body
      )}

      {showNamingModal && createPortal(
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-[#1B110D]/55 backdrop-blur-xs p-4 animate-in fade-in duration-200">
          <div className="bg-[#FFFEFA] border border-[#DED5C9] rounded-2xl shadow-[0_24px_60px_-15px_rgba(27,17,13,0.45)] w-full max-w-md overflow-hidden animate-in zoom-in-95 duration-200">
            <div className="bg-[#2B1D18] px-5 py-3.5 flex items-center justify-between">
              <span className="font-editorial text-base font-semibold text-[#FBF6EC] flex items-center gap-2">
                <FileDown size={15} className="text-[#F3D598]" />
                <span>Đặt tên file Word</span>
              </span>
              <button 
                onClick={() => setShowNamingModal(false)}
                className="text-[#E5DBD2] hover:text-white p-1.5 rounded-lg hover:bg-white/10 transition-colors"
              >
                <X size={16} />
              </button>
            </div>
            
            <div className="p-5">
              <label className="block text-[11px] font-semibold text-[#5C4338] uppercase tracking-wider mb-2">
                Tên file (hệ thống sẽ tự động thêm .doc):
              </label>
              <input
                type="text"
                value={exportFileName}
                onChange={(e) => setExportFileName(e.target.value)}
                placeholder="VD: chuong_153_doi_chieu"
                className="w-full bg-[#FBF9F4] border border-[#DED5C9] rounded-lg px-3 py-2 text-[#2B1D18] text-sm outline-none focus:border-[#8F5E24] focus:ring-1 focus:ring-[#8F5E24] transition-all font-medium"
                autoFocus
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    handleConfirmExport();
                  }
                }}
              />
              <p className="text-[11px] text-[#7C655A] mt-2">
                Bảng sẽ xuất ra Word gồm 4 cột đối chiếu: Raw, Vietphrase, DeepL và Edit.
              </p>
            </div>
            
            <div className="bg-[#F6F2EA] px-5 py-3 border-t border-[#E3DBD0] flex justify-end gap-2">
              <button
                onClick={() => setShowNamingModal(false)}
                className="px-3.5 py-1.5 rounded-lg text-xs font-semibold text-[#5C4338] hover:bg-[#EFE9DE] transition-all"
              >
                Hủy
              </button>
              <button
                onClick={handleConfirmExport}
                className="px-4 py-1.5 rounded-lg bg-[#2B1D18] hover:bg-[#3B2821] text-[#F3D598] text-xs font-semibold transition-all shadow-2xs"
              >
                Xuất file
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {showSaveArchiveModal && createPortal(
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#1B110D]/55 backdrop-blur-xs animate-in fade-in duration-200">
          <div className="bg-[#FFFEFA] rounded-2xl border border-[#DED5C9] shadow-[0_24px_60px_-15px_rgba(27,17,13,0.45)] w-full max-w-md overflow-hidden transform animate-in zoom-in-95 duration-150">
            <div className="px-5 py-3.5 bg-[#2B1D18] flex justify-between items-center">
              <div className="flex items-center gap-2 text-[#FBF6EC] font-editorial font-semibold text-base">
                <BookOpen size={16} className="text-[#F3D598]" />
                <span>Lưu chương vào kho lưu trữ</span>
              </div>
              <button onClick={() => setShowSaveArchiveModal(false)} className="text-[#E5DBD2] hover:text-white p-1.5 rounded-lg hover:bg-white/10 transition-colors">
                <X size={16} />
              </button>
            </div>
            
            <div className="p-5">
              <label className="block text-[11px] font-semibold text-[#5C4338] mb-2 uppercase tracking-wider">Tên chương để lưu trữ</label>
              <input
                type="text"
                value={archiveChapterName}
                onChange={(e) => setArchiveChapterName(e.target.value)}
                placeholder="VD: Chương 123: Tiêu đề chương"
                className={`w-full bg-[#FBF9F4] border ${
                  isDuplicateChapterName 
                    ? 'border-red-500 focus:border-red-500 focus:ring-1 focus:ring-red-500 text-red-900 bg-red-50/20' 
                    : 'border-[#DED5C9] focus:border-[#8F5E24] focus:ring-1 focus:ring-[#8F5E24] text-[#2B1D18]'
                } rounded-lg px-3 py-2 text-sm outline-none transition-all font-medium`}
                autoFocus
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    handleConfirmSaveArchive();
                  }
                }}
              />
              {isDuplicateChapterName && (
                <p className="text-xs text-red-600 font-semibold mt-2 flex items-center gap-1.5 animate-in fade-in">
                  <span>Không được đặt trùng tên chương đã có! Tên chương này đã tồn tại trong kho chương.</span>
                </p>
              )}
              <p className="text-[11px] text-[#7C655A] mt-2">
                Chương sẽ được lưu trữ cục bộ để tích lũy. Khi cần có thể tải ZIP toàn bộ hoặc khôi phục để sửa tiếp.
              </p>
            </div>
            
            <div className="bg-[#F6F2EA] px-5 py-3 border-t border-[#E3DBD0] flex justify-end gap-2">
              <button
                onClick={() => setShowSaveArchiveModal(false)}
                className="px-3.5 py-1.5 rounded-lg text-xs font-semibold text-[#5C4338] hover:bg-[#EFE9DE] transition-all"
              >
                Hủy
              </button>
              <button
                onClick={handleConfirmSaveArchive}
                disabled={isDuplicateChapterName || !archiveChapterName.trim()}
                className={`px-4 py-1.5 rounded-lg text-xs font-semibold transition-all shadow-2xs ${
                  isDuplicateChapterName || !archiveChapterName.trim()
                    ? 'bg-[#D6CCC0] text-white cursor-not-allowed'
                    : 'bg-[#2B1D18] hover:bg-[#3B2821] text-[#F3D598]'
                }`}
              >
                Lưu Chương
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {selectionPopup && createPortal(
        <div 
          className="fixed z-[95] selection-popup-container bg-[#FFFEFA] rounded-xl shadow-[0_14px_40px_rgba(43,29,24,0.22)] border border-[#DED5C9] animate-in fade-in zoom-in-95 duration-150 overflow-hidden flex flex-col"
          style={{ 
            left: `${popupCoords.left}px`, 
            top: `${popupCoords.top}px`, 
            width: `${popupCoords.width}px`,
            maxHeight: 'min(380px, calc(100dvh - 24px))'
          }}
        >
          {/* Header */}
          <div className="bg-[#EFE9DE] px-3.5 py-2 border-b border-[#DED5C9] flex justify-between items-center shrink-0">
            <span className="text-[10px] font-bold text-[#5C4338] uppercase tracking-wider">
              Tra cứu & Thêm nhanh
            </span>
            <button 
              onClick={() => setSelectionPopup(null)} 
              className="text-[#7C655A] hover:text-[#2B1D18] p-1 rounded-lg hover:bg-[#E3DBD0] transition-colors"
            >
              <X size={12} />
            </button>
          </div>

          <div className="p-3.5 space-y-3 overflow-y-auto scrollbar-thin max-h-[300px]">
            {selectionPopup.type === 'idle' && (
              <>
                <div className="space-y-2">
                  <div>
                    <div className="text-[9px] font-bold text-[#7C655A] uppercase tracking-wider mb-0.5">Cụm từ chọn</div>
                    <div className="text-sm font-serif-sc font-bold text-[#2B1D18] bg-[#F6F2EA] border border-[#E3DBD0] px-2.5 py-1 rounded-md leading-snug">
                      {selectionPopup.text}
                    </div>
                  </div>

                  <div>
                    <div className="text-[9px] font-bold text-[#7C655A] uppercase tracking-wider mb-0.5">Nghĩa Vietphrase</div>
                    <div className="text-xs font-semibold text-[#2B1D18] bg-[#FBF9F4] px-2.5 py-1.5 rounded-md border border-[#E3DBD0] leading-snug">
                      {selectionPopup.vietphrase || <span className="opacity-45 not-italic font-normal text-[10px]">Không có trong từ điển thô</span>}
                    </div>
                  </div>

                  {/* Nghĩa Lạc Việt */}
                  <div>
                    <div className="text-[9px] font-bold text-[#2B6B4F] uppercase tracking-wider mb-0.5 flex items-center justify-between">
                      <span>Nghĩa Lạc Việt</span>
                      {selectionPopup.lacviet?.found && (
                        <span className="text-[8.5px] font-normal text-[#2B6B4F]/80">
                          {selectionPopup.lacviet.charByChar && selectionPopup.lacviet.charByChar.length > 0 ? 'Từng chữ' : 'Cụm từ'}
                        </span>
                      )}
                    </div>
                    {selectionPopup.lacviet?.found ? (
                      <div className="text-xs text-[#1B5E20] bg-emerald-50/75 border border-emerald-200/80 rounded-md p-1.5 space-y-1.5 max-h-52 overflow-y-auto">
                        {selectionPopup.lacviet.charByChar && selectionPopup.lacviet.charByChar.length > 0 ? (
                          <div className="space-y-1.5">
                            {selectionPopup.lacviet.charByChar.map((cItem, cIdx) => (
                              <div 
                                key={cIdx} 
                                onClick={() => {
                                  const singleMeaning = cleanMeaningForVocab(cItem.meaning);
                                  setVocabMeaning(singleMeaning);
                                  setSelectionPopup(prev => prev ? { ...prev, type: 'vocab' } : null);
                                }}
                                className="flex items-start gap-1.5 text-[11px] leading-snug hover:bg-emerald-100/60 p-1 rounded cursor-pointer transition-colors"
                                title="Bấm để dùng nghĩa này tạo từ vựng"
                              >
                                <span className="font-bold font-serif-sc text-emerald-950 bg-emerald-200/70 px-1 py-0.5 rounded text-[11px] shrink-0 mt-0.5">
                                  {cItem.char}
                                </span>
                                <span className="text-[#2B6B4F] break-words whitespace-pre-line leading-relaxed">
                                  {formatDictionaryDefinition(cItem.meaning)}
                                </span>
                              </div>
                            ))}
                          </div>
                        ) : (
                          <div 
                            onClick={() => {
                              const cleanMeaning = cleanMeaningForVocab(selectionPopup.lacviet?.meaning || '');
                              setVocabMeaning(cleanMeaning);
                              setSelectionPopup(prev => prev ? { ...prev, type: 'vocab' } : null);
                            }}
                            className="font-medium text-[11.5px] break-words hover:bg-emerald-100/60 p-1 rounded cursor-pointer transition-colors whitespace-pre-line leading-relaxed"
                            title="Bấm để dùng nghĩa này tạo từ vựng"
                          >
                            {formatDictionaryDefinition(selectionPopup.lacviet.meaning)}
                          </div>
                        )}
                      </div>
                    ) : (
                      <div className="text-[10px] text-[#7C655A] opacity-70 bg-[#F6F2EA] px-2 py-1 rounded-md border border-[#E3DBD0] leading-snug">
                        Chưa có trong từ điển Lạc Việt
                      </div>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2 pt-1 border-t border-[#EFE9DE]">
                  <button
                    onClick={() => {
                      setSelectionPopup(prev => prev ? { ...prev, type: 'vocab' } : null);
                      const initialMeaning = selectionPopup.vietphrase || (selectionPopup.lacviet?.found ? cleanMeaningForVocab(selectionPopup.lacviet.meaning) : '');
                      setVocabMeaning(initialMeaning);
                    }}
                    className="flex flex-col items-center justify-center p-1.5 rounded-lg bg-[#FFFEFA] border border-[#DED5C9] hover:border-[#8F5E24] hover:bg-[#F6F2EA] text-center transition-all group/btn"
                  >
                    <BookOpen size={14} className="text-[#8F5E24] mb-0.5 group-hover/btn:scale-110 transition-transform" />
                    <span className="text-[9.5px] font-semibold text-[#2B1D18]">+ Kho từ vựng</span>
                  </button>

                  <button
                    onClick={() => {
                      setSelectionPopup(prev => prev ? { ...prev, type: 'char' } : null);
                      const initialMeaning = selectionPopup.vietphrase || (selectionPopup.lacviet?.found ? cleanMeaningForVocab(selectionPopup.lacviet.meaning) : '');
                      setCharVietName(initialMeaning);
                    }}
                    className="flex flex-col items-center justify-center p-1.5 rounded-lg bg-[#FFFEFA] border border-[#DED5C9] hover:border-[#8F5E24] hover:bg-[#F6F2EA] text-center transition-all group/btn"
                  >
                    <Users size={14} className="text-[#8F5E24] mb-0.5 group-hover/btn:scale-110 transition-transform" />
                    <span className="text-[9.5px] font-semibold text-[#2B1D18]">+ Nhân vật</span>
                  </button>
                </div>
              </>
            )}

            {selectionPopup.type === 'vocab' && (
              <div className="space-y-2.5">
                <div className="text-xs font-bold text-[#2B1D18] flex items-center gap-1.5 pb-1 border-b border-[#EFE9DE]">
                  <BookOpen size={12} className="text-[#8F5E24]" />
                  <span>Thêm cụm từ mới</span>
                </div>

                <div className="space-y-1.5">
                  <div>
                    <label className="block text-[8px] font-bold text-[#7C655A] uppercase tracking-wider mb-0.5">Cụm từ Trung</label>
                    <input 
                      type="text" 
                      value={selectionPopup.text} 
                      disabled
                      className="w-full bg-[#F6F2EA] border border-[#DED5C9] rounded-md px-2 py-1 text-[#2B1D18] text-xs font-medium font-serif-sc"
                    />
                  </div>
                  <div>
                    <label className="block text-[8px] font-bold text-[#7C655A] uppercase tracking-wider mb-0.5">Nghĩa Việt (Tự điền)</label>
                    <input 
                      type="text" 
                      value={vocabMeaning} 
                      onChange={(e) => setVocabMeaning(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && vocabMeaning.trim()) {
                          handleSaveSelectedVocab();
                        }
                      }}
                      placeholder="Nhập nghĩa cho từ..."
                      className="w-full bg-[#FBF9F4] border border-[#DED5C9] rounded-md px-2 py-1 text-[#2B1D18] text-xs font-bold outline-none focus:border-[#8F5E24] focus:ring-1 focus:ring-[#8F5E24] transition-all"
                      autoFocus
                    />
                  </div>
                  <div>
                    <label className="block text-[8px] font-bold text-[#7C655A] uppercase tracking-wider mb-0.5">Phân loại (Không bắt buộc)</label>
                    {isCreatingCategory ? (
                      <div className="flex gap-1 items-center">
                        <input
                          type="text"
                          value={newCategoryInput}
                          onChange={(e) => setNewCategoryInput(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              if (newCategoryInput.trim()) {
                                setVocabCategory(newCategoryInput.trim());
                              }
                              setIsCreatingCategory(false);
                            }
                          }}
                          placeholder="Nhập tên phân loại mới..."
                          className="w-full bg-[#FBF9F4] border border-[#DED5C9] rounded-md px-2 py-1 text-[#2B1D18] text-xs outline-none focus:border-[#8F5E24] focus:ring-1 focus:ring-[#8F5E24]"
                          autoFocus
                        />
                        <button
                          type="button"
                          onClick={() => {
                            if (newCategoryInput.trim()) {
                              setVocabCategory(newCategoryInput.trim());
                            }
                            setIsCreatingCategory(false);
                          }}
                          className="px-2 py-1 bg-[#2B1D18] text-[#F3D598] rounded-md text-[10px] font-semibold whitespace-nowrap hover:bg-[#3B2821]"
                        >
                          Lưu
                        </button>
                        <button
                          type="button"
                          onClick={() => setIsCreatingCategory(false)}
                          className="px-2 py-1 bg-[#EFE9DE] text-[#2B1D18] rounded-md text-[10px] font-semibold whitespace-nowrap hover:bg-[#E3DBD0]"
                        >
                          Hủy
                        </button>
                      </div>
                    ) : (
                      <div className="flex gap-1 items-center">
                        <select
                          value={vocabCategory}
                          onChange={(e) => {
                            if (e.target.value === '__new__') {
                              setIsCreatingCategory(true);
                              setNewCategoryInput('');
                            } else {
                              setVocabCategory(e.target.value);
                            }
                          }}
                          className="w-full bg-[#FBF9F4] border border-[#DED5C9] rounded-md px-2 py-1 text-[#2B1D18] text-xs outline-none focus:border-[#8F5E24] focus:ring-1 focus:ring-[#8F5E24] cursor-pointer"
                        >
                          <option value="">Chưa phân loại</option>
                          {allCategories.map(cat => (
                            <option key={cat} value={cat}>{cat}</option>
                          ))}
                          <option value="__new__" className="text-blue-700 font-bold">+ Thêm phân loại mới...</option>
                        </select>
                      </div>
                    )}
                  </div>
                </div>

                {saveStatus ? (
                  <div className={`text-[10px] font-semibold text-center py-1 rounded-md ${
                    saveStatus.type === 'success' ? 'bg-emerald-50 text-[#2B6B4F] border border-emerald-200' : 'bg-red-50 text-red-700 border border-red-200'
                  }`}>
                    {saveStatus.message}
                  </div>
                ) : (
                  <div className="flex gap-1.5 justify-end pt-1.5 border-t border-[#EFE9DE]">
                    <button 
                      onClick={() => setSelectionPopup(prev => prev ? { ...prev, type: 'idle' } : null)}
                      className="px-2 py-1 rounded-md text-[10px] font-semibold text-[#5C4338] hover:bg-[#EFE9DE] transition-all"
                    >
                      Quay lại
                    </button>
                    <button 
                      onClick={handleSaveSelectedVocab}
                      disabled={!vocabMeaning.trim()}
                      className="px-2.5 py-1 bg-[#2B1D18] hover:bg-[#3B2821] disabled:opacity-50 text-[#F3D598] rounded-md text-[10px] font-semibold transition-all"
                    >
                      Lưu từ vựng
                    </button>
                  </div>
                )}
              </div>
            )}

            {selectionPopup.type === 'char' && (
              <div className="space-y-2">
                <div className="text-xs font-bold text-[#2B1D18] flex items-center gap-1.5 pb-1 border-b border-[#EFE9DE]">
                  <Users size={12} className="text-[#8F5E24]" />
                  <span>Thêm nhân vật mới</span>
                </div>

                <div className="space-y-1.5">
                  <div>
                    <label className="block text-[8px] font-bold text-[#7C655A] uppercase tracking-wider mb-0.5">Tên tiếng Trung</label>
                    <input 
                      type="text" 
                      value={selectionPopup.text} 
                      disabled
                      className="w-full bg-[#F6F2EA] border border-[#DED5C9] rounded-md px-2 py-0.5 text-[#2B1D18] text-xs font-medium font-serif-sc"
                    />
                  </div>
                  <div>
                    <label className="block text-[8px] font-bold text-[#7C655A] uppercase tracking-wider mb-0.5">Tên tiếng Việt (Tự điền)</label>
                    <input 
                      type="text" 
                      value={charVietName} 
                      onChange={(e) => setCharVietName(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && charVietName.trim()) {
                          handleSaveSelectedCharacter();
                        }
                      }}
                      placeholder="Nhập tên tiếng Việt..."
                      className="w-full bg-[#FBF9F4] border border-[#DED5C9] rounded-md px-2 py-1 text-[#2B1D18] text-xs font-bold outline-none focus:border-[#8F5E24] focus:ring-1 focus:ring-[#8F5E24] transition-all"
                      autoFocus
                    />
                  </div>
                  <div>
                    <label className="block text-[8px] font-bold text-[#7C655A] uppercase tracking-wider mb-0.5">Đại từ xưng hô (Pronoun)</label>
                    <input 
                      type="text" 
                      value={charPronoun} 
                      onChange={(e) => setCharPronoun(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && charVietName.trim()) {
                          handleSaveSelectedCharacter();
                        }
                      }}
                      placeholder="VD: Hắn, Nàng, Y, Linh thú..."
                      className="w-full bg-[#FBF9F4] border border-[#DED5C9] rounded-md px-2 py-0.5 text-[#2B1D18] text-xs outline-none focus:border-[#8F5E24] focus:ring-1 focus:ring-[#8F5E24] transition-all"
                    />
                  </div>
                  <div>
                    <label className="block text-[8px] font-bold text-[#7C655A] uppercase tracking-wider mb-0.5">Mô tả chi tiết</label>
                    <textarea 
                      value={charDescription} 
                      onChange={(e) => setCharDescription(e.target.value)}
                      placeholder="Mô tả lai lịch, môn phái, vũ khí..."
                      className="w-full bg-[#FBF9F4] border border-[#DED5C9] rounded-md px-2 py-1 text-[#2B1D18] text-[10px] h-10 outline-none focus:border-[#8F5E24] focus:ring-1 focus:ring-[#8F5E24] transition-all resize-none"
                    />
                  </div>
                </div>

                {saveStatus ? (
                  <div className={`text-[10px] font-semibold text-center py-1 rounded-md ${
                    saveStatus.type === 'success' ? 'bg-emerald-50 text-[#2B6B4F] border border-emerald-200' : 'bg-red-50 text-red-700 border border-red-200'
                  }`}>
                    {saveStatus.message}
                  </div>
                ) : (
                  <div className="flex gap-1.5 justify-end pt-1.5 border-t border-[#EFE9DE]">
                    <button 
                      onClick={() => setSelectionPopup(prev => prev ? { ...prev, type: 'idle' } : null)}
                      className="px-2 py-1 rounded-md text-[10px] font-semibold text-[#5C4338] hover:bg-[#EFE9DE] transition-all"
                    >
                      Quay lại
                    </button>
                    <button 
                      onClick={handleSaveSelectedCharacter}
                      disabled={!charVietName.trim()}
                      className="px-2.5 py-1 bg-[#2B1D18] hover:bg-[#3B2821] disabled:opacity-50 text-[#F3D598] rounded-md text-[10px] font-semibold transition-all"
                    >
                      Lưu nhân vật
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>,
        document.body
      )}

      {/* Modal Chỉnh sửa chi tiết hàng (Raw, Vietphrase, DeepL, Bản edit) */}
      {modalEditRow && createPortal(
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#1B110D]/55 backdrop-blur-xs">
          <div className="bg-[#FFFEFA] rounded-2xl shadow-[0_24px_60px_-15px_rgba(27,17,13,0.45)] w-full max-w-2xl border border-[#DED5C9] overflow-hidden flex flex-col max-h-[90vh] animate-in fade-in zoom-in-95">
            <div className="px-5 py-3.5 bg-[#2B1D18] flex items-center justify-between">
              <div className="flex items-center gap-2">
                <SlidersHorizontal size={16} className="text-[#F3D598]" />
                <h3 className="font-editorial font-semibold text-base text-[#FBF6EC]">
                  Chỉnh sửa hàng #{modalEditRow.index + 1}
                </h3>
              </div>
              <button 
                type="button"
                onClick={() => setModalEditRow(null)}
                className="text-[#E5DBD2] hover:text-white p-1.5 rounded-lg hover:bg-white/10 transition-colors"
              >
                <X size={16} />
              </button>
            </div>

            <div className="p-4 space-y-3 overflow-y-auto flex-1">
              {/* Raw */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-semibold text-[#5C4338] flex items-center gap-1.5">
                    <span>Raw</span>
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      const autoVp = vietphraseEngine.translate(modalEditRow.source || '', customMap) || '';
                      setModalEditRow(prev => prev ? { ...prev, quick: autoVp } : null);
                    }}
                    className="text-[11px] text-[#8F5E24] hover:text-[#2B1D18] hover:underline flex items-center gap-1"
                    title="Tự động tạo Vietphrase dựa trên Raw này"
                  >
                    <RefreshCw size={11} />
                    <span>Tạo Vietphrase từ Raw này</span>
                  </button>
                </div>
                <textarea
                  value={modalEditRow.source}
                  onChange={(e) => setModalEditRow(prev => prev ? { ...prev, source: e.target.value } : null)}
                  rows={3}
                  placeholder="Nhập bản gốc tiếng Trung..."
                  className="w-full text-[14px] font-serif-sc p-2.5 border border-[#DED5C9] rounded-lg bg-[#FBF9F4] text-[#2B1D18] outline-none focus:border-[#8F5E24] focus:ring-1 focus:ring-[#8F5E24]"
                />
              </div>

              {/* Vietphrase */}
              <div>
                <label className="block text-xs font-semibold text-[#7C655A] mb-1">
                  Vietphrase
                </label>
                <textarea
                  value={modalEditRow.quick}
                  onChange={(e) => setModalEditRow(prev => prev ? { ...prev, quick: e.target.value } : null)}
                  rows={2}
                  placeholder="Nhập Vietphrase..."
                  className="w-full text-xs p-2.5 border border-[#DED5C9] rounded-lg bg-[#FBF9F4] text-[#5C4338] outline-none focus:border-[#8F5E24] focus:ring-1 focus:ring-[#8F5E24]"
                />
              </div>

              {/* Deepl / Google */}
              <div>
                <label className="block text-xs font-semibold text-[#7C655A] mb-1">
                  DeepL
                </label>
                <textarea
                  value={modalEditRow.deepl}
                  onChange={(e) => setModalEditRow(prev => prev ? { ...prev, deepl: e.target.value } : null)}
                  rows={2}
                  placeholder="Nhập DeepL..."
                  className="w-full text-xs p-2.5 border border-[#DED5C9] rounded-lg bg-[#FBF9F4] text-[#4A332B] outline-none focus:border-[#8F5E24] focus:ring-1 focus:ring-[#8F5E24]"
                />
              </div>

              {/* Natural translation */}
              <div>
                <label className="block text-xs font-semibold text-[#2B1D18] mb-1">
                  Edit
                </label>
                <textarea
                  value={modalEditRow.natural}
                  onChange={(e) => setModalEditRow(prev => prev ? { ...prev, natural: e.target.value } : null)}
                  rows={3}
                  placeholder="Nhập Edit hoàn chỉnh..."
                  className="w-full text-xs p-2.5 border border-[#8F5E24]/60 rounded-lg bg-[#FFFEFA] text-[#2B1D18] font-medium outline-none focus:border-[#8F5E24] focus:ring-1 focus:ring-[#8F5E24]"
                />
              </div>
            </div>

            <div className="px-4 py-3 bg-[#F6F2EA] border-t border-[#E3DBD0] flex items-center justify-between">
              {onDeleteSegment ? (
                <button
                  type="button"
                  onClick={() => {
                    if (window.confirm(`Bạn có chắc muốn xóa hàng #${modalEditRow.index + 1} này không?`)) {
                      onDeleteSegment(modalEditRow.index);
                      setModalEditRow(null);
                    }
                  }}
                  className="px-3 py-1.5 text-xs text-red-700 hover:bg-red-50 rounded-lg border border-red-200 font-semibold flex items-center gap-1.5 transition-colors"
                >
                  <Trash2 size={13} /> Xóa hàng này
                </button>
              ) : <div />}

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setModalEditRow(null)}
                  className="px-3.5 py-1.5 text-xs font-semibold text-[#5C4338] hover:bg-[#EFE9DE] rounded-lg transition-colors"
                >
                  Hủy
                </button>
                <button
                  type="button"
                  onClick={handleSaveModalRow}
                  className="px-4 py-1.5 text-xs font-semibold bg-[#2B1D18] hover:bg-[#3B2821] text-[#F3D598] rounded-lg shadow-2xs flex items-center gap-1.5 transition-colors"
                >
                  <Check size={14} /> Lưu thay đổi
                </button>
              </div>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* Context Menu / Options Menu cho từng hàng */}
      {rowMenu && createPortal(
        <div 
          className="fixed z-9999 bg-[#FFFEFA] border border-[#DED5C9] shadow-[0_14px_34px_rgba(43,29,24,0.2)] rounded-xl py-1 min-w-[210px] text-[12px] text-[#2B1D18] animate-in fade-in zoom-in-95 duration-100 divide-y divide-[#EFE9DE]"
          style={{
            top: Math.min(Math.max(8, rowMenu.y), window.innerHeight - 250),
            left: Math.min(Math.max(8, rowMenu.x), window.innerWidth - 225),
          }}
          onClick={(e) => e.stopPropagation()}
        >
          <div className="px-3 py-1.5 text-[10px] font-bold text-[#7C655A] uppercase tracking-wider bg-[#F3EEE5] flex items-center justify-between">
            <span>Hàng #{rowMenu.index + 1}</span>
            <span className="text-[9px] font-normal text-[#9C8A80] lowercase">tùy chọn chỉnh sửa</span>
          </div>

          <div className="py-0.5">
            <button
              type="button"
              onClick={() => {
                const targetIdx = rowMenu.index;
                setRowMenu(null);
                setFieldFocusRequest({ type: 'raw', index: targetIdx, seq: Date.now() });
              }}
              className="w-full text-left px-3 py-1.5 hover:bg-[#EFE9DE] flex items-center gap-2 cursor-pointer transition-colors"
            >
              <Pencil size={12} className="text-[#8F5E24]" />
              <span>Sửa Raw</span>
            </button>
            <button
              type="button"
              onClick={() => {
                const targetIdx = rowMenu.index;
                setRowMenu(null);
                setFieldFocusRequest({ type: 'vp', index: targetIdx, seq: Date.now() });
              }}
              className="w-full text-left px-3 py-1.5 hover:bg-[#EFE9DE] flex items-center gap-2 cursor-pointer transition-colors"
            >
              <Pencil size={12} className="text-[#8F5E24]" />
              <span>Sửa Vietphrase</span>
            </button>
            <button
              type="button"
              onClick={() => {
                const targetIdx = rowMenu.index;
                setRowMenu(null);
                setFieldFocusRequest({ type: 'deepl', index: targetIdx, seq: Date.now() });
              }}
              className="w-full text-left px-3 py-1.5 hover:bg-[#EFE9DE] flex items-center gap-2 cursor-pointer transition-colors"
            >
              <Pencil size={12} className="text-[#8F5E24]" />
              <span>Sửa DeepL</span>
            </button>
          </div>

          <div className="py-0.5">
            <button
              type="button"
              onClick={() => {
                const seg = data.segments[rowMenu.index];
                const rawQuick = seg?.source ? vietphraseEngine.translate(seg.source || '', customMap) : (seg?.quick || '');
                const quick = vietphraseEngine.cleanOmittedParticleArtifacts(cleanTextArtifacts(rawQuick));
                setModalEditRow({
                  index: rowMenu.index,
                  source: seg?.source || '',
                  quick: quick || '',
                  deepl: seg?.deepl || '',
                  natural: seg?.natural || ''
                });
                setRowMenu(null);
              }}
              className="w-full text-left px-3 py-1.5 hover:bg-[#EFE9DE] flex items-center gap-2 cursor-pointer transition-colors font-medium text-[#2B1D18]"
            >
              <SlidersHorizontal size={12} className="text-[#8F5E24]" />
              <span>Chỉnh sửa chi tiết hàng...</span>
            </button>
            <button
              type="button"
              onClick={() => {
                onToggleComplete?.(rowMenu.index);
                setRowMenu(null);
              }}
              className="w-full text-left px-3 py-1.5 hover:bg-[#EFE9DE] flex items-center gap-2 cursor-pointer transition-colors"
            >
              <CheckCircle2 size={12} className={completedSegments?.includes(rowMenu.index) ? "text-[#2B6B4F]" : "text-[#9C8A80]"} />
              <span>{completedSegments?.includes(rowMenu.index) ? 'Bỏ đánh dấu hoàn thành' : 'Đánh dấu hoàn thành'}</span>
            </button>
          </div>

          {onDeleteSegment && (
            <div className="py-0.5">
              <button
                type="button"
                onClick={() => {
                  const idxToDelete = rowMenu.index;
                  setRowMenu(null);
                  setConfirmDeleteIndex(idxToDelete);
                }}
                className="w-full text-left px-3 py-1.5 hover:bg-red-50 text-red-700 flex items-center gap-2 cursor-pointer transition-colors"
              >
                <Trash2 size={12} />
                <span>Xóa hàng này</span>
              </button>
            </div>
          )}
        </div>,
        document.body
      )}
    </div>
  );
};
