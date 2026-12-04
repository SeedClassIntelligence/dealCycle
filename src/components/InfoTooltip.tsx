import React, { useState, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { HelpCircle, X, Info } from 'lucide-react';

interface InfoTooltipProps {
  content: string;
  title?: string;
  position?: 'top' | 'bottom' | 'left' | 'right' | 'top-right' | 'top-left' | 'bottom-right' | 'bottom-left';
  className?: string;
  badge?: string;
}

export const InfoTooltip: React.FC<InfoTooltipProps> = ({
  content,
  title,
  position = 'top',
  className = '',
  badge = 'Enterprise Rule',
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [coords, setCoords] = useState<{ top: number; left: number } | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);

  const computeCoords = () => {
    const el = containerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const popW = Math.min(300, window.innerWidth - 24);
    const popH = 160;
    const margin = 12;

    let left = rect.left + rect.width / 2 - popW / 2;
    let top = rect.bottom + 8;

    if (position === 'right') {
      left = rect.right + 10;
      top = rect.top - 12;
    } else if (position === 'left') {
      left = rect.left - popW - 10;
      top = rect.top - 12;
    } else if (position === 'top' || position === 'top-left' || position === 'top-right') {
      top = rect.top - popH - 8;
      if (position === 'top-right') left = rect.left;
      if (position === 'top-left') left = rect.right - popW;
    } else if (position === 'bottom-right') {
      left = rect.left;
    } else if (position === 'bottom-left') {
      left = rect.right - popW;
    }

    // Clamp cleanly inside viewport so tooltips NEVER clip off sidebar or screen edges
    if (left + popW > window.innerWidth - margin) {
      left = window.innerWidth - popW - margin;
    }
    if (left < margin) {
      left = margin;
    }
    if (top + popH > window.innerHeight - margin) {
      top = Math.max(margin, rect.top - popH - 8);
    }
    if (top < margin) {
      top = Math.min(window.innerHeight - popH - margin, rect.bottom + 8);
    }

    setCoords({ top, left });
  };

  useEffect(() => {
    if (isOpen) {
      computeCoords();
    }
  }, [isOpen]);

  // Close on outside click, escape key, or scroll
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      const target = event.target as Node;
      if (
        containerRef.current &&
        !containerRef.current.contains(target) &&
        (!popoverRef.current || !popoverRef.current.contains(target))
      ) {
        setIsOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsOpen(false);
      }
    };

    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
      document.addEventListener('keydown', handleKeyDown);
      window.addEventListener('resize', computeCoords);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('resize', computeCoords);
    };
  }, [isOpen]);

  return (
    <div 
      ref={containerRef}
      className={`relative inline-flex items-center align-middle ${className}`}
      onMouseEnter={() => {
        computeCoords();
        setIsOpen(true);
      }}
      onMouseLeave={() => setIsOpen(false)}
    >
      <span
        role="button"
        tabIndex={0}
        onClick={(e) => {
          e.stopPropagation();
          computeCoords();
          setIsOpen((prev) => !prev);
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            e.stopPropagation();
            computeCoords();
            setIsOpen((prev) => !prev);
          }
        }}
        className="text-slate-400 hover:text-emerald-400 focus:outline-none transition-colors p-0.5 rounded-full hover:bg-slate-800 cursor-pointer inline-flex items-center justify-center"
        aria-label={title ? `Information about ${title}` : 'Information'}
      >
        <HelpCircle className="w-3.5 h-3.5 shrink-0" />
      </span>

      {isOpen && coords && typeof document !== 'undefined' && createPortal(
        <div
          ref={popoverRef}
          onClick={(e) => e.stopPropagation()}
          onMouseEnter={() => setIsOpen(true)}
          onMouseLeave={() => setIsOpen(false)}
          style={{ position: 'fixed', top: coords.top, left: coords.left, width: 'min(300px, calc(100vw - 24px))' }}
          className="z-[9999] p-3 bg-slate-900/98 border border-emerald-500/30 backdrop-blur-md rounded-xl shadow-2xl text-slate-200 text-xs text-left leading-relaxed pointer-events-auto"
        >
          <div className="flex items-start justify-between gap-2 mb-1.5">
            {title && (
              <span className="font-semibold text-emerald-400 text-xs block flex items-center gap-1.5">
                <Info className="w-3 h-3 text-emerald-400 shrink-0" />
                <span>{title}</span>
              </span>
            )}
            <span
              role="button"
              tabIndex={0}
              onClick={(e) => {
                e.stopPropagation();
                setIsOpen(false);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  e.stopPropagation();
                  setIsOpen(false);
                }
              }}
              className="text-slate-400 hover:text-white p-0.5 rounded ml-auto shrink-0 cursor-pointer inline-flex items-center justify-center"
              aria-label="Close tooltip"
            >
              <X className="w-3.5 h-3.5" />
            </span>
          </div>
          <p className="text-[11px] text-slate-300 leading-normal">
            {content}
          </p>
          <div className="text-[10px] text-slate-400 mt-2.5 pt-1.5 border-t border-slate-800 flex items-center justify-between">
            <span className="text-slate-400 font-medium">Enterprise Guide</span>
            <span className="text-emerald-400/90 font-mono text-[9px] bg-emerald-950/60 border border-emerald-800/50 px-1.5 py-0.5 rounded">
              {badge}
            </span>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
};

interface SectionGuideProps {
  title: string;
  description: string;
  details?: string[];
  roleContext?: string;
  className?: string;
}

export const SectionGuide: React.FC<SectionGuideProps> = ({
  title,
  description,
  details = [],
  roleContext,
  className = '',
}) => {
  const [isExpanded, setIsExpanded] = useState(false);

  return (
    <div className={`bg-slate-950/70 border border-slate-800/80 rounded-xl p-3 sm:p-3.5 text-xs text-slate-300 ${className}`}>
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-start gap-2">
          <Info className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
          <div>
            <div className="font-semibold text-white flex items-center gap-1.5">
              <span>{title}</span>
              <span className="text-[10px] font-normal text-slate-400 bg-slate-900 border border-slate-800 px-1.5 py-0.2 rounded">
                Section Guide
              </span>
            </div>
            <p className="text-[11px] text-slate-400 mt-0.5 leading-relaxed">
              {description}
            </p>
          </div>
        </div>
        {(details.length > 0 || roleContext) && (
          <button
            type="button"
            onClick={() => setIsExpanded(!isExpanded)}
            className="text-[10px] text-emerald-400 hover:text-emerald-300 shrink-0 font-medium cursor-pointer pt-0.5"
          >
            {isExpanded ? 'Hide details' : 'How it works →'}
          </button>
        )}
      </div>

      {isExpanded && (
        <div className="mt-2.5 pt-2 border-t border-slate-800/80 space-y-1.5 animate-in fade-in duration-150">
          {roleContext && (
            <div className="text-[11px] text-emerald-300 bg-emerald-950/30 border border-emerald-900/40 p-2 rounded-lg">
              <span className="font-semibold text-emerald-200">Developer Context:</span> {roleContext}
            </div>
          )}
          {details.length > 0 && (
            <ul className="space-y-1 pl-4 list-disc text-[11px] text-slate-400">
              {details.map((item, idx) => (
                <li key={idx}>{item}</li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
};
