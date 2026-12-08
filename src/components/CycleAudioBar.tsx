import React, { useEffect, useState } from 'react';
import { Volume2, Square, BookOpen, Play, Radio } from 'lucide-react';
import type { ActiveView } from './Navigation';
import {
  CYCLE_AUDIO_GUIDES,
  TabAudioInfo,
  isSpeechSupported,
  speakCycleText,
  stopCycleSpeech,
  subscribeTabGuide,
} from '../utils/cycleAudioGuide';

interface Props {
  activeView: ActiveView;
}

export const CycleAudioBar: React.FC<Props> = ({ activeView }) => {
  const [speaking, setSpeaking] = useState(false);
  const [rate, setRate] = useState<1.0 | 1.25>(1.0);
  const [autoNarrate, setAutoNarrate] = useState(false);
  const [showGuide, setShowGuide] = useState(false);
  const [activeTabInfo, setActiveTabInfo] = useState<TabAudioInfo | null>(null);

  const pageGuide = CYCLE_AUDIO_GUIDES[activeView];
  const supported = isSpeechSupported();

  // Clear sub-tab guide & stop speech when switching main pages (or auto-narrate if enabled)
  useEffect(() => {
    setActiveTabInfo(null);
    stopCycleSpeech();
    setSpeaking(false);
    if (autoNarrate && pageGuide && supported) {
      speakCycleText(pageGuide.script, {
        rate,
        onStart: () => setSpeaking(true),
        onEnd: () => setSpeaking(false),
      });
    }
  }, [activeView]);

  // Listen for sub-tab clicks inside any page
  useEffect(() => {
    return subscribeTabGuide((info) => {
      setActiveTabInfo(info);
      if (autoNarrate && info && supported) {
        speakCycleText(info.script, {
          rate,
          onStart: () => setSpeaking(true),
          onEnd: () => setSpeaking(false),
        });
      }
    });
  }, [autoNarrate, rate, supported]);

  // Cleanup on unmount
  useEffect(() => () => stopCycleSpeech(), []);

  if (!pageGuide || !supported) return null;

  const currentScript = activeTabInfo ? activeTabInfo.script : pageGuide.script;
  const currentLabel = activeTabInfo ? activeTabInfo.title : 'This Page';

  const handleTogglePlay = () => {
    if (speaking) {
      stopCycleSpeech();
      setSpeaking(false);
      return;
    }
    speakCycleText(currentScript, {
      rate,
      onStart: () => setSpeaking(true),
      onEnd: () => setSpeaking(false),
    });
  };

  const handleSpeakText = (text: string) => {
    speakCycleText(text, {
      rate,
      onStart: () => setSpeaking(true),
      onEnd: () => setSpeaking(false),
    });
  };

  return (
    <div className="relative flex items-center gap-1.5">
      {/* Main Play / Stop Pill */}
      <button
        type="button"
        onClick={handleTogglePlay}
        className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold flex items-center gap-1.5 cursor-pointer border transition-colors ${
          speaking
            ? 'bg-emerald-400 text-slate-950 border-emerald-400'
            : 'bg-slate-900 hover:bg-slate-800 text-emerald-300 border-emerald-500/35'
        }`}
        title={`Cycle Audio Guide: ${currentLabel}`}
      >
        {speaking ? <Square className="w-3 h-3 fill-current" /> : <Volume2 className="w-3.5 h-3.5" />}
        <span className="hidden sm:inline max-w-[160px] truncate">
          {speaking ? 'Stop Audio' : activeTabInfo ? `Listen: ${activeTabInfo.title}` : 'Listen to Page'}
        </span>
      </button>

      {/* Auto-Narrate Tabs Toggle */}
      <button
        type="button"
        onClick={() => setAutoNarrate((v) => !v)}
        className={`px-2 py-1.5 rounded-lg text-[10px] font-mono font-bold flex items-center gap-1 cursor-pointer border transition-colors ${
          autoNarrate
            ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
            : 'bg-slate-900 hover:bg-slate-800 text-slate-400 border-slate-800 hover:text-white'
        }`}
        title="Auto-Narrate: automatically explain every page and tab when you click it"
      >
        <Radio className="w-3 h-3" />
        <span className="hidden md:inline">{autoNarrate ? 'Auto: ON' : 'Auto'}</span>
      </button>

      {/* Guide & Transcript Drawer Button */}
      <button
        type="button"
        onClick={() => setShowGuide((v) => !v)}
        className="px-2 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-300 hover:text-white text-[11px] flex items-center gap-1 cursor-pointer"
        title="View Flow Map & Section Audio Guide"
      >
        <BookOpen className="w-3.5 h-3.5 text-emerald-400" />
        <span className="hidden md:inline">Flow Guide</span>
      </button>

      {/* Dropdown Flow Map & Section-by-Section Audio Card */}
      {showGuide && (
        <div className="absolute right-0 top-11 z-50 w-[380px] max-w-[calc(100vw-24px)] bg-slate-900 border border-emerald-500/40 rounded-2xl shadow-2xl p-4 space-y-3 text-xs">
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="text-[10px] font-mono uppercase text-emerald-400">
                Cycle Audio Guide · {pageGuide.duration}
              </div>
              <div className="font-bold text-white text-sm">{pageGuide.title}</div>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setRate((r) => (r === 1.0 ? 1.25 : 1.0))}
                className="px-2 py-0.5 rounded bg-slate-950 border border-slate-700 text-emerald-300 font-mono text-[10px] cursor-pointer"
              >
                {rate}x
              </button>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="text-slate-400 hover:text-white cursor-pointer px-1"
              >
                ✕
              </button>
            </div>
          </div>

          {/* Where It Fits in the Flow */}
          <div className="bg-slate-950 border border-slate-800 rounded-xl p-2.5 space-y-1 text-[11px]">
            <div>
              <span className="text-slate-500 font-mono uppercase text-[9px]">Comes From: </span>
              <span className="text-slate-200">{pageGuide.flowFrom}</span>
            </div>
            <div>
              <span className="text-slate-500 font-mono uppercase text-[9px]">Flows Into: </span>
              <span className="text-emerald-300 font-medium">{pageGuide.flowTo}</span>
            </div>
          </div>

          {/* Active Sub-Tab Highlight */}
          {activeTabInfo && (
            <div className="bg-emerald-500/10 border border-emerald-500/30 rounded-xl p-3 space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-emerald-300 text-[11px]">Active Tab: {activeTabInfo.title}</span>
                <button
                  type="button"
                  onClick={() => handleSpeakText(activeTabInfo.script)}
                  className="px-2 py-0.5 rounded bg-emerald-400 text-slate-950 font-bold text-[10px] inline-flex items-center gap-1 cursor-pointer"
                >
                  <Play className="w-2.5 h-2.5 fill-current" /> Play Tab
                </button>
              </div>
              <p className="text-slate-200 text-[11px] leading-relaxed">{activeTabInfo.script}</p>
            </div>
          )}

          {/* Section-by-Section Playable Breakdown */}
          <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
            <div className="text-[10px] font-mono uppercase text-slate-400">Sections on This Page</div>
            {pageGuide.sections.map((sec) => (
              <div
                key={sec.name}
                className="bg-slate-950 border border-slate-800 rounded-lg p-2.5 flex items-start justify-between gap-2"
              >
                <div className="space-y-0.5">
                  <div className="font-semibold text-white">{sec.name}</div>
                  <div className="text-[11px] text-slate-400 leading-snug">{sec.whatItDoes}</div>
                </div>
                <button
                  type="button"
                  onClick={() => handleSpeakText(`${sec.name}. ${sec.whatItDoes}`)}
                  className="p-1.5 rounded bg-slate-900 hover:bg-emerald-400 text-emerald-300 hover:text-slate-950 border border-slate-700 cursor-pointer shrink-0"
                  title={`Play audio for ${sec.name}`}
                >
                  <Play className="w-3 h-3 fill-current" />
                </button>
              </div>
            ))}
          </div>

          <div className="flex items-center justify-between pt-2 border-t border-slate-800">
            <label className="flex items-center gap-1.5 text-[11px] text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={autoNarrate}
                onChange={(e) => setAutoNarrate(e.target.checked)}
                className="accent-emerald-400"
              />
              <span>Auto-narrate when clicking tabs</span>
            </label>
            <button
              type="button"
              onClick={() => handleSpeakText(pageGuide.script)}
              className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-emerald-300 font-semibold text-[11px] cursor-pointer"
            >
              Play Full Page
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
