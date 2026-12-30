import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { resolveAppAsset } from '../../utils/assets';
import {
  SSN_13_BASES_LABELS,
  SSN_13_NODES,
  SSN_AUXILIARY_CIRCUITS,
} from '../../utils/gasSplashTemplate';

export interface SplashScreenProps {
  visible: boolean;
  errorMessage?: string | null;
  statusLabel?: string;
  previewMode?: boolean;
  onRetry?: () => void;
  onPreviewComplete?: () => void;
}

/**
 * Splash Screen Preloader estilo Awwwards (SSN - UFF · 13 planilhas interligadas).
 * - Fundo verde-floresta profundo (#113329), ouro/ocre (#D4A024) e off-white (#F7F6F2).
 * - Diagrama vetorial minimalista com 13 nós conectados pulsando em sequência.
 * - Contador tipográfico gigante no canto inferior direito (00% → 100%).
 * - Micro-texto técnico dinâmico no canto inferior esquerdo + barra ultra-fina na borda inferior.
 * - Ao finalizar (visible=false), acelera até 100% e executa cortina CSS clip-path.
 */
export const SplashScreen: React.FC<SplashScreenProps> = ({
  visible,
  errorMessage,
  statusLabel,
  previewMode = false,
  onRetry,
  onPreviewComplete,
}) => {
  const [mounted, setMounted] = useState(visible);
  const [leaving, setLeaving] = useState(false);
  const [progress, setProgress] = useState(previewMode ? 0 : 12);
  const [elapsedMs, setElapsedMs] = useState(0);
  const startRef = useRef<number>(typeof performance !== 'undefined' ? performance.now() : Date.now());
  const progressRef = useRef<number>(previewMode ? 0 : 12);
  const finishingRef = useRef<boolean>(false);
  const onPreviewCompleteRef = useRef(onPreviewComplete);
  onPreviewCompleteRef.current = onPreviewComplete;

  useEffect(() => {
    if (visible) {
      setMounted(true);
      setLeaving(false);
      finishingRef.current = false;
      if (previewMode) {
        progressRef.current = 0;
        setProgress(0);
        startRef.current = typeof performance !== 'undefined' ? performance.now() : Date.now();
        setElapsedMs(0);
      }
      return;
    }
    if (mounted) {
      finishingRef.current = true;
    }
  }, [visible, mounted, previewMode]);

  useEffect(() => {
    if (!mounted || errorMessage) return;

    let rafId = 0;
    let leaveTimer = 0;
    let unmountTimer = 0;
    let done = false;

    const tick = () => {
      if (done) return;
      const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
      setElapsedMs(Math.round(now - startRef.current));

      if (previewMode && !finishingRef.current) {
        const next = Math.min(92, progressRef.current + Math.max(0.55, (92 - progressRef.current) * 0.045));
        progressRef.current = next;
        setProgress(next);
        if (next >= 89) {
          finishingRef.current = true;
        }
        rafId = window.requestAnimationFrame(tick);
        return;
      }

      if (!finishingRef.current) {
        const delta = (90 - progressRef.current) * 0.04;
        const next = Math.min(90, progressRef.current + Math.max(0.18, delta));
        progressRef.current = next;
        setProgress(next);
        rafId = window.requestAnimationFrame(tick);
        return;
      }

      const next = Math.min(100, progressRef.current + Math.max(3.2, (100 - progressRef.current) * 0.34));
      progressRef.current = next;
      setProgress(next);
      if (next < 99.9) {
        rafId = window.requestAnimationFrame(tick);
        return;
      }

      done = true;
      setProgress(100);
      leaveTimer = window.setTimeout(() => {
        setLeaving(true);
        unmountTimer = window.setTimeout(() => {
          setMounted(false);
          setLeaving(false);
          if (previewMode && onPreviewCompleteRef.current) {
            onPreviewCompleteRef.current();
          }
        }, 700);
      }, previewMode ? 200 : 80);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => {
      done = true;
      window.cancelAnimationFrame(rafId);
      window.clearTimeout(leaveTimer);
      window.clearTimeout(unmountTimer);
    };
  }, [mounted, errorMessage, previewMode]);

  if (!mounted) return null;

  const clamped = Math.max(0, Math.min(100, progress));
  const intPct = Math.floor(clamped);
  const pctFormatted = intPct < 10 ? `0${intPct}` : String(intPct);
  const activeCount = Math.max(1, Math.min(13, Math.ceil((clamped / 100) * 13)));
  const activeLabel = SSN_13_BASES_LABELS[activeCount - 1] || SSN_13_BASES_LABELS[12];
  const baseIdxStr = activeCount < 10 ? `0${activeCount}` : String(activeCount);
  const statusText =
    statusLabel ||
    (clamped >= 100
      ? 'BASE 13/13 SINCRONIZADA • ABRINDO PAINEL SSN...'
      : `SINCRONIZANDO BASE ${baseIdxStr}/13 • ${activeLabel}...`);

  const overlay = (
    <div
      id={previewMode ? 'ssn-preview-splash' : 'ssn-react-splash'}
      role="status"
      aria-live="polite"
      aria-label={errorMessage ? 'Erro ao carregar Departamento SSN' : 'Carregando Departamento SSN'}
      className={`ssn-aww-splash fixed inset-0 z-[9999] flex flex-col justify-between overflow-hidden ${
        leaving ? 'is-leaving' : ''
      }`}
    >
      {/* Centro: Diagrama vetorial de 13 nós + emblema SSN */}
      <div className="relative flex-1 flex flex-col items-center justify-center px-5 pt-8 pb-4">
        <div className="relative w-[min(92vw,920px)] aspect-[920/380] flex items-center justify-center">
          <svg
            className="absolute inset-0 w-full h-full overflow-visible"
            viewBox="0 0 920 380"
            preserveAspectRatio="xMidYMid meet"
            aria-hidden="true"
          >
            {SSN_AUXILIARY_CIRCUITS.map((d, idx) => (
              <path
                key={`aux-${idx}`}
                d={d}
                fill="none"
                stroke="rgba(143, 189, 159, 0.22)"
                strokeWidth="1.1"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            ))}
            {SSN_13_NODES.map((node) => {
              const isActive = node.index <= activeCount;
              const isPulse = node.index === activeCount && clamped < 100 && !errorMessage;
              return (
                <g key={node.index}>
                  <path
                    d={node.path}
                    className={`ssn-aww-line ${isActive ? 'is-active' : ''}`}
                  />
                  <circle
                    cx={node.cx}
                    cy={node.cy}
                    r="9"
                    className={`ssn-aww-ring ${isPulse ? 'is-pulse' : ''}`}
                  />
                  <circle
                    cx={node.cx}
                    cy={node.cy}
                    r="3.8"
                    className={`ssn-aww-dot ${isActive ? 'is-active' : ''}`}
                  />
                </g>
              );
            })}
          </svg>

          <div
            className="relative z-10 w-[clamp(108px,16vw,152px)] h-[clamp(108px,16vw,152px)] rounded-full border border-[#D4A024]/65 bg-[#113329]/90 flex items-center justify-center overflow-hidden p-2 shadow-[0_0_0_12px_rgba(212,160,36,0.06)]"
            aria-hidden="true"
          >
            <img
              src={resolveAppAsset('ssn_crest_seal')}
              alt=""
              className="w-full h-full object-contain rounded-full"
            />
          </div>
        </div>

        <div className="relative z-10 mt-2 text-center">
          <div className="text-[clamp(30px,4.5vw,46px)] font-extrabold tracking-[0.06em] leading-none text-[#F7F6F2]">
            SSN
          </div>
          <div className="mt-1.5 text-[11px] font-semibold tracking-[0.2em] uppercase text-[#F7F6F2]/70">
            Departamento de Serviço Social · UFF
          </div>
        </div>

        {errorMessage && (
          <div
            role="alert"
            className="relative z-10 mt-4 w-full max-w-md rounded-xl border border-red-300/45 bg-red-950/45 px-4 py-3 text-left text-xs text-red-100 space-y-2.5"
          >
            <div className="font-bold text-red-200">
              Não foi possível carregar os dados iniciais
            </div>
            <p className="leading-relaxed break-words">{errorMessage}</p>
            <div className="flex justify-center pt-0.5">
              <button
                type="button"
                onClick={onRetry}
                className="ssn-btn-press inline-flex items-center justify-center h-8 px-4 rounded-lg bg-[#D4A024] text-[#113329] text-xs font-bold cursor-pointer"
              >
                Tentar de novo
              </button>
            </div>
          </div>
        )}

        {previewMode && !leaving && (
          <button
            type="button"
            onClick={() => {
              finishingRef.current = true;
            }}
            className="absolute top-4 right-5 z-20 px-3 py-1.5 rounded-lg border border-[#F7F6F2]/25 bg-[#0B221B]/70 text-[11px] font-semibold text-[#F7F6F2] hover:border-[#D4A024] cursor-pointer"
          >
            Concluir prévia
          </button>
        )}
      </div>

      {/* HUD inferior: Micro-texto + 13 pontos à esquerda · Contador gigante à direita */}
      <div className="relative z-10 flex flex-col sm:flex-row sm:items-end justify-between gap-4 px-5 sm:px-10 pb-6 pt-3">
        <div className="max-w-xl min-w-0">
          <div className="flex items-center gap-1.5 mb-2.5" aria-hidden="true">
            {SSN_13_BASES_LABELS.map((_, idx) => {
              const active = idx + 1 <= activeCount;
              return (
                <span
                  key={idx}
                  className={`h-1.5 w-1.5 rounded-full transition-all duration-200 ${
                    active ? 'bg-[#D4A024] scale-125' : 'bg-[#F7F6F2]/20'
                  }`}
                />
              );
            })}
          </div>
          <div className="font-mono-code text-[10.5px] sm:text-xs font-semibold tracking-[0.1em] uppercase text-[#F7F6F2] truncate">
            {statusText}
          </div>
          <div className="font-mono-code mt-1 text-[10px] tracking-[0.08em] uppercase text-[#F7F6F2]/55 tabular-nums">
            13 Planilhas Interligadas · Retroalimentação Ativa · {elapsedMs}ms
          </div>
        </div>

        <div className="text-right shrink-0">
          <div className="text-[10px] font-semibold tracking-[0.18em] uppercase text-[#F7F6F2]/58 mb-1">
            Carregando / Loading
          </div>
          <div className="text-[clamp(52px,9.5vw,122px)] font-extrabold leading-[0.86] tracking-[-0.04em] tabular-nums text-[#F7F6F2]">
            {pctFormatted}
            <span className="text-[#D4A024] text-[0.52em] align-top ml-0.5">%</span>
          </div>
        </div>
      </div>

      {/* Barra ultra-fina dourada rente à borda inferior */}
      <div className="relative h-[3px] w-full bg-[#F7F6F2]/10">
        <div
          className="ssn-aww-bar-fill relative h-full bg-gradient-to-r from-[#D4A024]/70 to-[#D4A024]"
          style={{ width: `${clamped.toFixed(1)}%` }}
        />
      </div>
    </div>
  );

  if (typeof document !== 'undefined' && document.body) {
    return createPortal(overlay, document.body);
  }
  return overlay;
};
