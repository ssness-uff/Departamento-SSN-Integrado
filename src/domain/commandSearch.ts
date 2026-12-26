import { ModuloHubId, UnifiedOperationsState } from './types';
import { chaveNormalizada, isDisciplinaOcultaTcc } from './normalization';

export interface CommandSearchItem {
  id: string;
  titulo: string;
  subtitulo: string;
  categoria:
    | 'Módulo'
    | 'Docente'
    | 'Disciplina'
    | 'Processo SEI'
    | 'Manual & Checklist'
    | 'Sistemas UFF'
    | 'Ação Rápida';
  modulo?: ModuloHubId;
  docenteFilter?: string;
  action?:
    | 'open-form-link'
    | 'open-manager-link'
    | 'toggle-theme'
    | 'sync-google'
    | 'open-sei'
    | 'view-sala-207'
    | 'new-dts'
    | 'filter-aperto-2027';
}

export function buildCommandSearchIndex(state: UnifiedOperationsState): CommandSearchItem[] {
  const items: CommandSearchItem[] = [
    {
      id: 'mod-overview',
      titulo: 'Painel Central & Automações',
      subtitulo: 'Indicadores, tarefas em tempo real e relatórios visuais',
      categoria: 'Módulo',
      modulo: 'overview',
    },
    {
      id: 'mod-planejamento',
      titulo: 'Planejamento, Grade & Ensalamento',
      subtitulo: '18 salas ESS (incl. Sala 303), CH docente e fila de optativas',
      categoria: 'Módulo',
      modulo: 'planejamento',
    },
    {
      id: 'mod-mapa',
      titulo: 'Mapa de Produção & Formulário Docente',
      subtitulo: 'Respostas semestrais, pesquisa, extensão e link público',
      categoria: 'Módulo',
      modulo: 'mapa-form',
    },
    {
      id: 'mod-sei',
      titulo: 'Processos SEI & SCDP (Afastamentos)',
      subtitulo: 'Tramitação automatizada, comparação de caixa SEI e PCDPs',
      categoria: 'Módulo',
      modulo: 'sei-scdp',
    },
    {
      id: 'mod-dts',
      titulo: 'DTSs & Comissões Departamentais',
      subtitulo: 'Epígrafes, membros não docentes, auditoria e exportação para Gerador de Documentos',
      categoria: 'Módulo',
      modulo: 'dts',
    },
    {
      id: 'mod-plenarias',
      titulo: 'Plenárias SSN & Preparação de Pauta',
      subtitulo: 'Chamada rápida, quórum anual, pasta Drive e minutas no Gerador de Documentos',
      categoria: 'Módulo',
      modulo: 'plenarias',
    },
    {
      id: 'mod-concursos',
      titulo: 'Concursos & Seleções Docentes',
      subtitulo: '8 fases, barema, notas ponderadas, ocorrências e listas no Gerador de Documentos',
      categoria: 'Módulo',
      modulo: 'concursos',
    },
    {
      id: 'mod-gedoc',
      titulo: 'Gerador de Documentos Oficiais SSN/ESS',
      subtitulo: '18 espécies documentais, auditoria IN 26/2022 e exportação Docs',
      categoria: 'Módulo',
      modulo: 'gedoc',
    },
    {
      id: 'mod-patrimonio',
      titulo: 'Patrimônio & Compras SSN/ESS',
      subtitulo: 'Bens tombados por sala, pedidos anuais e encaminhamento à Plenária',
      categoria: 'Módulo',
      modulo: 'patrimonio',
    },
    {
      id: 'mod-colegiado',
      titulo: 'Ementas & Carreira Funcional',
      subtitulo: 'Controle de ementas por semestre e interstícios de progressão docente',
      categoria: 'Módulo',
      modulo: 'colegiado',
    },
    {
      id: 'mod-sistemas',
      titulo: 'Sistemas UFF & Links Úteis',
      subtitulo: 'Drive interno SSN, Boletim de Serviços, CITSmart, SEI, IdUFF e portais',
      categoria: 'Módulo',
      modulo: 'sistemas-uff',
    },
    {
      id: 'mod-workspace',
      titulo: 'Google Workspace & Manuais Vivos',
      subtitulo: 'Drive, Sheets, Docs, Apps Script e Manuais Vivos de todas as abas',
      categoria: 'Módulo',
      modulo: 'workspace',
    },
    {
      id: 'act-form',
      titulo: 'Abrir Link de Envio do Formulário Docente',
      subtitulo: 'Visualização dedicada para preenchimento pelos docentes',
      categoria: 'Ação Rápida',
      action: 'open-form-link',
    },
    {
      id: 'act-gestor',
      titulo: 'Abrir Painel Exclusivo de Gestores (Manual/Checklist)',
      subtitulo: 'Dashboards consolidados com acesso restrito a gestores',
      categoria: 'Ação Rápida',
      action: 'open-manager-link',
    },
    {
      id: 'act-sync',
      titulo: 'Sincronizar com Google Drive & Sheets',
      subtitulo: 'Conectar conta Google e atualizar planilhas integradas',
      categoria: 'Ação Rápida',
      action: 'sync-google',
    },
    {
      id: 'act-theme',
      titulo: 'Alternar Tema Claro / Escuro',
      subtitulo: 'Modo diurno papel ou modo noturno botânico',
      categoria: 'Ação Rápida',
      action: 'toggle-theme',
    },
    {
      id: 'act-open-sei',
      titulo: 'Abrir SEI',
      subtitulo: 'Ir direto para Processos SEI & SCDP',
      categoria: 'Ação Rápida',
      action: 'open-sei',
    },
    {
      id: 'act-sala-207',
      titulo: 'Ver sala 207',
      subtitulo: 'Abrir Ensalamento & Infraestrutura (62 lug. · maior sala)',
      categoria: 'Ação Rápida',
      action: 'view-sala-207',
    },
    {
      id: 'act-new-dts',
      titulo: 'Nova DTS',
      subtitulo: 'Abrir DTSs & Comissões Departamentais',
      categoria: 'Ação Rápida',
      action: 'new-dts',
    },
    {
      id: 'act-aperto-2027',
      titulo: 'Filtrar APERTO 2027.1',
      subtitulo: 'Abrir Grade 2027.1 para revisar sugestões e alertas APERTO',
      categoria: 'Ação Rápida',
      action: 'filter-aperto-2027',
    },
  ];

  for (const doc of state.docentes) {
    items.push({
      id: `doc-${doc.id}`,
      titulo: doc.nome,
      subtitulo: `${doc.vinculo === 'efetivo' ? 'Docente Efetivo' : 'Docente Substituto'} · ${
        doc.ativo ? 'Ativo' : doc.motivoInativacao || 'Inativo'
      }`,
      categoria: 'Docente',
      docenteFilter: doc.nome,
    });
  }

  for (const disc of state.disciplinasCatalogo) {
    if (isDisciplinaOcultaTcc(disc.codigo)) continue;
    items.push({
      id: `disc-${disc.codigo}`,
      titulo: `${disc.codigo} · ${disc.nome}`,
      subtitulo: `${disc.chSemanal}h semanais · ${disc.tipo}`,
      categoria: 'Disciplina',
      modulo: 'planejamento',
    });
  }

  for (const p of state.sei) {
    items.push({
      id: `sei-${p.id}`,
      titulo: `SEI ${p.numero}`,
      subtitulo: `${p.interessado !== '—' ? p.interessado : p.assunto} · ${p.situacao}`,
      categoria: 'Processo SEI',
      modulo: 'sei-scdp',
    });
  }

  for (const dts of state.dtsPublicacoes || []) {
    items.push({
      id: `dts-${dts.id}`,
      titulo: dts.dts,
      subtitulo: `${dts.assunto} · ${dts.controle}`,
      categoria: 'Módulo',
      modulo: 'dts',
    });
  }

  for (const cert of state.concursosCertames || []) {
    items.push({
      id: `conc-${cert.id}`,
      titulo: `${cert.edital} · Concurso ${cert.modalidade}`,
      subtitulo: `SEI ${cert.processoSei} · ${cert.area}`,
      categoria: 'Módulo',
      modulo: 'concursos',
    });
  }

  for (const bem of (state.patrimonioBens || []).slice(0, 10)) {
    items.push({
      id: `pat-${bem.id}`,
      titulo: `Patrimônio ${bem.tombamento} · ${bem.descricao}`,
      subtitulo: `${bem.local} · ${bem.estadoConservacao}`,
      categoria: 'Módulo',
      modulo: 'patrimonio',
    });
  }

  for (const uff of state.sistemasUffLinks || []) {
    items.push({
      id: `uff-${uff.id}`,
      titulo: uff.titulo,
      subtitulo: `${uff.cat} · ${uff.desc}`,
      categoria: 'Sistemas UFF',
      modulo: 'sistemas-uff',
    });
  }

  for (const chk of state.checklists) {
    items.push({
      id: `chk-${chk.id}`,
      titulo: chk.titulo,
      subtitulo: `${chk.setor} · ${chk.concluido ? 'Concluído' : `Prazo ${chk.prazo}`}`,
      categoria: 'Manual & Checklist',
      modulo: 'workspace',
    });
  }

  return items;
}

export function searchCommandItems(items: CommandSearchItem[], query: string): CommandSearchItem[] {
  const q = chaveNormalizada(query);
  if (!q) return items.slice(0, 14);
  return items
    .filter((item) => {
      const hay = chaveNormalizada(`${item.titulo} ${item.subtitulo} ${item.categoria}`);
      return hay.includes(q);
    })
    .slice(0, 16);
}
