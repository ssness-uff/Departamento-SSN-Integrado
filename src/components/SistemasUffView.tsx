import React, { useMemo, useState } from 'react';
import {
  BarChart3,
  Briefcase,
  Building2,
  CalendarDays,
  Edit3,
  ExternalLink,
  FileSignature,
  FolderOpen,
  FolderTree,
  GraduationCap,
  IdCard,
  MailOpen,
  Megaphone,
  Monitor,
  Newspaper,
  Plane,
  Plus,
  Receipt,
  Search,
  Target,
  Timer,
  Trash2,
  Users,
  Wrench,
  X,
} from 'lucide-react';
import { SistemasUffLink, UnifiedOperationsState } from '../domain/types';
import { sanitizeHttpUrl } from '../utils/security';

interface SistemasUffViewProps {
  state: UnifiedOperationsState;
  onCommitState: (
    updater: (prev: UnifiedOperationsState) => UnifiedOperationsState,
    toastMsg?: string
  ) => void;
}

const renderLinkIcon = (fa: string) => {
  switch (fa) {
    case 'fa-folder-tree':
      return <FolderTree className="w-5 h-5" />;
    case 'fa-folder-open':
      return <FolderOpen className="w-5 h-5" />;
    case 'fa-envelope-open':
      return <MailOpen className="w-5 h-5" />;
    case 'fa-newspaper':
      return <Newspaper className="w-5 h-5" />;
    case 'fa-screwdriver-wrench':
      return <Wrench className="w-5 h-5" />;
    case 'fa-id-card':
      return <IdCard className="w-5 h-5" />;
    case 'fa-calendar-days':
      return <CalendarDays className="w-5 h-5" />;
    case 'fa-desktop':
      return <Monitor className="w-5 h-5" />;
    case 'fa-file-signature':
      return <FileSignature className="w-5 h-5" />;
    case 'fa-plane-departure':
      return <Plane className="w-5 h-5" />;
    case 'fa-suitcase-rolling':
      return <Briefcase className="w-5 h-5" />;
    case 'fa-bullseye':
      return <Target className="w-5 h-5" />;
    case 'fa-chart-simple':
      return <BarChart3 className="w-5 h-5" />;
    case 'fa-bullhorn':
      return <Megaphone className="w-5 h-5" />;
    case 'fa-receipt':
      return <Receipt className="w-5 h-5" />;
    case 'fa-stopwatch':
      return <Timer className="w-5 h-5" />;
    case 'fa-graduation-cap':
      return <GraduationCap className="w-5 h-5" />;
    case 'fa-building-columns':
      return <Building2 className="w-5 h-5" />;
    case 'fa-users-gear':
      return <Users className="w-5 h-5" />;
    default:
      return <ExternalLink className="w-5 h-5" />;
  }
};

export const SistemasUffView: React.FC<SistemasUffViewProps> = ({ state, onCommitState }) => {
  const links = state.sistemasUffLinks || [];
  const [search, setSearch] = useState('');
  const [catFilter, setCatFilter] = useState('Todas');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [urlError, setUrlError] = useState<string | null>(null);
  const [form, setForm] = useState<Omit<SistemasUffLink, 'id'>>({
    cat: 'Sistemas UFF',
    fa: 'fa-building-columns',
    titulo: '',
    freq: 'Contínuo',
    desc: '',
    status: 'on',
    link: 'https://',
  });

  const categories = useMemo(() => {
    const s = new Set<string>(links.map((l) => l.cat));
    return ['Todas', ...Array.from(s)];
  }, [links]);

  const filteredLinks = useMemo(() => {
    const q = search.trim().toLowerCase();
    return links.filter((item) => {
      if (catFilter !== 'Todas' && item.cat !== catFilter) return false;
      if (!q) return true;
      return `${item.titulo} ${item.desc} ${item.cat} ${item.link}`.toLowerCase().includes(q);
    });
  }, [links, catFilter, search]);

  const handleOpenNew = () => {
    setEditingId(null);
    setUrlError(null);
    setForm({
      cat: 'Sistemas UFF',
      fa: 'fa-building-columns',
      titulo: '',
      freq: 'Contínuo',
      desc: '',
      status: 'on',
      link: 'https://',
    });
    setModalOpen(true);
  };

  const handleOpenEdit = (item: SistemasUffLink) => {
    setEditingId(item.id);
    setUrlError(null);
    setForm({
      cat: item.cat,
      fa: item.fa,
      titulo: item.titulo,
      freq: item.freq,
      desc: item.desc,
      status: item.status,
      link: item.link,
    });
    setModalOpen(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.titulo.trim() || !form.link.trim()) return;
    const safeLink = sanitizeHttpUrl(form.link, '');
    if (!safeLink) {
      setUrlError('Informe uma URL válida começando com https:// ou http://.');
      return;
    }
    setUrlError(null);
    const payload = { ...form, titulo: form.titulo.trim(), link: safeLink };
    onCommitState((prev) => {
      const list = prev.sistemasUffLinks || [];
      if (editingId) {
        return {
          ...prev,
          sistemasUffLinks: list.map((x) => (x.id === editingId ? { ...payload, id: editingId } : x)),
        };
      }
      const created: SistemasUffLink = {
        ...payload,
        id: `UFF-${Date.now()}`,
      };
      return {
        ...prev,
        sistemasUffLinks: [...list, created],
      };
    }, editingId ? `Link "${payload.titulo}" atualizado.` : `Link "${payload.titulo}" adicionado.`);
    setModalOpen(false);
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="rounded-xl border border-[var(--hairline)] bg-[var(--paper-1)] p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-serif-editorial text-lg font-semibold text-[var(--ink-0)]">
            Sistemas UFF &amp; Links Úteis do Departamento
          </h2>
          <p className="text-xs text-[var(--ink-2)]">
            Portal centralizado com os acessos institucionais da UFF, Drive Departamental, SEI, SCDP e páginas utilizadas pelo SSN.
          </p>
        </div>

        <button
          type="button"
          onClick={handleOpenNew}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-[var(--brand)] text-white hover:bg-[var(--brand-2)] cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Adicionar Link UFF</span>
        </button>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative flex-1 min-w-[240px]">
          <Search className="w-3.5 h-3.5 text-[var(--ink-2)] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            aria-label="Buscar sistemas ou links UFF"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filtrar por nome do sistema, serviço ou URL..."
            className="w-full rounded-lg border border-[var(--hairline)] bg-[var(--paper-1)] pl-8 pr-3 py-2 text-xs"
          />
        </div>

        <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-[var(--paper-1)] border border-[var(--hairline)]">
          {categories.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCatFilter(cat)}
              className={`px-2.5 py-1 text-xs font-semibold rounded-md cursor-pointer ${
                catFilter === cat ? 'bg-[var(--brand)] text-white' : 'text-[var(--ink-2)]'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      {/* Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {filteredLinks.map((item) => (
          <div
            key={item.id}
            className="rounded-xl border border-[var(--hairline)] bg-[var(--paper-1)] p-4 flex flex-col justify-between gap-3 hover:border-[var(--brand)]/50 transition-colors"
          >
            <div className="space-y-2.5">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="p-2 rounded-lg bg-[var(--brand)]/10 text-[var(--accent-text)] dark:text-[var(--accent-text)] shrink-0">
                    {renderLinkIcon(item.fa)}
                  </div>
                  <div className="min-w-0">
                    <div className="text-[11px] font-semibold text-[#3F7A2E] dark:text-[var(--accent-text)] truncate">
                      {item.cat} · {item.freq}
                    </div>
                    <h3 className="text-sm font-semibold text-[var(--ink-0)] leading-snug">
                      {item.titulo}
                    </h3>
                  </div>
                </div>
                <span
                  className={`px-2 py-0.5 rounded text-[10px] font-semibold shrink-0 ${
                    item.status === 'on'
                      ? 'bg-[var(--brand)]/10 text-[var(--accent-text)] dark:text-[var(--accent-text)]'
                      : 'bg-[var(--gold-soft)] text-[var(--gold-ink)]'
                  }`}
                >
                  {item.status === 'on' ? 'Ativo' : 'Em breve'}
                </span>
              </div>

              <p className="text-xs text-[var(--ink-2)] leading-relaxed">{item.desc}</p>
              <div className="text-[11px] font-mono-code text-[var(--ink-2)] truncate">
                {item.link}
              </div>
            </div>

            <div className="flex items-center justify-between gap-2 pt-2 border-t border-[var(--hairline)]">
              <a
                href={sanitizeHttpUrl(item.link, '#')}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-[var(--brand)] text-white hover:bg-[var(--brand-2)]"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>Acessar Página</span>
              </a>

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => handleOpenEdit(item)}
                  aria-label={`Editar ${item.titulo}`}
                  className="p-1.5 rounded-md border border-[var(--hairline)] text-[var(--ink-2)] hover:bg-[var(--paper-2)] cursor-pointer"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onCommitState(
                      (prev) => ({
                        ...prev,
                        sistemasUffLinks: (prev.sistemasUffLinks || []).filter(
                          (x) => x.id !== item.id
                        ),
                      }),
                      `Link "${item.titulo}" removido.`
                    )
                  }
                  aria-label={`Remover ${item.titulo}`}
                  className="p-1.5 rounded-md text-[#B91C1C] hover:bg-red-500/10 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Add/Edit Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <form
            onSubmit={handleSave}
            className="w-full max-w-md rounded-xl border border-[var(--hairline)] bg-[var(--paper-1)] p-5 space-y-3 shadow-xl text-xs"
          >
            <div className="flex items-center justify-between">
              <h4 className="font-serif-editorial text-base font-semibold text-[var(--ink-0)]">
                {editingId ? 'Editar Link UFF' : 'Novo Link / Sistema UFF'}
              </h4>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Fechar modal"
                className="p-1 rounded-md border border-[var(--hairline)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div>
              <label className="block font-semibold mb-1">Título do Sistema / Página</label>
              <input
                type="text"
                required
                value={form.titulo}
                onChange={(e) => setForm((f) => ({ ...f, titulo: e.target.value }))}
                placeholder="Ex.: IdUFF · Portal do Servidor"
                className="w-full rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] px-3 py-1.5"
              />
            </div>

            <div>
              <label className="block font-semibold mb-1">URL Completa (https://...)</label>
              <input
                type="url"
                required
                value={form.link}
                onChange={(e) => {
                  setUrlError(null);
                  setForm((f) => ({ ...f, link: e.target.value }));
                }}
                placeholder="https://app.uff.br/..."
                className="w-full rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] px-3 py-1.5 font-mono-code"
              />
              {urlError && (
                <p className="mt-1 text-[11px] font-semibold text-[#B91C1C] dark:text-[#FCA5A5]">
                  {urlError}
                </p>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block font-semibold mb-1">Categoria</label>
                <input
                  type="text"
                  value={form.cat}
                  onChange={(e) => setForm((f) => ({ ...f, cat: e.target.value }))}
                  className="w-full rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] px-3 py-1.5"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Frequência</label>
                <input
                  type="text"
                  value={form.freq}
                  onChange={(e) => setForm((f) => ({ ...f, freq: e.target.value }))}
                  className="w-full rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] px-3 py-1.5"
                />
              </div>
            </div>

            <div>
              <label className="block font-semibold mb-1">Descrição</label>
              <textarea
                rows={2}
                value={form.desc}
                onChange={(e) => setForm((f) => ({ ...f, desc: e.target.value }))}
                placeholder="Finalidade institucional e rotina de uso no departamento..."
                className="w-full rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] p-2.5"
              />
            </div>

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="px-3 py-1.5 rounded-lg border border-[var(--hairline)] cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="px-4 py-1.5 rounded-lg bg-[var(--brand)] text-white font-semibold cursor-pointer"
              >
                Salvar Link
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
