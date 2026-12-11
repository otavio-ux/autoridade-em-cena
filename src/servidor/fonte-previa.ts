import 'server-only';
import { cookies } from 'next/headers';
import documento from '../../supabase/conteudo/documento-mestre-v1.json';
import { CODIGOS_DAS_ATIVIDADES, faltasDoMapa, mapaVazio, type MapaDeAutoridade } from '../nucleo/autoridade';
import {
  FONTE_DO_CONTEUDO,
  podeAprovar,
  podeEditar,
  type Conteudo,
  type Papel,
  type RotuloEditorial,
  type VersaoDoConteudo,
} from '../nucleo/conteudo';
import type { Diagnostico } from '../nucleo/diagnostico';
import type { RespostasDeIdentidade, VersaoDoDna } from '../nucleo/dna';
import { ehRespostaDoItem, limparRespostaDeContexto } from '../nucleo/indice';
import type { RegistroDeEtapa } from '../nucleo/jornada';
import { CODIGOS_DAS_CATEGORIAS, MINIMO_PARA_CONCLUIR, precisaDeAutorizacao, type Narrativa } from '../nucleo/narrativas';
import { COOKIE_DA_PREVIA, modoDePrevia } from './ambiente';
import {
  FalhaNoBanco,
  type Acesso,
  type FimDaGeracao,
  type FonteDaAutoridade,
  type FonteDasNarrativas,
  type FonteDaSessao,
  type FonteDoConteudo,
  type FonteDoDiagnostico,
  type FonteDoDna,
  type FonteDoServidor,
  type FonteDoUsoDeIa,
  type Perfil,
  type TarefaDeIa,
} from './fontes';

/**
 * Prévia local: uma pessoa de teste guardada na memória do processo, para
 * ver e testar as telas no computador sem Supabase e sem e-mail. O código
 * de entrada da prévia aparece no terminal. Só funciona com modoDePrevia().
 */

const PESSOA = { id: '00000000-0000-4000-8000-000000000001', email: 'pessoa@previa.local' };

interface Estado {
  perfil: Perfil;
  acesso: Acesso;
  etapas: RegistroDeEtapa[];
  codigos: Map<string, string>;
  conteudos: Conteudo[];
  historico: Map<string, VersaoDoConteudo[]>;
  diagnosticos: Diagnostico[];
  geracoes: {
    id: string;
    tarefa: TarefaDeIa;
    etapa: number;
    situacao: 'em_andamento' | FimDaGeracao['situacao'];
    custoUsd: number;
  }[];
  identidade: RespostasDeIdentidade;
  dna: VersaoDoDna[];
  narrativas: Narrativa[];
  autoridade: MapaDeAutoridade;
}

interface ItemDoDocumento {
  secao: string;
  chave: string;
  ordem: number;
  tipo: string;
  titulo: string;
  rotulo: string;
  dados: Record<string, unknown>;
}

function conteudosIniciais(agora: string) {
  const conteudos: Conteudo[] = (documento.itens as ItemDoDocumento[]).map((item, indice) => ({
    id: `00000000-0000-4000-9000-${String(indice + 1).padStart(12, '0')}`,
    secao: item.secao,
    chave: item.chave,
    ordem: item.ordem,
    tipo: item.tipo,
    titulo: item.titulo,
    rotulo: item.rotulo as RotuloEditorial,
    situacao: 'aguardando_aprovacao',
    versao: 1,
    aprovadoEm: null,
    atualizadoEm: agora,
    dados: structuredClone(item.dados),
    fonte: FONTE_DO_CONTEUDO,
  }));
  const historico = new Map(
    conteudos.map((item): [string, VersaoDoConteudo[]] => [
      item.id,
      [
        {
          versao: 1,
          acao: 'importacao',
          situacao: item.situacao,
          titulo: item.titulo,
          dados: item.dados,
          alteradoEm: agora,
          alteradoPor: null,
        },
      ],
    ]),
  );
  return { conteudos, historico };
}

function papelDaPrevia(): Papel {
  const papel = process.env.PREVIA_PAPEL;
  return papel === 'equipe' || papel === 'autora' ? papel : 'cliente';
}

function estadoInicial(): Estado {
  const agora = new Date();
  const fim = new Date(agora);
  fim.setMonth(fim.getMonth() + 12);
  // PREVIA_ETAPAS=1,2 começa com essas etapas concluídas (para ver o progresso).
  const concluidas = (process.env.PREVIA_ETAPAS ?? '')
    .split(',')
    .map(Number)
    .filter((numero) => numero >= 1 && numero <= 6);
  return {
    perfil: {
      email: PESSOA.email,
      nome: process.env.PREVIA_NOME ?? null,
      papel: papelDaPrevia(),
      termosVersao: process.env.PREVIA_NOME ? 'previa' : null,
      termosAceitosEm: process.env.PREVIA_NOME ? agora.toISOString() : null,
      criadoEm: agora.toISOString(),
    },
    acesso: { origem: 'teste', inicio: agora.toISOString(), fim: fim.toISOString() },
    etapas: concluidas.map((etapa) => ({ etapa, iniciadaEm: agora.toISOString(), concluidaEm: agora.toISOString() })),
    codigos: new Map(),
    ...conteudosIniciais(agora.toISOString()),
    diagnosticos: [],
    geracoes: [],
    identidade: {},
    dna: [],
    narrativas: [],
    autoridade: mapaVazio(),
  };
}

const global = globalThis as typeof globalThis & { __estadoDaPrevia?: Estado };

function estado(): Estado {
  if (!modoDePrevia()) throw new Error('prévia local desligada');
  global.__estadoDaPrevia ??= estadoInicial();
  return global.__estadoDaPrevia;
}

/** Imita as regras do banco: aprovado para todos; em aprovação para teste e equipe; mudanças só da equipe. */
function fonteDoConteudoDaPrevia(logado: () => boolean): FonteDoConteudo {
  const papel = () => (logado() ? estado().perfil.papel : 'cliente');
  const visivel = (item: Conteudo) =>
    logado() && (item.situacao === 'aprovado' || item.situacao === 'aguardando_aprovacao' || podeEditar(papel()));
  const exigirEquipe = () => {
    if (!podeEditar(papel())) throw new FalhaNoBanco('previa_sem_permissao', 'sem_permissao');
  };
  const exigirAutora = () => {
    if (!podeAprovar(papel())) throw new FalhaNoBanco('previa_so_a_autora', 'so_a_autora_aprova');
  };
  const procurar = (id: string) => estado().conteudos.find((item) => item.id === id);
  const registrar = (item: Conteudo, acao: VersaoDoConteudo['acao']) => {
    const lista = estado().historico.get(item.id) ?? [];
    lista.unshift({
      versao: item.versao,
      acao,
      situacao: item.situacao,
      titulo: item.titulo,
      dados: structuredClone(item.dados),
      alteradoEm: item.atualizadoEm,
      alteradoPor: estado().perfil.nome ?? PESSOA.email,
    });
    estado().historico.set(item.id, lista);
  };
  const resumo = ({ dados: _dados, fonte: _fonte, ...item }: Conteudo) => item;

  return {
    async resumos(secao) {
      return estado()
        .conteudos.filter((item) => visivel(item) && (!secao || item.secao === secao))
        .map(resumo);
    },
    async itens({ secao, tipos }) {
      return estado()
        .conteudos.filter(
          (item) => visivel(item) && (!secao || item.secao === secao) && (!tipos?.length || tipos.includes(item.tipo)),
        )
        .map((item) => structuredClone(item));
    },
    async item(id) {
      const item = procurar(id);
      return item && visivel(item) ? structuredClone(item) : null;
    },
    async historico(id) {
      exigirEquipe();
      return structuredClone(estado().historico.get(id) ?? []);
    },
    async salvar({ id, versaoEsperada, titulo, dados, aprovar }) {
      exigirEquipe();
      if (aprovar) exigirAutora();
      const item = procurar(id);
      if (!item) throw new FalhaNoBanco('previa_nao_encontrado', 'nao_encontrado');
      if (item.versao !== versaoEsperada) throw new FalhaNoBanco('previa_conflito', 'conflito_de_versao');
      const agora = new Date().toISOString();
      Object.assign(item, {
        titulo,
        dados: structuredClone(dados),
        versao: item.versao + 1,
        situacao: aprovar ? 'aprovado' : 'aguardando_aprovacao',
        aprovadoEm: aprovar ? agora : null,
        atualizadoEm: agora,
      });
      registrar(item, aprovar ? 'aprovacao' : 'edicao');
      return item.versao;
    },
    async aprovar(ids) {
      exigirAutora();
      let aprovados = 0;
      for (const item of estado().conteudos) {
        if (!ids.includes(item.id) || item.situacao !== 'aguardando_aprovacao') continue;
        const agora = new Date().toISOString();
        Object.assign(item, { situacao: 'aprovado', aprovadoEm: agora, atualizadoEm: agora, versao: item.versao + 1 });
        registrar(item, 'aprovacao');
        aprovados += 1;
      }
      return aprovados;
    },
    async devolver(id) {
      if (!podeAprovar(papel())) throw new FalhaNoBanco('previa_so_a_autora', 'so_a_autora_devolve');
      const item = procurar(id);
      if (!item || item.situacao !== 'aprovado') return false;
      Object.assign(item, {
        situacao: 'aguardando_aprovacao',
        aprovadoEm: null,
        atualizadoEm: new Date().toISOString(),
        versao: item.versao + 1,
      });
      registrar(item, 'devolucao');
      return true;
    },
    async restaurar({ id, versaoEsperada, versaoAntiga }) {
      exigirEquipe();
      const item = procurar(id);
      if (!item) throw new FalhaNoBanco('previa_nao_encontrado', 'nao_encontrado');
      if (item.versao !== versaoEsperada) throw new FalhaNoBanco('previa_conflito', 'conflito_de_versao');
      const antiga = estado()
        .historico.get(id)
        ?.find((versao) => versao.versao === versaoAntiga);
      if (!antiga) throw new FalhaNoBanco('previa_versao', 'versao_nao_encontrada');
      Object.assign(item, {
        titulo: antiga.titulo,
        dados: structuredClone(antiga.dados),
        versao: item.versao + 1,
        situacao: 'aguardando_aprovacao',
        aprovadoEm: null,
        atualizadoEm: new Date().toISOString(),
      });
      registrar(item, 'restauracao');
      return item.versao;
    },
  };
}

/** Imita as funções do banco do diagnóstico (mesmas recusas). */
function fonteDoDiagnosticoDaPrevia(logado: () => boolean): FonteDoDiagnostico {
  const exigir = () => {
    if (!logado()) throw new FalhaNoBanco('previa_sem_sessao');
  };
  const doMomento = (id: string, concluido: boolean) => {
    const diagnostico = estado().diagnosticos.find((item) => item.id === id && (item.concluidoEm !== null) === concluido);
    if (!diagnostico) throw new FalhaNoBanco('previa_nao_encontrado', 'nao_encontrado');
    return diagnostico;
  };
  const marcarEtapa = (concluida: boolean) => {
    const agora = new Date().toISOString();
    const etapas = estado().etapas;
    const registro = etapas.find((etapa) => etapa.etapa === 1);
    if (!registro) etapas.push({ etapa: 1, iniciadaEm: agora, concluidaEm: concluida ? agora : null });
    else if (concluida && !registro.concluidaEm) registro.concluidaEm = agora;
  };
  return {
    async listar() {
      if (!logado()) return [];
      return structuredClone([...estado().diagnosticos].sort((a, b) => b.iniciadoEm.localeCompare(a.iniciadoEm)));
    },
    async iniciar(conteudoUsado) {
      exigir();
      const lista = estado().diagnosticos;
      const emAndamento = lista.find((item) => item.concluidoEm === null);
      if (emAndamento) return emAndamento.id;
      const anterior = lista.filter((item) => item.concluidoEm).sort((a, b) => b.concluidoEm!.localeCompare(a.concluidoEm!))[0];
      const contexto = Object.fromEntries(Object.entries(anterior?.respostas ?? {}).filter(([codigo]) => codigo.startsWith('D')));
      const agora = new Date().toISOString();
      const id = `00000000-0000-4000-a000-${String(lista.length + 1).padStart(12, '0')}`;
      lista.push({
        id,
        conteudoUsado,
        respostas: contexto,
        resultado: null,
        prioridadesEscolhidas: null,
        iniciadoEm: agora,
        atualizadoEm: agora,
        concluidoEm: null,
        interpretacao: null,
        interpretacaoGeradaEm: null,
      });
      marcarEtapa(false);
      return id;
    },
    async salvarResposta(id, codigo, valor) {
      exigir();
      if (!/^(D(0[1-9]|1[0-7])|[INPFA][1-5])$/.test(codigo)) throw new FalhaNoBanco('previa_codigo', 'codigo_invalido');
      const diagnostico = doMomento(id, false);
      if (valor === null) delete diagnostico.respostas[codigo];
      else if (codigo.startsWith('D') ? limparRespostaDeContexto(valor) === null : !ehRespostaDoItem(valor)) {
        throw new FalhaNoBanco('previa_resposta', 'resposta_invalida');
      } else diagnostico.respostas[codigo] = structuredClone(valor);
      diagnostico.atualizadoEm = new Date().toISOString();
    },
    async concluir(id, resultado) {
      exigir();
      const diagnostico = doMomento(id, false);
      diagnostico.resultado = structuredClone(resultado);
      diagnostico.concluidoEm = new Date().toISOString();
      marcarEtapa(true);
    },
    async escolherPrioridades(id, prioridades) {
      exigir();
      doMomento(id, true).prioridadesEscolhidas = prioridades ? [...prioridades] : null;
    },
  };
}

const LIMITE_DA_PREVIA = 3;

function fonteDoUsoDeIaDaPrevia(): FonteDoUsoDeIa {
  return {
    async minhasGeracoes(etapa) {
      const usadas = estado().geracoes.filter((geracao) => geracao.etapa === etapa && geracao.situacao === 'concluida').length;
      return { usadas, limite: LIMITE_DA_PREVIA };
    },
    async usoDoMes() {
      const geracoes = estado().geracoes;
      return {
        concluidas: geracoes.filter((geracao) => geracao.situacao === 'concluida').length,
        falhas: geracoes.filter((geracao) => geracao.situacao === 'falhou').length,
        pessoas: geracoes.length ? 1 : 0,
        custoUsd: geracoes.reduce((total, geracao) => total + geracao.custoUsd, 0),
        orcamentoUsd: 30,
        limitePorEtapa: LIMITE_DA_PREVIA,
      };
    },
  };
}

function fonteDoDnaDaPrevia(): FonteDoDna {
  const ultima = () => Math.max(0, ...estado().dna.map((versao) => versao.versao));
  const marcarEtapa = (concluida: boolean) => {
    const agora = new Date().toISOString();
    const registro = estado().etapas.find((etapa) => etapa.etapa === 2);
    if (!registro) estado().etapas.push({ etapa: 2, iniciadaEm: agora, concluidaEm: concluida ? agora : null });
    else if (concluida && !registro.concluidaEm) registro.concluidaEm = agora;
  };
  return {
    async questionario() {
      return structuredClone(estado().identidade);
    },
    async salvarResposta(codigo, valor) {
      if (!/^ID(0[1-9]|1[0-8])$/.test(codigo)) throw new FalhaNoBanco('previa_codigo', 'codigo_invalido');
      if (valor === null) delete estado().identidade[codigo];
      else estado().identidade[codigo] = structuredClone(valor);
      marcarEtapa(false);
    },
    async versoes() {
      return structuredClone([...estado().dna].sort((a, b) => b.versao - a.versao));
    },
    async salvarEditado(versaoBase, conteudo) {
      if (ultima() === 0) throw new FalhaNoBanco('previa_nao_encontrado', 'nao_encontrado');
      if (ultima() !== versaoBase) throw new FalhaNoBanco('previa_conflito', 'conflito_de_versao');
      const versao = ultima() + 1;
      estado().dna.push({
        versao,
        origem: 'edicao',
        situacao: 'rascunho',
        conteudo: structuredClone(conteudo),
        modelo: null,
        criadoEm: new Date().toISOString(),
        aprovadoEm: null,
      });
      return versao;
    },
    async aprovar(versao) {
      const alvo = estado().dna.find((item) => item.versao === versao);
      if (!alvo) throw new FalhaNoBanco('previa_nao_encontrado', 'nao_encontrado');
      for (const item of estado().dna) {
        if (item.situacao === 'aprovado' && item.versao !== versao)
          Object.assign(item, { situacao: 'substituido', aprovadoEm: null });
      }
      Object.assign(alvo, { situacao: 'aprovado', aprovadoEm: new Date().toISOString() });
      marcarEtapa(true);
    },
    async restaurar(versaoBase, versaoAntiga) {
      if (ultima() !== versaoBase) throw new FalhaNoBanco('previa_conflito', 'conflito_de_versao');
      const antiga = estado().dna.find((item) => item.versao === versaoAntiga);
      if (!antiga) throw new FalhaNoBanco('previa_versao', 'versao_nao_encontrada');
      const versao = ultima() + 1;
      estado().dna.push({
        ...structuredClone(antiga),
        versao,
        origem: 'restauracao',
        situacao: 'rascunho',
        criadoEm: new Date().toISOString(),
        aprovadoEm: null,
      });
      return versao;
    },
  };
}

function marcarEtapaDaPrevia(numero: number, concluida: boolean) {
  const agora = new Date().toISOString();
  const registro = estado().etapas.find((etapa) => etapa.etapa === numero);
  if (!registro) estado().etapas.push({ etapa: numero, iniciadaEm: agora, concluidaEm: concluida ? agora : null });
  else if (concluida && !registro.concluidaEm) registro.concluidaEm = agora;
}

/** Imita salvar_narrativa, excluir_narrativa e concluir_etapa(3). */
function fonteDasNarrativasDaPrevia(): FonteDasNarrativas {
  return {
    async listar() {
      return structuredClone([...estado().narrativas].sort((a, b) => b.atualizadoEm.localeCompare(a.atualizadoEm)));
    },
    async salvar(dados) {
      if (!CODIGOS_DAS_CATEGORIAS.includes(dados.categoria) || !dados.titulo.trim()) {
        throw new FalhaNoBanco('previa_dados', 'dados_invalidos');
      }
      if (dados.situacao === 'aprovado_para_publicacao' && precisaDeAutorizacao(dados.campos)) {
        throw new FalhaNoBanco('previa_autorizacao', 'autorizacao_pendente');
      }
      const agora = new Date().toISOString();
      const lista = estado().narrativas;
      let id = dados.id;
      if (id === null) {
        id = `00000000-0000-4000-c000-${String(lista.length + 1).padStart(12, '0')}`;
        lista.push({
          id,
          categoria: dados.categoria,
          titulo: dados.titulo,
          campos: structuredClone(dados.campos),
          situacao: dados.situacao,
          versao: 1,
          criadoEm: agora,
          atualizadoEm: agora,
        });
      } else {
        const atual = lista.find((narrativa) => narrativa.id === id);
        if (!atual) throw new FalhaNoBanco('previa_nao_encontrado', 'nao_encontrado');
        if (atual.versao !== dados.versaoEsperada) throw new FalhaNoBanco('previa_conflito', 'conflito_de_versao');
        Object.assign(atual, {
          categoria: dados.categoria,
          titulo: dados.titulo,
          campos: structuredClone(dados.campos),
          situacao: dados.situacao,
          versao: atual.versao + 1,
          atualizadoEm: agora,
        });
      }
      marcarEtapaDaPrevia(3, false);
      return id;
    },
    async excluir(id) {
      const lista = estado().narrativas;
      const indice = lista.findIndex((narrativa) => narrativa.id === id);
      if (indice < 0) throw new FalhaNoBanco('previa_nao_encontrado', 'nao_encontrado');
      lista.splice(indice, 1);
    },
    async concluirEtapa() {
      if (estado().narrativas.length < MINIMO_PARA_CONCLUIR) throw new FalhaNoBanco('previa_etapa', 'etapa_incompleta');
      marcarEtapaDaPrevia(3, true);
    },
  };
}

/** Imita as funções do mapa de autoridade. */
function fonteDaAutoridadeDaPrevia(): FonteDaAutoridade {
  return {
    async mapa() {
      return structuredClone(estado().autoridade);
    },
    async salvarMapa(fontes, territorios) {
      Object.assign(estado().autoridade, {
        fontes: structuredClone(fontes),
        territorios: [...territorios],
        atualizadoEm: new Date().toISOString(),
      });
      marcarEtapaDaPrevia(4, false);
    },
    async registrarAtividade(codigo, feita, registro) {
      if (!CODIGOS_DAS_ATIVIDADES.includes(codigo)) throw new FalhaNoBanco('previa_dados', 'dados_invalidos');
      estado().autoridade.atividades[codigo] = { feita, registro, em: new Date().toISOString() };
      marcarEtapaDaPrevia(4, false);
    },
    async editarPlano(versaoEsperada, plano) {
      const mapa = estado().autoridade;
      if (!mapa.plano) throw new FalhaNoBanco('previa_nao_encontrado', 'nao_encontrado');
      if (mapa.planoVersao !== versaoEsperada) throw new FalhaNoBanco('previa_conflito', 'conflito_de_versao');
      mapa.plano = structuredClone(plano);
      mapa.planoVersao += 1;
      return mapa.planoVersao;
    },
    async concluirEtapa() {
      if (faltasDoMapa(estado().autoridade).length) throw new FalhaNoBanco('previa_etapa', 'etapa_incompleta');
      marcarEtapaDaPrevia(4, true);
    },
  };
}

export async function fonteDaSessaoDaPrevia(): Promise<FonteDaSessao> {
  const loja = await cookies();
  const logado = () => loja.get(COOKIE_DA_PREVIA)?.value === PESSOA.id;
  return {
    async pessoa() {
      return logado() ? PESSOA : null;
    },
    async perfil() {
      return logado() ? { ...estado().perfil } : null;
    },
    async acessoAtivo(agora) {
      const acesso = estado().acesso;
      return logado() && new Date(acesso.fim) > agora ? acesso : null;
    },
    async ultimoAcesso() {
      return logado() ? estado().acesso : null;
    },
    async etapas() {
      return logado() ? [...estado().etapas] : [];
    },
    async registrarBoasVindas(nome, versaoDosTermos) {
      const perfil = estado().perfil;
      perfil.nome = nome;
      perfil.termosVersao = versaoDosTermos;
      perfil.termosAceitosEm = new Date().toISOString();
    },
    async atualizarNome(nome) {
      estado().perfil.nome = nome;
    },
    async exportarDados() {
      const { perfil, acesso, etapas, diagnosticos, identidade, dna, narrativas, autoridade } = estado();
      return {
        perfil,
        acessos: [acesso],
        compras: [],
        etapas_da_configuracao: etapas,
        diagnosticos,
        questionario_de_identidade: identidade,
        dna,
        narrativas,
        mapa_de_autoridade: autoridade,
      };
    },
    async conferirCodigo(email, codigo) {
      if (estado().codigos.get(email) !== codigo) return 'errado';
      estado().codigos.delete(email);
      loja.set(COOKIE_DA_PREVIA, PESSOA.id, { httpOnly: true, sameSite: 'lax', path: '/' });
      return 'certo';
    },
    async sair() {
      loja.delete(COOKIE_DA_PREVIA);
    },
    conteudo: fonteDoConteudoDaPrevia(logado),
    diagnostico: fonteDoDiagnosticoDaPrevia(logado),
    ia: fonteDoUsoDeIaDaPrevia(),
    dna: fonteDoDnaDaPrevia(),
    narrativas: fonteDasNarrativasDaPrevia(),
    autoridade: fonteDaAutoridadeDaPrevia(),
  };
}

export function fonteDoServidorDaPrevia(): FonteDoServidor {
  return {
    async registrarPedido() {
      return { permitido: true, motivo: null, esperarSegundos: 0 };
    },
    async registrarTentativa() {
      return { permitido: true, motivo: null };
    },
    async marcarCodigoComoUsado() {},
    async situacaoParaLogin(email) {
      return email === PESSOA.email ? { usuarioId: PESSOA.id, acessoAtivo: true } : null;
    },
    async criarPessoa() {
      return PESSOA.id;
    },
    async garantirAcessoDeTeste() {},
    async gerarCodigo(email) {
      const codigo = String(Math.floor(100000 + Math.random() * 900000));
      estado().codigos.set(email, codigo);
      console.log(`prévia local: código de entrada para ${email}: ${codigo}`);
      return codigo;
    },
    async excluirPessoa() {
      global.__estadoDaPrevia = estadoInicial();
    },
    async sincronizarPapeis() {},
    async reservarGeracao(_usuarioId, tarefa, etapa) {
      const geracoes = estado().geracoes;
      if (geracoes.some((geracao) => geracao.tarefa === tarefa && geracao.situacao === 'em_andamento')) {
        throw new FalhaNoBanco('previa_em_andamento', 'em_andamento');
      }
      if (geracoes.filter((geracao) => geracao.etapa === etapa && geracao.situacao === 'concluida').length >= LIMITE_DA_PREVIA) {
        throw new FalhaNoBanco('previa_limite', 'limite_atingido');
      }
      const id = `00000000-0000-4000-b000-${String(geracoes.length + 1).padStart(12, '0')}`;
      geracoes.push({ id, tarefa, etapa, situacao: 'em_andamento', custoUsd: 0 });
      return id;
    },
    async finalizarGeracao(id, fim) {
      const geracao = estado().geracoes.find((item) => item.id === id && item.situacao === 'em_andamento');
      if (!geracao) throw new FalhaNoBanco('previa_nao_encontrado', 'nao_encontrado');
      geracao.situacao = fim.situacao;
      geracao.custoUsd = fim.custoUsd ?? 0;
    },
    async salvarDnaGerado(_usuarioId, conteudo, modelo) {
      const versao = Math.max(0, ...estado().dna.map((item) => item.versao)) + 1;
      estado().dna.push({
        versao,
        origem: 'ia',
        situacao: 'rascunho',
        conteudo: structuredClone(conteudo),
        modelo,
        criadoEm: new Date().toISOString(),
        aprovadoEm: null,
      });
      return versao;
    },
    async salvarPlanoDeAutoridade(_usuarioId, plano) {
      const mapa = estado().autoridade;
      mapa.plano = structuredClone(plano);
      mapa.planoGeradoEm = new Date().toISOString();
      mapa.planoVersao += 1;
      return mapa.planoVersao;
    },
    async salvarInterpretacao(_usuarioId, diagnosticoId, interpretacao) {
      const diagnostico = estado().diagnosticos.find((item) => item.id === diagnosticoId && item.concluidoEm);
      if (!diagnostico) throw new FalhaNoBanco('previa_nao_encontrado', 'nao_encontrado');
      diagnostico.interpretacao = structuredClone(interpretacao);
      diagnostico.interpretacaoGeradaEm = new Date().toISOString();
    },
  };
}

export const EMAIL_DA_PREVIA = PESSOA.email;
