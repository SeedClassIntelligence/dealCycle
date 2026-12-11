import React, { useEffect, useRef, useState } from 'react';
import { Upload, Layers, Columns2, SplitSquareVertical, Pin, Plus, Trash2, ArrowUpRight, RotateCcw } from 'lucide-react';
import { devosApi } from '../utils/devosApi';

interface Props {
  projectId: string;
  onJumpToSheet?: (sheetQuery: string) => void;
  onStatus: (msg: string) => void;
  onError: (msg: string) => void;
}

type DiffMode = 'redblue' | 'swipe' | 'side';

function loadImg(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

export const BlueprintRevisionOverlayPanel: React.FC<Props> = ({
  projectId,
  onJumpToSheet,
  onStatus,
  onError,
}) => {
  const [rev1Name, setRev1Name] = useState('A-101 Rev 1');
  const [rev2Name, setRev2Name] = useState('A-101 Rev 2');
  const [rev1Url, setRev1Url] = useState('');
  const [rev2Url, setRev2Url] = useState('');
  const [diffMode, setDiffMode] = useState<DiffMode>('redblue');
  const [swipePct, setSwipePct] = useState(50);
  const [offsetX, setOffsetX] = useState(0);
  const [offsetY, setOffsetY] = useState(0);
  const [zoom, setZoom] = useState(1);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  // Saved PostgreSQL clickable sheet callout hyperlink pins
  const [pins, setPins] = useState<any[]>([]);
  const [dropMode, setDropMode] = useState(false);
  const [pending, setPending] = useState<{ x: number; y: number } | null>(null);
  const [calloutLabel, setCalloutLabel] = useState('');
  const [targetSheet, setTargetSheet] = useState('');
  const [pinNote, setPinNote] = useState('');

  const loadPins = async () => {
    if (!projectId) return;
    try {
      const res = await devosApi.listBlueprintPins(projectId);
      setPins(Array.isArray(res?.pins) ? res.pins : []);
    } catch {
      setPins([]);
    }
  };

  useEffect(() => {
    loadPins();
  }, [projectId]);

  // 100%-local pixel-exact Red (Rev 1 removed) / Cyan-Blue (Rev 2 added) canvas overlay ($0 API cost, zero hallucination)
  useEffect(() => {
    if (diffMode !== 'redblue' || !rev1Url || !rev2Url || !canvasRef.current) return;
    let cancelled = false;
    Promise.all([loadImg(rev1Url), loadImg(rev2Url)])
      .then(([i1, i2]) => {
        if (cancelled || !canvasRef.current) return;
        const maxW = 1400;
        const baseW = Math.min(maxW, Math.max(i1.naturalWidth, i2.naturalWidth));
        const scale = baseW / Math.max(1, i1.naturalWidth);
        const baseH = Math.round(Math.max(i1.naturalHeight * scale, (i2.naturalHeight * baseW) / Math.max(1, i2.naturalWidth)));

        const c1 = document.createElement('canvas');
        const c2 = document.createElement('canvas');
        c1.width = c2.width = baseW;
        c1.height = c2.height = baseH;
        const ctx1 = c1.getContext('2d')!;
        const ctx2 = c2.getContext('2d')!;
        ctx1.fillStyle = '#ffffff';
        ctx1.fillRect(0, 0, baseW, baseH);
        ctx2.fillStyle = '#ffffff';
        ctx2.fillRect(0, 0, baseW, baseH);
        ctx1.drawImage(i1, 0, 0, baseW, Math.round(i1.naturalHeight * scale));
        ctx2.drawImage(i2, offsetX, offsetY, baseW, Math.round((i2.naturalHeight * baseW) / Math.max(1, i2.naturalWidth)));

        const d1 = ctx1.getImageData(0, 0, baseW, baseH).data;
        const d2 = ctx2.getImageData(0, 0, baseW, baseH).data;
        const outCanvas = canvasRef.current;
        outCanvas.width = baseW;
        outCanvas.height = baseH;
        const outCtx = outCanvas.getContext('2d')!;
        const outImg = outCtx.createImageData(baseW, baseH);
        const out = outImg.data;

        for (let i = 0; i < d1.length; i += 4) {
          // Luminance (0 = black ink linework, 255 = white paper)
          const l1 = 0.299 * d1[i] + 0.587 * d1[i + 1] + 0.114 * d1[i + 2];
          const l2 = 0.299 * d2[i] + 0.587 * d2[i + 1] + 0.114 * d2[i + 2];
          const diff = l2 - l1; // > 20 => dark in Rev 1 only (REMOVED -> RED); < -20 => dark in Rev 2 only (ADDED -> BLUE/CYAN)
          if (Math.abs(diff) < 22) {
            // Unchanged linework stays clean neutral gray
            const g = Math.round((l1 + l2) * 0.5);
            out[i] = g;
            out[i + 1] = g;
            out[i + 2] = g;
            out[i + 3] = 255;
          } else if (diff > 0) {
            // Removed from Rev 1 -> strong crimson red
            const ink = Math.min(1, diff / 180);
            out[i] = 225;
            out[i + 1] = Math.round(235 * (1 - ink));
            out[i + 2] = Math.round(235 * (1 - ink));
            out[i + 3] = 255;
          } else {
            // Added in Rev 2 -> strong cyan-blue
            const ink = Math.min(1, -diff / 180);
            out[i] = Math.round(230 * (1 - ink));
            out[i + 1] = Math.round(130 + 115 * (1 - ink));
            out[i + 2] = 246;
            out[i + 3] = 255;
          }
        }
        outCtx.putImageData(outImg, 0, 0);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [diffMode, rev1Url, rev2Url, offsetX, offsetY]);

  const readPlanFile = (e: React.ChangeEvent<HTMLInputElement>, slot: 1 | 2) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const url = String(reader.result || '');
      if (slot === 1) {
        setRev1Url(url);
        setRev1Name(file.name.replace(/\.[^.]+$/, ''));
      } else {
        setRev2Url(url);
        setRev2Name(file.name.replace(/\.[^.]+$/, ''));
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleSavePin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!projectId || !pending || !calloutLabel.trim() || !targetSheet.trim()) return;
    onError('');
    try {
      await devosApi.createBlueprintPin(projectId, {
        sourceSheet: rev2Name || rev1Name || 'Plan Sheet',
        calloutLabel: calloutLabel.trim(),
        targetSheet: targetSheet.trim(),
        xPct: pending.x,
        yPct: pending.y,
        note: pinNote.trim() || undefined,
      });
      setCalloutLabel('');
      setTargetSheet('');
      setPinNote('');
      setPending(null);
      setDropMode(false);
      await loadPins();
      onStatus(`Saved sheet callout hyperlink "${calloutLabel.trim()}" → ${targetSheet.trim()}.`);
    } catch (err: any) {
      onError(err?.message || 'Failed to save sheet callout pin.');
    }
  };

  const handleDeletePin = async (id: string) => {
    try {
      await devosApi.deleteBlueprintPin(id);
      await loadPins();
    } catch (err: any) {
      onError(err?.message || 'Could not remove sheet pin.');
    }
  };

  const hasBoth = Boolean(rev1Url && rev2Url);

  return (
    <div className="space-y-4 text-xs">
      {/* Toolbar */}
      <div className="bg-slate-900 border border-emerald-500/35 rounded-2xl p-4 space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="font-bold text-white text-sm flex items-center gap-2">
              <Layers className="w-4 h-4 text-emerald-400" />
              Blueprint Revision Overlay &amp; Sheet Callout Hyperlinks
              <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                100% Local Pixel Diff · $0 Cost
              </span>
            </div>
            <p className="text-[11px] text-slate-400 mt-0.5">
              Compare any two architectural/civil PNG, JPG, or WebP plan exports pixel-for-pixel. Unchanged lines stay gray, <strong className="text-rose-400">removed Rev 1 lines glow red</strong>, and <strong className="text-sky-400">added Rev 2 lines glow blue</strong> — zero AI hallucination.
            </p>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {([
              ['redblue', 'Red / Blue Diff', Layers],
              ['swipe', 'Swipe Wipe', SplitSquareVertical],
              ['side', 'Side-by-Side', Columns2],
            ] as const).map(([id, label, Icon]) => (
              <button
                key={id}
                type="button"
                onClick={() => setDiffMode(id)}
                className={`px-2.5 py-1.5 rounded-lg font-semibold inline-flex items-center gap-1 cursor-pointer border ${
                  diffMode === id
                    ? 'bg-emerald-400 text-slate-950 border-emerald-400 font-bold'
                    : 'bg-slate-950 text-slate-300 border-slate-800'
                }`}
              >
                <Icon className="w-3.5 h-3.5" /> {label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 pt-1">
          <label className="px-3 py-2 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/40 text-rose-200 font-semibold inline-flex items-center gap-1.5 cursor-pointer">
            <Upload className="w-3.5 h-3.5 text-rose-400" />
            {rev1Url ? `Rev 1: ${rev1Name}` : 'Upload Rev 1 (Old · Red)'}
            <input type="file" accept="image/png,image/jpeg,image/webp" onChange={(e) => readPlanFile(e, 1)} className="hidden" />
          </label>
          <label className="px-3 py-2 rounded-lg bg-sky-500/10 hover:bg-sky-500/20 border border-sky-500/40 text-sky-200 font-semibold inline-flex items-center gap-1.5 cursor-pointer">
            <Upload className="w-3.5 h-3.5 text-sky-400" />
            {rev2Url ? `Rev 2: ${rev2Name}` : 'Upload Rev 2 (New · Blue)'}
            <input type="file" accept="image/png,image/jpeg,image/webp" onChange={(e) => readPlanFile(e, 2)} className="hidden" />
          </label>

          {projectId && (
            <button
              type="button"
              onClick={() => {
                setDropMode((d) => !d);
                setPending(null);
              }}
              className={`ml-auto px-3 py-2 rounded-lg font-bold inline-flex items-center gap-1 cursor-pointer ${
                dropMode ? 'bg-amber-400 text-slate-950' : 'bg-slate-950 hover:bg-slate-800 border border-amber-500/40 text-amber-300'
              }`}
            >
              <Plus className="w-3.5 h-3.5" /> {dropMode ? 'Cancel Callout Pin' : 'Drop Sheet Callout Pin'}
            </button>
          )}
        </div>

        {hasBoth && diffMode === 'redblue' && (
          <div className="flex flex-wrap items-center gap-4 pt-2 border-t border-slate-800 text-[11px] text-slate-300">
            <label className="flex items-center gap-2">
              <span className="font-mono text-slate-400">Align X ({offsetX}px)</span>
              <input type="range" min={-40} max={40} value={offsetX} onChange={(e) => setOffsetX(Number(e.target.value))} className="w-24 accent-emerald-400" />
            </label>
            <label className="flex items-center gap-2">
              <span className="font-mono text-slate-400">Align Y ({offsetY}px)</span>
              <input type="range" min={-40} max={40} value={offsetY} onChange={(e) => setOffsetY(Number(e.target.value))} className="w-24 accent-emerald-400" />
            </label>
            <label className="flex items-center gap-2">
              <span className="font-mono text-slate-400">Zoom ({Math.round(zoom * 100)}%)</span>
              <input type="range" min={1} max={2.5} step={0.1} value={zoom} onChange={(e) => setZoom(Number(e.target.value))} className="w-24 accent-sky-400" />
            </label>
            <button
              type="button"
              onClick={() => {
                setOffsetX(0);
                setOffsetY(0);
                setZoom(1);
              }}
              className="px-2 py-1 rounded bg-slate-950 border border-slate-700 text-slate-300 inline-flex items-center gap-1 text-[10px] cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" /> Reset
            </button>
          </div>
        )}
      </div>

      {/* Viewer Surface */}
      {!rev1Url && !rev2Url ? (
        <div className="bg-slate-900 border border-dashed border-slate-700 rounded-2xl py-16 px-6 text-center space-y-2 text-slate-400">
          <Layers className="w-8 h-8 text-slate-600 mx-auto" />
          <div className="font-bold text-slate-200 text-sm">Load Rev 1 and Rev 2 Sheet Images to See Instant Red / Blue Changes</div>
          <p className="text-[11px] max-w-lg mx-auto">
            Works on exported site plans, floor plans, and elevations (PNG, JPG, WebP). Everything processes directly inside your browser — nothing leaves your machine.
          </p>
        </div>
      ) : diffMode === 'side' ? (
        <div className="grid md:grid-cols-2 gap-3">
          <div className="bg-slate-900 border border-rose-500/35 rounded-xl overflow-hidden">
            <div className="px-3 py-1.5 bg-slate-950 text-[10px] font-mono text-rose-300 font-bold">REV 1 · {rev1Name}</div>
            {rev1Url ? <img src={rev1Url} alt={rev1Name} className="w-full bg-white object-contain max-h-[600px]" /> : <div className="p-10 text-center text-slate-500">Upload Rev 1</div>}
          </div>
          <div className="bg-slate-900 border border-sky-500/35 rounded-xl overflow-hidden">
            <div className="px-3 py-1.5 bg-slate-950 text-[10px] font-mono text-sky-300 font-bold">REV 2 · {rev2Name}</div>
            {rev2Url ? <img src={rev2Url} alt={rev2Name} className="w-full bg-white object-contain max-h-[600px]" /> : <div className="p-10 text-center text-slate-500">Upload Rev 2</div>}
          </div>
        </div>
      ) : (
        <div className="space-y-2">
          <div className="bg-slate-950 border border-slate-800 rounded-2xl overflow-auto max-h-[660px]">
            <div
              onClick={(e) => {
                if (!dropMode) return;
                const rect = e.currentTarget.getBoundingClientRect();
                setPending({
                  x: Math.max(2, Math.min(98, ((e.clientX - rect.left) / rect.width) * 100)),
                  y: Math.max(2, Math.min(98, ((e.clientY - rect.top) / rect.height) * 100)),
                });
              }}
              style={{ width: `${Math.round(zoom * 100)}%` }}
              className={`relative origin-top-left ${dropMode ? 'cursor-crosshair' : ''}`}
            >
              {hasBoth && diffMode === 'redblue' ? (
                <canvas ref={canvasRef} className="w-full h-auto block" />
              ) : hasBoth && diffMode === 'swipe' ? (
                <div className="relative w-full">
                  <img src={rev2Url} alt={rev2Name} className="w-full h-auto block bg-white" />
                  <div className="absolute inset-0 overflow-hidden" style={{ clipPath: `inset(0 ${100 - swipePct}% 0 0)` }}>
                    <img src={rev1Url} alt={rev1Name} className="w-full h-full object-cover bg-white" />
                  </div>
                  <div className="absolute top-0 bottom-0 w-0.5 bg-emerald-400" style={{ left: `${swipePct}%` }} />
                </div>
              ) : (
                <img src={rev2Url || rev1Url} alt={rev2Name || rev1Name} className="w-full h-auto block bg-white" />
              )}

              {/* Saved Clickable Sheet Callout Hyperlinks */}
              {pins.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={(ev) => {
                    ev.stopPropagation();
                    onStatus(`Callout "${p.callout_label}" jumps to target sheet: ${p.target_sheet}${p.note ? ` (${p.note})` : ''}`);
                    onJumpToSheet?.(p.target_sheet);
                  }}
                  style={{ left: `${p.x_pct}%`, top: `${p.y_pct}%` }}
                  className="absolute -translate-x-1/2 -translate-y-1/2 px-2 py-0.5 rounded-full bg-amber-400 hover:bg-amber-300 text-slate-950 border-2 border-slate-950 font-mono text-[10px] font-extrabold shadow-lg inline-flex items-center gap-0.5 cursor-pointer"
                  title={`Jump to ${p.target_sheet}`}
                >
                  {p.callout_label} <ArrowUpRight className="w-3 h-3" />
                </button>
              ))}

              {pending && (
                <div
                  style={{ left: `${pending.x}%`, top: `${pending.y}%` }}
                  className="absolute -translate-x-1/2 -translate-y-1/2 px-2 py-0.5 rounded-full bg-emerald-400 text-slate-950 font-mono text-[10px] font-bold animate-pulse"
                >
                  + Pin
                </div>
              )}
            </div>
          </div>

          {hasBoth && diffMode === 'swipe' && (
            <input type="range" min={0} max={100} value={swipePct} onChange={(e) => setSwipePct(Number(e.target.value))} className="w-full accent-emerald-400" />
          )}
        </div>
      )}

      {pending && (
        <form onSubmit={handleSavePin} className="bg-slate-900 border border-amber-400/50 rounded-xl p-3.5 grid sm:grid-cols-12 gap-2">
          <input
            required
            autoFocus
            value={calloutLabel}
            onChange={(e) => setCalloutLabel(e.target.value)}
            placeholder="Callout (e.g. 3 / A-501)"
            className="sm:col-span-3 bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-slate-100"
          />
          <input
            required
            value={targetSheet}
            onChange={(e) => setTargetSheet(e.target.value)}
            placeholder="Target Sheet (e.g. A-501 Stair Detail)"
            className="sm:col-span-4 bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-slate-100"
          />
          <input
            value={pinNote}
            onChange={(e) => setPinNote(e.target.value)}
            placeholder="Note (optional)"
            className="sm:col-span-3 bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-slate-100"
          />
          <button type="submit" className="sm:col-span-2 bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold rounded-lg py-1.5 cursor-pointer">
            Save Link
          </button>
        </form>
      )}

      {pins.length > 0 && (
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-3 space-y-2">
          <div className="text-[10px] font-mono uppercase text-amber-300 font-bold flex items-center gap-1.5">
            <Pin className="w-3.5 h-3.5" /> Saved Sheet Callout Hyperlinks ({pins.length})
          </div>
          <div className="flex flex-wrap gap-2">
            {pins.map((p) => (
              <div key={p.id} className="px-2.5 py-1 rounded-lg bg-slate-950 border border-slate-800 inline-flex items-center gap-2 text-[11px]">
                <button
                  type="button"
                  onClick={() => onJumpToSheet?.(p.target_sheet)}
                  className="font-mono font-bold text-amber-300 hover:text-amber-200 inline-flex items-center gap-1 cursor-pointer"
                >
                  {p.callout_label} → {p.target_sheet} <ArrowUpRight className="w-3 h-3" />
                </button>
                <button type="button" onClick={() => handleDeletePin(p.id)} className="text-slate-500 hover:text-rose-400 cursor-pointer">
                  <Trash2 className="w-3 h-3" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
