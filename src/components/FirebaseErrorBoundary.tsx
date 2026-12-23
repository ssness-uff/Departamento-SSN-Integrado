import React from 'react';
import { AlertTriangle, RotateCw } from 'lucide-react';
import firebaseConfig from '../../firebase-applet-config.json';

interface FirebaseErrorBoundaryState {
  hasError: boolean;
  message: string;
  quotaUpgradeUrl?: string;
}

export class FirebaseErrorBoundary extends React.Component<
  { children: React.ReactNode },
  FirebaseErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: unknown): FirebaseErrorBoundaryState {
    const raw = error instanceof Error ? error.message : String(error);
    let parsedMessage = raw;
    let isQuota = raw.includes('Quota exceeded');

    try {
      const json = JSON.parse(raw) as { error?: string; operationType?: string; path?: string };
      if (json && typeof json.error === 'string') {
        isQuota = json.error.includes('Quota exceeded');
        parsedMessage = isQuota
          ? 'Limite diário gratuito do Cloud Firestore atingido. A cota é renovada diariamente à meia-noite (horário do Pacífico).'
          : `Operação Firestore (${json.operationType || 'acesso'} em ${json.path || 'coleção'}) bloqueada: ${json.error}`;
      }
    } catch {
      // Non-JSON error message
    }

    const quotaUpgradeUrl = isQuota
      ? `https://console.firebase.google.com/project/${firebaseConfig.projectId}/firestore/databases/${firebaseConfig.firestoreDatabaseId}/data?openUpgradeDialog=true`
      : undefined;

    return {
      hasError: true,
      message: parsedMessage || 'Erro inesperado ao sincronizar com o Cloud Firestore.',
      quotaUpgradeUrl,
    };
  }

  componentDidCatch(error: unknown, info: React.ErrorInfo): void {
    console.error('FirebaseErrorBoundary caught:', error, info.componentStack);
  }

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F4F6F3] p-6 text-[#1A241E]">
        <div className="max-w-lg w-full rounded-2xl border border-[#CFD8CC] bg-white shadow-xl p-6 space-y-4">
          <div className="flex items-center gap-3 text-[#8C1D18]">
            <AlertTriangle className="w-6 h-6 shrink-0" />
            <h1 className="text-lg font-bold font-serif-editorial">
              Falha na Sincronização em Nuvem (Firestore)
            </h1>
          </div>
          <p className="text-sm text-[#4A5D4D] leading-relaxed">{this.state.message}</p>
          {this.state.quotaUpgradeUrl && (
            <a
              href={this.state.quotaUpgradeUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-block text-xs font-semibold text-[var(--accent-text)] underline"
            >
              Abrir console do Firestore para detalhes de cota
            </a>
          )}
          <div className="pt-2 flex justify-end">
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="inline-flex items-center gap-2 rounded-lg bg-[var(--brand)] hover:bg-[var(--brand-2)] text-white px-4 py-2 text-xs font-semibold cursor-pointer"
            >
              <RotateCw className="w-3.5 h-3.5" />
              <span>Recarregar Aplicação</span>
            </button>
          </div>
        </div>
      </div>
    );
  }
}
