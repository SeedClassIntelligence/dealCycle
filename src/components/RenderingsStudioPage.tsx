import React, { useEffect, useState } from 'react';
import {
  Sparkles,
  Upload,
  Download,
  Copy,
  X,
  Camera,
  Image as ImageIcon,
  Layers,
  CheckCircle2,
  Maximize2,
  Compass,
  ShieldCheck,
  AlertTriangle,
} from 'lucide-react';
import { devosApi } from '../utils/devosApi';
import { SiteTourAndSpecsPanel } from './SiteTourAndSpecsPanel';

interface VisualBoard {
  id: string;
  title: string;
  category: 'Site Plan' | 'Elevation' | 'Floor Plan' | 'Rendering';
  angle?: string;
  dataUrl: string;
  createdAt: string;
}

const CAMERA_ANGLES = [
  'Site Aerial',
  'Street Frontage',
  'Courtyard Daytime',
  'Courtyard Dusk',
  'Leasing Clubhouse',
  'Playground',
  'Building Elevation',
] as const;

const PALETTES = [
  'Desert Modern Brick-Red, Charcoal & Tan Stucco',
  'Contemporary Urban Podium (Glass & Warm Fiber Cement)',
  'Garden Craftsman (Warm Timber, Stone & Soft White)',
  'Modern Workforce Multifamily (Terracotta & Slate)',
  'Midwest Brick & Limestone Multifamily',
];

export const RenderingsStudioPage: React.FC = () => {
  const [projects, setProjects] = useState<any[]>([]);
  const [selectedProjectId, setSelectedProjectId] = useState<string>('');
  const [visuals, setVisuals] = useState<VisualBoard[]>([]);
  const [uploadCategory, setUploadCategory] = useState<VisualBoard['category']>('Site Plan');
  const [filterCategory, setFilterCategory] = useState<'ALL' | VisualBoard['category']>('ALL');
  const [sourceVisualId, setSourceVisualId] = useState<string>('');

  const [cameraAngle, setCameraAngle] = useState<string>('Site Aerial');
  const [palette, setPalette] = useState<string>(PALETTES[0]);
  const [stories, setStories] = useState<number>(3);
  const [locationText, setLocationText] = useState<string>('');
  const [customNotes, setCustomNotes] = useState<string>('');

  const [generating, setGenerating] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [lastPrompt, setLastPrompt] = useState<{ prompt: string; hint?: string } | null>(null);
  const [lightbox, setLightbox] = useState<VisualBoard | null>(null);
  const [studioTab, setStudioTab] = useState<'renderings' | 'tour' | 'specs'>('renderings');
  const [archPromptBlock, setArchPromptBlock] = useState<string>('');
  const [archStatus, setArchStatus] = useState<string>('DRAFT');
  const [archMismatches, setArchMismatches] = useState<string[]>([]);

  useEffect(() => {
    if (!selectedProjectId) return;
    devosApi
      .getArchitectSpecs(selectedProjectId)
      .then((res) => {
        setArchPromptBlock(res?.promptBlock || '');
        setArchStatus(res?.spec?.verification_status || 'DRAFT');
        setArchMismatches(Array.isArray(res?.mismatches) ? res.mismatches : []);
        if (res?.spec?.stories) setStories(Number(res.spec.stories));
      })
      .catch(() => {});
  }, [selectedProjectId]);

  useEffect(() => {
    devosApi
      .listProjects()
      .then((list) => {
        const arr = Array.isArray(list) ? list : [];
        setProjects(arr);
        if (arr[0]) {
          setSelectedProjectId(arr[0].id);
          setLocationText(arr[0].city || arr[0].location || 'Las Vegas, NV');
        }
      })
      .catch(() => {});
  }, []);

  const activeProject = projects.find((p) => p.id === selectedProjectId);

  const handleUploadImage = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      const item: VisualBoard = {
        id: `vis_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        title: file.name.replace(/\.[^.]+$/, ''),
        category: uploadCategory,
        dataUrl,
        createdAt: new Date().toISOString(),
      };
      setVisuals((prev) => [item, ...prev]);
      if (uploadCategory === 'Site Plan' || !sourceVisualId) {
        setSourceVisualId(item.id);
      }
      setStatusMsg(`Uploaded "${item.title}" (${uploadCategory}) — ready to generate multi-angle renderings.`);
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const runSingleRender = async (angle: string) => {
    const src =
      visuals.find((v) => v.id === sourceVisualId) ||
      visuals.find((v) => v.category === 'Site Plan') ||
      visuals[0];

    const combinedNotes = [archPromptBlock, customNotes.trim()].filter(Boolean).join('\n\n');
    const res = await devosApi.generateFeasibilityRendering({
      schematicDataUrl: src?.dataUrl,
      cameraView: angle,
      exteriorStyle: palette,
      units: Number(activeProject?.units || 120),
      stories,
      location: locationText || activeProject?.city || 'United States',
      customNotes: combinedNotes || undefined,
    });

    if (res?.imageDataUrl) {
      const created: VisualBoard = {
        id: `ren_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        title: `${activeProject?.name || 'Concept'} — ${angle}`,
        category: 'Rendering',
        angle,
        dataUrl: res.imageDataUrl,
        createdAt: new Date().toISOString(),
      };
      setVisuals((prev) => [created, ...prev]);
      setLastPrompt(null);
      return { generated: true, prompt: res.prompt };
    }
    setLastPrompt({ prompt: res.prompt, hint: res.providerHint });
    return { generated: false, prompt: res.prompt };
  };

  const handleGenerateOne = async () => {
    setGenerating(true);
    setErrorMsg('');
    setStatusMsg('');
    try {
      const result = await runSingleRender(cameraAngle);
      if (result.generated) {
        setStatusMsg(`Generated "${cameraAngle}" photorealistic rendering and added it to your board gallery.`);
      } else {
        setStatusMsg(`Engineered "${cameraAngle}" architectural prompt ready (copy below or add GEMINI_API_KEY / OPENAI_API_KEY for live pixels).`);
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to generate rendering');
    } finally {
      setGenerating(false);
    }
  };

  const handleGenerateFourPack = async () => {
    setGenerating(true);
    setErrorMsg('');
    setStatusMsg('');
    const packAngles = ['Site Aerial', 'Street Frontage', 'Courtyard Daytime', 'Courtyard Dusk'];
    try {
      let generatedCount = 0;
      for (const ang of packAngles) {
        const res = await runSingleRender(ang);
        if (res.generated) generatedCount += 1;
        else break; // If no image API key configured yet, stop after first engineered prompt
      }
      if (generatedCount > 0) {
        setStatusMsg(`Generated ${generatedCount}-angle architectural presentation pack!`);
      } else {
        setStatusMsg('Engineered Site Aerial prompt ready — add GEMINI_API_KEY or OPENAI_API_KEY in backend/.env to auto-render all 4 angles at once.');
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to generate 4-angle pack');
    } finally {
      setGenerating(false);
    }
  };

  const filteredVisuals =
    filterCategory === 'ALL' ? visuals : visuals.filter((v) => v.category === filterCategory);

  return (
    <div className="space-y-6 text-xs">
      {/* Studio Header */}
      <div className="bg-slate-900 border border-emerald-500/30 rounded-2xl p-6 flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1.5 max-w-2xl">
          <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 font-mono text-[10px] uppercase">
            <Sparkles className="w-3 h-3" /> Cycle Vision · Architectural Studio
          </div>
          <h2 className="text-2xl font-bold text-white tracking-tight">
            Renderings &amp; Site Plans Studio
          </h2>
          <p className="text-slate-400 leading-relaxed">
            Upload any 2D site plan, blueprint, or elevation schematic and generate multi-angle architectural perspectives (aerial, street frontage, courtyard day/dusk, clubhouse, elevations) for city council hearings, syndicators, and lenders.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {projects.length > 0 && (
            <select
              value={selectedProjectId}
              onChange={(e) => {
                setSelectedProjectId(e.target.value);
                const found = projects.find((p) => p.id === e.target.value);
                if (found) setLocationText(found.city || found.location || '');
              }}
              className="bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-xs text-slate-200 cursor-pointer"
            >
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.units || 0} units)
                </option>
              ))}
            </select>
          )}
        </div>
      </div>

      {statusMsg && (
        <div className="bg-emerald-500/10 border border-emerald-500/30 text-emerald-200 rounded-xl px-4 py-2.5 flex items-center justify-between gap-2">
          <span className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            {statusMsg}
          </span>
          <button onClick={() => setStatusMsg('')} className="text-emerald-400/70 hover:text-white cursor-pointer">✕</button>
        </div>
      )}

      {errorMsg && (
        <div className="bg-rose-500/10 border border-rose-500/30 text-rose-200 rounded-xl px-4 py-2.5 flex items-center justify-between gap-2">
          <span>{errorMsg}</span>
          <button onClick={() => setErrorMsg('')} className="text-rose-400/70 hover:text-white cursor-pointer">✕</button>
        </div>
      )}

      {/* 3-Tab Studio Switcher (Zero Extra Sidebar Clutter) */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => setStudioTab('renderings')}
            className={`px-3.5 py-2 rounded-xl font-bold inline-flex items-center gap-1.5 border cursor-pointer transition-colors ${
              studioTab === 'renderings'
                ? 'bg-emerald-400 text-slate-950 border-emerald-400'
                : 'bg-slate-900 text-slate-300 border-slate-800 hover:border-slate-700'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" /> AI Concept Renderings
          </button>
          <button
            type="button"
            onClick={() => setStudioTab('tour')}
            className={`px-3.5 py-2 rounded-xl font-bold inline-flex items-center gap-1.5 border cursor-pointer transition-colors ${
              studioTab === 'tour'
                ? 'bg-emerald-400 text-slate-950 border-emerald-400'
                : 'bg-slate-900 text-slate-300 border-slate-800 hover:border-slate-700'
            }`}
          >
            <Compass className="w-3.5 h-3.5" /> 360° Site-Pin Tour &amp; GC Daily Proof
          </button>
          <button
            type="button"
            onClick={() => setStudioTab('specs')}
            className={`px-3.5 py-2 rounded-xl font-bold inline-flex items-center gap-1.5 border cursor-pointer transition-colors ${
              studioTab === 'specs'
                ? 'bg-emerald-400 text-slate-950 border-emerald-400'
                : 'bg-slate-900 text-slate-300 border-slate-800 hover:border-slate-700'
            }`}
          >
            <ShieldCheck className="w-3.5 h-3.5" /> Architect Design Parameters
            {archStatus === 'ARCHITECT_VERIFIED' && (
              <span className="px-1.5 py-0.2 rounded bg-emerald-950/60 text-emerald-300 font-mono text-[9px]">VERIFIED</span>
            )}
            {archMismatches.length > 0 && (
              <span className="px-1.5 py-0.2 rounded bg-amber-400 text-slate-950 font-mono text-[9px] font-extrabold">
                {archMismatches.length} !
              </span>
            )}
          </button>
        </div>
        {archPromptBlock && studioTab === 'renderings' && (
          <span className="px-2.5 py-1 rounded-full bg-emerald-500/15 border border-emerald-500/35 text-emerald-300 font-mono text-[10px] inline-flex items-center gap-1">
            <ShieldCheck className="w-3 h-3" /> Auto-Locked to {archStatus === 'ARCHITECT_VERIFIED' ? 'Verified' : 'Draft'} Architect Specs
          </span>
        )}
      </div>

      {archMismatches.length > 0 && studioTab === 'renderings' && (
        <div className="bg-amber-500/10 border border-amber-500/35 rounded-xl px-4 py-2 text-[11px] text-amber-200 flex items-center justify-between gap-2">
          <span className="flex items-center gap-1.5">
            <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0" />
            {archMismatches[0]}
          </span>
          <button type="button" onClick={() => setStudioTab('specs')} className="underline text-amber-300 font-semibold shrink-0 cursor-pointer">
            Review Specs →
          </button>
        </div>
      )}

      {studioTab !== 'renderings' ? (
        <SiteTourAndSpecsPanel
          mode={studioTab}
          projectId={selectedProjectId}
          projectName={activeProject?.name || 'Development Concept'}
          sitePlanDataUrl={
            (visuals.find((v) => v.id === sourceVisualId) || visuals.find((v) => v.category === 'Site Plan') || visuals[0])
              ?.dataUrl
          }
          onUploadSitePlan={(dataUrl, fileName) => {
            const item: VisualBoard = {
              id: `vis_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
              title: fileName.replace(/\.[^.]+$/, ''),
              category: 'Site Plan',
              dataUrl,
              createdAt: new Date().toISOString(),
            };
            setVisuals((prev) => [item, ...prev]);
            setSourceVisualId(item.id);
            setStatusMsg(`Loaded "${item.title}" onto the 2D Site Plan pin map.`);
          }}
          onSpecsUpdated={(pb, st, mm) => {
            setArchPromptBlock(pb);
            setArchStatus(st);
            setArchMismatches(mm);
          }}
          onStatus={setStatusMsg}
          onError={setErrorMsg}
        />
      ) : (
        <>
      {/* Main 2-Column Studio: Step 1 Upload Blueprint + Step 2 Multi-Angle Generator */}
      <div className="grid lg:grid-cols-12 gap-5">
        {/* Left: Blueprint / Schematic Upload */}
        <div className="lg:col-span-5 bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <div className="text-[10px] font-mono uppercase text-emerald-400 font-bold">Step 1 · Source Drawing</div>
              <h3 className="text-sm font-bold text-white mt-0.5">Upload Blueprint, Site Plan or Elevation</h3>
            </div>
            <ImageIcon className="w-4 h-4 text-emerald-400" />
          </div>

          <div className="flex items-center gap-2">
            <select
              value={uploadCategory}
              onChange={(e) => setUploadCategory(e.target.value as any)}
              className="flex-1 bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-slate-200"
            >
              <option value="Site Plan">Site Plan / Schematic</option>
              <option value="Elevation">Building Elevation</option>
              <option value="Floor Plan">Unit / Floor Plan</option>
              <option value="Rendering">Existing Rendering</option>
            </select>
            <label className="px-4 py-2 rounded-lg bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-bold inline-flex items-center gap-1.5 cursor-pointer shrink-0">
              <Upload className="w-3.5 h-3.5" /> Upload Image
              <input type="file" accept="image/*" onChange={handleUploadImage} className="hidden" />
            </label>
          </div>

          {visuals.length > 0 ? (
            <div className="space-y-2">
              <label className="block text-[11px] text-slate-400">Active Reference Schematic for Cycle Vision:</label>
              <select
                value={sourceVisualId}
                onChange={(e) => setSourceVisualId(e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-slate-200"
              >
                <option value="">Auto-pick latest Site Plan</option>
                {visuals.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.category}: {v.title}
                  </option>
                ))}
              </select>
              {(() => {
                const preview = visuals.find((v) => v.id === sourceVisualId) || visuals[0];
                return preview ? (
                  <div className="relative rounded-xl overflow-hidden border border-slate-800 bg-slate-950">
                    <img
                      src={preview.dataUrl}
                      alt={preview.title}
                      onClick={() => setLightbox(preview)}
                      className="w-full h-48 object-contain cursor-zoom-in"
                    />
                    <span className="absolute top-2 left-2 px-2 py-0.5 rounded bg-slate-950/90 border border-slate-700 text-emerald-300 font-mono text-[10px]">
                      {preview.category}: {preview.title}
                    </span>
                  </div>
                ) : null;
              })()}
            </div>
          ) : (
            <label className="border-2 border-dashed border-slate-700 hover:border-emerald-500/50 rounded-xl p-8 flex flex-col items-center justify-center text-center space-y-2 cursor-pointer transition-colors bg-slate-950/60">
              <Upload className="w-7 h-7 text-emerald-400" />
              <div className="font-semibold text-white">Drop or Click to Upload Blueprint / Schematic</div>
              <div className="text-[11px] text-slate-400">PNG, JPG, or WEBP site plans, CAD exports, or architectural elevations</div>
              <input type="file" accept="image/*" onChange={handleUploadImage} className="hidden" />
            </label>
          )}
        </div>

        {/* Right: Multi-Angle Camera & Style Controls */}
        <div className="lg:col-span-7 bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <div className="text-[10px] font-mono uppercase text-emerald-400 font-bold">Step 2 · Camera Angles &amp; Materials</div>
              <h3 className="text-sm font-bold text-white mt-0.5">Generate Architectural Angles from Schematic</h3>
            </div>
            <Camera className="w-4 h-4 text-emerald-400" />
          </div>

          <div className="space-y-1.5">
            <div className="text-[11px] text-slate-400 font-medium">Select Camera Angle</div>
            <div className="flex flex-wrap gap-2">
              {CAMERA_ANGLES.map((ang) => (
                <button
                  key={ang}
                  type="button"
                  onClick={() => setCameraAngle(ang)}
                  className={`px-3 py-1.5 rounded-lg font-semibold cursor-pointer border transition-colors ${
                    cameraAngle === ang
                      ? 'bg-emerald-400 text-slate-950 border-emerald-400'
                      : 'bg-slate-950 text-slate-300 border-slate-800 hover:border-slate-600'
                  }`}
                >
                  {ang}
                </button>
              ))}
            </div>
          </div>

          <div className="grid sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <label className="block text-[11px] text-slate-400 mb-1">Exterior Architectural Palette</label>
              <select
                value={palette}
                onChange={(e) => setPalette(e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-slate-200"
              >
                {PALETTES.map((p) => (
                  <option key={p}>{p}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] text-slate-400 mb-1">Building Stories</label>
              <input
                type="number"
                min={1}
                max={20}
                value={stories}
                onChange={(e) => setStories(Math.max(1, Number(e.target.value) || 3))}
                className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-slate-200 font-mono"
              />
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] text-slate-400 mb-1">City / Climate Context</label>
              <input
                value={locationText}
                onChange={(e) => setLocationText(e.target.value)}
                placeholder="e.g., Milwaukee, WI or Las Vegas, NV"
                className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-slate-200"
              />
            </div>
            <div>
              <label className="block text-[11px] text-slate-400 mb-1">Custom Architectural Notes</label>
              <input
                value={customNotes}
                onChange={(e) => setCustomNotes(e.target.value)}
                placeholder="e.g., open breezeway stairs, shade sails, brick base..."
                className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-slate-200"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 pt-1">
            <button
              type="button"
              disabled={generating}
              onClick={handleGenerateOne}
              className="px-4 py-2.5 rounded-xl bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <Sparkles className="w-4 h-4" />
              {generating ? 'Rendering…' : `Generate ${cameraAngle}`}
            </button>
            <button
              type="button"
              disabled={generating}
              onClick={handleGenerateFourPack}
              className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-white font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <Layers className="w-4 h-4 text-emerald-400" />
              Generate 4-Angle Presentation Pack
            </button>
          </div>

          <div className="bg-slate-950/90 border border-sky-500/30 rounded-xl p-3.5 space-y-1.5 text-[11px]">
            <div className="font-bold text-sky-300 flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5" /> Model Tip — Which AI Models Actually Respect Blueprints &amp; Site Plans
            </div>
            <p className="text-slate-300 leading-relaxed">
              Not every AI model can turn a 2D schematic into accurate multi-angle architecture (standard text LLMs hallucinate layouts). For best results:
            </p>
            <ul className="space-y-1 text-slate-400 list-disc pl-4">
              <li>
                <strong className="text-emerald-300">Google Gemini Image / Imagen (Recommended #1 — <span className="font-mono">GEMINI_API_KEY</span>):</strong> Best at holding exact 2D site-plan footprints, building massing, breezeway stairs, and parking geometry across multiple camera angles.
              </li>
              <li>
                <strong className="text-white">OpenAI <span className="font-mono">gpt-image-1</span> (Recommended #2 — <span className="font-mono">OPENAI_API_KEY</span>):</strong> Best for photorealistic dusk/daytime lighting, street-level landscaping, signage, and investor/city-council presentation boards.
              </li>
              <li>
                <strong className="text-amber-300">No key set yet?</strong> Click Generate to get an engineered, geometry-locked architectural prompt you can paste straight into Gemini, ChatGPT, or Midjourney v6.1.
              </li>
            </ul>
          </div>

          {lastPrompt && (
            <div className="bg-slate-950 border border-amber-500/30 rounded-xl p-3.5 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-amber-300 font-semibold text-[11px]">
                  Operator Image Key Not Configured Yet — Engineered Multi-Angle Prompt Ready
                </span>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(lastPrompt.prompt).catch(() => {});
                    setStatusMsg('Copied engineered architectural prompt to clipboard.');
                  }}
                  className="px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-emerald-300 font-semibold inline-flex items-center gap-1 cursor-pointer text-[10px]"
                >
                  <Copy className="w-3 h-3" /> Copy Prompt
                </button>
              </div>
              <p className="text-[11px] text-slate-300 font-mono leading-relaxed">{lastPrompt.prompt}</p>
              {lastPrompt.hint && <p className="text-[10px] text-slate-500">{lastPrompt.hint}</p>}
            </div>
          )}
        </div>
      </div>

      {/* Full-Width Architectural Board Gallery */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-white">Architectural Board Gallery ({filteredVisuals.length})</h3>
            <p className="text-slate-400 text-[11px]">Click any board to open full-screen inspection or download high-res PNG.</p>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {(['ALL', 'Site Plan', 'Elevation', 'Floor Plan', 'Rendering'] as const).map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setFilterCategory(cat)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer ${
                  filterCategory === cat
                    ? 'bg-emerald-400 text-slate-950'
                    : 'bg-slate-950 border border-slate-800 text-slate-300 hover:text-white'
                }`}
              >
                {cat === 'ALL' ? 'All Boards' : cat}
              </button>
            ))}
          </div>
        </div>

        {filteredVisuals.length === 0 ? (
          <div className="border border-dashed border-slate-800 rounded-xl p-10 text-center text-slate-500">
            No boards uploaded or generated yet. Upload a 2D site plan or elevation in Step 1, then select any camera angle to generate renderings.
          </div>
        ) : (
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredVisuals.map((v) => (
              <div key={v.id} className="bg-slate-950 border border-slate-800 rounded-xl overflow-hidden group">
                <div className="relative">
                  <img
                    src={v.dataUrl}
                    alt={v.title}
                    onClick={() => setLightbox(v)}
                    className="w-full h-48 object-cover cursor-zoom-in group-hover:opacity-90 transition-opacity"
                  />
                  <button
                    type="button"
                    onClick={() => setLightbox(v)}
                    className="absolute top-2 right-2 p-1.5 rounded-lg bg-slate-950/80 text-slate-200 hover:text-emerald-300 cursor-pointer"
                    title="Full screen"
                  >
                    <Maximize2 className="w-3.5 h-3.5" />
                  </button>
                </div>
                <div className="p-3 flex items-center justify-between gap-2">
                  <div className="truncate">
                    <span className="text-[10px] font-mono text-emerald-400 uppercase">{v.category}</span>
                    <div className="font-semibold text-white truncate">{v.title}</div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <a
                      href={v.dataUrl}
                      download={`${v.title.replace(/[^a-z0-9-_]+/gi, '_')}.png`}
                      className="p-1.5 rounded bg-slate-900 hover:bg-slate-800 text-slate-300 hover:text-emerald-300"
                      title="Download PNG"
                    >
                      <Download className="w-3.5 h-3.5" />
                    </a>
                    <button
                      type="button"
                      onClick={() => setVisuals((prev) => prev.filter((x) => x.id !== v.id))}
                      className="p-1.5 rounded bg-slate-900 hover:bg-rose-500/20 text-slate-500 hover:text-rose-300 cursor-pointer"
                      title="Remove"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Full-Screen Lightbox */}
      {lightbox && (
        <div
          onClick={() => setLightbox(null)}
          className="fixed inset-0 z-50 bg-slate-950/90 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-slate-900 border border-slate-700 rounded-2xl max-w-5xl w-full p-4 space-y-3"
          >
            <div className="flex items-center justify-between gap-3">
              <div>
                <span className="text-[10px] font-mono text-emerald-400 uppercase">{lightbox.category}</span>
                <div className="font-bold text-white text-sm">{lightbox.title}</div>
              </div>
              <div className="flex items-center gap-2">
                <a
                  href={lightbox.dataUrl}
                  download={`${lightbox.title.replace(/[^a-z0-9-_]+/gi, '_')}.png`}
                  className="px-3 py-1.5 rounded-lg bg-emerald-400 text-slate-950 font-bold inline-flex items-center gap-1.5"
                >
                  <Download className="w-3.5 h-3.5" /> Download PNG
                </a>
                <button
                  onClick={() => setLightbox(null)}
                  className="p-1.5 rounded-lg bg-slate-800 text-slate-300 hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <img src={lightbox.dataUrl} alt={lightbox.title} className="w-full max-h-[75vh] object-contain rounded-xl bg-slate-950" />
          </div>
        </div>
      )}
        </>
      )}
    </div>
  );
};
