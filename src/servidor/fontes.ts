import 'server-only';
import type { EntradaDaFonte, Fonte, MapaDeAutoridade, PlanoSalvo } from '../nucleo/autoridade';
import type { Conteudo, Papel, ResumoDoConteudo, VersaoDoConteudo } from '../nucleo/conteudo';
import type { Diagnostico, ResultadoSalvo } from '../nucleo/diagnostico';
import type { DnaSalvo, RespostaDeIdentidade, RespostasDeIdentidade, VersaoDoDna } from '../nucleo/dna';
import type { InterpretacaoSalva } from '../nucleo/interpretacao/esquema';
import type { Dimensao, RespostaDeContexto, RespostaDoItem } from '../nucleo/indice';
import type { RegistroDeEtapa } from '../nucleo/jornada';
import type { CamposDaNarrativa, Narrativa, SituacaoDaNarrativa } from '../nucleo/narrativas';
import { modoDePrevia } from './ambiente';
import { emailDoResend, type EnvioDeEmail } from './email';

/**
 * De onde vêm os dados: o Supabase, em produção, ou a memória, na prévia
 * local. As páginas e ações só conhecem estas interfaces.
 */

export interface Pessoa {
  id: string;
  email: string;
}

export interface Perfil {
  email: string;
  nome: string | null;
  papel: Papel;
  termosVersao: string | null;
  termosAceitosEm: string | null;
  criadoEm: string;
}

export interface Acesso {
  origem: 'compra' | 'teste';
  inicio: string;
  fim: string;
}

/** Dados da pessoa logada, com as permissões dela (segurança por linha). */
export interface FonteDaSessao {
  pessoa(): Promise<Pessoa | null>;
  perfil(): Promise<Perfil | null>;
  acessoAtivo(agora: Date): Promise<Acesso | null>;
  /** O acesso mais recente, ativo ou não. */
  ultimoAcesso(): Promise<Acesso | null>;
  etapas(): Promise<RegistroDeEtapa[]>;
  registrarBoasVindas(nome: string, versaoDosTermos: string): Promise<void>;
  atualizarNome(nome: string): Promise<void>;
  exportarDados(): Promise<unknown>;
  /** Confere o código do e-mail e, se estiver certo, abre a sessão (cookies). */
  conferirCodigo(email: string, codigo: string): Promise<'certo' | 'errado'>;
  sair(): Promise<void>;
  /** Conteúdo da metodologia: o banco entrega só o que a pessoa pode ver. */
  conteudo: FonteDoConteudo;
  /** Diagnósticos da própria pessoa. */
  diagnostico: FonteDoDiagnostico;
  /** Uso da IA: o da pessoa, e o do mês para a equipe. */
  ia: FonteDoUsoDeIa;
  /** Questionário de identidade e versões do DNA da própria pessoa. */
  dna: FonteDoDna;
  /** Banco de narrativas da própria pessoa. */
  narrativas: FonteDasNarrativas;
  /** Mapa, atividades e plano de autoridade da própria pessoa. */
  autoridade: FonteDaAutoridade;
}

export interface FonteDasNarrativas {
  /** Da mais recente para a mais antiga. */
  listar(): Promise<Narrativa[]>;
  /** Cria (id null) ou atualiza uma história; devolve o id. */
  salvar(dados: {
    id: string | null;
    versaoEsperada: number;
    categoria: string;
    titulo: string;
    campos: CamposDaNarrativa;
    situacao: SituacaoDaNarrativa;
  }): Promise<string>;
  excluir(id: string): Promise<void>;
  /** Conclui a etapa 3 (o banco confere o mínimo de histórias). */
  concluirEtapa(): Promise<void>;
}

export interface FonteDaAutoridade {
  mapa(): Promise<MapaDeAutoridade>;
  salvarMapa(fontes: Record<Fonte, EntradaDaFonte[]>, territorios: string[]): Promise<void>;
  registrarAtividade(codigo: string, feita: boolean, registro: string): Promise<void>;
  /** Salva o plano editado pela pessoa e devolve a versão nova. */
  editarPlano(versaoEsperada: number, plano: PlanoSalvo): Promise<number>;
  /** Conclui a etapa 4 (o banco confere o mapa mínimo). */
  concluirEtapa(): Promise<void>;
}

export interface FonteDoDna {
  questionario(): Promise<RespostasDeIdentidade>;
  /** Salva uma resposta; null apaga. */
  salvarResposta(codigo: string, valor: RespostaDeIdentidade | null): Promise<void>;
  /** Da mais recente para a mais antiga. */
  versoes(): Promise<VersaoDoDna[]>;
  salvarEditado(versaoBase: number, conteudo: DnaSalvo): Promise<number>;
  aprovar(versao: number): Promise<void>;
  restaurar(versaoBase: number, versaoAntiga: number): Promise<number>;
}

export interface UsoDoMes {
  concluidas: number;
  falhas: number;
  pessoas: number;
  custoUsd: number;
  orcamentoUsd: number;
  limitePorEtapa: number;
}

export interface FonteDoUsoDeIa {
  minhasGeracoes(etapa: number): Promise<{ usadas: number; limite: number }>;
  /** Só equipe e autora. */
  usoDoMes(): Promise<UsoDoMes>;
}

export type TarefaDeIa = 'interpretacao_do_diagnostico' | 'dna' | 'plano_de_autoridade';

export interface FimDaGeracao {
  situacao: 'concluida' | 'falhou';
  modelo: string | null;
  uso: { entrada: number; saida: number; cacheEscrita: number; cacheLeitura: number };
  custoUsd: number | null;
  chamadas: number;
  erro: string | null;
}

export interface FonteDoDiagnostico {
  /** Do mais recente para o mais antigo. */
  listar(): Promise<Diagnostico[]>;
  /** Começa um diagnóstico (ou devolve o que está em andamento). */
  iniciar(conteudoUsado: Record<string, string>): Promise<string>;
  /** Salva uma resposta; null apaga. */
  salvarResposta(id: string, codigo: string, valor: RespostaDoItem | RespostaDeContexto | null): Promise<void>;
  concluir(id: string, resultado: ResultadoSalvo): Promise<void>;
  /** Ajuste manual do plano; null volta ao plano automático. */
  escolherPrioridades(id: string, prioridades: Dimensao[] | null): Promise<void>;
}

/**
 * Conteúdo da metodologia e painel de aprovação. As permissões ficam no
 * banco: cliente lê só o aprovado; equipe edita; só a autora aprova.
 */
export interface FonteDoConteudo {
  resumos(secao?: string): Promise<ResumoDoConteudo[]>;
  itens(filtro: { secao?: string; secoes?: readonly string[]; tipos?: readonly string[] }): Promise<Conteudo[]>;
  item(id: string): Promise<Conteudo | null>;
  historico(id: string): Promise<VersaoDoConteudo[]>;
  /** Salva uma versão nova e devolve o número dela. */
  salvar(dados: {
    id: string;
    versaoEsperada: number;
    titulo: string;
    dados: Record<string, unknown>;
    aprovar: boolean;
  }): Promise<number>;
  /** Aprova os itens que aguardam aprovação; devolve quantos foram aprovados. */
  aprovar(ids: readonly string[]): Promise<number>;
  /** Tira a aprovação; devolve false se o item não estava aprovado. */
  devolver(id: string): Promise<boolean>;
  restaurar(dados: { id: string; versaoEsperada: number; versaoAntiga: number }): Promise<number>;
}

export interface ResultadoDoPedido {
  permitido: boolean;
  motivo: 'recente' | 'limite' | null;
  esperarSegundos: number;
}

export interface ResultadoDaTentativa {
  permitido: boolean;
  motivo: 'vencido' | 'tentativas' | null;
}

/** Operações que só o servidor faz, com a chave secreta. */
export interface FonteDoServidor {
  registrarPedido(emailHash: string, redeHash: string): Promise<ResultadoDoPedido>;
  registrarTentativa(emailHash: string): Promise<ResultadoDaTentativa>;
  marcarCodigoComoUsado(emailHash: string): Promise<void>;
  situacaoParaLogin(email: string): Promise<{ usuarioId: string; acessoAtivo: boolean } | null>;
  /** Cria a pessoa no Supabase Auth (o perfil nasce junto) e devolve o id. */
  criarPessoa(email: string): Promise<string>;
  garantirAcessoDeTeste(usuarioId: string): Promise<void>;
  /** Gera o código de 6 números do Supabase Auth para o e-mail. */
  gerarCodigo(email: string): Promise<string>;
  excluirPessoa(usuarioId: string): Promise<void>;
  /** Define os papéis de equipe e autora a partir das listas de e-mails. */
  sincronizarPapeis(autoras: readonly string[], equipe: readonly string[]): Promise<void>;
  /** Reserva uma geração com IA (limite da etapa, orçamento do mês, uma por vez) e devolve o id. */
  reservarGeracao(usuarioId: string, tarefa: TarefaDeIa, etapa: number): Promise<string>;
  finalizarGeracao(id: string, fim: FimDaGeracao): Promise<void>;
  salvarInterpretacao(usuarioId: string, diagnosticoId: string, interpretacao: InterpretacaoSalva): Promise<void>;
  /** Grava o DNA gerado pela IA como versão nova e devolve o número. */
  salvarDnaGerado(usuarioId: string, conteudo: DnaSalvo, modelo: string): Promise<number>;
  /** Grava o plano inicial de autoridade gerado pela IA (substitui o anterior) e devolve a versão. */
  salvarPlanoDeAutoridade(usuarioId: string, plano: PlanoSalvo): Promise<number>;
}

/** Recusas que o próprio banco explica (funções do painel e do login). */
export const RECUSAS_DO_BANCO = [
  'conflito_de_versao',
  'so_a_autora_aprova',
  'so_a_autora_devolve',
  'sem_permissao',
  'dados_invalidos',
  'titulo_invalido',
  'nao_encontrado',
  'versao_nao_encontrada',
  'muitos_itens',
  'sem_acesso',
  'codigo_invalido',
  'resposta_invalida',
  'prioridades_invalidas',
  'em_andamento',
  'limite_atingido',
  'orcamento_esgotado',
  'etapa_incompleta',
  'autorizacao_pendente',
] as const;

export type RecusaDoBanco = (typeof RECUSAS_DO_BANCO)[number];

export class FalhaNoBanco extends Error {
  constructor(
    readonly motivo: string,
    readonly recusa: RecusaDoBanco | null = null,
  ) {
    super(`banco: ${motivo}`);
    this.name = 'FalhaNoBanco';
  }
}

export async function fonteDaSessao(): Promise<FonteDaSessao> {
  if (modoDePrevia()) return (await import('./fonte-previa')).fonteDaSessaoDaPrevia();
  return (await import('./fonte-supabase')).fonteDaSessaoDoSupabase();
}

export async function fonteDoServidor(): Promise<FonteDoServidor> {
  if (modoDePrevia()) return (await import('./fonte-previa')).fonteDoServidorDaPrevia();
  return (await import('./fonte-supabase')).fonteDoServidorDoSupabase();
}

/** Envio do e-mail do código: o Resend em produção; na prévia local, o código só aparece no terminal. */
export function envioDeEmail(): EnvioDeEmail | null {
  if (modoDePrevia()) return { enviarCodigo: async () => undefined };
  return emailDoResend();
}
