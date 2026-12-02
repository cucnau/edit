import React, { useState, useMemo } from 'react';
import { Novel, Chapter, CustomTerm } from '../types';
import { AuthPanel } from './AuthPanel';
import { PWAInstallButton } from './PWAControls';
import { vietphraseEngine } from '../services/vietphraseService';
import { AppThemeId, useAppTheme } from '../services/themeService';
import { ChristmasLightGarland } from './ThemeBackdrop';
import JSZip from 'jszip';
import {
  BookOpen,
  FileText,
  FolderOpen,
  FolderPlus,
  Plus,
  Search,
  LayoutGrid,
  List,
  Trash2,
  RotateCcw,
  MoreVertical,
  Pencil,
  Check,
  X,
  FileDown,
  FolderDown,
  Loader2,
  ArrowLeft,
  ChevronRight,
  BarChart3,
  Palette
} from 'lucide-react';

interface HomeScreenProps {
  novels: Novel[];
  chapters: Chapter[];
  customTerms: CustomTerm[];
  selectedNovelFilter: string; // '' = Tất cả truyện
  onSelectNovelFilter: (novelId: string) => void;
  onCreateNovel: (name: string) => Promise<Novel | null>;
  onRenameNovel: (id: string, newName: string) => Promise<void>;
  onOpenChapter: (chapter: Chapter) => void;
  onCreateNewChapter: (chapterName: string, novelId?: string) => Promise<void>;
  onRenameChapter: (id: string, newName: string) => Promise<void>;
  onMoveToTrash: (id: string) => Promise<void>;
  onRestoreFromTrash: (id: string) => Promise<void>;
  onPermanentDeleteChapter: (id: string) => Promise<void>;
  onEmptyTrash: () => Promise<void>;
  isLoadingData?: boolean;
  isSignedIn: boolean;
  onOpenProductivityStats?: () => void;
  onOpenThemeStore?: () => void;
  isAdmin?: boolean;
  pendingApprovalCount?: number;
  onOpenAdminApprovals?: () => void;
}

const HomeHeaderThemeArt: React.FC<{ themeId: AppThemeId }> = ({ themeId }) => {
  return (
    <div
      aria-hidden="true"
      className="hidden lg:flex flex-1 self-stretch items-start justify-center min-w-[160px] px-2 overflow-visible pointer-events-none select-none"
    >
      {themeId === 'default' && (
        <svg viewBox="0 0 460 54" className="h-[52px] w-full max-w-[460px] overflow-visible" fill="none">
          {/* Dây treo uốn võng từ mép trên header */}
          <path
            d="M 10 2 Q 230 14, 450 2"
            stroke="#F3D598"
            strokeOpacity="0.6"
            strokeWidth="1.4"
            strokeLinecap="round"
          />

          {/* 1. Hạnh nhân rang & lá bạc hà */}
          <g transform="translate(65, 4.6)">
            <circle cx="0" cy="0" r="2.1" fill="#F3D598" />
            <g>
              <animateTransform
                attributeName="transform"
                type="rotate"
                values="-12 0 0; 12 0 0; -12 0 0"
                keyTimes="0; 0.5; 1"
                calcMode="spline"
                keySplines="0.42 0 0.58 1; 0.42 0 0.58 1"
                dur="2.4s"
                begin="0s"
                repeatCount="indefinite"
              />
              <line x1="0" y1="0" x2="0" y2="12" stroke="#F3D598" strokeOpacity="0.75" strokeWidth="1.15" />
              <circle cx="0" cy="13" r="1.7" stroke="#F3D598" strokeWidth="1" fill="#2B1D18" />
              <g transform="translate(0, 24)">
                <path d="M-9 -4 C-11 -9, -5 -13, 0 -9 C-1 -4, -5 -1, -9 -4 Z" fill="#93A86C" stroke="#FFFDF7" strokeWidth="0.9" />
                <ellipse cx="2" cy="1" rx="7.5" ry="10" transform="rotate(14 2 1)" fill="#A96E3C" stroke="#FFFDF7" strokeWidth="1.1" />
                <path d="M-1 -4 Q2.5 1 0.5 6" stroke="#F3D598" strokeOpacity="0.65" strokeWidth="1" strokeLinecap="round" />
              </g>
            </g>
          </g>

          {/* 2. Bánh quy chân mèo kem & cacao */}
          <g transform="translate(147.5, 7.2)">
            <circle cx="0" cy="0" r="2.1" fill="#F3D598" />
            <g>
              <animateTransform
                attributeName="transform"
                type="rotate"
                values="11 0 0; -11 0 0; 11 0 0"
                keyTimes="0; 0.5; 1"
                calcMode="spline"
                keySplines="0.42 0 0.58 1; 0.42 0 0.58 1"
                dur="2.8s"
                begin="0s"
                repeatCount="indefinite"
              />
              <line x1="0" y1="0" x2="0" y2="14" stroke="#F3D598" strokeOpacity="0.75" strokeWidth="1.15" />
              <circle cx="0" cy="15" r="1.7" stroke="#F3D598" strokeWidth="1" fill="#2B1D18" />
              <g transform="translate(0, 27)">
                <circle cx="0" cy="0" r="11.5" fill="#FFFDF7" stroke="#8D6E63" strokeWidth="1.3" />
                <ellipse cx="0" cy="2.6" rx="4.4" ry="3.4" fill="#5D4037" />
                <circle cx="-5.2" cy="-2.8" r="1.7" fill="#5D4037" />
                <circle cx="-1.9" cy="-5.4" r="1.7" fill="#5D4037" />
                <circle cx="1.9" cy="-5.4" r="1.7" fill="#5D4037" />
                <circle cx="5.2" cy="-2.8" r="1.7" fill="#5D4037" />
              </g>
            </g>
          </g>

          {/* 3. Charm giữa: Mèo trắng nhỏ ôm tim socola sữa */}
          <g transform="translate(230, 8)">
            <circle cx="0" cy="0" r="2.3" fill="#FFFDF7" />
            <g>
              <animateTransform
                attributeName="transform"
                type="rotate"
                values="-10 0 0; 10 0 0; -10 0 0"
                keyTimes="0; 0.5; 1"
                calcMode="spline"
                keySplines="0.42 0 0.58 1; 0.42 0 0.58 1"
                dur="3.1s"
                begin="0s"
                repeatCount="indefinite"
              />
              <line x1="0" y1="0" x2="0" y2="11" stroke="#F3D598" strokeOpacity="0.82" strokeWidth="1.25" />
              <circle cx="0" cy="12" r="1.8" stroke="#F3D598" strokeWidth="1.1" fill="#2B1D18" />
              <g transform="translate(0, 27)">
                {/* Tim socola sữa */}
                <path
                  d="M-3 12 C-11 6.5, -15 0.5, -15 -4.5 C-15 -8.5, -11.5 -11.5, -7.8 -11.5 C-5.3 -11.5, -3.7 -10, -3 -8.2 C-2.3 -10, -0.7 -11.5, 1.8 -11.5 C5.5 -11.5, 9 -8.5, 9 -4.5 C9 0.5, 5 6.5, -3 12 Z"
                  fill="#8D6E63"
                  stroke="#FFFDF7"
                  strokeWidth="1.2"
                />
                {/* Chuột trắng xíu xiu */}
                <circle cx="-4.2" cy="-12.5" r="2.3" fill="#FFFDF7" />
                <circle cx="-5.8" cy="-14.4" r="1.2" fill="#FFFDF7" />
                {/* Mèo trắng nhỏ */}
                <path
                  d="M2 12 C0.5 6, 3 0, 5.8 -2 L6 -6 L9.3 -3 C10.8 -3.4, 12.6 -3.4, 14 -3 L17.3 -6 L17.5 -2 C20 0, 20.5 6.5, 18 12 Z"
                  fill="#FFFDF7"
                  stroke="#4E342E"
                  strokeWidth="1.1"
                  strokeLinejoin="round"
                />
                <circle cx="9.6" cy="2.2" r="1" fill="#3E2723" />
                <circle cx="14.2" cy="2.2" r="1" fill="#3E2723" />
              </g>
            </g>
          </g>

          {/* 4. Kẹo tim socola rưới kem & lá bạc hà */}
          <g transform="translate(312.5, 7.2)">
            <circle cx="0" cy="0" r="2.1" fill="#F3D598" />
            <g>
              <animateTransform
                attributeName="transform"
                type="rotate"
                values="12 0 0; -12 0 0; 12 0 0"
                keyTimes="0; 0.5; 1"
                calcMode="spline"
                keySplines="0.42 0 0.58 1; 0.42 0 0.58 1"
                dur="2.6s"
                begin="0s"
                repeatCount="indefinite"
              />
              <line x1="0" y1="0" x2="0" y2="14" stroke="#F3D598" strokeOpacity="0.75" strokeWidth="1.15" />
              <circle cx="0" cy="15" r="1.7" stroke="#F3D598" strokeWidth="1" fill="#2B1D18" />
              <g transform="translate(0, 27)">
                <path d="M7 -5 C11 -5, 14 -8.5, 12.5 -12.5 C8.5 -12.5, 6 -9.5, 7 -5 Z" fill="#93A86C" stroke="#241612" strokeWidth="0.9" />
                <path
                  d="M0 11 C-7 6, -11 0.8, -11 -4.2 C-11 -7.8, -8 -10.4, -4.7 -10.4 C-2.3 -10.4, -0.8 -9, 0 -7.3 C0.8 -9, 2.3 -10.4, 4.7 -10.4 C8 -10.4, 11 -7.8, 11 -4.2 C11 0.8, 7 6, 0 11 Z"
                  fill="#3E2723"
                  stroke="#F3D598"
                  strokeWidth="1.2"
                />
                <path d="M-7 -1.5 L7 -4.8 M-5.5 2.5 L5.5 -0.5" stroke="#F3D598" strokeWidth="1.15" strokeLinecap="round" />
              </g>
            </g>
          </g>

          {/* 5. Viên socola đầu mèo đen */}
          <g transform="translate(395, 4.6)">
            <circle cx="0" cy="0" r="2.1" fill="#F3D598" />
            <g>
              <animateTransform
                attributeName="transform"
                type="rotate"
                values="-13 0 0; 13 0 0; -13 0 0"
                keyTimes="0; 0.5; 1"
                calcMode="spline"
                keySplines="0.42 0 0.58 1; 0.42 0 0.58 1"
                dur="2.9s"
                begin="0s"
                repeatCount="indefinite"
              />
              <line x1="0" y1="0" x2="0" y2="12" stroke="#F3D598" strokeOpacity="0.75" strokeWidth="1.15" />
              <circle cx="0" cy="13" r="1.7" stroke="#F3D598" strokeWidth="1" fill="#2B1D18" />
              <g transform="translate(0, 25)">
                <path
                  d="M-9.5 9 C-11 3, -9.5 -3.5, -10 -10 L-3.8 -5 L3.8 -5 L10 -10 C9.5 -3.5, 11 3, 9.5 9 C5 11.2, -5 11.2, -9.5 9 Z"
                  fill="#2B1D18"
                  stroke="#F3D598"
                  strokeWidth="1.2"
                  strokeLinejoin="round"
                />
                <path d="M-5.5 2.2 Q0 -0.8 5.5 2.2" stroke="#F3D598" strokeWidth="1.15" strokeLinecap="round" />
              </g>
            </g>
          </g>
        </svg>
      )}

      {themeId === 'winter' && (
        <svg viewBox="0 0 460 54" className="h-[52px] w-full max-w-[460px] overflow-visible" fill="none">
          {/* Dây treo sương băng mảnh mai */}
          <path
            d="M 10 2 Q 230 14, 450 2"
            stroke="#B1CCDF"
            strokeOpacity="0.72"
            strokeWidth="1.4"
            strokeLinecap="round"
          />

          {/* 1. Nhành quả mọng đỏ mùa đông */}
          <g transform="translate(65, 4.6)">
            <circle cx="0" cy="0" r="2.1" fill="#FEFEFE" />
            <g>
              <animateTransform
                attributeName="transform"
                type="rotate"
                values="-12 0 0; 12 0 0; -12 0 0"
                keyTimes="0; 0.5; 1"
                calcMode="spline"
                keySplines="0.42 0 0.58 1; 0.42 0 0.58 1"
                dur="2.4s"
                begin="0s"
                repeatCount="indefinite"
              />
              <line x1="0" y1="0" x2="0" y2="12" stroke="#B1CCDF" strokeWidth="1.15" />
              <circle cx="0" cy="13" r="1.7" stroke="#FEFEFE" strokeWidth="1" fill="#384556" />
              <g transform="translate(0, 24)">
                <path d="M-6 -6 Q0 -2 6 -5 M0 -4 L-4 2 M0 -4 L4 3" stroke="#ABB9C4" strokeWidth="1.4" strokeLinecap="round" />
                <circle cx="-5" cy="3.5" r="3.4" fill="#D96B4B" stroke="#FEFEFE" strokeWidth="1" />
                <circle cx="4.5" cy="4" r="3.1" fill="#E59044" stroke="#FEFEFE" strokeWidth="1" />
                <circle cx="0" cy="-2" r="2.7" fill="#D96B4B" stroke="#FEFEFE" strokeWidth="0.9" />
              </g>
            </g>
          </g>

          {/* 2. Bé chim tuyết Shimaenaga tròn xoe */}
          <g transform="translate(147.5, 7.2)">
            <circle cx="0" cy="0" r="2.1" fill="#FEFEFE" />
            <g>
              <animateTransform
                attributeName="transform"
                type="rotate"
                values="11 0 0; -11 0 0; 11 0 0"
                keyTimes="0; 0.5; 1"
                calcMode="spline"
                keySplines="0.42 0 0.58 1; 0.42 0 0.58 1"
                dur="2.8s"
                begin="0s"
                repeatCount="indefinite"
              />
              <line x1="0" y1="0" x2="0" y2="14" stroke="#B1CCDF" strokeWidth="1.15" />
              <circle cx="0" cy="15" r="1.7" stroke="#FEFEFE" strokeWidth="1" fill="#384556" />
              <g transform="translate(0, 27)">
                <circle cx="0" cy="0" r="10.2" fill="#FEFEFE" stroke="#7497B6" strokeWidth="1.25" />
                <path d="M-9.8 1.5 L-13.5 5.2 L-8.2 5.4 Z" fill="#4A5568" />
                <circle cx="-3.1" cy="-1.4" r="1.35" fill="#263140" />
                <circle cx="3.1" cy="-1.4" r="1.35" fill="#263140" />
                <path d="M-1.1 -0.3 L1.1 -0.3 L0 1.3 Z" fill="#384556" />
              </g>
            </g>
          </g>

          {/* 3. Charm giữa: Hang tuyết tai mèo có quýt cam & bé Shimaenaga */}
          <g transform="translate(230, 8)">
            <circle cx="0" cy="0" r="2.3" fill="#FEFEFE" />
            <g>
              <animateTransform
                attributeName="transform"
                type="rotate"
                values="-10 0 0; 10 0 0; -10 0 0"
                keyTimes="0; 0.5; 1"
                calcMode="spline"
                keySplines="0.42 0 0.58 1; 0.42 0 0.58 1"
                dur="3.1s"
                begin="0s"
                repeatCount="indefinite"
              />
              <line x1="0" y1="0" x2="0" y2="10" stroke="#B1CCDF" strokeWidth="1.25" />
              <circle cx="0" cy="11" r="1.8" stroke="#FEFEFE" strokeWidth="1.1" fill="#384556" />
              <g transform="translate(0, 27)">
                <path
                  d="M-16 11 C-16 0, -11 -6, -8 -10.5 L-3.8 -6 C-1.5 -6.8, 1.5 -6.8, 3.8 -6 L8 -10.5 C11 -6, 16 0, 16 11 Z"
                  fill="#FEFEFE"
                  stroke="#7497B6"
                  strokeWidth="1.25"
                  strokeLinejoin="round"
                />
                <path d="M-9.5 11 C-9.5 3, -5.5 -2, 0 -2 C5.5 -2, 9.5 3, 9.5 11 Z" fill="#DEE7EE" />
                <circle cx="0" cy="5.8" r="5.6" fill="#FEFEFE" stroke="#7497B6" strokeWidth="0.95" />
                <circle cx="-2" cy="5" r="0.95" fill="#263140" />
                <circle cx="2" cy="5" r="0.95" fill="#263140" />
                <path d="M-0.7 5.7 L0.7 5.7 L0 6.8 Z" fill="#384556" />
                {/* Quả quýt cam trên nóc */}
                <circle cx="0" cy="-9.2" r="3.4" fill="#E59044" stroke="#384556" strokeWidth="0.95" />
                <path d="M0 -12.6 L1.3 -14.2" stroke="#5D748D" strokeWidth="1.1" strokeLinecap="round" />
              </g>
            </g>
          </g>

          {/* 4. Bông tuyết pha lê */}
          <g transform="translate(312.5, 7.2)">
            <circle cx="0" cy="0" r="2.1" fill="#FEFEFE" />
            <g>
              <animateTransform
                attributeName="transform"
                type="rotate"
                values="12 0 0; -12 0 0; 12 0 0"
                keyTimes="0; 0.5; 1"
                calcMode="spline"
                keySplines="0.42 0 0.58 1; 0.42 0 0.58 1"
                dur="2.6s"
                begin="0s"
                repeatCount="indefinite"
              />
              <line x1="0" y1="0" x2="0" y2="14" stroke="#B1CCDF" strokeWidth="1.15" />
              <circle cx="0" cy="15" r="1.7" stroke="#FEFEFE" strokeWidth="1" fill="#384556" />
              <g transform="translate(0, 27)" stroke="#FEFEFE" strokeWidth="1.5" strokeLinecap="round">
                <path d="M0 -10 V10 M-8.6 -5 L8.6 5 M8.6 -5 L-8.6 5" />
                <circle cx="0" cy="0" r="2.6" fill="#B1CCDF" stroke="#FEFEFE" strokeWidth="1.2" />
              </g>
            </g>
          </g>

          {/* 5. Bé Shimaenaga đội quýt cam */}
          <g transform="translate(395, 4.6)">
            <circle cx="0" cy="0" r="2.1" fill="#FEFEFE" />
            <g>
              <animateTransform
                attributeName="transform"
                type="rotate"
                values="-13 0 0; 13 0 0; -13 0 0"
                keyTimes="0; 0.5; 1"
                calcMode="spline"
                keySplines="0.42 0 0.58 1; 0.42 0 0.58 1"
                dur="2.9s"
                begin="0s"
                repeatCount="indefinite"
              />
              <line x1="0" y1="0" x2="0" y2="12" stroke="#B1CCDF" strokeWidth="1.15" />
              <circle cx="0" cy="13" r="1.7" stroke="#FEFEFE" strokeWidth="1" fill="#384556" />
              <g transform="translate(0, 25)">
                <circle cx="0" cy="1" r="9" fill="#FEFEFE" stroke="#7497B6" strokeWidth="1.2" />
                <circle cx="-2.6" cy="-0.2" r="1.2" fill="#263140" />
                <circle cx="2.6" cy="-0.2" r="1.2" fill="#263140" />
                <path d="M-0.9 0.8 L0.9 0.8 L0 2.2 Z" fill="#384556" />
                <circle cx="0" cy="-9.2" r="3.3" fill="#E59044" stroke="#384556" strokeWidth="0.95" />
                <path d="M0 -12.5 L1.5 -13.8" stroke="#5D748D" strokeWidth="1.1" strokeLinecap="round" />
              </g>
            </g>
          </g>
        </svg>
      )}

      {themeId === 'christmas' && (
        <svg viewBox="0 0 460 54" className="h-[52px] w-full max-w-[460px] overflow-visible" fill="none">
          {/* Dây treo ruy băng vàng kem ấm */}
          <path
            d="M 10 2 Q 230 14, 450 2"
            stroke="#F2E4D1"
            strokeOpacity="0.65"
            strokeWidth="1.4"
            strokeLinecap="round"
          />

          {/* 1. Đèn lồng cửa sổ ấm */}
          <g transform="translate(65, 4.6)">
            <circle cx="0" cy="0" r="2.1" fill="#FACC15" />
            <g>
              <animateTransform
                attributeName="transform"
                type="rotate"
                values="-12 0 0; 12 0 0; -12 0 0"
                keyTimes="0; 0.5; 1"
                calcMode="spline"
                keySplines="0.42 0 0.58 1; 0.42 0 0.58 1"
                dur="2.4s"
                begin="0s"
                repeatCount="indefinite"
              />
              <line x1="0" y1="0" x2="0" y2="12" stroke="#F2E4D1" strokeOpacity="0.8" strokeWidth="1.15" />
              <circle cx="0" cy="13" r="1.7" stroke="#FACC15" strokeWidth="1" fill="#480F17" />
              <g transform="translate(0, 25)">
                <rect x="-6.5" y="-6" width="13" height="16" rx="2.5" fill="#FDE68A" stroke="#8B4E2F" strokeWidth="1.3" />
                <path d="M-8.5 -6 L0 -10.5 L8.5 -6 Z" fill="#8B4E2F" stroke="#F2E4D1" strokeWidth="0.9" />
                <line x1="0" y1="-6" x2="0" y2="10" stroke="#8B4E2F" strokeWidth="1" />
                <line x1="-6.5" y1="2" x2="6.5" y2="2" stroke="#8B4E2F" strokeWidth="1" />
              </g>
            </g>
          </g>

          {/* 2. Hộp quà Giáng sinh */}
          <g transform="translate(147.5, 7.2)">
            <circle cx="0" cy="0" r="2.1" fill="#FACC15" />
            <g>
              <animateTransform
                attributeName="transform"
                type="rotate"
                values="11 0 0; -11 0 0; 11 0 0"
                keyTimes="0; 0.5; 1"
                calcMode="spline"
                keySplines="0.42 0 0.58 1; 0.42 0 0.58 1"
                dur="2.8s"
                begin="0s"
                repeatCount="indefinite"
              />
              <line x1="0" y1="0" x2="0" y2="14" stroke="#F2E4D1" strokeOpacity="0.8" strokeWidth="1.15" />
              <circle cx="0" cy="15" r="1.7" stroke="#FACC15" strokeWidth="1" fill="#480F17" />
              <g transform="translate(0, 27)">
                <path d="M-4.5 -8.5 C-6 -12, -1 -12, 0 -8.5 C1 -12, 6 -12, 4.5 -8.5" stroke="#C93B2B" strokeWidth="1.4" strokeLinecap="round" />
                <rect x="-8.5" y="-8.5" width="17" height="15" rx="2" fill="#F2E4D1" stroke="#8B4E2F" strokeWidth="1.2" />
                <path d="M0 -8.5 V6.5 M-8.5 -1 H8.5" stroke="#C93B2B" strokeWidth="2.1" />
              </g>
            </g>
          </g>

          {/* 3. Charm giữa: Bé mèo đen quàng khăn đỏ */}
          <g transform="translate(230, 8)">
            <circle cx="0" cy="0" r="2.3" fill="#FACC15" />
            <g>
              <animateTransform
                attributeName="transform"
                type="rotate"
                values="-10 0 0; 10 0 0; -10 0 0"
                keyTimes="0; 0.5; 1"
                calcMode="spline"
                keySplines="0.42 0 0.58 1; 0.42 0 0.58 1"
                dur="3.1s"
                begin="0s"
                repeatCount="indefinite"
              />
              <line x1="0" y1="0" x2="0" y2="10" stroke="#F2E4D1" strokeOpacity="0.85" strokeWidth="1.25" />
              <circle cx="0" cy="11" r="1.8" stroke="#FACC15" strokeWidth="1.1" fill="#480F17" />
              <g transform="translate(0, 26)">
                <path
                  d="M-11 11 L-11 -4 L-13 -12.5 L-4.8 -7 L4.8 -7 L13 -12.5 L11 -4 L11 11 Z"
                  fill="#1C1917"
                  stroke="#F2E4D1"
                  strokeWidth="1.25"
                  strokeLinejoin="round"
                />
                <ellipse cx="-4.2" cy="-0.6" rx="2.6" ry="3" fill="#FFFBEB" />
                <ellipse cx="4.2" cy="-0.6" rx="2.6" ry="3" fill="#FFFBEB" />
                <circle cx="-3.8" cy="-0.4" r="1.05" fill="#1C1917" />
                <circle cx="3.8" cy="-0.4" r="1.05" fill="#1C1917" />
                <path
                  d="M-12 4.5 Q0 8.5, 12 4.5 L12.5 10.5 Q0 13, -12.5 10.5 Z"
                  fill="#C93B2B"
                  stroke="#1C1917"
                  strokeWidth="0.95"
                />
              </g>
            </g>
          </g>

          {/* 4. Cây thông Noel sao vàng */}
          <g transform="translate(312.5, 7.2)">
            <circle cx="0" cy="0" r="2.1" fill="#FACC15" />
            <g>
              <animateTransform
                attributeName="transform"
                type="rotate"
                values="12 0 0; -12 0 0; 12 0 0"
                keyTimes="0; 0.5; 1"
                calcMode="spline"
                keySplines="0.42 0 0.58 1; 0.42 0 0.58 1"
                dur="2.6s"
                begin="0s"
                repeatCount="indefinite"
              />
              <line x1="0" y1="0" x2="0" y2="13" stroke="#F2E4D1" strokeOpacity="0.8" strokeWidth="1.15" />
              <circle cx="0" cy="14" r="1.7" stroke="#FACC15" strokeWidth="1" fill="#480F17" />
              <g transform="translate(0, 27)">
                <rect x="-2.2" y="7" width="4.4" height="4.5" fill="#8B4E2F" />
                <path d="M0 -8 L8.5 1 H-8.5 Z" fill="#1F3B2E" stroke="#F2E4D1" strokeWidth="0.95" strokeLinejoin="round" />
                <path d="M0 -2 L10.5 7.5 H-10.5 Z" fill="#1F3B2E" stroke="#F2E4D1" strokeWidth="0.95" strokeLinejoin="round" />
                <path
                  d="M0 -13 L1.3 -10 L4.5 -9.7 L2 -7.7 L2.8 -4.5 L0 -6.3 L-2.8 -4.5 L-2 -7.7 L-4.5 -9.7 L-1.3 -10 Z"
                  fill="#FACC15"
                  stroke="#5C151F"
                  strokeWidth="0.6"
                />
                <circle cx="-2.5" cy="2" r="1.4" fill="#C93B2B" />
                <circle cx="3" cy="4.8" r="1.4" fill="#FDE68A" />
              </g>
            </g>
          </g>

          {/* 5. Ngôi sao vàng & nhánh lá nhựa ruồi */}
          <g transform="translate(395, 4.6)">
            <circle cx="0" cy="0" r="2.1" fill="#FACC15" />
            <g>
              <animateTransform
                attributeName="transform"
                type="rotate"
                values="-13 0 0; 13 0 0; -13 0 0"
                keyTimes="0; 0.5; 1"
                calcMode="spline"
                keySplines="0.42 0 0.58 1; 0.42 0 0.58 1"
                dur="2.9s"
                begin="0s"
                repeatCount="indefinite"
              />
              <line x1="0" y1="0" x2="0" y2="12" stroke="#F2E4D1" strokeOpacity="0.8" strokeWidth="1.15" />
              <circle cx="0" cy="13" r="1.7" stroke="#FACC15" strokeWidth="1" fill="#480F17" />
              <g transform="translate(0, 24)">
                <path
                  d="M0 -9 L2.4 -3.2 L8.8 -2.7 L4 1.5 L5.5 7.6 L0 4.3 L-5.5 7.6 L-4 1.5 L-8.8 -2.7 L-2.4 -3.2 Z"
                  fill="#FACC15"
                  stroke="#8B4E2F"
                  strokeWidth="1"
                  strokeLinejoin="round"
                />
                <circle cx="0" cy="-0.5" r="2" fill="#C93B2B" />
              </g>
            </g>
          </g>
        </svg>
      )}
    </div>
  );
};

export const HomeScreen: React.FC<HomeScreenProps> = ({
  novels,
  chapters,
  customTerms,
  selectedNovelFilter,
  onSelectNovelFilter,
  onCreateNovel,
  onRenameNovel,
  onOpenChapter,
  onCreateNewChapter,
  onRenameChapter,
  onMoveToTrash,
  onRestoreFromTrash,
  onPermanentDeleteChapter,
  onEmptyTrash,
  isLoadingData = false,
  isSignedIn,
  onOpenProductivityStats,
  onOpenThemeStore,
  isAdmin = false,
  pendingApprovalCount = 0,
  onOpenAdminApprovals
}) => {
  const [themeId] = useAppTheme();
  const [searchQuery, setSearchQuery] = useState('');
  const [activeTab, setActiveTab] = useState<'active' | 'trash'>('active');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [sortBy, setSortBy] = useState<'recent' | 'name-asc' | 'name-desc'>('recent');

  // Create Novel dialog state
  const [showCreateNovel, setShowCreateNovel] = useState(false);
  const [newNovelName, setNewNovelName] = useState('');
  const [isCreatingNovel, setIsCreatingNovel] = useState(false);
  const [novelError, setNovelError] = useState<string | null>(null);

  // Create Chapter dialog state
  const [showCreateChapter, setShowCreateChapter] = useState(false);
  const [createChapterNovelId, setCreateChapterNovelId] = useState<string | undefined>(undefined);
  const [newChapterName, setNewChapterName] = useState('');
  const [isCreatingChapter, setIsCreatingChapter] = useState(false);
  const [chapterError, setChapterError] = useState<string | null>(null);

  // Rename Novel state
  const [editingNovelId, setEditingNovelId] = useState<string | null>(null);
  const [editingNovelName, setEditingNovelName] = useState('');

  // Rename Chapter state
  const [editingChapterId, setEditingChapterId] = useState<string | null>(null);
  const [editingChapterName, setEditingChapterName] = useState('');

  // Card dropdown menu
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);

  // Confirm Empty Trash / Permanent Delete
  const [confirmEmptyTrash, setConfirmEmptyTrash] = useState(false);

  // Batch ZIP export
  const [showZipModal, setShowZipModal] = useState(false);
  const [zipSelectedIds, setZipSelectedIds] = useState<Set<string>>(new Set());
  const [optExportTable, setOptExportTable] = useState(true);
  const [optExportParallel, setOptExportParallel] = useState(false);
  const [optExportEdit, setOptExportEdit] = useState(false);
  const [isExportingZip, setIsExportingZip] = useState(false);

  const novelMap = useMemo(() => {
    const map = new Map<string, string>();
    novels.forEach(n => map.set(n.id, n.name));
    return map;
  }, [novels]);

  const activeChaptersAll = useMemo(() => {
    return (chapters || []).filter(c => !c.deletedAt);
  }, [chapters]);

  const trashChaptersAll = useMemo(() => {
    return (chapters || []).filter(c => !!c.deletedAt);
  }, [chapters]);

  const getEffectiveNovelBucket = (c: Chapter): string => {
    if (c.novelId && novelMap.has(c.novelId)) return c.novelId;
    return '__uncategorized__';
  };

  // Count active & trash chapters and latest timestamp per novel
  const novelStats = useMemo(() => {
    const activeCounts = new Map<string, number>();
    const trashCounts = new Map<string, number>();
    const latestTs = new Map<string, number>();
    (chapters || []).forEach(c => {
      const nid = getEffectiveNovelBucket(c);
      const ts = c.deletedAt || c.timestamp || 0;
      if (ts > (latestTs.get(nid) || 0)) latestTs.set(nid, ts);
      if (c.deletedAt) {
        trashCounts.set(nid, (trashCounts.get(nid) || 0) + 1);
      } else {
        activeCounts.set(nid, (activeCounts.get(nid) || 0) + 1);
      }
    });
    return { activeCounts, trashCounts, latestTs };
  }, [chapters, novelMap]);

  const uncategorizedCount = (novelStats.activeCounts.get('__uncategorized__') || 0) + (novelStats.trashCounts.get('__uncategorized__') || 0);

  const filteredNovels = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = novels.filter(n => !q || (n.name || '').toLowerCase().includes(q));
    return [...list].sort((a, b) => {
      if (sortBy === 'name-asc') {
        return (a.name || '').localeCompare(b.name || '', 'vi', { numeric: true });
      }
      if (sortBy === 'name-desc') {
        return (b.name || '').localeCompare(a.name || '', 'vi', { numeric: true });
      }
      const tsA = novelStats.latestTs.get(a.id) || 0;
      const tsB = novelStats.latestTs.get(b.id) || 0;
      return tsB - tsA;
    });
  }, [novels, searchQuery, sortBy, novelStats]);

  const currentNovelActiveCount = useMemo(() => {
    if (!selectedNovelFilter) return 0;
    return activeChaptersAll.filter(c => getEffectiveNovelBucket(c) === selectedNovelFilter).length;
  }, [activeChaptersAll, selectedNovelFilter, novelMap]);

  const currentNovelTrashCount = useMemo(() => {
    if (!selectedNovelFilter) return 0;
    return trashChaptersAll.filter(c => getEffectiveNovelBucket(c) === selectedNovelFilter).length;
  }, [trashChaptersAll, selectedNovelFilter, novelMap]);

  const filteredChapters = useMemo(() => {
    if (!selectedNovelFilter) return [];
    const base = activeTab === 'active' ? activeChaptersAll : trashChaptersAll;
    const q = searchQuery.trim().toLowerCase();

    const list = base.filter(c => {
      if (getEffectiveNovelBucket(c) !== selectedNovelFilter) {
        return false;
      }
      if (!q) return true;
      const chapName = (c.name || '').toLowerCase();
      const raw = (c.inputText || '').toLowerCase();
      const edited = (c.result?.naturalTranslation || '').toLowerCase();
      return chapName.includes(q) || raw.includes(q) || edited.includes(q);
    });

    return list.sort((a, b) => {
      if (sortBy === 'name-asc') {
        return (a.name || '').localeCompare(b.name || '', 'vi', { numeric: true });
      }
      if (sortBy === 'name-desc') {
        return (b.name || '').localeCompare(a.name || '', 'vi', { numeric: true });
      }
      const timeA = activeTab === 'trash' ? (a.deletedAt || a.timestamp || 0) : (a.timestamp || 0);
      const timeB = activeTab === 'trash' ? (b.deletedAt || b.timestamp || 0) : (b.timestamp || 0);
      return timeB - timeA;
    });
  }, [activeTab, activeChaptersAll, trashChaptersAll, selectedNovelFilter, searchQuery, sortBy, novelMap]);

  const formatTimestamp = (ts?: number) => {
    if (!ts) return 'Chưa rõ';
    const d = new Date(ts);
    const pad = (n: number) => n.toString().padStart(2, '0');
    return `${pad(d.getHours())}:${pad(d.getMinutes())} ${pad(d.getDate())}/${pad(d.getMonth() + 1)}`;
  };

  const getDaysRemaining = (deletedAt?: number) => {
    if (!deletedAt) return 30;
    const diffMs = Date.now() - deletedAt;
    const daysPassed = Math.floor(diffMs / (1000 * 60 * 60 * 24));
    return Math.max(0, 30 - daysPassed);
  };

  const getChapterProgressStats = (chapter: Chapter) => {
    const segs = chapter.result?.segments || [];
    const visibleIndices: number[] = [];
    segs.forEach((s, idx) => {
      if ((s.source || '').trim() || (s.natural || '').trim() || (s.quick || '').trim() || (s.deepl || '').trim()) {
        visibleIndices.push(idx);
      }
    });
    const completedSet = new Set(chapter.completedSegments || []);
    const doneCount = visibleIndices.filter(idx => completedSet.has(idx)).length;
    return { totalSegs: visibleIndices.length, doneCount };
  };

  const getChapterPreview = (chapter: Chapter) => {
    const segments = chapter.result?.segments || [];
    const lines = segments
      .slice(0, 4)
      .map(s => (s.natural || s.source || '').trim())
      .filter(Boolean);
    if (lines.length > 0) return lines.join('\n');
    return (chapter.inputText || '').trim().split('\n').slice(0, 3).join('\n') || '(Chưa có nội dung)';
  };

  const handleSubmitCreateNovel = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newNovelName.trim();
    if (!trimmed) return;
    setIsCreatingNovel(true);
    setNovelError(null);
    try {
      const created = await onCreateNovel(trimmed);
      if (created) {
        onSelectNovelFilter(created.id);
        setShowCreateNovel(false);
        setNewNovelName('');
      }
    } catch (err: any) {
      setNovelError(err?.message || 'Không thể tạo truyện mới.');
    } finally {
      setIsCreatingNovel(false);
    }
  };

  const openCreateChapterModal = (novelId?: string) => {
    setCreateChapterNovelId(novelId);
    setNewChapterName('');
    setChapterError(null);
    setShowCreateChapter(true);
  };

  const handleSubmitCreateChapter = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newChapterName.trim();
    if (!trimmed) return;

    const duplicate = activeChaptersAll.find(c => {
      const sameNovel = createChapterNovelId
        ? c.novelId === createChapterNovelId
        : !c.novelId;
      return sameNovel && c.name.trim().toLowerCase() === trimmed.toLowerCase();
    });

    if (duplicate) {
      setChapterError(`Chương "${trimmed}" đã tồn tại trong bộ truyện này. Vui lòng đặt tên khác.`);
      return;
    }

    setIsCreatingChapter(true);
    setChapterError(null);
    try {
      await onCreateNewChapter(trimmed, createChapterNovelId);
      setShowCreateChapter(false);
      setNewChapterName('');
    } catch (err: any) {
      setChapterError(err?.message || 'Không thể tạo chương mới.');
    } finally {
      setIsCreatingChapter(false);
    }
  };

  const handleSaveChapterRename = async (id: string) => {
    const trimmed = editingChapterName.trim();
    setEditingChapterId(null);
    if (trimmed) {
      await onRenameChapter(id, trimmed);
    }
  };

  const handleSaveNovelRename = async (id: string) => {
    const trimmed = editingNovelName.trim();
    setEditingNovelId(null);
    if (trimmed) {
      await onRenameNovel(id, trimmed);
    }
  };

  const exportSingleChapterWord = (chapter: Chapter) => {
    if (!chapter.result?.segments || chapter.result.segments.length === 0) return;
    const htmlContent = `
      <html xmlns:o='urn:schemas-microsoft-com:office:office' xmlns:w='urn:schemas-microsoft-com:office:word' xmlns='http://www.w3.org/TR/REC-html40'>
      <head>
        <meta charset="utf-8">
        <title>${chapter.name}</title>
        <style>
          body { font-family: "Times New Roman", Times, serif; font-size: 12pt; line-height: 1.6; color: #3E2723; }
          p { margin: 0 0 12px 0; }
        </style>
      </head>
      <body>
        ${chapter.result.segments.map(seg => {
          const edit = (seg.natural || '').trim();
          return edit ? `<p>${edit}</p>` : '';
        }).join('')}
      </body>
      </html>
    `;
    const blob = new Blob(['\ufeff' + htmlContent], { type: 'application/msword' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    let fileName = chapter.name.trim();
    if (!fileName.endsWith('.doc') && !fileName.endsWith('.docx')) fileName += '.doc';
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const openZipExportModal = () => {
    const visibleActive = filteredChapters.filter(c => !c.deletedAt);
    setZipSelectedIds(new Set(visibleActive.map(c => c.id)));
    setShowZipModal(true);
  };

  const performExportZip = async () => {
    const selectedChapters = activeChaptersAll.filter(c => zipSelectedIds.has(c.id));
    if (selectedChapters.length === 0) return;
    if (!optExportTable && !optExportParallel && !optExportEdit) return;

    setIsExportingZip(true);
    try {
      const zip = new JSZip();
      const customMap = new Map<string, string>();
      customTerms.forEach(t => {
        if (t.term && t.meaning) customMap.set(t.term.trim(), t.meaning.trim());
      });

      selectedChapters.forEach(chapter => {
        if (!chapter.result?.segments || chapter.result.segments.length === 0) return;
        let fileWithExt = chapter.name.trim();
        if (!fileWithExt.endsWith('.doc') && !fileWithExt.endsWith('.docx')) {
          fileWithExt += '.doc';
        }

        if (optExportTable) {
          let tableRowsHtml = '';
          chapter.result.segments.forEach(seg => {
            const cleanSource = (seg.source || '').trim();
            const cleanNatural = (seg.natural || '').trim();
            const cleanDeepl = (seg.deepl || '').trim();
            const cleanQuick = (vietphraseEngine.translate(cleanSource, customMap) || seg.quick || '').trim();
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
            <head><meta charset="utf-8"><title>${chapter.name}</title></head>
            <body>
              <table style="border-collapse: collapse; width: 100%;">
                <thead>
                  <tr>
                    <th style="border: 1px solid #D7CCC8; padding: 8px; background-color: #EFEBE9;">Raw</th>
                    <th style="border: 1px solid #D7CCC8; padding: 8px; background-color: #EFEBE9;">Vietphrase</th>
                    <th style="border: 1px solid #D7CCC8; padding: 8px; background-color: #EFEBE9;">DeepL</th>
                    <th style="border: 1px solid #D7CCC8; padding: 8px; background-color: #EFEBE9;">Edit</th>
                  </tr>
                </thead>
                <tbody>${tableRowsHtml}</tbody>
              </table>
            </body>
            </html>
          `;
          zip.file(`Bản đối chiếu dạng bảng/${fileWithExt}`, '\ufeff' + htmlContent);
        }

        if (optExportParallel) {
          const parallelHtml = `
            <html xmlns:o='urn:schemas-microsoft-com:office:office' xmlns:w='urn:schemas-microsoft-com:office:word' xmlns='http://www.w3.org/TR/REC-html40'>
            <head><meta charset="utf-8"><title>${chapter.name}</title></head>
            <body style="font-family: 'Times New Roman', serif; font-size: 12pt; line-height: 1.6;">
              ${chapter.result.segments.map(seg => {
                const raw = (seg.source || '').trim();
                const edit = (seg.natural || '').trim();
                if (!raw && !edit) return '';
                return `<p style="color:#8D6E63;margin:0 0 4px 0;">${raw}</p><p style="color:#3E2723;font-weight:bold;margin:0 0 14px 0;">${edit}</p>`;
              }).join('')}
            </body>
            </html>
          `;
          zip.file(`Song ngữ (Edit & Raw)/${fileWithExt}`, '\ufeff' + parallelHtml);
        }

        if (optExportEdit) {
          const editHtml = `
            <html xmlns:o='urn:schemas-microsoft-com:office:office' xmlns:w='urn:schemas-microsoft-com:office:word' xmlns='http://www.w3.org/TR/REC-html40'>
            <head><meta charset="utf-8"><title>${chapter.name}</title></head>
            <body style="font-family: 'Times New Roman', serif; font-size: 12pt; line-height: 1.6; color: #3E2723;">
              ${chapter.result.segments.map(seg => {
                const edit = (seg.natural || '').trim();
                return edit ? `<p style="margin:0 0 12px 0;">${edit}</p>` : '';
              }).join('')}
            </body>
            </html>
          `;
          zip.file(`Bản Edit/${fileWithExt}`, '\ufeff' + editHtml);
        }
      });

      const blob = await zip.generateAsync({ type: 'blob' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      const novelLabel = selectedNovelFilter
        ? (selectedNovelFilter === '__uncategorized__' ? 'Chua_phan_loai' : (novelMap.get(selectedNovelFilter) || 'Truyen'))
        : 'Tat_ca_chuong';
      a.href = url;
      a.download = `${novelLabel}_${new Date().toISOString().slice(0, 10)}.zip`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      setShowZipModal(false);
    } finally {
      setIsExportingZip(false);
    }
  };

  const openNovelFolder = (novelId: string) => {
    setSearchQuery('');
    setActiveTab('active');
    setConfirmEmptyTrash(false);
    setOpenMenuId(null);
    onSelectNovelFilter(novelId);
  };

  const backToNovelList = () => {
    setSearchQuery('');
    setActiveTab('active');
    setConfirmEmptyTrash(false);
    setOpenMenuId(null);
    onSelectNovelFilter('');
  };

  const selectedNovelName = selectedNovelFilter === '__uncategorized__'
    ? 'Chưa phân loại'
    : (novelMap.get(selectedNovelFilter) || 'Bộ truyện');

  return (
    <div
      className="relative z-[1] min-h-screen flex flex-col bg-[#F5E6D3] text-[#3E2723] font-sans"
      onClick={() => openMenuId && setOpenMenuId(null)}
    >
      {/* HEADER BAR (1-row Google Docs Style) */}
      <header className="sticky top-0 z-30 h-14 bg-[#4E342E] text-[#F5E6D3] border-b border-[#3E2723] px-3 sm:px-6 flex items-center justify-between gap-3 shadow-sm">
        {/* Search */}
        <div className="flex-1 max-w-md xl:max-w-lg min-w-0">
          <div className="relative flex items-center">
            <Search size={15} className="absolute left-3 text-[#D7CCC8] pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={selectedNovelFilter ? `Tìm chương trong "${selectedNovelName}"...` : 'Tìm kiếm bộ truyện...'}
              className="w-full h-9 pl-9 pr-8 rounded-lg bg-[#3E2723] border border-[#5D4037] text-xs sm:text-sm text-[#FFFDF7] placeholder:text-[#BCAAA4] outline-none focus:border-[#FFECB3]/60 transition-colors"
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery('')}
                className="absolute right-2.5 text-[#D7CCC8] hover:text-white"
                title="Xóa tìm kiếm"
              >
                <X size={14} />
              </button>
            )}
          </div>
        </div>

        {/* Họa tiết trang trí giữa header theo từng theme */}
        <HomeHeaderThemeArt themeId={themeId} />

        <div className="flex items-center gap-2 shrink-0">
          {onOpenThemeStore && (
            <button
              type="button"
              onClick={onOpenThemeStore}
              className="h-8 px-2.5 rounded-lg bg-[#3E2723] hover:bg-[#5D4037] border border-[#5D4037] text-[#FFECB3] text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer shrink-0"
              title="Kho Theme giao diện"
            >
              <Palette size={14} />
              <span className="hidden sm:inline">Kho theme</span>
            </button>
          )}
          {onOpenProductivityStats && (
            <button
              type="button"
              onClick={onOpenProductivityStats}
              className="h-8 px-2.5 rounded-lg bg-[#3E2723] hover:bg-[#5D4037] border border-[#5D4037] text-[#FFECB3] text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer shrink-0"
              title="Thống kê năng suất edit (Ngày / Tuần / Tháng / Năm)"
            >
              <BarChart3 size={14} />
              <span className="hidden sm:inline">Năng suất</span>
            </button>
          )}
          <PWAInstallButton />
          <AuthPanel
            isAdmin={isAdmin}
            pendingApprovalCount={pendingApprovalCount}
            onOpenAdminApprovals={onOpenAdminApprovals}
          />
        </div>
      </header>

      {themeId === 'christmas' && <ChristmasLightGarland />}


      {/* MAIN CONTENT */}
      <main className="relative z-[2] flex-1 max-w-7xl w-full mx-auto px-3 sm:px-6 py-5">
        {!selectedNovelFilter ? (
          /* CẤP 1: HIỂN THỊ DANH SÁCH CÁC BỘ TRUYỆN TRƯỚC */
          <>
            <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
              <div className="home-count-label text-xs font-bold text-[#6D4C41] uppercase tracking-wider tabular-nums">
                Tổng cộng {filteredNovels.length + (uncategorizedCount > 0 ? 1 : 0)} bộ truyện
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as 'recent' | 'name-asc' | 'name-desc')}
                  className="h-8 px-2.5 rounded-lg border border-[#D7CCC8] bg-[#FFFDF7] text-xs font-medium text-[#3E2723] outline-none cursor-pointer"
                >
                  <option value="recent">Hoạt động gần đây</option>
                  <option value="name-asc">Tên truyện A → Z</option>
                  <option value="name-desc">Tên truyện Z → A</option>
                </select>

                <div className="flex bg-[#EFE5D9] p-0.5 rounded-lg border border-[#D7CCC8]">
                  <button
                    onClick={() => setViewMode('grid')}
                    className={`p-1.5 rounded-md transition-colors cursor-pointer ${
                      viewMode === 'grid' ? 'bg-[#FFFDF7] text-[#3E2723] shadow-xs' : 'text-[#8D6E63] hover:text-[#3E2723]'
                    }`}
                    title="Dạng lưới"
                  >
                    <LayoutGrid size={15} />
                  </button>
                  <button
                    onClick={() => setViewMode('list')}
                    className={`p-1.5 rounded-md transition-colors cursor-pointer ${
                      viewMode === 'list' ? 'bg-[#FFFDF7] text-[#3E2723] shadow-xs' : 'text-[#8D6E63] hover:text-[#3E2723]'
                    }`}
                    title="Dạng danh sách"
                  >
                    <List size={15} />
                  </button>
                </div>

                {isSignedIn && (
                  <button
                    onClick={() => {
                      setNewNovelName('');
                      setNovelError(null);
                      setShowCreateNovel(true);
                    }}
                    className="home-create-btn h-8 px-3 rounded-lg bg-[#3E2723] hover:bg-[#4E342E] text-[#FFECB3] text-xs font-bold flex items-center gap-1.5 shadow-sm transition-colors whitespace-nowrap cursor-pointer"
                  >
                    <FolderPlus size={14} />
                    <span>Tạo truyện mới</span>
                  </button>
                )}
              </div>
            </div>

            {isLoadingData && novels.length === 0 ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
                {[1, 2, 3, 4].map(i => (
                  <div key={i} className="bg-[#FFFDF7] border border-[#D7CCC8] rounded-xl p-4 animate-pulse space-y-3">
                    <div className="h-9 w-9 rounded-lg bg-[#EFEBE9]" />
                    <div className="h-4 bg-[#D7CCC8]/80 rounded w-2/3" />
                    <div className="h-3 bg-[#D7CCC8]/50 rounded w-1/2" />
                  </div>
                ))}
              </div>
            ) : filteredNovels.length === 0 && uncategorizedCount === 0 ? (
              <div className="bg-[#FFFDF7] border border-[#D7CCC8] rounded-xl py-16 px-6 text-center max-w-lg mx-auto mt-6">
                <div className="w-12 h-12 rounded-xl bg-[#EFE5D9] text-[#5D4037] flex items-center justify-center mx-auto mb-3">
                  <FolderOpen size={22} />
                </div>
                <h2 className="text-base font-bold text-[#3E2723] mb-1">
                  {searchQuery ? 'Không tìm thấy bộ truyện phù hợp' : 'Chưa có bộ truyện nào'}
                </h2>
                <p className="text-xs text-[#795548] mb-5 leading-relaxed">
                  {searchQuery
                    ? 'Thử nhập từ khóa khác để tìm bộ truyện.'
                    : isSignedIn
                      ? 'Tạo bộ truyện đầu tiên để bắt đầu quản lý các chương và bản edit của bạn.'
                      : 'Đăng nhập để tải các bộ truyện đã đồng bộ hoặc tạo chương mới trực tiếp.'}
                </p>
                {isSignedIn && !searchQuery ? (
                  <button
                    onClick={() => {
                      setNewNovelName('');
                      setNovelError(null);
                      setShowCreateNovel(true);
                    }}
                    className="h-9 px-4 rounded-lg bg-[#3E2723] hover:bg-[#4E342E] text-[#FFECB3] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <FolderPlus size={15} />
                    <span>Tạo truyện đầu tiên</span>
                  </button>
                ) : !isSignedIn && !searchQuery ? (
                  <button
                    onClick={() => openCreateChapterModal(undefined)}
                    className="h-9 px-4 rounded-lg bg-[#3E2723] hover:bg-[#4E342E] text-[#FFECB3] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Plus size={15} />
                    <span>Tạo chương mới</span>
                  </button>
                ) : null}
              </div>
            ) : viewMode === 'grid' ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
                {filteredNovels.map(novel => {
                  const activeCount = novelStats.activeCounts.get(novel.id) || 0;
                  const trashCount = novelStats.trashCounts.get(novel.id) || 0;
                  const lastTs = novelStats.latestTs.get(novel.id);
                  const isEditingThis = editingNovelId === novel.id;

                  return (
                    <div
                      key={novel.id}
                      onClick={() => !isEditingThis && openNovelFolder(novel.id)}
                      className="group bg-[#FFFDF7] border border-[#D7CCC8] hover:border-[#8D6E63] hover:shadow-md rounded-xl p-4 transition-all cursor-pointer flex flex-col justify-between gap-4"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="w-10 h-10 rounded-lg bg-[#EFE5D9] text-[#4E342E] flex items-center justify-center shrink-0">
                          <BookOpen size={20} />
                        </div>
                        {isSignedIn && !isEditingThis && (
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              setEditingNovelId(novel.id);
                              setEditingNovelName(novel.name);
                            }}
                            className="opacity-0 group-hover:opacity-100 p-1.5 rounded-md text-[#8D6E63] hover:text-[#3E2723] hover:bg-[#EFEBE9] transition-all cursor-pointer"
                            title="Đổi tên truyện"
                          >
                            <Pencil size={13} />
                          </button>
                        )}
                      </div>

                      <div className="min-w-0">
                        {isEditingThis ? (
                          <div className="flex items-center gap-1" onClick={e => e.stopPropagation()}>
                            <input
                              type="text"
                              value={editingNovelName}
                              onChange={(e) => setEditingNovelName(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') handleSaveNovelRename(novel.id);
                                if (e.key === 'Escape') setEditingNovelId(null);
                              }}
                              autoFocus
                              className="w-full px-2 py-1 text-sm font-bold rounded border border-[#8D6E63] bg-white text-[#3E2723] outline-none"
                            />
                            <button
                              onClick={() => handleSaveNovelRename(novel.id)}
                              className="p-1 text-emerald-700 hover:bg-emerald-50 rounded cursor-pointer"
                            >
                              <Check size={14} />
                            </button>
                          </div>
                        ) : (
                          <h2 className="text-sm font-bold text-[#3E2723] truncate" title={novel.name}>
                            {novel.name}
                          </h2>
                        )}
                        <div className="text-xs text-[#795548] mt-1 tabular-nums truncate">
                          {activeCount} chương{trashCount > 0 ? ` · ${trashCount} trong thùng rác` : ''}
                          {lastTs ? ` · ${formatTimestamp(lastTs)}` : ''}
                        </div>
                      </div>
                    </div>
                  );
                })}

                {uncategorizedCount > 0 && !searchQuery && (
                  <div
                    onClick={() => openNovelFolder('__uncategorized__')}
                    className="group bg-[#FFFDF7] border border-[#D7CCC8] hover:border-[#8D6E63] hover:shadow-md rounded-xl p-4 transition-all cursor-pointer flex flex-col justify-between gap-4"
                  >
                    <div className="w-10 h-10 rounded-lg bg-[#EFE5D9] text-[#795548] flex items-center justify-center shrink-0">
                      <FolderOpen size={20} />
                    </div>
                    <div>
                      <h2 className="text-sm font-bold text-[#3E2723] truncate">Chưa phân loại</h2>
                      <div className="text-xs text-[#795548] mt-1 tabular-nums">
                        {novelStats.activeCounts.get('__uncategorized__') || 0} chương
                      </div>
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="bg-[#FFFDF7] border border-[#D7CCC8] rounded-xl overflow-hidden divide-y divide-[#EFEBE9]">
                <div className="hidden sm:grid grid-cols-12 gap-3 px-4 py-2.5 bg-[#EFE5D9]/60 text-[11px] font-bold text-[#6D4C41] uppercase tracking-wider">
                  <div className="col-span-6">Tên bộ truyện</div>
                  <div className="col-span-3 text-right">Số chương</div>
                  <div className="col-span-3 text-right">Cập nhật</div>
                </div>
                {filteredNovels.map(novel => {
                  const activeCount = novelStats.activeCounts.get(novel.id) || 0;
                  const lastTs = novelStats.latestTs.get(novel.id);
                  const isEditingThis = editingNovelId === novel.id;

                  return (
                    <div
                      key={novel.id}
                      onClick={() => !isEditingThis && openNovelFolder(novel.id)}
                      className="grid grid-cols-1 sm:grid-cols-12 gap-2 sm:gap-3 items-center px-4 py-3 min-h-[46px] hover:bg-[#F5E6D3]/50 transition-colors cursor-pointer"
                    >
                      <div className="sm:col-span-6 flex items-center gap-2.5 min-w-0">
                        <BookOpen size={16} className="text-[#5D4037] shrink-0" />
                        {isEditingThis ? (
                          <div className="flex items-center gap-1 flex-1" onClick={e => e.stopPropagation()}>
                            <input
                              type="text"
                              value={editingNovelName}
                              onChange={(e) => setEditingNovelName(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') handleSaveNovelRename(novel.id);
                                if (e.key === 'Escape') setEditingNovelId(null);
                              }}
                              autoFocus
                              className="w-full px-2 py-0.5 text-xs font-bold rounded border border-[#8D6E63] bg-white text-[#3E2723] outline-none"
                            />
                            <button
                              onClick={() => handleSaveNovelRename(novel.id)}
                              className="p-1 text-emerald-700"
                            >
                              <Check size={13} />
                            </button>
                          </div>
                        ) : (
                          <span className="text-sm font-bold text-[#3E2723] truncate">{novel.name}</span>
                        )}
                      </div>
                      <div className="sm:col-span-3 text-xs text-[#5D4037] sm:text-right font-mono tabular-nums">
                        {activeCount} chương
                      </div>
                      <div className="sm:col-span-3 flex items-center justify-between sm:justify-end gap-2" onClick={e => e.stopPropagation()}>
                        <span className="text-xs text-[#795548] font-mono tabular-nums">
                          {lastTs ? formatTimestamp(lastTs) : '—'}
                        </span>
                        {isSignedIn && (
                          <button
                            onClick={() => {
                              setEditingNovelId(novel.id);
                              setEditingNovelName(novel.name);
                            }}
                            className="p-1.5 rounded text-[#8D6E63] hover:text-[#3E2723] hover:bg-[#EFEBE9] cursor-pointer"
                            title="Đổi tên"
                          >
                            <Pencil size={13} />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
                {uncategorizedCount > 0 && !searchQuery && (
                  <div
                    onClick={() => openNovelFolder('__uncategorized__')}
                    className="grid grid-cols-1 sm:grid-cols-12 gap-2 sm:gap-3 items-center px-4 py-3 min-h-[46px] hover:bg-[#F5E6D3]/50 transition-colors cursor-pointer"
                  >
                    <div className="sm:col-span-6 flex items-center gap-2.5 min-w-0">
                      <FolderOpen size={16} className="text-[#8D6E63] shrink-0" />
                      <span className="text-sm font-bold text-[#3E2723] truncate">Chưa phân loại</span>
                    </div>
                    <div className="sm:col-span-3 text-xs text-[#5D4037] sm:text-right font-mono tabular-nums">
                      {novelStats.activeCounts.get('__uncategorized__') || 0} chương
                    </div>
                    <div className="sm:col-span-3 text-xs text-[#795548] sm:text-right font-mono tabular-nums">—</div>
                  </div>
                )}
              </div>
            )}
          </>
        ) : (
          /* CẤP 2: ĐÃ BẤM VÀO 1 BỘ TRUYỆN -> HIỆN CÁC CHƯƠNG CỦA TRUYỆN ĐÓ */
          <>
            <div className="home-novel-bar flex flex-wrap items-center justify-between gap-3 mb-4 pb-3 border-b border-[#D7CCC8]/70">
              <div className="flex items-center gap-2 min-w-0">
                <button
                  onClick={backToNovelList}
                  className="h-8 px-2.5 rounded-lg border border-[#BCAAA4] bg-[#FFFDF7] hover:bg-white text-[#4E342E] text-xs font-bold flex items-center gap-1.5 transition-colors shrink-0 cursor-pointer"
                >
                  <ArrowLeft size={14} />
                  <span>Các bộ truyện</span>
                </button>
                <ChevronRight size={15} className="text-[#8D6E63] shrink-0" />
                {editingNovelId === selectedNovelFilter ? (
                  <div className="flex items-center gap-1">
                    <input
                      type="text"
                      value={editingNovelName}
                      onChange={(e) => setEditingNovelName(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') handleSaveNovelRename(selectedNovelFilter);
                        if (e.key === 'Escape') setEditingNovelId(null);
                      }}
                      autoFocus
                      className="w-44 px-2 py-1 text-sm font-bold rounded border border-[#8D6E63] bg-white text-[#3E2723] outline-none"
                    />
                    <button
                      onClick={() => handleSaveNovelRename(selectedNovelFilter)}
                      className="p-1 text-emerald-700 hover:bg-emerald-50 rounded cursor-pointer"
                      title="Lưu tên"
                    >
                      <Check size={14} />
                    </button>
                  </div>
                ) : (
                  <div className="flex items-center gap-1.5 min-w-0">
                    <h1 className="text-sm sm:text-base font-bold text-[#3E2723] truncate">
                      {selectedNovelName}
                    </h1>
                    {isSignedIn && selectedNovelFilter !== '__uncategorized__' && (
                      <button
                        onClick={() => {
                          setEditingNovelId(selectedNovelFilter);
                          setEditingNovelName(selectedNovelName);
                        }}
                        className="p-1 rounded text-[#8D6E63] hover:text-[#3E2723] hover:bg-white/60 transition-colors cursor-pointer"
                        title="Đổi tên truyện"
                      >
                        <Pencil size={13} />
                      </button>
                    )}
                  </div>
                )}
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  onClick={() => openCreateChapterModal(selectedNovelFilter === '__uncategorized__' ? undefined : selectedNovelFilter)}
                  className="home-create-btn h-8 px-3.5 rounded-lg bg-[#3E2723] hover:bg-[#4E342E] text-[#FFECB3] text-xs font-bold flex items-center gap-1.5 shadow-sm transition-colors whitespace-nowrap cursor-pointer"
                >
                  <Plus size={15} />
                  <span>Tạo chương mới</span>
                </button>
              </div>
            </div>

            {/* Toolbar */}
            <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
              <div className="flex items-center gap-2">
                {/* Active / Trash Tab */}
                <div className="flex bg-[#EFE5D9] p-0.5 rounded-lg border border-[#D7CCC8]">
                  <button
                    onClick={() => {
                      setActiveTab('active');
                      setConfirmEmptyTrash(false);
                    }}
                    className={`px-3 py-1.5 rounded-md text-xs font-bold transition-all cursor-pointer ${
                      activeTab === 'active'
                        ? 'bg-[#FFFDF7] text-[#3E2723] shadow-xs'
                        : 'text-[#795548] hover:text-[#3E2723]'
                    }`}
                  >
                    Đang hoạt động
                    <span className="ml-1.5 font-mono tabular-nums opacity-70">
                      {currentNovelActiveCount}
                    </span>
                  </button>
                  <button
                    onClick={() => setActiveTab('trash')}
                    className={`px-3 py-1.5 rounded-md text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
                      activeTab === 'trash'
                        ? 'bg-[#FFFDF7] text-[#C62828] shadow-xs'
                        : 'text-[#795548] hover:text-[#3E2723]'
                    }`}
                  >
                    <Trash2 size={13} />
                    <span>Thùng rác</span>
                    <span className="font-mono tabular-nums opacity-75">{currentNovelTrashCount}</span>
                  </button>
                </div>
              </div>

              <div className="flex items-center gap-2">
                {activeTab === 'active' && filteredChapters.length > 0 && (
                  <button
                    onClick={openZipExportModal}
                    className="h-8 px-3 rounded-lg border border-[#D7CCC8] bg-[#FFFDF7] hover:bg-white text-[#4E342E] text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
                    title="Xuất nhiều chương ra file ZIP"
                  >
                    <FolderDown size={14} />
                    <span className="hidden sm:inline">Xuất ZIP</span>
                  </button>
                )}

                {activeTab === 'trash' && currentNovelTrashCount > 0 && (
                  confirmEmptyTrash ? (
                    <div className="flex items-center gap-1.5 bg-red-50 border border-red-200 rounded-lg px-2.5 py-1">
                      <span className="text-xs text-red-800 font-medium">Xóa vĩnh viễn tất cả?</span>
                      <button
                        onClick={async () => {
                          setConfirmEmptyTrash(false);
                          await onEmptyTrash();
                        }}
                        className="px-2 py-0.5 rounded bg-red-600 text-white text-xs font-bold hover:bg-red-700 cursor-pointer"
                      >
                        Xóa hết
                      </button>
                      <button
                        onClick={() => setConfirmEmptyTrash(false)}
                        className="px-2 py-0.5 rounded bg-white text-[#3E2723] border border-[#D7CCC8] text-xs font-medium cursor-pointer"
                      >
                        Hủy
                      </button>
                    </div>
                  ) : (
                    <button
                      onClick={() => setConfirmEmptyTrash(true)}
                      className="h-8 px-3 rounded-lg border border-red-200 bg-red-50 hover:bg-red-100 text-red-700 text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <Trash2 size={13} />
                      <span>Dọn sạch thùng rác</span>
                    </button>
                  )
                )}

                {/* Sort */}
                <select
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as 'recent' | 'name-asc' | 'name-desc')}
                  className="h-8 px-2.5 rounded-lg border border-[#D7CCC8] bg-[#FFFDF7] text-xs font-medium text-[#3E2723] outline-none cursor-pointer"
                >
                  <option value="recent">Mở gần đây nhất</option>
                  <option value="name-asc">Tên chương A → Z</option>
                  <option value="name-desc">Tên chương Z → A</option>
                </select>

                {/* View mode toggle */}
                <div className="flex bg-[#EFE5D9] p-0.5 rounded-lg border border-[#D7CCC8]">
                  <button
                    onClick={() => setViewMode('grid')}
                    className={`p-1.5 rounded-md transition-colors cursor-pointer ${
                      viewMode === 'grid' ? 'bg-[#FFFDF7] text-[#3E2723] shadow-xs' : 'text-[#8D6E63] hover:text-[#3E2723]'
                    }`}
                    title="Dạng lưới (Google Docs)"
                  >
                    <LayoutGrid size={15} />
                  </button>
                  <button
                    onClick={() => setViewMode('list')}
                    className={`p-1.5 rounded-md transition-colors cursor-pointer ${
                      viewMode === 'list' ? 'bg-[#FFFDF7] text-[#3E2723] shadow-xs' : 'text-[#8D6E63] hover:text-[#3E2723]'
                    }`}
                    title="Dạng danh sách"
                  >
                    <List size={15} />
                  </button>
                </div>
              </div>
            </div>

            {/* CONTENT STATES */}
            {isLoadingData && chapters.length === 0 ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
                {[1, 2, 3, 4].map(i => (
                  <div key={i} className="bg-[#FFFDF7] border border-[#D7CCC8] rounded-xl overflow-hidden animate-pulse">
                    <div className="h-36 bg-[#EFEBE9]/60 p-4 space-y-2">
                      <div className="h-3 bg-[#D7CCC8]/70 rounded w-3/4" />
                      <div className="h-3 bg-[#D7CCC8]/50 rounded w-full" />
                      <div className="h-3 bg-[#D7CCC8]/50 rounded w-5/6" />
                    </div>
                    <div className="p-3.5 border-t border-[#EFEBE9] space-y-2">
                      <div className="h-4 bg-[#D7CCC8]/80 rounded w-2/3" />
                      <div className="h-3 bg-[#D7CCC8]/50 rounded w-1/2" />
                    </div>
                  </div>
                ))}
              </div>
            ) : filteredChapters.length === 0 ? (
              <div className="bg-[#FFFDF7] border border-[#D7CCC8] rounded-xl py-16 px-6 text-center max-w-lg mx-auto mt-6">
                <div className="w-12 h-12 rounded-xl bg-[#EFE5D9] text-[#5D4037] flex items-center justify-center mx-auto mb-3">
                  {activeTab === 'trash' ? <Trash2 size={22} /> : <FileText size={22} />}
                </div>
                <h2 className="text-base font-bold text-[#3E2723] mb-1">
                  {activeTab === 'trash'
                    ? 'Thùng rác đang trống'
                    : searchQuery
                      ? 'Không tìm thấy chương phù hợp'
                      : 'Truyện này chưa có chương nào'}
                </h2>
                <p className="text-xs text-[#795548] mb-5 leading-relaxed">
                  {activeTab === 'trash'
                    ? 'Các chương chuyển vào thùng rác sẽ được giữ lại 30 ngày trước khi xóa vĩnh viễn.'
                    : searchQuery
                      ? 'Thử đổi từ khóa tìm kiếm.'
                      : 'Tạo chương mới để dán Raw, phân tích và lưu lại trong bộ truyện này.'}
                </p>
                {activeTab === 'active' && !searchQuery && (
                  <button
                    onClick={() => openCreateChapterModal(selectedNovelFilter === '__uncategorized__' ? undefined : selectedNovelFilter)}
                    className="h-9 px-4 rounded-lg bg-[#3E2723] hover:bg-[#4E342E] text-[#FFECB3] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Plus size={15} />
                    <span>Tạo chương đầu tiên</span>
                  </button>
                )}
              </div>
            ) : viewMode === 'grid' ? (
          /* GRID VIEW (Google Docs Cards) */
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
            {filteredChapters.map(chapter => {
              const { totalSegs, doneCount } = getChapterProgressStats(chapter);
              const progressPct = totalSegs > 0 ? Math.round((doneCount / totalSegs) * 100) : 0;
              const novelName = chapter.novelId ? (novelMap.get(chapter.novelId) || 'Truyện khác') : 'Chưa phân loại';
              const isEditing = editingChapterId === chapter.id;
              const menuOpen = openMenuId === chapter.id;

              return (
                <div
                  key={chapter.id}
                  onClick={() => {
                    if (activeTab === 'active' && !isEditing) {
                      onOpenChapter(chapter);
                    }
                  }}
                  className={`group relative bg-[#FFFDF7] border border-[#D7CCC8] rounded-xl transition-all flex flex-col ${
                    activeTab === 'active'
                      ? 'hover:border-[#8D6E63] hover:shadow-md cursor-pointer'
                      : 'opacity-90'
                  }`}
                >
                  {/* Document Paper Preview */}
                  <div className="h-36 p-4 bg-[#FFFDF7] rounded-t-xl border-b border-[#EFEBE9] overflow-hidden relative">
                    <p className="text-xs leading-relaxed text-[#5D4037] whitespace-pre-line line-clamp-5 select-none">
                      {getChapterPreview(chapter)}
                    </p>
                    <div className="absolute inset-x-0 bottom-0 h-8 bg-gradient-to-t from-[#FFFDF7] to-transparent pointer-events-none" />
                  </div>

                  {/* Card Footer */}
                  <div className="p-3.5 flex flex-col gap-2">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0 flex-1">
                        <FileText size={16} className={activeTab === 'trash' ? 'text-[#BCAAA4] shrink-0' : 'text-[#5D4037] shrink-0'} />
                        {isEditing ? (
                          <div className="flex items-center gap-1 flex-1" onClick={e => e.stopPropagation()}>
                            <input
                              type="text"
                              value={editingChapterName}
                              onChange={(e) => setEditingChapterName(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') handleSaveChapterRename(chapter.id);
                                if (e.key === 'Escape') setEditingChapterId(null);
                              }}
                              autoFocus
                              className="w-full px-1.5 py-0.5 text-xs font-bold rounded border border-[#8D6E63] bg-white text-[#3E2723] outline-none"
                            />
                            <button
                              onClick={() => handleSaveChapterRename(chapter.id)}
                              className="p-1 text-emerald-700 hover:bg-emerald-50 rounded"
                              title="Lưu"
                            >
                              <Check size={13} />
                            </button>
                          </div>
                        ) : (
                          <h3 className="text-sm font-bold text-[#3E2723] truncate" title={chapter.name}>
                            {chapter.name}
                          </h3>
                        )}
                      </div>

                      {/* Menu button */}
                      <div className="relative shrink-0" onClick={e => e.stopPropagation()}>
                        <button
                          onClick={() => setOpenMenuId(menuOpen ? null : chapter.id)}
                          className="p-1 rounded-md text-[#8D6E63] hover:text-[#3E2723] hover:bg-[#EFEBE9] transition-colors cursor-pointer"
                          title="Tùy chọn"
                        >
                          <MoreVertical size={15} />
                        </button>

                        {menuOpen && (
                          <div className="absolute right-0 bottom-8 w-44 bg-white border border-[#D7CCC8] rounded-lg shadow-lg py-1 z-30 text-xs">
                            {activeTab === 'active' ? (
                              <>
                                <button
                                  onClick={() => {
                                    setOpenMenuId(null);
                                    onOpenChapter(chapter);
                                  }}
                                  className="w-full px-3 py-2 text-left hover:bg-[#F5E6D3] text-[#3E2723] font-medium flex items-center gap-2 cursor-pointer"
                                >
                                  <BookOpen size={13} /> Mở để edit
                                </button>
                                <button
                                  onClick={() => {
                                    setOpenMenuId(null);
                                    setEditingChapterId(chapter.id);
                                    setEditingChapterName(chapter.name);
                                  }}
                                  className="w-full px-3 py-2 text-left hover:bg-[#F5E6D3] text-[#3E2723] font-medium flex items-center gap-2 cursor-pointer"
                                >
                                  <Pencil size={13} /> Đổi tên chương
                                </button>
                                <button
                                  onClick={() => {
                                    setOpenMenuId(null);
                                    exportSingleChapterWord(chapter);
                                  }}
                                  className="w-full px-3 py-2 text-left hover:bg-[#F5E6D3] text-[#3E2723] font-medium flex items-center gap-2 cursor-pointer"
                                >
                                  <FileDown size={13} /> Xuất Word (.doc)
                                </button>
                                <div className="my-1 border-t border-[#EFEBE9]" />
                                <button
                                  onClick={() => {
                                    setOpenMenuId(null);
                                    onMoveToTrash(chapter.id);
                                  }}
                                  className="w-full px-3 py-2 text-left hover:bg-red-50 text-red-700 font-medium flex items-center gap-2 cursor-pointer"
                                >
                                  <Trash2 size={13} /> Chuyển vào thùng rác
                                </button>
                              </>
                            ) : (
                              <>
                                <button
                                  onClick={() => {
                                    setOpenMenuId(null);
                                    onRestoreFromTrash(chapter.id);
                                  }}
                                  className="w-full px-3 py-2 text-left hover:bg-emerald-50 text-emerald-800 font-medium flex items-center gap-2 cursor-pointer"
                                >
                                  <RotateCcw size={13} /> Khôi phục chương
                                </button>
                                <button
                                  onClick={() => {
                                    setOpenMenuId(null);
                                    onPermanentDeleteChapter(chapter.id);
                                  }}
                                  className="w-full px-3 py-2 text-left hover:bg-red-50 text-red-700 font-medium flex items-center gap-2 cursor-pointer"
                                >
                                  <Trash2 size={13} /> Xóa vĩnh viễn
                                </button>
                              </>
                            )}
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Metadata line (zero-pill, middot separated, tabular numerals) */}
                    <div className="text-[11px] text-[#795548] truncate tabular-nums">
                      {activeTab === 'trash' ? (
                        <span className="text-red-700 font-medium">
                          {novelName} · Còn {getDaysRemaining(chapter.deletedAt)} ngày
                        </span>
                      ) : (
                        <span>
                          {novelName} · {doneCount}/{totalSegs} đoạn · {formatTimestamp(chapter.timestamp)}
                        </span>
                      )}
                    </div>

                    {/* Thin Progress Track */}
                    {activeTab === 'active' && (
                      <div className="w-full h-1 bg-[#EFEBE9] rounded-full overflow-hidden">
                        <div
                          className={`h-full transition-all ${progressPct === 100 && totalSegs > 0 ? 'bg-emerald-600' : 'bg-[#8D6E63]'}`}
                          style={{ width: `${progressPct}%` }}
                        />
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          /* LIST VIEW (Compact Table Rows) */
          <div className="bg-[#FFFDF7] border border-[#D7CCC8] rounded-xl overflow-hidden">
            <div className="divide-y divide-[#EFEBE9]">
              <div className="hidden sm:grid grid-cols-12 gap-3 px-4 py-2.5 bg-[#EFE5D9]/60 text-[11px] font-bold text-[#6D4C41] uppercase tracking-wider">
                <div className="col-span-5">Tên chương</div>
                <div className="col-span-3">Bộ truyện</div>
                <div className="col-span-2 text-right">Tiến độ</div>
                <div className="col-span-2 text-right">Cập nhật</div>
              </div>

              {filteredChapters.map(chapter => {
                const { totalSegs, doneCount } = getChapterProgressStats(chapter);
                const novelName = chapter.novelId ? (novelMap.get(chapter.novelId) || 'Truyện khác') : 'Chưa phân loại';
                const isEditing = editingChapterId === chapter.id;

                return (
                  <div
                    key={chapter.id}
                    onClick={() => activeTab === 'active' && !isEditing && onOpenChapter(chapter)}
                    className={`grid grid-cols-1 sm:grid-cols-12 gap-2 sm:gap-3 items-center px-4 py-2.5 min-h-[44px] transition-colors ${
                      activeTab === 'active' ? 'hover:bg-[#F5E6D3]/50 cursor-pointer' : ''
                    }`}
                  >
                    <div className="sm:col-span-5 flex items-center gap-2.5 min-w-0">
                      <FileText size={16} className="text-[#5D4037] shrink-0" />
                      {isEditing ? (
                        <div className="flex items-center gap-1 flex-1" onClick={e => e.stopPropagation()}>
                          <input
                            type="text"
                            value={editingChapterName}
                            onChange={(e) => setEditingChapterName(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') handleSaveChapterRename(chapter.id);
                              if (e.key === 'Escape') setEditingChapterId(null);
                            }}
                            autoFocus
                            className="w-full px-2 py-0.5 text-xs font-bold rounded border border-[#8D6E63] bg-white text-[#3E2723] outline-none"
                          />
                          <button
                            onClick={() => handleSaveChapterRename(chapter.id)}
                            className="p-1 text-emerald-700"
                          >
                            <Check size={13} />
                          </button>
                        </div>
                      ) : (
                        <span className="text-sm font-bold text-[#3E2723] truncate">{chapter.name}</span>
                      )}
                    </div>

                    <div className="sm:col-span-3 text-xs text-[#6D4C41] truncate">
                      {novelName}
                    </div>

                    <div className="sm:col-span-2 text-xs text-[#5D4037] sm:text-right font-mono tabular-nums">
                      {activeTab === 'trash'
                        ? `Còn ${getDaysRemaining(chapter.deletedAt)} ngày`
                        : `${doneCount}/${totalSegs} đoạn`}
                    </div>

                    <div className="sm:col-span-2 flex items-center justify-between sm:justify-end gap-2" onClick={e => e.stopPropagation()}>
                      <span className="text-xs text-[#795548] font-mono tabular-nums">
                        {formatTimestamp(activeTab === 'trash' ? chapter.deletedAt : chapter.timestamp)}
                      </span>
                      {activeTab === 'active' ? (
                        <div className="flex items-center gap-1">
                          <button
                            onClick={() => {
                              setEditingChapterId(chapter.id);
                              setEditingChapterName(chapter.name);
                            }}
                            className="p-1.5 rounded text-[#8D6E63] hover:text-[#3E2723] hover:bg-[#EFEBE9] cursor-pointer"
                            title="Đổi tên"
                          >
                            <Pencil size={13} />
                          </button>
                          <button
                            onClick={() => onMoveToTrash(chapter.id)}
                            className="p-1.5 rounded text-[#8D6E63] hover:text-red-700 hover:bg-red-50 cursor-pointer"
                            title="Chuyển vào thùng rác"
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      ) : (
                        <div className="flex items-center gap-1">
                          <button
                            onClick={() => onRestoreFromTrash(chapter.id)}
                            className="p-1.5 rounded text-emerald-700 hover:bg-emerald-50 cursor-pointer"
                            title="Khôi phục"
                          >
                            <RotateCcw size={13} />
                          </button>
                          <button
                            onClick={() => onPermanentDeleteChapter(chapter.id)}
                            className="p-1.5 rounded text-red-700 hover:bg-red-50 cursor-pointer"
                            title="Xóa vĩnh viễn"
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
          </>
        )}
      </main>


      {/* CREATE NOVEL MODAL */}
      {showCreateNovel && (
        <div
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setShowCreateNovel(false)}
        >
          <form
            onSubmit={handleSubmitCreateNovel}
            onClick={e => e.stopPropagation()}
            className="bg-[#FFFDF7] border border-[#D7CCC8] rounded-xl shadow-2xl max-w-md w-full p-5 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-[#3E2723] flex items-center gap-2">
                <FolderPlus size={18} className="text-[#5D4037]" />
                Tạo bộ truyện mới
              </h2>
              <button
                type="button"
                onClick={() => setShowCreateNovel(false)}
                className="p-1 rounded hover:bg-[#EFEBE9] text-[#8D6E63]"
              >
                <X size={16} />
              </button>
            </div>
            <div>
              <label className="block text-xs font-bold text-[#5D4037] mb-1.5">
                Tên bộ truyện
              </label>
              <input
                type="text"
                value={newNovelName}
                onChange={(e) => setNewNovelName(e.target.value)}
                placeholder="Ví dụ: Quỷ Bí Chi Chủ..."
                autoFocus
                className="w-full px-3 py-2 rounded-lg border border-[#D7CCC8] bg-white text-sm text-[#3E2723] outline-none focus:border-[#4E342E]"
              />
              {novelError && (
                <p className="text-xs text-red-600 mt-1.5">{novelError}</p>
              )}
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowCreateNovel(false)}
                className="px-4 py-2 rounded-lg border border-[#D7CCC8] text-xs font-bold text-[#5D4037] hover:bg-[#EFEBE9] cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={isCreatingNovel || !newNovelName.trim()}
                className="px-4 py-2 rounded-lg bg-[#3E2723] hover:bg-[#4E342E] disabled:opacity-50 text-[#FFECB3] text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                {isCreatingNovel && <Loader2 size={13} className="animate-spin" />}
                Tạo truyện
              </button>
            </div>
          </form>
        </div>
      )}

      {/* CREATE CHAPTER MODAL */}
      {showCreateChapter && (
        <div
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setShowCreateChapter(false)}
        >
          <form
            onSubmit={handleSubmitCreateChapter}
            onClick={e => e.stopPropagation()}
            className="bg-[#FFFDF7] border border-[#D7CCC8] rounded-xl shadow-2xl max-w-md w-full p-5 space-y-4"
          >
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-base font-bold text-[#3E2723] flex items-center gap-2">
                  <FileText size={18} className="text-[#5D4037]" />
                  Tạo chương mới
                </h2>
                <p className="text-xs text-[#795548] mt-0.5">
                  Bộ truyện: <span className="font-semibold text-[#3E2723]">{createChapterNovelId ? (novelMap.get(createChapterNovelId) || 'Bộ truyện') : 'Chưa phân loại'}</span>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowCreateChapter(false)}
                className="p-1 rounded hover:bg-[#EFEBE9] text-[#8D6E63]"
              >
                <X size={16} />
              </button>
            </div>
            <div>
              <label className="block text-xs font-bold text-[#5D4037] mb-1.5">
                Tên chương
              </label>
              <input
                type="text"
                value={newChapterName}
                onChange={(e) => {
                  setNewChapterName(e.target.value);
                  if (chapterError) setChapterError(null);
                }}
                placeholder="Ví dụ: Chương 1: Khởi đầu..."
                autoFocus
                className="w-full px-3 py-2 rounded-lg border border-[#D7CCC8] bg-white text-sm text-[#3E2723] outline-none focus:border-[#4E342E]"
              />
              {chapterError && (
                <p className="text-xs text-red-600 mt-1.5">{chapterError}</p>
              )}
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowCreateChapter(false)}
                className="px-4 py-2 rounded-lg border border-[#D7CCC8] text-xs font-bold text-[#5D4037] hover:bg-[#EFEBE9] cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={isCreatingChapter || !newChapterName.trim()}
                className="px-4 py-2 rounded-lg bg-[#3E2723] hover:bg-[#4E342E] disabled:opacity-50 text-[#FFECB3] text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                {isCreatingChapter && <Loader2 size={13} className="animate-spin" />}
                Tạo & lưu kho
              </button>
            </div>
          </form>
        </div>
      )}

      {/* BATCH ZIP EXPORT MODAL */}
      {showZipModal && (
        <div
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setShowZipModal(false)}
        >
          <div
            onClick={e => e.stopPropagation()}
            className="bg-[#FFFDF7] border border-[#D7CCC8] rounded-xl shadow-2xl max-w-md w-full p-5 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-[#3E2723] flex items-center gap-2">
                <FolderDown size={18} />
                Xuất file ZIP ({zipSelectedIds.size} chương)
              </h2>
              <button
                onClick={() => setShowZipModal(false)}
                className="p-1 rounded hover:bg-[#EFEBE9] text-[#8D6E63]"
              >
                <X size={16} />
              </button>
            </div>

            <div className="space-y-2 text-xs text-[#3E2723]">
              <label className="flex items-center gap-2 cursor-pointer p-2 rounded-lg border border-[#EFEBE9] hover:bg-[#F5E6D3]/40">
                <input
                  type="checkbox"
                  checked={optExportTable}
                  onChange={(e) => setOptExportTable(e.target.checked)}
                />
                <span className="font-medium">Bản đối chiếu dạng bảng (Raw / VP / DeepL / Edit)</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer p-2 rounded-lg border border-[#EFEBE9] hover:bg-[#F5E6D3]/40">
                <input
                  type="checkbox"
                  checked={optExportParallel}
                  onChange={(e) => setOptExportParallel(e.target.checked)}
                />
                <span className="font-medium">Bản song ngữ (Raw + Edit)</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer p-2 rounded-lg border border-[#EFEBE9] hover:bg-[#F5E6D3]/40">
                <input
                  type="checkbox"
                  checked={optExportEdit}
                  onChange={(e) => setOptExportEdit(e.target.checked)}
                />
                <span className="font-medium">Chỉ bản Edit hoàn chỉnh</span>
              </label>
            </div>

            <div className="flex justify-end gap-2">
              <button
                onClick={() => setShowZipModal(false)}
                className="px-4 py-2 rounded-lg border border-[#D7CCC8] text-xs font-bold text-[#5D4037] hover:bg-[#EFEBE9] cursor-pointer"
              >
                Hủy
              </button>
              <button
                onClick={performExportZip}
                disabled={isExportingZip || (!optExportTable && !optExportParallel && !optExportEdit)}
                className="px-4 py-2 rounded-lg bg-[#3E2723] hover:bg-[#4E342E] disabled:opacity-50 text-[#FFECB3] text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                {isExportingZip && <Loader2 size={13} className="animate-spin" />}
                Tải ZIP ngay
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
