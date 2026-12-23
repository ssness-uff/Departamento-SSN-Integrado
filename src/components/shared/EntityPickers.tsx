import React, { useEffect, useMemo, useState } from 'react';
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
  placeholder = '— Selecionar docente —',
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

  useEffect(() => {
    if (!trimmedVal) return;
    if (allowCustom && !isKnownExact) {
      setManualMode(true);
    }
  }, [trimmedVal, isKnownExact, allowCustom]);

  const canonicalValue = useMemo(() => {
    if (!trimmedVal) return '';
    if (includeSemDocente && /^sem docente$/i.test(trimmedVal)) return 'Sem docente';
    return knownMap.get(chaveNormalizada(trimmedVal)) || trimmedVal;
  }, [trimmedVal, knownMap, includeSemDocente]);

  const inputPad = compact ? 'px-2.5 py-1.5 text-xs' : 'px-3 py-2 text-sm';

  return (
    <div className={className}>
      {label && (
        <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1">
          {label}
          {required ? ' *' : ''}
        </label>
      )}

      {!manualMode ? (
        <div className="space-y-1.5">
          <select
            value={isKnownExact ? canonicalValue : '__custom__'}
            disabled={disabled}
            required={required}
            onChange={(e) => {
              const v = e.target.value;
              if (v === '__custom__') {
                setManualMode(true);
                return;
              }
              onChange(v);
            }}
            className={`w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 outline-none focus:ring-2 focus:ring-[var(--brand)]/35 ${inputPad}`}
          >
            <option value="">{placeholder}</option>
            {includeSemDocente && <option value="Sem docente">Sem docente (a definir)</option>}
            {extraOptions.length > 0 && (
              <optgroup label="Opções Rápidas">
                {extraOptions.map((ex) => (
                  <option key={ex} value={ex}>
                    {ex}
                  </option>
                ))}
              </optgroup>
            )}
            <optgroup label={`Docentes Ativos (${ativos.length})`}>
              {ativos.map((d) => (
                <option key={d.id} value={d.nome}>
                  {d.nome}
                  {showSiape && d.siape ? ` - SIAPE ${d.siape}` : ''}
                  {d.vinculo === 'substituto' ? ' (Substituto)' : showSiape ? ' (Docente)' : ''}
                </option>
              ))}
            </optgroup>
            {inativos.length > 0 && (
              <optgroup label={`Inativos / Encerrados (${inativos.length})`}>
                {inativos.map((d) => (
                  <option key={d.id} value={d.nome}>
                    {d.nome}
                    {showSiape && d.siape ? ` - SIAPE ${d.siape}` : ''} (Inativo)
                  </option>
                ))}
              </optgroup>
            )}
            {allowCustom && <option value="__custom__">Outro / Digitar manualmente (ou co-docência)...</option>}
          </select>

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
                className="flex-1 rounded-lg border border-dashed border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-900 text-[11px] px-2.5 py-1 text-slate-600 dark:text-slate-300"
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
              className={`flex-1 min-w-0 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 outline-none focus:ring-2 focus:ring-[var(--brand)]/35 ${inputPad}`}
            />
            <button
              type="button"
              onClick={() => setManualMode(false)}
              className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-[11px] font-semibold text-[var(--accent-text)] dark:text-[var(--accent-text)] shrink-0"
              title="Selecionar na lista suspensa de docentes"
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
              className="w-full rounded-lg border border-dashed border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-900 text-[11px] px-2.5 py-1 text-slate-600 dark:text-slate-300"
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
  const visiveis = useMemo(() => {
    const base = hideTcc
      ? disciplinas.filter((d) => !isDisciplinaOcultaTcc(d.codigo))
      : disciplinas;
    return [...base].sort((a, b) => a.codigo.localeCompare(b.codigo, 'pt-BR'));
  }, [disciplinas, hideTcc]);

  const normalizedCod = toCodCompleto(codigo);
  const selectedMatch = visiveis.find(
    (d) => toCodCompleto(d.codigo) === normalizedCod || d.codigo === codigo
  );
  const inputPad = compact ? 'px-2.5 py-1.5 text-xs' : 'px-3 py-2 text-sm';

  return (
    <div className={className}>
      {label && (
        <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1">
          {label}
        </label>
      )}
      <select
        value={selectedMatch ? selectedMatch.codigo : ''}
        onChange={(e) => {
          const code = e.target.value;
          if (!code) return;
          const found = visiveis.find((d) => d.codigo === code);
          if (found) {
            onSelectDisciplina(found.codigo, found.nome, found);
          }
        }}
        className={`w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 outline-none focus:ring-2 focus:ring-[var(--brand)]/35 ${inputPad}`}
      >
        <option value="">
          {codigo ? `Personalizada: ${codigo} — ${nome || 'Sem nome'}` : '— Selecionar disciplina (Código — Nome) —'}
        </option>
        {visiveis.map((d) => (
          <option key={d.codigo} value={d.codigo}>
            {d.codigo} — {d.nome} ({d.chSemanal}h)
          </option>
        ))}
      </select>

      {allowManualEdit && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 mt-1.5">
          <input
            type="text"
            value={codigo}
            onChange={(e) => onSelectDisciplina(e.target.value.toUpperCase(), nome)}
            placeholder="Código (ex: SSN00308)"
            className={`rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900 font-mono text-slate-800 dark:text-slate-100 outline-none focus:ring-2 focus:ring-[var(--brand)]/35 ${inputPad}`}
          />
          <input
            type="text"
            value={nome}
            onChange={(e) => onSelectDisciplina(codigo, e.target.value)}
            placeholder="Nome editável da disciplina ou evento"
            className={`sm:col-span-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900 text-slate-800 dark:text-slate-100 outline-none focus:ring-2 focus:ring-[var(--brand)]/35 ${inputPad}`}
          />
        </div>
      )}
    </div>
  );
};
