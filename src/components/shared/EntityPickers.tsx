import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { ChevronDown, Search, X } from 'lucide-react';
import { DisciplinaCatalogo, DocenteRegistro } from '../../domain/types';
import { chaveNormalizada, isDisciplinaOcultaTcc, toCodCompleto } from '../../domain/normalization';

interface DocenteSelectFieldProps {
  value: string;
  onChange: (value: string) => void;
  docentes: DocenteRegistro[];
  label?: string;
  placeholder?: string;
  includeSemDocente?: boolean;
  allowCustom?: boolean;
  allowCoDocencia?: boolean;
  onlyEfetivos?: boolean;
  includeInativos?: boolean;
  className?: string;
  compact?: boolean;
  required?: boolean;
  disabled?: boolean;
  extraOptions?: string[];
  showSiape?: boolean;
}

export const DocenteSelectField: React.FC<DocenteSelectFieldProps> = ({
  value,
  onChange,
  docentes,
  label,
  placeholder = 'Buscar ou selecionar docente...',
  includeSemDocente = false,
  allowCustom = true,
  allowCoDocencia = false,
  onlyEfetivos = false,
  includeInativos = true,
  className = '',
  compact = false,
  required = false,
  disabled = false,
  extraOptions = [],
  showSiape = false,
}) => {
  const { ativos, inativos, knownMap } = useMemo(() => {
    const filtered = docentes.filter((d) => (!onlyEfetivos || d.vinculo === 'efetivo'));
    const sorted = [...filtered].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
    const act = sorted.filter((d) => d.ativo);
    const inact = includeInativos ? sorted.filter((d) => !d.ativo) : [];
    const map = new Map<string, string>();
    for (const d of sorted) map.set(chaveNormalizada(d.nome), d.nome);
    for (const ex of extraOptions) map.set(chaveNormalizada(ex), ex);
    return { ativos: act, inativos: inact, knownMap: map };
  }, [docentes, onlyEfetivos, includeInativos, extraOptions]);

  const trimmedVal = (value || '').trim();
  const isKnownExact =
    !trimmedVal ||
    (includeSemDocente && /^sem docente$/i.test(trimmedVal)) ||
    knownMap.has(chaveNormalizada(trimmedVal));

  const [manualMode, setManualMode] = useState<boolean>(() => allowCustom && !isKnownExact);
  const [coDocentePick, setCoDocentePick] = useState<string>('');
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const baseId = useId();
  const [activeIdx, setActiveIdx] = useState(0);
  const boxRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const listRef = useRef<HTMLUListElement>(null);

  useEffect(() => {
    if (!trimmedVal) return;
    if (allowCustom && !isKnownExact) {
      setManualMode(true);
    }
  }, [trimmedVal, isKnownExact, allowCustom]);

  useEffect(() => {
    if (!open) return;
    const onDocClick = (e: MouseEvent) => {
      if (boxRef.current && !boxRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, [open]);

  const canonicalValue = useMemo(() => {
    if (!trimmedVal) return '';
    if (includeSemDocente && /^sem docente$/i.test(trimmedVal)) return 'Sem docente';
    return knownMap.get(chaveNormalizada(trimmedVal)) || trimmedVal;
  }, [trimmedVal, knownMap, includeSemDocente]);

  const options = useMemo(() => {
    const list: Array<{ value: string; label: string; group: string; muted?: boolean }> = [];
    if (includeSemDocente) {
      list.push({ value: 'Sem docente', label: 'Sem docente (a definir)', group: 'Geral' });
    }
    for (const ex of extraOptions) {
      list.push({ value: ex, label: ex, group: 'Opções Rápidas' });
    }
    for (const d of ativos) {
      const suffix = `${showSiape && d.siape ? ` - SIAPE ${d.siape}` : ''}${
        d.vinculo === 'substituto' ? ' (Substituto)' : showSiape ? ' (Docente)' : ''
      }`;
      list.push({ value: d.nome, label: `${d.nome}${suffix}`, group: 'Docentes Ativos' });
    }
    for (const d of inativos) {
      list.push({
        value: d.nome,
        label: `${d.nome}${showSiape && d.siape ? ` - SIAPE ${d.siape}` : ''} (Inativo)`,
        group: 'Inativos / Encerrados',
        muted: true,
      });
    }
    const q = chaveNormalizada(search);
    if (!q) return list;
    return list.filter((it) => chaveNormalizada(it.label).includes(q));
  }, [includeSemDocente, extraOptions, ativos, inativos, showSiape, search]);

  useEffect(() => {
    setActiveIdx(0);
  }, [search, open]);

  useEffect(() => {
    if (!open || !listRef.current) return;
    const el = listRef.current.querySelector(`[data-option-idx="${activeIdx}"]`) as HTMLElement | null;
    if (el) el.scrollIntoView({ block: 'nearest' });
  }, [activeIdx, open]);

  const inputPad = compact ? 'px-2.5 py-1.5 text-xs' : 'px-3 py-2 text-sm';

  const commitPick = (picked: string) => {
    onChange(picked);
    setOpen(false);
    setSearch('');
    requestAnimationFrame(() => triggerRef.current?.focus());
  };

  const handleComboKeyDown = (e: React.KeyboardEvent) => {
    if (!open && (e.key === 'ArrowDown' || e.key === 'Enter' || e.key === ' ')) {
      e.preventDefault();
      setOpen(true);
      return;
    }
    if (!open) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      setOpen(false);
      requestAnimationFrame(() => triggerRef.current?.focus());
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIdx((i) => Math.min(Math.max(0, options.length - 1), i + 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIdx((i) => Math.max(0, i - 1));
    } else if (e.key === 'Enter' && options[activeIdx]) {
      e.preventDefault();
      commitPick(options[activeIdx].value);
    }
  };

  return (
    <div className={className} ref={boxRef}>
      {label && (
        <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1">
          {label}
          {required ? ' *' : ''}
        </label>
      )}

      {!manualMode ? (
        <div className="space-y-1.5 relative">
          <button
            ref={triggerRef}
            type="button"
            disabled={disabled}
            aria-haspopup="listbox"
            aria-expanded={open}
            aria-controls={open ? `${baseId}-list` : undefined}
            aria-activedescendant={open && options[activeIdx] ? `${baseId}-opt-${activeIdx}` : undefined}
            onClick={() => setOpen((o) => !o)}
            onKeyDown={handleComboKeyDown}
            className={`w-full flex items-center justify-between gap-2 rounded-lg border border-[var(--line-2)] bg-[var(--layer-raised)] text-left text-[var(--ink-0)] outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand)]/40 cursor-pointer disabled:opacity-60 ssn-btn-press ${inputPad}`}
          >
            <span className={`truncate ${canonicalValue ? 'text-[var(--ink-0)] font-medium' : 'text-[var(--ink-3)]'}`}>
              {canonicalValue || placeholder}
            </span>
            <ChevronDown className={`w-3.5 h-3.5 shrink-0 text-[var(--ink-2)] transition-transform duration-150 ${open ? 'rotate-180' : ''}`} />
          </button>

          {open && !disabled && (
            <div className="absolute left-0 right-0 top-full mt-1 z-50 rounded-xl border border-[var(--line-2)] bg-[var(--layer-raised)] ssn-menu-pop overflow-hidden">
              <div className="p-2 border-b border-[var(--line-1)] bg-[var(--layer-base)] flex items-center gap-1.5">
                <Search className="w-3.5 h-3.5 text-[var(--ink-2)] shrink-0" />
                <input
                  type="text"
                  autoFocus
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  onKeyDown={handleComboKeyDown}
                  placeholder="Filtrar docente (↑/↓ Enter Esc)..."
                  aria-label="Filtrar docente"
                  aria-controls={`${baseId}-list`}
                  aria-activedescendant={options[activeIdx] ? `${baseId}-opt-${activeIdx}` : undefined}
                  className="w-full bg-transparent text-xs text-[var(--ink-0)] outline-none"
                />
                {search && (
                  <button
                    type="button"
                    aria-label="Limpar busca"
                    onClick={() => setSearch('')}
                    className="p-0.5 text-[var(--ink-2)] hover:text-[var(--ink-0)] cursor-pointer"
                  >
                    <X className="w-3 h-3" />
                  </button>
                )}
              </div>
              <ul id={`${baseId}-list`} ref={listRef} role="listbox" className="max-h-56 overflow-y-auto py-1 text-xs">
                {options.length === 0 && (
                  <li className="px-3 py-2 text-[var(--ink-2)]">Nenhum docente encontrado.</li>
                )}
                {options.map((opt, idx) => {
                  const isSel = opt.value === canonicalValue;
                  const isAct = idx === activeIdx;
                  const showGroup = idx === 0 || options[idx - 1].group !== opt.group;
                  return (
                    <React.Fragment key={`${opt.group}-${opt.value}-${idx}`}>
                      {showGroup && (
                        <li className="px-3 pt-2 pb-1 text-[10px] font-bold uppercase tracking-wider text-[var(--ink-3)]">
                          {opt.group}
                        </li>
                      )}
                      <li
                        id={`${baseId}-opt-${idx}`}
                        data-option-idx={idx}
                        role="option"
                        aria-selected={isSel}
                        onMouseEnter={() => setActiveIdx(idx)}
                        onClick={() => commitPick(opt.value)}
                        className={`px-3 py-1.5 cursor-pointer flex items-center justify-between gap-2 ${
                          isAct
                            ? 'bg-[var(--brand-soft)] text-[var(--brand-2)] dark:text-white'
                            : isSel
                            ? 'bg-[var(--paper-2)] font-semibold text-[var(--ink-0)]'
                            : opt.muted
                            ? 'text-[var(--ink-2)]'
                            : 'text-[var(--ink-0)]'
                        }`}
                      >
                        <span className="truncate">{opt.label}</span>
                        {isSel && <span className="text-[10px] font-bold text-[var(--brand)]">Atual</span>}
                      </li>
                    </React.Fragment>
                  );
                })}
                {allowCustom && (
                  <li className="border-t border-[var(--line-1)] mt-1 pt-1 px-2 pb-1">
                    <button
                      type="button"
                      onClick={() => {
                        setOpen(false);
                        setManualMode(true);
                      }}
                      className="w-full text-left px-2 py-1.5 rounded-lg text-[11px] font-semibold text-[var(--brand)] hover:bg-[var(--brand-soft)] cursor-pointer"
                    >
                      Outro / Digitar manualmente (ou co-docência)...
                    </button>
                  </li>
                )}
              </ul>
            </div>
          )}

          {allowCoDocencia && !disabled && (
            <div className="flex items-center gap-1.5">
              <select
                value={coDocentePick}
                onChange={(e) => {
                  const picked = e.target.value;
                  setCoDocentePick('');
                  if (!picked) return;
                  const base = trimmedVal && !/^sem docente$/i.test(trimmedVal) ? trimmedVal : '';
                  const next = base ? `${base} / ${picked}` : picked;
                  onChange(next);
                  setManualMode(true);
                }}
                className="flex-1 rounded-lg border border-dashed border-[var(--line-2)] bg-[var(--paper-0)] text-[11px] px-2.5 py-1 text-[var(--ink-1)]"
              >
                <option value="">+ Adicionar co-docente ( / )...</option>
                {ativos.map((d) => (
                  <option key={`co-${d.id}`} value={d.nome}>
                    / {d.nome}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-1.5">
          <div className="flex items-center gap-1.5">
            <input
              type="text"
              value={value}
              disabled={disabled}
              required={required}
              onChange={(e) => onChange(e.target.value)}
              placeholder="Digite o(s) nome(s) — separe co-docência com /"
              className={`flex-1 min-w-0 rounded-lg border border-[var(--line-2)] bg-[var(--layer-raised)] text-[var(--ink-0)] outline-none focus:ring-2 focus:ring-[var(--brand)]/35 ${inputPad}`}
            />
            <button
              type="button"
              onClick={() => setManualMode(false)}
              className="ssn-btn-secondary ssn-btn-press px-2.5 py-1.5 rounded-lg text-[11px] font-semibold text-[var(--accent-text)] shrink-0 cursor-pointer"
              title="Selecionar na lista buscável de docentes"
            >
              Lista
            </button>
          </div>
          {allowCoDocencia && !disabled && (
            <select
              value={coDocentePick}
              onChange={(e) => {
                const picked = e.target.value;
                setCoDocentePick('');
                if (!picked) return;
                const base = value.trim();
                onChange(base ? `${base} / ${picked}` : picked);
              }}
              className="w-full rounded-lg border border-dashed border-[var(--line-2)] bg-[var(--paper-0)] text-[11px] px-2.5 py-1 text-[var(--ink-1)]"
            >
              <option value="">+ Acrescentar docente da lista (co-docência)...</option>
              {ativos.map((d) => (
                <option key={`co-man-${d.id}`} value={d.nome}>
                  / {d.nome}
                </option>
              ))}
            </select>
          )}
        </div>
      )}
    </div>
  );
};

interface DisciplinaAutocompleteFieldProps {
  codigo: string;
  nome: string;
  onSelectDisciplina: (codigo: string, nome: string, disc?: DisciplinaCatalogo) => void;
  disciplinas: DisciplinaCatalogo[];
  hideTcc?: boolean;
  allowManualEdit?: boolean;
  compact?: boolean;
  label?: string;
  className?: string;
}

export const DisciplinaAutocompleteField: React.FC<DisciplinaAutocompleteFieldProps> = ({
  codigo,
  nome,
  onSelectDisciplina,
  disciplinas,
  hideTcc = true,
  allowManualEdit = true,
  compact = false,
  label = 'Disciplina / Atividade (Código — Nome)',
  className = '',
}) => {
  const baseId = useId();
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [activeIdx, setActiveIdx] = useState(0);
  const boxRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const listRef = useRef<HTMLUListElement>(null);

  const visiveis = useMemo(() => {
    const base = hideTcc
      ? disciplinas.filter((d) => !isDisciplinaOcultaTcc(d.codigo))
      : disciplinas;
    return [...base].sort((a, b) => a.codigo.localeCompare(b.codigo, 'pt-BR'));
  }, [disciplinas, hideTcc]);

  const filtered = useMemo(() => {
    const q = chaveNormalizada(search);
    if (!q) return visiveis;
    return visiveis.filter((d) =>
      chaveNormalizada(`${d.codigo} ${d.nome}`).includes(q)
    );
  }, [visiveis, search]);

  useEffect(() => {
    setActiveIdx(0);
  }, [search, open]);

  useEffect(() => {
    if (!open || !listRef.current) return;
    const el = listRef.current.querySelector(`[data-option-idx="${activeIdx}"]`) as HTMLElement | null;
    if (el) el.scrollIntoView({ block: 'nearest' });
  }, [activeIdx, open]);

  useEffect(() => {
    if (!open) return;
    const onDocClick = (e: MouseEvent) => {
      if (boxRef.current && !boxRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, [open]);

  const normalizedCod = toCodCompleto(codigo);
  const selectedMatch = visiveis.find(
    (d) => toCodCompleto(d.codigo) === normalizedCod || d.codigo === codigo
  );
  const inputPad = compact ? 'px-2.5 py-1.5 text-xs' : 'px-3 py-2 text-sm';

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (!open && (e.key === 'ArrowDown' || e.key === 'Enter' || e.key === ' ')) {
      e.preventDefault();
      setOpen(true);
      return;
    }
    if (!open) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      setOpen(false);
      requestAnimationFrame(() => triggerRef.current?.focus());
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIdx((i) => Math.min(Math.max(0, filtered.length - 1), i + 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIdx((i) => Math.max(0, i - 1));
    } else if (e.key === 'Enter' && filtered[activeIdx]) {
      e.preventDefault();
      const found = filtered[activeIdx];
      onSelectDisciplina(found.codigo, found.nome, found);
      setOpen(false);
      setSearch('');
      requestAnimationFrame(() => triggerRef.current?.focus());
    }
  };

  return (
    <div className={className} ref={boxRef}>
      {label && (
        <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1">
          {label}
        </label>
      )}
      <div className="relative">
        <button
          ref={triggerRef}
          type="button"
          aria-haspopup="listbox"
          aria-expanded={open}
          aria-controls={open ? `${baseId}-list` : undefined}
          aria-activedescendant={open && filtered[activeIdx] ? `${baseId}-opt-${activeIdx}` : undefined}
          onClick={() => setOpen((o) => !o)}
          onKeyDown={handleKeyDown}
          className={`w-full flex items-center justify-between gap-2 rounded-lg border border-[var(--line-2)] bg-[var(--layer-raised)] text-left text-[var(--ink-0)] outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand)]/40 cursor-pointer ssn-btn-press ${inputPad}`}
        >
          <span className="truncate">
            {selectedMatch
              ? `${selectedMatch.codigo} — ${selectedMatch.nome} (${selectedMatch.chSemanal}h)`
              : codigo
              ? `${codigo} — ${nome || 'Sem nome'}`
              : 'Buscar ou selecionar disciplina (Código — Nome)...'}
          </span>
          <ChevronDown className={`w-3.5 h-3.5 shrink-0 text-[var(--ink-2)] transition-transform duration-150 ${open ? 'rotate-180' : ''}`} />
        </button>

        {open && (
          <div className="absolute left-0 right-0 top-full mt-1 z-50 rounded-xl border border-[var(--line-2)] bg-[var(--layer-raised)] ssn-menu-pop overflow-hidden">
            <div className="p-2 border-b border-[var(--line-1)] bg-[var(--layer-base)] flex items-center gap-1.5">
              <Search className="w-3.5 h-3.5 text-[var(--ink-2)] shrink-0" />
              <input
                type="text"
                autoFocus
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder="Buscar código ou nome (↑/↓ Enter Esc)..."
                aria-label="Filtrar disciplina"
                aria-controls={`${baseId}-list`}
                aria-activedescendant={filtered[activeIdx] ? `${baseId}-opt-${activeIdx}` : undefined}
                className="w-full bg-transparent text-xs text-[var(--ink-0)] outline-none"
              />
              {search && (
                <button
                  type="button"
                  aria-label="Limpar busca"
                  onClick={() => setSearch('')}
                  className="p-0.5 text-[var(--ink-2)] hover:text-[var(--ink-0)] cursor-pointer"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>
            <ul id={`${baseId}-list`} ref={listRef} role="listbox" className="max-h-56 overflow-y-auto py-1 text-xs">
              {filtered.length === 0 && (
                <li className="px-3 py-2 text-[var(--ink-2)]">Nenhuma disciplina encontrada.</li>
              )}
              {filtered.map((d, idx) => {
                const isSel = selectedMatch?.codigo === d.codigo;
                const isAct = idx === activeIdx;
                return (
                  <li
                    id={`${baseId}-opt-${idx}`}
                    data-option-idx={idx}
                    key={d.codigo}
                    role="option"
                    aria-selected={isSel}
                    onMouseEnter={() => setActiveIdx(idx)}
                    onClick={() => {
                      onSelectDisciplina(d.codigo, d.nome, d);
                      setOpen(false);
                      setSearch('');
                      requestAnimationFrame(() => triggerRef.current?.focus());
                    }}
                    className={`px-3 py-1.5 cursor-pointer flex items-center justify-between gap-2 ${
                      isAct
                        ? 'bg-[var(--brand-soft)] text-[var(--brand-2)] dark:text-white'
                        : isSel
                        ? 'bg-[var(--paper-2)] font-semibold text-[var(--ink-0)]'
                        : 'text-[var(--ink-0)]'
                    }`}
                  >
                    <span className="truncate">
                      <span className="font-mono-code font-semibold">{d.codigo}</span> — {d.nome}
                    </span>
                    <span className="text-[10.5px] text-[var(--ink-2)] shrink-0 tabular-nums">{d.chSemanal}h</span>
                  </li>
                );
              })}
            </ul>
          </div>
        )}
      </div>

      {allowManualEdit && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 mt-1.5">
          <input
            type="text"
            value={codigo}
            onChange={(e) => onSelectDisciplina(e.target.value.toUpperCase(), nome)}
            placeholder="Código (ex: SSN00308)"
            className={`rounded-lg border border-[var(--line-1)] bg-[var(--paper-0)] font-mono-code text-[var(--ink-0)] outline-none focus:ring-2 focus:ring-[var(--brand)]/35 ${inputPad}`}
          />
          <input
            type="text"
            value={nome}
            onChange={(e) => onSelectDisciplina(codigo, e.target.value)}
            placeholder="Nome editável da disciplina ou evento"
            className={`sm:col-span-2 rounded-lg border border-[var(--line-1)] bg-[var(--paper-0)] text-[var(--ink-0)] outline-none focus:ring-2 focus:ring-[var(--brand)]/35 ${inputPad}`}
          />
        </div>
      )}
    </div>
  );
};
