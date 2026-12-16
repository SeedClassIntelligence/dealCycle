import React, { useEffect, useRef, useState } from 'react';
import {
  MapPin,
  Upload,
  ShieldCheck,
  Sparkles,
  Trash2,
  Copy,
  Compass,
  Columns2,
  AlertTriangle,
  CheckCircle2,
  Save,
  RotateCw,
  Plus,
  Camera,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import { devosApi, getStoredToken } from '../utils/devosApi';

export type StudioSubMode = 'tour' | 'specs';

interface Props {
  mode: StudioSubMode;
  projectId: string;
  projectName: string;
  sitePlanDataUrl?: string;
  onUploadSitePlan?: (dataUrl: string, fileName: string) => void;
  onSpecsUpdated: (promptBlock: string, verificationStatus: string, mismatches: string[]) => void;
  onStatus: (msg: string) => void;
  onError: (msg: string) => void;
}

const ZONE_TYPES = ['EXTERIOR', 'COURTYARD', 'INTERIOR', 'PARKING', 'ELEVATION', 'ROOF_MEP'] as const;
const TRADE_PHASES = [
  'Pre-Dev / Existing Site',
  'Sitework & Grading',
  'Foundation & Slab',
  'Framing & Structure',
  'Roofing & Dry-In',
  'MEP Rough-In (Pre-Drywall)',
  'Insulation & Drywall',
  'Exterior Facade & Stucco',
  'Interior Finishes',
  'Landscaping & Punch',
];

function resolveCaptureFileUrl(captureId: string) {
  const base = ((import.meta as any).env?.VITE_API_URL || '').trim().replace(/\/$/, '');
  if (typeof window !== 'undefined') {
    const h = window.location.hostname;
    if (!base || h === 'localhost' || h === '127.0.0.1' || h.endsWith('.trycloudflare.com')) {
      return `/api/site-visuals/capture-file/${encodeURIComponent(captureId)}`;
    }
  }
  return `${base}/api/site-visuals/capture-file/${encodeURIComponent(captureId)}`;
}

// Pure-browser drag-to-look 360° interactive cylindrical/equirectangular viewer (zero external deps)
const Panorama360Canvas: React.FC<{ src: string; alt: string }> = ({ src, alt }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);
  const [yaw, setYaw] = useState(0); // 0..1 wraps horizontally around 360°
  const [pitch, setPitch] = useState(0.5); // 0..1 vertical center
  const [zoom, setZoom] = useState(1.65);
  const [autoSpin, setAutoSpin] = useState(false);
  const dragRef = useRef<{ active: boolean; x: number; y: number }>({ active: false, x: 0, y: 0 });
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    setLoaded(false);
    const img = new Image();
    img.onload = () => {
      imgRef.current = img;
      setLoaded(true);
    };
    img.src = src;
  }, [src]);

  useEffect(() => {
    if (!autoSpin || !loaded) return;
    let raf = 0;
    const tick = () => {
      setYaw((y) => (y + 0.0009) % 1);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [autoSpin, loaded]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const img = imgRef.current;
    if (!canvas || !img || !loaded) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const cw = canvas.width;
    const ch = canvas.height;
    ctx.clearRect(0, 0, cw, ch);

    const iw = img.naturalWidth || 1;
    const ih = img.naturalHeight || 1;
    const viewH = Math.min(ih, ih / Math.max(1, zoom * 0.72));
    const viewW = Math.min(iw, (viewH * cw) / ch);

    const maxSy = Math.max(0, ih - viewH);
    const sy = Math.max(0, Math.min(maxSy, pitch * maxSy));
    let sx = (((yaw % 1) + 1) % 1) * iw - viewW / 2;
    sx = ((sx % iw) + iw) % iw;

    if (sx + viewW <= iw) {
      ctx.drawImage(img, sx, sy, viewW, viewH, 0, 0, cw, ch);
    } else {
      const firstW = iw - sx;
      const secondW = viewW - firstW;
      const splitX = (firstW / viewW) * cw;
      ctx.drawImage(img, sx, sy, firstW, viewH, 0, 0, splitX, ch);
      ctx.drawImage(img, 0, sy, secondW, viewH, splitX, 0, cw - splitX, ch);
    }
  }, [yaw, pitch, zoom, loaded]);

  const headingDeg = Math.round((((yaw % 1) + 1) % 1) * 360);

  return (
    <div className="relative w-full aspect-video bg-slate-950 select-none overflow-hidden">
      <canvas
        ref={canvasRef}
        width={1280}
        height={720}
        aria-label={alt}
        onPointerDown={(e) => {
          setAutoSpin(false);
          dragRef.current = { active: true, x: e.clientX, y: e.clientY };
          (e.target as HTMLElement).setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          if (!dragRef.current.active) return;
          const dx = e.clientX - dragRef.current.x;
          const dy = e.clientY - dragRef.current.y;
          dragRef.current = { active: true, x: e.clientX, y: e.clientY };
          setYaw((y) => (y - dx / (900 * zoom) + 1) % 1);
          setPitch((p) => Math.max(0, Math.min(1, p - dy / (520 * zoom))));
        }}
        onPointerUp={() => {
          dragRef.current.active = false;
        }}
        onWheel={(e) => {
          e.preventDefault();
          setZoom((z) => Math.max(1.1, Math.min(3.5, z + (e.deltaY < 0 ? 0.15 : -0.15))));
        }}
        className="w-full h-full object-cover cursor-grab active:cursor-grabbing"
      />
      <div className="absolute bottom-2.5 left-2.5 right-2.5 flex flex-wrap items-center justify-between gap-2 pointer-events-none">
        <span className="px-2.5 py-1 rounded-full bg-slate-950/85 border border-emerald-500/40 text-emerald-300 font-mono text-[10px] inline-flex items-center gap-1.5 backdrop-blur-xs">
          <Compass className="w-3.5 h-3.5" /> 360° Interactive · Drag to Look · {headingDeg}° · Scroll to Zoom
        </span>
        <button
          type="button"
          onClick={() => setAutoSpin((s) => !s)}
          className="pointer-events-auto px-2.5 py-1 rounded-full bg-slate-950/85 hover:bg-slate-900 border border-slate-700 text-slate-200 font-semibold text-[10px] inline-flex items-center gap-1 cursor-pointer"
        >
          <RotateCw className={`w-3 h-3 ${autoSpin ? 'animate-spin text-emerald-400' : ''}`} />
          {autoSpin ? 'Pause Spin' : 'Auto-Tour'}
        </button>
      </div>
    </div>
  );
};

export const SiteTourAndSpecsPanel: React.FC<Props> = ({
  mode,
  projectId,
  projectName,
  sitePlanDataUrl,
  onUploadSitePlan,
  onSpecsUpdated,
  onStatus,
  onError,
}) => {
  // Architect Specs state
  const [form, setForm] = useState({
    buildingCount: '',
    stories: '3',
    parapetHeight: '',
    constructionType: 'Type V-A Garden-Style Wood Frame',
    totalUnits: '',
    unitMixSummary: '',
    avgUnitSf: '',
    lotAcres: '',
    parkingProvided: '',
    parkingRequired: '',
    setbackSummary: '',
    exteriorMaterials: '',
    colorPalette: '',
    roofCanopyStyle: '',
    windowStyle: '',
    climateLandscaping: '',
    amenities: '',
    architectNotes: '',
    verificationStatus: 'DRAFT',
  });
  const [specMeta, setSpecMeta] = useState<{ verifiedBy?: string; verifiedAt?: string; updatedBy?: string }>({});
  const [promptBlock, setPromptBlock] = useState('');
  const [mismatches, setMismatches] = useState<string[]>([]);
  const [savingSpec, setSavingSpec] = useState(false);

  // 360° Site-Pin Tour & GC Captures state
  const [pins, setPins] = useState<any[]>([]);
  const [selectedPinId, setSelectedPinId] = useState<string>('');
  const [dropPinMode, setDropPinMode] = useState(false);
  const [pendingCoord, setPendingCoord] = useState<{ x: number; y: number } | null>(null);
  const [newPinLabel, setNewPinLabel] = useState('');
  const [newPinZone, setNewPinZone] = useState<(typeof ZONE_TYPES)[number]>('COURTYARD');
  const [newPinLevel, setNewPinLevel] = useState('Site Plan');

  // Capture upload form
  const [showUploadCap, setShowUploadCap] = useState(false);
  const [capKind, setCapKind] = useState<'RAW_PHOTO' | 'RAW_360' | 'AI_CONCEPT' | 'AI_360_CONCEPT'>('RAW_PHOTO');
  const [capTitle, setCapTitle] = useState('');
  const [capDate, setCapDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [capPhase, setCapPhase] = useState(TRADE_PHASES[0]);
  const [capPct, setCapPct] = useState('');
  const [capNotes, setCapNotes] = useState('');
  const [capDataUrl, setCapDataUrl] = useState('');
  const [capFileName, setCapFileName] = useState('');
  const [uploadingCap, setUploadingCap] = useState(false);

  // Viewer & Concept-vs-Reality swipe state
  const [activeCapId, setActiveCapId] = useState<string>('');
  const [compareMode, setCompareMode] = useState(false);
  const [compareCapId, setCompareCapId] = useState<string>('');
  const [swipePct, setSwipePct] = useState(50);
  const [blobUrls, setBlobUrls] = useState<Record<string, string>>({});
  const [verifyingId, setVerifyingId] = useState<string>('');

  const loadSpecs = async () => {
    if (!projectId) return;
    try {
      const res = await devosApi.getArchitectSpecs(projectId);
      const s = res?.spec;
      if (s) {
        setForm({
          buildingCount: s.building_count ?? '',
          stories: s.stories ?? '',
          parapetHeight: s.parapet_height || '',
          constructionType: s.construction_type || '',
          totalUnits: s.total_units ?? '',
          unitMixSummary: s.unit_mix_summary || '',
          avgUnitSf: s.avg_unit_sf ?? '',
          lotAcres: s.lot_acres ?? '',
          parkingProvided: s.parking_provided ?? '',
          parkingRequired: s.parking_required ?? '',
          setbackSummary: s.setback_summary || '',
          exteriorMaterials: s.exterior_materials || '',
          colorPalette: s.color_palette || '',
          roofCanopyStyle: s.roof_canopy_style || '',
          windowStyle: s.window_style || '',
          climateLandscaping: s.climate_landscaping || '',
          amenities: s.amenities || '',
          architectNotes: s.architect_notes || '',
          verificationStatus: s.verification_status || 'DRAFT',
        });
        setSpecMeta({ verifiedBy: s.verified_by, verifiedAt: s.verified_at, updatedBy: s.updated_by });
      }
      const pb = res?.promptBlock || '';
      const mm = Array.isArray(res?.mismatches) ? res.mismatches : [];
      setPromptBlock(pb);
      setMismatches(mm);
      onSpecsUpdated(pb, s?.verification_status || 'DRAFT', mm);
    } catch {
      // ignore if not signed in
    }
  };

  const loadPins = async () => {
    if (!projectId) return;
    try {
      const res = await devosApi.listSiteTourPins(projectId);
      const list = Array.isArray(res?.pins) ? res.pins : [];
      setPins(list);
      if (list.length > 0 && !list.some((p) => p.id === selectedPinId)) {
        setSelectedPinId(list[0].id);
      }
    } catch {
      setPins([]);
    }
  };

  useEffect(() => {
    loadSpecs();
    loadPins();
  }, [projectId]);

  const selectedPin = pins.find((p) => p.id === selectedPinId) || pins[0] || null;
  const pinCaptures: any[] = selectedPin?.captures || [];

  useEffect(() => {
    if (pinCaptures.length === 0) {
      setActiveCapId('');
      setCompareCapId('');
      setCompareMode(false);
      return;
    }
    if (!pinCaptures.some((c) => c.id === activeCapId)) {
      setActiveCapId(pinCaptures[0].id);
    }
    if (pinCaptures.length >= 2 && (!compareCapId || compareCapId === activeCapId || !pinCaptures.some((c) => c.id === compareCapId))) {
      const alt = pinCaptures.find((c) => c.id !== (activeCapId || pinCaptures[0].id));
      if (alt) setCompareCapId(alt.id);
    }
  }, [selectedPin?.id, pinCaptures.length]);

  // Authenticated fetch -> object URL so JWT never enters URL query parameters
  const ensureBlobUrl = async (capId: string) => {
    if (!capId || blobUrls[capId]) return;
    const tok = getStoredToken();
    if (!tok) return;
    try {
      const resp = await fetch(resolveCaptureFileUrl(capId), {
        headers: { Authorization: `Bearer ${tok}` },
      });
      if (!resp.ok) return;
      const blob = await resp.blob();
      const url = URL.createObjectURL(blob);
      setBlobUrls((prev) => (prev[capId] ? prev : { ...prev, [capId]: url }));
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    if (activeCapId) ensureBlobUrl(activeCapId);
    if (compareMode && compareCapId) ensureBlobUrl(compareCapId);
  }, [activeCapId, compareCapId, compareMode]);

  const handleSaveSpecs = async (e: React.FormEvent, nextStatus?: 'DRAFT' | 'ARCHITECT_VERIFIED') => {
    e.preventDefault();
    if (!projectId) return;
    setSavingSpec(true);
    onError('');
    try {
      const statusToSave = nextStatus || (form.verificationStatus as 'DRAFT' | 'ARCHITECT_VERIFIED');
      const res = await devosApi.saveArchitectSpecs(projectId, { ...form, verificationStatus: statusToSave });
      setForm((prev) => ({ ...prev, verificationStatus: statusToSave }));
      setSpecMeta({
        verifiedBy: res.spec?.verified_by,
        verifiedAt: res.spec?.verified_at,
        updatedBy: res.spec?.updated_by,
      });
      setPromptBlock(res.promptBlock || '');
      setMismatches(res.mismatches || []);
      onSpecsUpdated(res.promptBlock || '', statusToSave, res.mismatches || []);
      onStatus(
        statusToSave === 'ARCHITECT_VERIFIED'
          ? 'Architect-Verified Design Parameters locked — auto-injected into every rendering, 360° prompt & Cycle AI dossier.'
          : 'Saved Draft Architectural Design Parameters.'
      );
    } catch (err: any) {
      onError(err?.message || 'Could not save architectural specs.');
    } finally {
      setSavingSpec(false);
    }
  };

  const handleCreatePin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!projectId || !pendingCoord || !newPinLabel.trim()) return;
    onError('');
    try {
      const res = await devosApi.createSiteTourPin(projectId, {
        label: newPinLabel.trim(),
        zoneType: newPinZone,
        xPct: pendingCoord.x,
        yPct: pendingCoord.y,
        floorLevel: newPinLevel.trim() || 'Site Plan',
      });
      setNewPinLabel('');
      setPendingCoord(null);
      setDropPinMode(false);
      await loadPins();
      if (res?.pin?.id) setSelectedPinId(res.pin.id);
      onStatus(`Dropped site tour pin "${res.pin.label}". Upload a GC daily photo, 360° shot, or AI concept render right beside it.`);
    } catch (err: any) {
      onError(err?.message || 'Failed to drop site pin.');
    }
  };

  const handleCaptureFilePick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 7 * 1024 * 1024) {
      onError('Please pick a JPEG, PNG, or WebP under 7 MB so the untouched original bytes can be SHA-256 sealed.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setCapDataUrl(String(reader.result || ''));
      setCapFileName(file.name);
      if (!capTitle) setCapTitle(file.name.replace(/\.[^.]+$/, ''));
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleUploadCapture = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPin || !capDataUrl) return;
    setUploadingCap(true);
    onError('');
    try {
      const res = await devosApi.uploadSitePinCapture(selectedPin.id, {
        captureKind: capKind,
        title: capTitle.trim() || `${selectedPin.label} Capture`,
        capturedDate: capDate,
        tradePhase: capPhase,
        claimedPctComplete: capPct !== '' ? Number(capPct) : null,
        notes: capNotes.trim() || undefined,
        dataUrl: capDataUrl,
      });
      setCapDataUrl('');
      setCapFileName('');
      setCapTitle('');
      setCapPct('');
      setCapNotes('');
      setShowUploadCap(false);
      await loadPins();
      if (res?.capture?.id) setActiveCapId(res.capture.id);
      onStatus(
        res.capture.is_raw_evidence
          ? `Raw site photo sealed with SHA-256 (${String(res.capture.sha256_hash).slice(0, 12)}…) — original file is tamper-locked.`
          : 'Conceptual AI render pinned to site plan (clearly tagged Conceptual Visualization).'
      );
    } catch (err: any) {
      onError(err?.message || 'Failed to upload capture.');
    } finally {
      setUploadingCap(false);
    }
  };

  const handleVerifyProgress = async (capId: string) => {
    setVerifyingId(capId);
    onError('');
    try {
      const res = await devosApi.verifySiteCaptureProgress(capId);
      await loadPins();
      onStatus(`Capture verified — SHA-256 ${res.hashMatches ? 'INTACT' : 'MISMATCH'}. Review advisory report below image.`);
    } catch (err: any) {
      onError(err?.message || 'Verification check failed.');
    } finally {
      setVerifyingId('');
    }
  };

  const handleDeleteCapture = async (capId: string) => {
    onError('');
    try {
      await devosApi.deleteSitePinCapture(capId);
      await loadPins();
      onStatus('Removed capture.');
    } catch (err: any) {
      onError(err?.message || 'Could not remove capture.');
    }
  };

  const handleDeletePin = async (pinId: string, label: string) => {
    onError('');
    try {
      await devosApi.deleteSiteTourPin(pinId);
      await loadPins();
      onStatus(`Deleted pin "${label}".`);
    } catch (err: any) {
      onError(err?.message || 'Could not delete pin.');
    }
  };

  const build360PromptForPin = (pin: any) =>
    [
      `Create a seamless 2:1 full-spherical 360-degree equirectangular architectural panorama (360° horizontal × 180° vertical, eye-level 5'-6" camera, horizon perfectly centered, seamless left/right wrap edges, photorealistic daylight) standing at "${pin.label}" (${pin.zone_type} zone) for ${projectName || 'this multifamily housing development'}.`,
      promptBlock || 'Use accurate architectural proportions matching the uploaded 2D site plan.',
      'Stamp mental note: conceptual planning visualization, clean pedestrian walkways, natural daylight, realistic textures, no distorted text or warped cars.',
    ].join('\n\n');

  if (!projectId) {
    return (
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-8 text-center text-slate-400">
        Sign in and select an active project above to manage Verified Architect Design Parameters, 360° site-plan pins, and SHA-256 GC daily photos.
      </div>
    );
  }

  if (mode === 'specs') {
    const isVerified = form.verificationStatus === 'ARCHITECT_VERIFIED';
    return (
      <form onSubmit={(e) => handleSaveSpecs(e)} className="space-y-4 text-xs">
        <div className="bg-slate-900 border border-emerald-500/35 rounded-2xl p-5 flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1 max-w-2xl">
            <div className="flex items-center gap-2">
              <span className="font-bold text-white text-sm">Verified Architectural Design Parameters</span>
              <span
                className={`px-2 py-0.5 rounded-full border font-mono text-[10px] font-bold ${
                  isVerified
                    ? 'bg-emerald-500/20 text-emerald-300 border-emerald-400'
                    : 'bg-amber-500/15 text-amber-300 border-amber-500/35'
                }`}
              >
                {isVerified ? '✓ ARCHITECT-VERIFIED' : 'DRAFT'}
              </span>
            </div>
            <p className="text-[11px] text-slate-400 leading-relaxed">
              Once your architect locks stories, parapet height, unit mix, parking, setbacks, and exterior materials here, DealCycle automatically injects them into every AI angle render &amp; 360° prompt for tighter visual consistency — and lets <strong>Cycle AI</strong> flag unit-count or parking mismatches against your pro forma.
            </p>
            {specMeta.verifiedBy && (
              <div className="text-[10px] font-mono text-emerald-300">
                Verified by {specMeta.verifiedBy}
                {specMeta.verifiedAt ? ` on ${String(specMeta.verifiedAt).slice(0, 10)}` : ''}
              </div>
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="submit"
              disabled={savingSpec}
              className="px-3.5 py-2 rounded-lg bg-slate-950 hover:bg-slate-800 border border-slate-700 text-slate-200 font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <Save className="w-3.5 h-3.5" /> Save Draft
            </button>
            <button
              type="button"
              disabled={savingSpec}
              onClick={(e) => handleSaveSpecs(e, 'ARCHITECT_VERIFIED')}
              className="px-4 py-2 rounded-lg bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <ShieldCheck className="w-4 h-4" /> Save &amp; Stamp Architect-Verified
            </button>
          </div>
        </div>

        {mismatches.length > 0 && (
          <div className="bg-amber-500/10 border border-amber-500/40 rounded-xl p-4 space-y-1 text-amber-200">
            <div className="font-bold flex items-center gap-1.5 text-amber-300">
              <AlertTriangle className="w-4 h-4" /> Automatic Cross-Module Mismatch Alerts ({mismatches.length})
            </div>
            {mismatches.map((m) => (
              <div key={m} className="text-[11px]">• {m}</div>
            ))}
          </div>
        )}

        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {[
            ['buildingCount', 'Building Count', 'number', 'e.g. 6'],
            ['stories', 'Stories', 'number', 'e.g. 3'],
            ['parapetHeight', 'Parapet / Ridge Height', 'text', "e.g. 34'-6\""],
            ['constructionType', 'Construction Type', 'text', 'e.g. Type V-A garden-style'],
            ['totalUnits', 'Entitled / Drawn Units', 'number', 'e.g. 204'],
            ['avgUnitSf', 'Avg Unit SF', 'number', 'e.g. 730'],
            ['lotAcres', 'Site Acreage', 'number', 'e.g. 4.5'],
            ['unitMixSummary', 'Unit Mix Summary', 'text', 'e.g. 110 1BR (598 SF), 94 2BR (884 SF)'],
            ['parkingProvided', 'Parking Provided (stalls)', 'number', 'e.g. 242'],
            ['parkingRequired', 'Code Required Parking', 'number', 'e.g. 337'],
            ['setbackSummary', 'Key Setbacks', 'text', 'e.g. 75 ft east residential setback'],
            ['colorPalette', 'Color Palette', 'text', 'e.g. Brick-red base, charcoal & tan stucco'],
            ['roofCanopyStyle', 'Roof & Canopy Style', 'text', "e.g. Flat parapet + 20'-0\" clubhouse canopy"],
            ['windowStyle', 'Windows & Stairs', 'text', 'e.g. Black vinyl punched windows, open breezeway stairs'],
            ['climateLandscaping', 'Climate & Landscaping', 'text', 'e.g. Mojave desert xeriscape & shade trees'],
          ].map(([key, label, type, placeholder]) => (
            <label key={key} className="space-y-1">
              <span className="text-[10px] font-mono uppercase text-slate-400 block">{label}</span>
              <input
                type={type}
                step={key === 'lotAcres' ? '0.01' : undefined}
                value={(form as any)[key]}
                onChange={(e) => setForm((prev) => ({ ...prev, [key]: e.target.value }))}
                placeholder={placeholder}
                className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-slate-100"
              />
            </label>
          ))}

          <label className="sm:col-span-2 space-y-1">
            <span className="text-[10px] font-mono uppercase text-slate-400 block">Exterior Materials</span>
            <textarea
              rows={2}
              value={form.exteriorMaterials}
              onChange={(e) => setForm((prev) => ({ ...prev, exteriorMaterials: e.target.value }))}
              placeholder="e.g. Brick-red veneer ground floor, dark charcoal vertical fiber-cement stair towers, warm tan stucco upper two stories"
              className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-slate-100"
            />
          </label>
          <label className="sm:col-span-2 space-y-1">
            <span className="text-[10px] font-mono uppercase text-slate-400 block">Key Amenities &amp; Interior Spaces</span>
            <textarea
              rows={2}
              value={form.amenities}
              onChange={(e) => setForm((prev) => ({ ...prev, amenities: e.target.value }))}
              placeholder="e.g. 1-story leasing office / clubhouse, resident rec room, shaded courtyard walkway, tot-lot playground, workforce training room"
              className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-slate-100"
            />
          </label>
          <label className="sm:col-span-2 lg:col-span-4 space-y-1">
            <span className="text-[10px] font-mono uppercase text-slate-400 block">Architect Notes (shared with Cycle AI)</span>
            <textarea
              rows={2}
              value={form.architectNotes}
              onChange={(e) => setForm((prev) => ({ ...prev, architectNotes: e.target.value }))}
              placeholder="e.g. Confirm whether final city council entitlement is 190 or 204 units before freezing Permit Set."
              className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-slate-100"
            />
          </label>
        </div>

        {promptBlock && (
          <div className="bg-slate-950 border border-emerald-500/30 rounded-xl p-4 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-mono uppercase text-emerald-400 font-bold">
                Auto-Injected Prompt Lock Block (applied to every rendering &amp; 360° station)
              </span>
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard?.writeText(promptBlock).catch(() => {});
                  onStatus('Copied Architect Spec Prompt Block.');
                }}
                className="px-2.5 py-1 rounded bg-slate-900 border border-slate-700 text-emerald-300 text-[10px] inline-flex items-center gap-1 cursor-pointer"
              >
                <Copy className="w-3 h-3" /> Copy Block
              </button>
            </div>
            <pre className="whitespace-pre-wrap text-[11px] font-mono text-slate-300 leading-relaxed">{promptBlock}</pre>
          </div>
        )}
      </form>
    );
  }

  // ── 360° INTERACTIVE SITE-PIN TOUR & IMMUTABLE GC PHOTO PROOF ─
  const activeCap = pinCaptures.find((c) => c.id === activeCapId) || pinCaptures[0] || null;
  const compareCap = pinCaptures.find((c) => c.id === compareCapId) || null;
  const activeIdx = selectedPin ? pins.findIndex((p) => p.id === selectedPin.id) : -1;
  const is360Active = activeCap && (activeCap.capture_kind === 'RAW_360' || activeCap.capture_kind === 'AI_360_CONCEPT');

  return (
    <div className="grid lg:grid-cols-12 gap-5 text-xs items-start">
      {/* Left 5 Cols: Interactive 2D Site Plan Map with Clickable Station Pins */}
      <div className="lg:col-span-5 bg-slate-900 border border-slate-800 rounded-2xl p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="font-bold text-white flex items-center gap-1.5">
              <MapPin className="w-4 h-4 text-emerald-400" />
              2D Site Plan Pin Map ({pins.length})
            </div>
            <div className="text-[10px] text-slate-400">
              {dropPinMode ? 'Click anywhere on the plan below to drop a station pin.' : 'Click any numbered pin to inspect its 360° tour & GC daily photos.'}
            </div>
          </div>
          <div className="flex gap-1.5">
            {onUploadSitePlan && (
              <label className="px-2.5 py-1.5 rounded-lg bg-slate-950 hover:bg-slate-800 border border-slate-700 text-slate-200 font-semibold text-[10px] inline-flex items-center gap-1 cursor-pointer">
                <Upload className="w-3 h-3 text-sky-400" /> Plan Image
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (!f) return;
                    const r = new FileReader();
                    r.onload = () => onUploadSitePlan(String(r.result || ''), f.name);
                    r.readAsDataURL(f);
                    e.target.value = '';
                  }}
                />
              </label>
            )}
            <button
              type="button"
              onClick={() => {
                setDropPinMode((d) => !d);
                setPendingCoord(null);
              }}
              className={`px-2.5 py-1.5 rounded-lg font-bold text-[10px] inline-flex items-center gap-1 cursor-pointer ${
                dropPinMode ? 'bg-amber-400 text-slate-950' : 'bg-emerald-400 hover:bg-emerald-300 text-slate-950'
              }`}
            >
              <Plus className="w-3 h-3" /> {dropPinMode ? 'Cancel Pin' : 'Drop Pin'}
            </button>
          </div>
        </div>

        {/* Clickable Canvas Container */}
        <div
          onClick={(e) => {
            if (!dropPinMode) return;
            const rect = e.currentTarget.getBoundingClientRect();
            const x = ((e.clientX - rect.left) / rect.width) * 100;
            const y = ((e.clientY - rect.top) / rect.height) * 100;
            setPendingCoord({ x: Math.max(2, Math.min(98, x)), y: Math.max(2, Math.min(98, y)) });
          }}
          className={`relative w-full aspect-[4/3] rounded-xl overflow-hidden border bg-slate-950 ${
            dropPinMode ? 'border-amber-400 cursor-crosshair' : 'border-slate-800'
          }`}
          style={
            sitePlanDataUrl
              ? undefined
              : {
                  backgroundImage:
                    'linear-gradient(to right, rgba(51,65,85,0.35) 1px, transparent 1px), linear-gradient(to bottom, rgba(51,65,85,0.35) 1px, transparent 1px)',
                  backgroundSize: '28px 28px',
                }
          }
        >
          {sitePlanDataUrl ? (
            <img src={sitePlanDataUrl} alt="Project 2D site plan" className="w-full h-full object-contain" />
          ) : (
            <div className="absolute inset-0 flex flex-col items-center justify-center text-slate-500 text-center px-6 pointer-events-none">
              <MapPin className="w-7 h-7 text-slate-600 mb-1" />
              <div className="text-[11px] font-semibold text-slate-400">Upload a 2D Site Plan (or drop pins on this coordinate grid)</div>
            </div>
          )}

          {pins.map((pin, idx) => {
            const active = selectedPin?.id === pin.id;
            const hasRaw = (pin.captures || []).some((c: any) => c.is_raw_evidence);
            return (
              <button
                key={pin.id}
                type="button"
                onClick={(ev) => {
                  ev.stopPropagation();
                  setSelectedPinId(pin.id);
                }}
                style={{ left: `${pin.x_pct}%`, top: `${pin.y_pct}%` }}
                title={`${pin.label} (${pin.captures?.length || 0} capture(s))`}
                className={`absolute -translate-x-1/2 -translate-y-1/2 w-7 h-7 rounded-full border-2 font-mono text-[10px] font-extrabold flex items-center justify-center shadow-lg cursor-pointer transition-transform ${
                  active
                    ? 'bg-emerald-400 text-slate-950 border-white scale-125 z-20'
                    : hasRaw
                    ? 'bg-sky-500 text-white border-white/80 hover:scale-110 z-10'
                    : 'bg-slate-900 text-emerald-300 border-emerald-400 hover:scale-110 z-10'
                }`}
              >
                {idx + 1}
              </button>
            );
          })}

          {pendingCoord && (
            <div
              style={{ left: `${pendingCoord.x}%`, top: `${pendingCoord.y}%` }}
              className="absolute -translate-x-1/2 -translate-y-1/2 w-7 h-7 rounded-full bg-amber-400 text-slate-950 border-2 border-white flex items-center justify-center font-bold animate-pulse z-30"
            >
              +
            </div>
          )}
        </div>

        {pendingCoord && (
          <form onSubmit={handleCreatePin} className="bg-slate-950 border border-amber-400/50 rounded-xl p-3 space-y-2">
            <div className="font-bold text-amber-300 text-[11px]">
              New Pin at ({Math.round(pendingCoord.x)}%, {Math.round(pendingCoord.y)}%)
            </div>
            <input
              required
              autoFocus
              value={newPinLabel}
              onChange={(e) => setNewPinLabel(e.target.value)}
              placeholder="e.g. Street Entry, Central Courtyard, Leasing Office…"
              className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-slate-100"
            />
            <div className="grid grid-cols-2 gap-2">
              <select
                value={newPinZone}
                onChange={(e) => setNewPinZone(e.target.value as any)}
                className="bg-slate-900 border border-slate-700 rounded-lg px-2 py-1.5 text-slate-200"
              >
                {ZONE_TYPES.map((z) => (
                  <option key={z} value={z}>{z}</option>
                ))}
              </select>
              <input
                value={newPinLevel}
                onChange={(e) => setNewPinLevel(e.target.value)}
                placeholder="Floor / Level"
                className="bg-slate-900 border border-slate-700 rounded-lg px-2 py-1.5 text-slate-200"
              />
            </div>
            <button type="submit" className="w-full py-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold cursor-pointer">
              Save Station Pin
            </button>
          </form>
        )}

        {/* Quick Station Teleport List */}
        {pins.length > 0 && (
          <div className="space-y-1 max-h-44 overflow-y-auto">
            {pins.map((pin, idx) => (
              <div
                key={pin.id}
                onClick={() => setSelectedPinId(pin.id)}
                className={`px-2.5 py-2 rounded-lg border flex items-center justify-between gap-2 cursor-pointer ${
                  selectedPin?.id === pin.id
                    ? 'bg-emerald-500/15 border-emerald-400 text-white'
                    : 'bg-slate-950 border-slate-800 text-slate-300 hover:border-slate-700'
                }`}
              >
                <div className="truncate">
                  <span className="font-mono text-emerald-400 font-bold mr-1.5">#{idx + 1}</span>
                  <span className="font-semibold">{pin.label}</span>
                  <span className="text-[10px] text-slate-500 ml-1.5">({pin.captures?.length || 0})</span>
                </div>
                <button
                  type="button"
                  onClick={(ev) => {
                    ev.stopPropagation();
                    handleDeletePin(pin.id, pin.label);
                  }}
                  className="text-slate-500 hover:text-rose-400 p-0.5 cursor-pointer"
                  title="Delete pin"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Right 7 Cols: 360° Panorama / Raw Proof Viewer + Concept↔Reality Swipe + Uploader */}
      <div className="lg:col-span-7 bg-slate-900 border border-slate-800 rounded-2xl p-4 space-y-4">
        {!selectedPin ? (
          <div className="py-16 text-center space-y-2 text-slate-400">
            <Compass className="w-9 h-9 text-slate-600 mx-auto" />
            <div className="font-bold text-slate-200 text-sm">Drop Your First Site-Plan Pin to Start the Tour</div>
            <p className="text-[11px] max-w-md mx-auto">
              Pin key exterior &amp; interior spots (Street Entry, Courtyard, Leasing/Rec Room, Building 2 Framing). Attach AI 360° concept panoramas before groundbreaking, then have your GC/subs upload tamper-locked SHA-256 daily phone photos onto the exact same pins.
            </p>
          </div>
        ) : (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                {pins.length > 1 && (
                  <div className="flex gap-1">
                    <button
                      type="button"
                      onClick={() => setSelectedPinId(pins[(activeIdx - 1 + pins.length) % pins.length].id)}
                      className="p-1 rounded bg-slate-950 border border-slate-700 text-slate-300 hover:text-white cursor-pointer"
                      title="Previous station"
                    >
                      <ChevronLeft className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setSelectedPinId(pins[(activeIdx + 1) % pins.length].id)}
                      className="p-1 rounded bg-slate-950 border border-slate-700 text-slate-300 hover:text-white cursor-pointer"
                      title="Next station"
                    >
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
                <div>
                  <div className="font-bold text-white text-sm">{selectedPin.label}</div>
                  <div className="text-[10px] font-mono text-slate-400">
                    {selectedPin.zone_type} · {selectedPin.floor_level} · {pinCaptures.length} capture(s)
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(build360PromptForPin(selectedPin)).catch(() => {});
                    onStatus(`Copied 360° equirectangular AI prompt for "${selectedPin.label}" (with Architect Specs locked in).`);
                  }}
                  className="px-2.5 py-1.5 rounded-lg bg-slate-950 hover:bg-slate-800 border border-slate-700 text-emerald-300 font-semibold text-[10px] inline-flex items-center gap-1 cursor-pointer"
                >
                  <Sparkles className="w-3 h-3" /> Copy 360° Prompt
                </button>
                {pinCaptures.length >= 2 && (
                  <button
                    type="button"
                    onClick={() => setCompareMode((c) => !c)}
                    className={`px-2.5 py-1.5 rounded-lg font-semibold text-[10px] inline-flex items-center gap-1 cursor-pointer border ${
                      compareMode
                        ? 'bg-sky-400 text-slate-950 border-sky-400 font-bold'
                        : 'bg-slate-950 text-sky-300 border-sky-500/40'
                    }`}
                  >
                    <Columns2 className="w-3 h-3" /> {compareMode ? 'Exit Swipe' : 'Compare Swipe'}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setShowUploadCap((u) => !u)}
                  className="px-3 py-1.5 rounded-lg bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-bold text-[10px] inline-flex items-center gap-1 cursor-pointer"
                >
                  <Camera className="w-3 h-3" /> Upload Photo / 360°
                </button>
              </div>
            </div>

            {showUploadCap && (
              <form onSubmit={handleUploadCapture} className="bg-slate-950 border border-emerald-500/40 rounded-xl p-3.5 grid sm:grid-cols-6 gap-2.5">
                <select
                  value={capKind}
                  onChange={(e) => setCapKind(e.target.value as any)}
                  className="sm:col-span-3 bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-2 text-slate-100"
                >
                  <option value="RAW_PHOTO">Raw GC / Sub Daily Photo (Tamper-Locked SHA-256 Proof)</option>
                  <option value="RAW_360">Raw 360° Jobsite Panorama (Tamper-Locked SHA-256 Proof)</option>
                  <option value="AI_360_CONCEPT">AI 360° Concept Panorama (Conceptual Visualization)</option>
                  <option value="AI_CONCEPT">AI Concept Rendering (Conceptual Visualization)</option>
                </select>
                <input
                  type="date"
                  value={capDate}
                  onChange={(e) => setCapDate(e.target.value)}
                  className="sm:col-span-1 bg-slate-900 border border-slate-700 rounded-lg px-2 py-2 text-slate-100"
                />
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={capPct}
                  onChange={(e) => setCapPct(e.target.value)}
                  placeholder="Claimed %"
                  className="sm:col-span-2 bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-2 text-slate-100"
                />
                <input
                  value={capTitle}
                  onChange={(e) => setCapTitle(e.target.value)}
                  placeholder="Caption (e.g. Framing West Wall — Draw #4)"
                  className="sm:col-span-3 bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-2 text-slate-100"
                />
                <select
                  value={capPhase}
                  onChange={(e) => setCapPhase(e.target.value)}
                  className="sm:col-span-3 bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-2 text-slate-100"
                >
                  {TRADE_PHASES.map((ph) => (
                    <option key={ph} value={ph}>{ph}</option>
                  ))}
                </select>
                <input
                  value={capNotes}
                  onChange={(e) => setCapNotes(e.target.value)}
                  placeholder="Field observations / inspection note (optional)"
                  className="sm:col-span-4 bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-2 text-slate-100"
                />
                <label className="sm:col-span-2 py-2 px-3 rounded-lg bg-slate-900 hover:bg-slate-800 border border-sky-500/40 text-sky-300 font-semibold text-center cursor-pointer truncate">
                  {capFileName ? `✓ ${capFileName}` : 'Choose Image (≤7 MB)'}
                  <input type="file" accept="image/jpeg,image/png,image/webp" onChange={handleCaptureFilePick} className="hidden" />
                </label>
                <div className="sm:col-span-6 flex items-center justify-between gap-2">
                  <span className="text-[10px] text-slate-400">
                    {capKind.startsWith('RAW')
                      ? 'Original bytes are hashed server-side (SHA-256) and never altered by AI.'
                      : 'Automatically badged "Conceptual Planning Visualization — Not for Construction".'}
                  </span>
                  <button
                    type="submit"
                    disabled={uploadingCap || !capDataUrl}
                    className="px-4 py-1.5 rounded-lg bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-bold cursor-pointer disabled:opacity-40"
                  >
                    {uploadingCap ? 'Sealing & Uploading…' : 'Save to Pin'}
                  </button>
                </div>
              </form>
            )}

            {/* Main Viewer Area */}
            {!activeCap ? (
              <div className="aspect-video rounded-xl border border-dashed border-slate-700 bg-slate-950 flex flex-col items-center justify-center text-slate-500 gap-2 p-6 text-center">
                <Camera className="w-7 h-7 text-slate-600" />
                <div className="text-slate-300 font-semibold">No photos or 360° panoramas on "{selectedPin.label}" yet.</div>
                <div className="text-[11px]">Click <strong>Upload Photo / 360°</strong> for a real jobsite photo or paste the <strong>Copy 360° Prompt</strong> into Gemini Image / gpt-image-1 and upload the result here.</div>
              </div>
            ) : compareMode && compareCap && blobUrls[activeCap.id] && blobUrls[compareCap.id] ? (
              <div className="space-y-2">
                <div className="flex flex-wrap gap-2 text-[10px]">
                  <select
                    value={activeCap.id}
                    onChange={(e) => setActiveCapId(e.target.value)}
                    className="bg-slate-950 border border-slate-700 rounded px-2 py-1 text-slate-200"
                  >
                    {pinCaptures.map((c) => (
                      <option key={c.id} value={c.id}>Left: {String(c.captured_date).slice(0, 10)} · {c.title}</option>
                    ))}
                  </select>
                  <select
                    value={compareCap.id}
                    onChange={(e) => setCompareCapId(e.target.value)}
                    className="bg-slate-950 border border-slate-700 rounded px-2 py-1 text-slate-200"
                  >
                    {pinCaptures.map((c) => (
                      <option key={c.id} value={c.id}>Right: {String(c.captured_date).slice(0, 10)} · {c.title}</option>
                    ))}
                  </select>
                </div>
                <div className="relative w-full aspect-video rounded-xl overflow-hidden bg-slate-950 border border-sky-500/40 select-none">
                  <img src={blobUrls[compareCap.id]} alt={compareCap.title} className="absolute inset-0 w-full h-full object-cover" />
                  <div className="absolute inset-0 overflow-hidden" style={{ clipPath: `inset(0 ${100 - swipePct}% 0 0)` }}>
                    <img src={blobUrls[activeCap.id]} alt={activeCap.title} className="w-full h-full object-cover" />
                  </div>
                  <div className="absolute top-0 bottom-0 w-0.5 bg-sky-400 shadow-lg" style={{ left: `${swipePct}%` }} />
                  <span className="absolute top-2 left-2 px-2 py-0.5 rounded bg-slate-950/85 text-[10px] font-mono text-emerald-300">
                    {activeCap.is_raw_evidence ? 'RAW PROOF' : 'CONCEPTUAL'} · {String(activeCap.captured_date).slice(0, 10)}
                  </span>
                  <span className="absolute top-2 right-2 px-2 py-0.5 rounded bg-slate-950/85 text-[10px] font-mono text-sky-300">
                    {compareCap.is_raw_evidence ? 'RAW PROOF' : 'CONCEPTUAL'} · {String(compareCap.captured_date).slice(0, 10)}
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={swipePct}
                  onChange={(e) => setSwipePct(Number(e.target.value))}
                  className="w-full accent-sky-400"
                />
              </div>
            ) : (
              <div className="rounded-xl overflow-hidden border border-slate-800 bg-slate-950 relative">
                {!blobUrls[activeCap.id] ? (
                  <div className="aspect-video flex items-center justify-center text-slate-500 font-mono text-[11px]">
                    Loading verified image…
                  </div>
                ) : is360Active ? (
                  <Panorama360Canvas src={blobUrls[activeCap.id]} alt={activeCap.title} />
                ) : (
                  <img src={blobUrls[activeCap.id]} alt={activeCap.title} className="w-full aspect-video object-contain bg-slate-950" />
                )}
                <div className="absolute top-2.5 left-2.5 flex flex-wrap gap-1.5">
                  <span
                    className={`px-2 py-0.5 rounded-full text-[9px] font-mono font-bold border backdrop-blur-xs ${
                      activeCap.is_raw_evidence
                        ? 'bg-emerald-950/90 text-emerald-300 border-emerald-400/60'
                        : 'bg-amber-950/90 text-amber-200 border-amber-400/60'
                    }`}
                  >
                    {activeCap.is_raw_evidence
                      ? '✓ IMMUTABLE RAW SITE EVIDENCE · SHA-256'
                      : 'CONCEPTUAL VISUALIZATION — NOT FOR CONSTRUCTION'}
                  </span>
                </div>
              </div>
            )}

            {/* Metadata, Integrity Hash & Draw-vs-Photo Check */}
            {activeCap && (
              <div className="bg-slate-950 border border-slate-800 rounded-xl p-3 space-y-2 text-[11px]">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="font-bold text-white">{activeCap.title}</div>
                    <div className="text-[10px] text-slate-400 font-mono">
                      {String(activeCap.captured_date).slice(0, 10)} · {activeCap.trade_phase || 'General'}
                      {activeCap.claimed_pct_complete != null ? ` · Claimed ${activeCap.claimed_pct_complete}%` : ''} · By {activeCap.uploaded_by} ({activeCap.uploader_role})
                    </div>
                    <div className="text-[10px] font-mono text-emerald-400/90 mt-0.5">
                      SHA-256: {activeCap.sha256_hash}
                    </div>
                  </div>
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      disabled={verifyingId === activeCap.id}
                      onClick={() => handleVerifyProgress(activeCap.id)}
                      className="px-2.5 py-1.5 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/40 text-emerald-300 font-semibold text-[10px] inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      {verifyingId === activeCap.id ? 'Checking…' : 'Verify Hash & Draw Check'}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteCapture(activeCap.id)}
                      className="p-1.5 rounded-lg bg-slate-900 hover:bg-rose-500/20 border border-slate-800 text-slate-400 hover:text-rose-300 cursor-pointer"
                      title="Delete capture (Admin required for raw proof)"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
                {activeCap.notes && <p className="text-slate-300">{activeCap.notes}</p>}
                {activeCap.ai_check_summary && (
                  <div className="bg-slate-900 border-l-2 border-emerald-400 px-3 py-2 rounded-r whitespace-pre-wrap text-slate-200 text-[11px] leading-relaxed">
                    {activeCap.ai_check_summary}
                  </div>
                )}
              </div>
            )}

            {/* Date Timeline Selector */}
            {pinCaptures.length > 1 && (
              <div className="flex gap-2 overflow-x-auto pb-1">
                {pinCaptures.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setActiveCapId(c.id)}
                    className={`px-2.5 py-1.5 rounded-lg border text-left shrink-0 cursor-pointer ${
                      activeCap?.id === c.id
                        ? 'bg-emerald-500/15 border-emerald-400 text-white'
                        : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    <div className="font-mono text-[10px] font-bold">{String(c.captured_date).slice(0, 10)}</div>
                    <div className="text-[10px] truncate max-w-[140px]">
                      {c.is_raw_evidence ? '📷 ' : '✨ '}
                      {c.title}
                    </div>
                  </button>
                ))}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
};
