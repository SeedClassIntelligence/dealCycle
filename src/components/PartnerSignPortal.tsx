import React, { useEffect, useRef, useState } from 'react';
import { Building2, ShieldCheck, PenTool, RotateCcw, Printer, CheckCircle2, AlertTriangle } from 'lucide-react';
import { devosApi } from '../utils/devosApi';
import { BRAND } from '../config/brandConfig';

interface Props {
  envelopeId: string;
}

function openExecutedCertificate(sig: any) {
  const win = window.open('', '_blank', 'width=840,height=920');
  if (!win) return;
  const sigVisual =
    sig.signature_mode === 'DRAWN' && String(sig.signature_data || '').startsWith('data:image/')
      ? `<img src="${sig.signature_data}" alt="Drawn signature" style="max-height:72px;border-bottom:1px solid #0f172a;padding-bottom:6px;" />`
      : `<div style="font-family:Georgia,serif;font-style:italic;font-size:28px;color:#0f172a;border-bottom:1px solid #0f172a;display:inline-block;padding:4px 16px;">${sig.signature_data || sig.signer_name}</div>`;

  win.document.write(`<!doctype html><html><head><title>DealCycle Executed Agreement - ${sig.document_title}</title>
  <style>body{font-family:system-ui,sans-serif;color:#0f172a;padding:36px;max-width:760px;margin:auto;line-height:1.55;}
  .badge{display:inline-block;background:#dcfce7;color:#166534;border:1px solid #86efac;padding:3px 10px;border-radius:6px;font-size:11px;font-weight:700;letter-spacing:0.06em;text-transform:uppercase;}
  .box{background:#f8fafc;border:1px solid #cbd5e1;border-radius:10px;padding:18px;margin:18px 0;}
  .mono{font-family:monospace;font-size:11px;word-break:break-all;color:#334155;}
  </style></head><body>
  <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:2px solid #0f172a;padding-bottom:14px;">
    <div><div style="font-weight:800;font-size:18px;">${BRAND.fullName} (${BRAND.domain})</div><div style="font-size:12px;color:#475569;">Executed Agreement &amp; Cryptographic E-Signature Certificate</div></div>
    <span class="badge">Executed &amp; Sealed</span>
  </div>
  <h2 style="margin-top:22px;margin-bottom:4px;">${sig.document_title}</h2>
  <div style="font-size:13px;color:#475569;">Agreement Type: <strong>${sig.document_type}</strong></div>
  <div class="box"><div style="font-size:11px;text-transform:uppercase;color:#64748b;font-weight:700;margin-bottom:6px;">Executed Agreement Text</div><div style="white-space:pre-wrap;font-size:13px;">${sig.document_body}</div></div>
  <div class="box">
    <div style="font-size:11px;text-transform:uppercase;color:#64748b;font-weight:700;margin-bottom:10px;">Electronic Signature</div>
    ${sigVisual}
    <div style="margin-top:14px;font-size:12px;">
      <div><strong>Signer:</strong> ${sig.signer_name} (${sig.signer_role}) — ${sig.signer_email}</div>
      <div><strong>Signed At (UTC):</strong> ${sig.signed_at}</div>
      <div><strong>Envelope ID:</strong> <span class="mono">${sig.id}</span></div>
      <div><strong>SHA-256 Seal:</strong> <span class="mono">${sig.document_hash}</span></div>
    </div>
  </div>
  <p style="font-size:11px;color:#64748b;">Executed electronically under the U.S. ESIGN Act and UETA via DealCycle and cryptographically sealed with SHA-256.</p>
  <script>window.print();</script></body></html>`);
  win.document.close();
}

export const PartnerSignPortal: React.FC<Props> = ({ envelopeId }) => {
  const [envelope, setEnvelope] = useState<any | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [sigMode, setSigMode] = useState<'TYPED' | 'DRAWN'>('TYPED');
  const [signerName, setSignerName] = useState('');
  const [typedSignature, setTypedSignature] = useState('');
  const [hasDrawn, setHasDrawn] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawingRef = useRef(false);

  useEffect(() => {
    setLoading(true);
    devosApi
      .getPublicSignatureEnvelope(envelopeId)
      .then((res) => {
        setEnvelope(res.signature);
        setSignerName(res.signature?.signer_name || '');
        setTypedSignature(res.signature?.signer_name || '');
      })
      .catch((err: any) => {
        setError(err?.message || 'Unable to load signature envelope.');
      })
      .finally(() => setLoading(false));
  }, [envelopeId]);

  const getPoint = (e: React.MouseEvent | React.TouchEvent) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    const clientX = 'touches' in e ? e.touches[0].clientX : (e as React.MouseEvent).clientX;
    const clientY = 'touches' in e ? e.touches[0].clientY : (e as React.MouseEvent).clientY;
    return {
      x: ((clientX - rect.left) * canvas.width) / rect.width,
      y: ((clientY - rect.top) * canvas.height) / rect.height,
    };
  };

  const startDraw = (e: React.MouseEvent | React.TouchEvent) => {
    const ctx = canvasRef.current?.getContext('2d');
    if (!ctx) return;
    drawingRef.current = true;
    const p = getPoint(e);
    ctx.strokeStyle = '#34d399';
    ctx.lineWidth = 2.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
  };

  const moveDraw = (e: React.MouseEvent | React.TouchEvent) => {
    if (!drawingRef.current) return;
    const ctx = canvasRef.current?.getContext('2d');
    if (!ctx) return;
    const p = getPoint(e);
    ctx.lineTo(p.x, p.y);
    ctx.stroke();
    setHasDrawn(true);
  };

  const endDraw = () => {
    drawingRef.current = false;
  };

  const clearCanvas = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    ctx?.clearRect(0, 0, canvas.width, canvas.height);
    setHasDrawn(false);
  };

  const handleSign = async () => {
    setError('');
    let signatureData = '';
    if (sigMode === 'TYPED') {
      if (!typedSignature.trim()) {
        setError('Please type your full legal name to execute this agreement.');
        return;
      }
      signatureData = typedSignature.trim();
    } else {
      if (!hasDrawn || !canvasRef.current) {
        setError('Please draw your signature in the signature box first.');
        return;
      }
      signatureData = canvasRef.current.toDataURL('image/png');
    }

    setSubmitting(true);
    try {
      const res = await devosApi.signPublicEnvelope(envelopeId, {
        signatureMode: sigMode,
        signatureData,
        signerName: signerName.trim() || envelope?.signer_name,
      });
      setEnvelope(res.signature);
    } catch (err: any) {
      setError(err?.message || 'Failed to execute signature.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col">
      <header className="border-b border-slate-800 bg-slate-950/90 backdrop-blur-md">
        <div className="max-w-3xl mx-auto h-14 px-4 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
              <Building2 className="w-4 h-4" />
            </div>
            <div>
              <div className="font-bold text-white text-sm leading-tight">
                {BRAND.fullName} <span className="text-emerald-400 font-mono text-[10px]">E-SIGN</span>
              </div>
              <div className="text-[10px] text-slate-400">Partner Agreement &amp; Accountability Portal</div>
            </div>
          </div>
          <span className="text-[10px] font-mono px-2 py-1 rounded bg-slate-900 border border-slate-800 text-slate-400">
            ESIGN / UETA · SHA-256 Sealed
          </span>
        </div>
      </header>

      <main className="flex-1 max-w-3xl w-full mx-auto p-4 sm:p-8">
        {loading ? (
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-8 text-center text-slate-400 text-sm">
            Loading secure signature envelope…
          </div>
        ) : !envelope ? (
          <div className="bg-rose-500/10 border border-rose-500/30 rounded-2xl p-8 text-center space-y-2">
            <AlertTriangle className="w-8 h-8 text-rose-400 mx-auto" />
            <div className="font-bold text-white">Envelope Not Found</div>
            <p className="text-xs text-rose-200">{error || 'This signing link is invalid or expired.'}</p>
          </div>
        ) : (
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 sm:p-8 space-y-6 shadow-2xl">
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-800 pb-4">
              <div>
                <span className="inline-block px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 font-mono text-[10px] uppercase">
                  {envelope.document_type}
                </span>
                <h1 className="text-xl font-bold text-white mt-1.5">{envelope.document_title}</h1>
                <p className="text-xs text-slate-400 mt-1">
                  Prepared for <span className="text-slate-200 font-semibold">{envelope.signer_name}</span> ({envelope.signer_role}) · {envelope.signer_email}
                </p>
              </div>
              <span
                className={`px-3 py-1 rounded-full font-mono text-[11px] font-bold uppercase ${
                  envelope.status === 'SIGNED'
                    ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                    : 'bg-amber-500/15 text-amber-300 border border-amber-500/30'
                }`}
              >
                {envelope.status === 'SIGNED' ? 'Executed & Sealed' : 'Awaiting Signature'}
              </span>
            </div>

            {error && (
              <div className="bg-rose-500/10 border border-rose-500/30 rounded-lg px-3.5 py-2.5 text-xs text-rose-200">
                {error}
              </div>
            )}

            <div className="space-y-2">
              <div className="text-[10px] font-mono uppercase tracking-wider text-slate-400">
                Agreement Terms (Review Carefully Before Signing)
              </div>
              <div className="bg-slate-950 border border-slate-800 rounded-xl p-4 max-h-80 overflow-y-auto text-xs text-slate-200 leading-relaxed whitespace-pre-wrap">
                {envelope.document_body}
              </div>
            </div>

            {envelope.status === 'SIGNED' ? (
              <div className="bg-emerald-500/10 border border-emerald-500/30 rounded-xl p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2 text-emerald-300 font-bold text-sm">
                    <CheckCircle2 className="w-5 h-5" />
                    Agreement Executed &amp; Sealed in DealCycle
                  </div>
                  <button
                    onClick={() => openExecutedCertificate(envelope)}
                    className="px-4 py-2 rounded-lg bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Printer className="w-4 h-4" /> Download / Print Executed PDF
                  </button>
                </div>
                <div className="text-xs text-slate-300 space-y-1 font-mono">
                  <div>Signer: {envelope.signer_name} ({envelope.signer_email})</div>
                  <div>Signed At (UTC): {String(envelope.signed_at || '').slice(0, 19).replace('T', ' ')}</div>
                  <div className="break-all text-slate-400">SHA-256 Seal: {envelope.document_hash}</div>
                </div>
              </div>
            ) : (
              <div className="space-y-4 border-t border-slate-800 pt-5">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                    Full Legal Name of Signer
                  </label>
                  <input
                    value={signerName}
                    onChange={(e) => {
                      setSignerName(e.target.value);
                      if (sigMode === 'TYPED') setTypedSignature(e.target.value);
                    }}
                    placeholder="Enter your full legal name..."
                    className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-xs text-slate-100"
                  />
                </div>

                <div className="flex gap-2 text-xs">
                  <button
                    type="button"
                    onClick={() => setSigMode('TYPED')}
                    className={`flex-1 py-2 rounded-lg font-semibold cursor-pointer ${
                      sigMode === 'TYPED'
                        ? 'bg-emerald-400 text-slate-950'
                        : 'bg-slate-950 border border-slate-800 text-slate-400'
                    }`}
                  >
                    Type Signature
                  </button>
                  <button
                    type="button"
                    onClick={() => setSigMode('DRAWN')}
                    className={`flex-1 py-2 rounded-lg font-semibold cursor-pointer ${
                      sigMode === 'DRAWN'
                        ? 'bg-emerald-400 text-slate-950'
                        : 'bg-slate-950 border border-slate-800 text-slate-400'
                    }`}
                  >
                    Draw Signature
                  </button>
                </div>

                {sigMode === 'TYPED' ? (
                  <div className="space-y-2">
                    <input
                      value={typedSignature}
                      onChange={(e) => setTypedSignature(e.target.value)}
                      placeholder="Type signature..."
                      className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-xs text-slate-100"
                    />
                    <div className="bg-slate-950 border border-slate-800 rounded-xl p-5 text-center">
                      <div className="font-serif italic text-3xl text-emerald-300">
                        {typedSignature || 'Signature Preview'}
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-2">
                    <canvas
                      ref={canvasRef}
                      width={600}
                      height={140}
                      onMouseDown={startDraw}
                      onMouseMove={moveDraw}
                      onMouseUp={endDraw}
                      onMouseLeave={endDraw}
                      onTouchStart={startDraw}
                      onTouchMove={moveDraw}
                      onTouchEnd={endDraw}
                      className="w-full h-[140px] bg-slate-950 border border-slate-700 rounded-xl cursor-crosshair touch-none"
                    />
                    <div className="flex justify-between items-center text-[11px] text-slate-400">
                      <span>Draw with mouse or finger above</span>
                      <button
                        type="button"
                        onClick={clearCanvas}
                        className="text-slate-300 hover:text-white inline-flex items-center gap-1 cursor-pointer"
                      >
                        <RotateCcw className="w-3.5 h-3.5" /> Clear Pad
                      </button>
                    </div>
                  </div>
                )}

                <p className="text-[11px] text-slate-400">
                  By clicking <strong className="text-slate-200">Sign &amp; Execute Agreement</strong>, you consent to electronic signature under the U.S. ESIGN Act &amp; UETA. DealCycle permanently records your IP address, UTC timestamp, and SHA-256 cryptographic seal, and you can immediately download your executed PDF copy.
                </p>

                <button
                  type="button"
                  disabled={submitting}
                  onClick={handleSign}
                  className="w-full py-3 rounded-xl bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-bold text-sm flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  <ShieldCheck className="w-4 h-4" />
                  {submitting ? 'Sealing Agreement…' : 'Sign & Execute Agreement'}
                </button>
              </div>
            )}
          </div>
        )}
      </main>
    </div>
  );
};
