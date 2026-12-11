import 'server-only';
import { createServerClient } from '@supabase/ssr';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { cookies } from 'next/headers';
import { z } from 'zod';
import { lerMapa } from '../nucleo/autoridade';
import type { Conteudo, ResumoDoConteudo, VersaoDoConteudo } from '../nucleo/conteudo';
import { lerRespostas, RESULTADO_SALVO, type Diagnostico } from '../nucleo/diagnostico';
import { DnaSalvoSchema, lerRespostasDeIdentidade, type VersaoDoDna } from '../nucleo/dna';
import { InterpretacaoSalvaSchema } from '../nucleo/interpretacao/esquema';
import { DIMENSOES } from '../nucleo/indice';
import { LIMITES_DA_ENTRADA } from '../nucleo/entrada';
import { LIMITE_DE_NARRATIVAS, lerCamposDaNarrativa, SITUACOES_DA_NARRATIVA } from '../nucleo/narrativas';
import { lerChaveSecreta, lerSupabase } from './ambiente';
import {
  FalhaNoBanco,
  RECUSAS_DO_BANCO,
  type Acesso,
  type FonteDaAutoridade,
  type FonteDasNarrativas,
  type FonteDaSessao,
  type FonteDoConteudo,
  type FonteDoDiagnostico,
  type FonteDoDna,
  type FonteDoServidor,
  type FonteDoUsoDeIa,
  type Perfil,
  type RecusaDoBanco,
  type ResultadoDaTentativa,
  type ResultadoDoPedido,
} from './fontes';

/**
 * Supabase em produção.
 *
 * A sessão usa a chave pública com o token da pessoa: o banco só entrega as
 * linhas dela. O servidor usa a chave secreta só para o login e a exclusão
 * de conta. As mensagens de erro guardam só códigos, nunca dados enviados.
 */

function configuracao() {
  const supabase = lerSupabase();
  if (!supabase) throw new FalhaNoBanco('supabase_nao_configurado');
  return supabase;
}

function codigoDoErro(erro: { code?: unknown } | null | undefined): string {
  const codigo = erro?.code;
  return typeof codigo === 'string' && /^[A-Za-z0-9_]{1,40}$/.test(codigo) ? codigo : 'sem_codigo';
}

/** As funções do banco explicam a recusa na mensagem (ex.: conflito_de_versao). */
function recusaDoErro(erro: { message?: unknown } | null | undefined): RecusaDoBanco | null {
  const mensagem = erro?.message;
  return typeof mensagem === 'string' && (RECUSAS_DO_BANCO as readonly string[]).includes(mensagem)
    ? (mensagem as RecusaDoBanco)
    : null;
}

function falha(prefixo: string, erro: { code?: unknown; message?: unknown } | null | undefined): FalhaNoBanco {
  return new FalhaNoBanco(`${prefixo}_${codigoDoErro(erro)}`, recusaDoErro(erro));
}

const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const PERFIL = z.object({
  email: z.string(),
  nome: z.string().nullable(),
  papel: z.enum(['cliente', 'equipe', 'autora']),
  termos_versao: z.string().nullable(),
  termos_aceitos_em: z.string().nullable(),
  criado_em: z.string(),
});

const ACESSO = z.object({ origem: z.enum(['compra', 'teste']), inicio: z.string(), fim: z.string() });

const ETAPA = z.object({ etapa: z.number(), iniciada_em: z.string(), concluida_em: z.string().nullable() });

function paraAcesso(linha: unknown): Acesso | null {
  if (!linha) return null;
  const acesso = ACESSO.parse(linha);
  return { origem: acesso.origem, inicio: acesso.inicio, fim: acesso.fim };
}

const COLUNAS_DO_RESUMO = 'id, secao, chave, ordem, tipo, titulo, rotulo, situacao, versao, aprovado_em, atualizado_em';

const RESUMO = z.object({
  id: z.string(),
  secao: z.string(),
  chave: z.string(),
  ordem: z.number(),
  tipo: z.string(),
  titulo: z.string(),
  rotulo: z.enum(['base_autoral', 'proposta', 'exemplo_ficticio', 'pendencia']),
  situacao: z.enum(['aguardando_aprovacao', 'aprovado', 'arquivado']),
  versao: z.number(),
  aprovado_em: z.string().nullable(),
  atualizado_em: z.string(),
});

const CONTEUDO = RESUMO.extend({ dados: z.record(z.string(), z.unknown()), fonte: z.string().nullable() });

const VERSAO = z.object({
  versao: z.number(),
  acao: z.enum(['importacao', 'edicao', 'aprovacao', 'devolucao', 'restauracao']),
  situacao: z.enum(['aguardando_aprovacao', 'aprovado', 'arquivado']),
  titulo: z.string(),
  dados: z.record(z.string(), z.unknown()),
  alterado_em: z.string(),
  alterado_por: z.string().nullable(),
});

function paraResumo(linha: z.infer<typeof RESUMO>): ResumoDoConteudo {
  return {
    id: linha.id,
    secao: linha.secao,
    chave: linha.chave,
    ordem: linha.ordem,
    tipo: linha.tipo,
    titulo: linha.titulo,
    rotulo: linha.rotulo,
    situacao: linha.situacao,
    versao: linha.versao,
    aprovadoEm: linha.aprovado_em,
    atualizadoEm: linha.atualizado_em,
  };
}

function paraConteudo(linha: z.infer<typeof CONTEUDO>): Conteudo {
  return { ...paraResumo(linha), dados: linha.dados, fonte: linha.fonte };
}

function fonteDoConteudoDoSupabase(supabase: SupabaseClient): FonteDoConteudo {
  return {
    async resumos(secao) {
      let consulta = supabase.from('conteudos').select(COLUNAS_DO_RESUMO);
      if (secao) consulta = consulta.eq('secao', secao);
      const { data, error } = await consulta.order('secao').order('ordem').limit(1000);
      if (error) throw falha('conteudo_resumos', error);
      return z
        .array(RESUMO)
        .parse(data ?? [])
        .map(paraResumo);
    },

    async itens({ secao, secoes, tipos }) {
      let consulta = supabase.from('conteudos').select(`${COLUNAS_DO_RESUMO}, dados, fonte`);
      if (secao) consulta = consulta.eq('secao', secao);
      if (secoes?.length) consulta = consulta.in('secao', [...secoes]);
      if (tipos?.length) consulta = consulta.in('tipo', [...tipos]);
      const { data, error } = await consulta.order('ordem').limit(500);
      if (error) throw falha('conteudo_itens', error);
      return z
        .array(CONTEUDO)
        .parse(data ?? [])
        .map(paraConteudo);
    },

    async item(id) {
      if (!ID.test(id)) return null;
      const { data, error } = await supabase
        .from('conteudos')
        .select(`${COLUNAS_DO_RESUMO}, dados, fonte`)
        .eq('id', id)
        .maybeSingle();
      if (error) throw falha('conteudo_item', error);
      return data ? paraConteudo(CONTEUDO.parse(data)) : null;
    },

    async historico(id): Promise<VersaoDoConteudo[]> {
      if (!ID.test(id)) return [];
      const { data, error } = await supabase.rpc('historico_de_conteudo', { p_id: id });
      if (error) throw falha('conteudo_historico', error);
      return z
        .array(VERSAO)
        .parse(data ?? [])
        .map((linha) => ({
          versao: linha.versao,
          acao: linha.acao,
          situacao: linha.situacao,
          titulo: linha.titulo,
          dados: linha.dados,
          alteradoEm: linha.alterado_em,
          alteradoPor: linha.alterado_por,
        }));
    },

    async salvar({ id, versaoEsperada, titulo, dados, aprovar }) {
      const { data, error } = await supabase.rpc('salvar_conteudo', {
        p_id: id,
        p_versao_esperada: versaoEsperada,
        p_titulo: titulo,
        p_dados: dados,
        p_aprovar: aprovar,
      });
      if (error) throw falha('conteudo_salvar', error);
      return z.number().parse(data);
    },

    async aprovar(ids) {
      const { data, error } = await supabase.rpc('aprovar_conteudos', { p_ids: ids.filter((id) => ID.test(id)) });
      if (error) throw falha('conteudo_aprovar', error);
      return z.number().parse(data);
    },

    async devolver(id) {
      const { data, error } = await supabase.rpc('devolver_conteudo', { p_id: id });
      if (error) throw falha('conteudo_devolver', error);
      return z.boolean().parse(data);
    },

    async restaurar({ id, versaoEsperada, versaoAntiga }) {
      const { data, error } = await supabase.rpc('restaurar_versao', {
        p_id: id,
        p_versao_esperada: versaoEsperada,
        p_versao_antiga: versaoAntiga,
      });
      if (error) throw falha('conteudo_restaurar', error);
      return z.number().parse(data);
    },
  };
}

const DIAGNOSTICO = z.object({
  id: z.string(),
  conteudo_usado: z.record(z.string(), z.unknown()),
  respostas: z.record(z.string(), z.unknown()),
  resultado: z.unknown().nullable(),
  prioridades_escolhidas: z.array(z.enum(DIMENSOES)).nullable(),
  iniciado_em: z.string(),
  atualizado_em: z.string(),
  concluido_em: z.string().nullable(),
  interpretacao: z.unknown().nullable(),
  interpretacao_gerada_em: z.string().nullable(),
});

function paraDiagnostico(linha: unknown): Diagnostico {
  const lido = DIAGNOSTICO.parse(linha);
  const resultado = lido.resultado === null ? null : RESULTADO_SALVO.safeParse(lido.resultado);
  const interpretacao = lido.interpretacao === null ? null : InterpretacaoSalvaSchema.safeParse(lido.interpretacao);
  return {
    id: lido.id,
    conteudoUsado: Object.fromEntries(
      Object.entries(lido.conteudo_usado).filter((par): par is [string, string] => typeof par[1] === 'string'),
    ),
    respostas: lerRespostas(lido.respostas),
    resultado: resultado?.success ? resultado.data : null,
    prioridadesEscolhidas: lido.prioridades_escolhidas,
    iniciadoEm: lido.iniciado_em,
    atualizadoEm: lido.atualizado_em,
    concluidoEm: lido.concluido_em,
    interpretacao: interpretacao?.success ? interpretacao.data : null,
    interpretacaoGeradaEm: interpretacao?.success ? lido.interpretacao_gerada_em : null,
  };
}

function fonteDoDiagnosticoDoSupabase(supabase: SupabaseClient): FonteDoDiagnostico {
  return {
    async listar() {
      const { data, error } = await supabase
        .from('diagnosticos')
        .select(
          'id, conteudo_usado, respostas, resultado, prioridades_escolhidas, iniciado_em, atualizado_em, concluido_em, interpretacao, interpretacao_gerada_em',
        )
        .order('iniciado_em', { ascending: false })
        .limit(24);
      if (error) throw falha('diagnostico_listar', error);
      return (data ?? []).map(paraDiagnostico);
    },

    async iniciar(conteudoUsado) {
      const { data, error } = await supabase.rpc('iniciar_diagnostico', { p_conteudo_usado: conteudoUsado });
      if (error) throw falha('diagnostico_iniciar', error);
      return z.string().parse(data);
    },

    async salvarResposta(id, codigo, valor) {
      if (!ID.test(id)) throw new FalhaNoBanco('diagnostico_id', 'nao_encontrado');
      const { error } = await supabase.rpc('salvar_resposta_do_diagnostico', { p_id: id, p_codigo: codigo, p_valor: valor });
      if (error) throw falha('diagnostico_resposta', error);
    },

    async concluir(id, resultado) {
      if (!ID.test(id)) throw new FalhaNoBanco('diagnostico_id', 'nao_encontrado');
      const { error } = await supabase.rpc('concluir_diagnostico', { p_id: id, p_resultado: resultado });
      if (error) throw falha('diagnostico_concluir', error);
    },

    async escolherPrioridades(id, prioridades) {
      if (!ID.test(id)) throw new FalhaNoBanco('diagnostico_id', 'nao_encontrado');
      const { error } = await supabase.rpc('escolher_prioridades_do_diagnostico', { p_id: id, p_prioridades: prioridades });
      if (error) throw falha('diagnostico_prioridades', error);
    },
  };
}

const USO_DO_MES = z.object({
  concluidas: z.number(),
  falhas: z.number(),
  pessoas: z.number(),
  custo_usd: z.coerce.number(),
  orcamento_usd: z.coerce.number(),
  limite_por_etapa: z.number(),
});

function fonteDoUsoDeIaDoSupabase(supabase: SupabaseClient): FonteDoUsoDeIa {
  return {
    async minhasGeracoes(etapa) {
      const { data, error } = await supabase.rpc('minhas_geracoes', { p_etapa: etapa });
      if (error) throw falha('ia_minhas_geracoes', error);
      return z.object({ usadas: z.number(), limite: z.number() }).parse(data);
    },
    async usoDoMes() {
      const { data, error } = await supabase.rpc('uso_de_ia_do_mes');
      if (error) throw falha('ia_uso_do_mes', error);
      const uso = USO_DO_MES.parse(data);
      return {
        concluidas: uso.concluidas,
        falhas: uso.falhas,
        pessoas: uso.pessoas,
        custoUsd: uso.custo_usd,
        orcamentoUsd: uso.orcamento_usd,
        limitePorEtapa: uso.limite_por_etapa,
      };
    },
  };
}

const VERSAO_DO_DNA = z.object({
  versao: z.number(),
  origem: z.enum(['ia', 'edicao', 'restauracao']),
  situacao: z.enum(['rascunho', 'aprovado', 'substituido']),
  conteudo: z.unknown(),
  modelo: z.string().nullable(),
  criado_em: z.string(),
  aprovado_em: z.string().nullable(),
});

function fonteDoDnaDoSupabase(supabase: SupabaseClient): FonteDoDna {
  return {
    async questionario() {
      const { data, error } = await supabase.from('questionarios_de_identidade').select('respostas').maybeSingle();
      if (error) throw falha('dna_questionario', error);
      return lerRespostasDeIdentidade(data?.respostas ?? {});
    },
    async salvarResposta(codigo, valor) {
      const { error } = await supabase.rpc('salvar_resposta_de_identidade', { p_codigo: codigo, p_valor: valor });
      if (error) throw falha('dna_resposta', error);
    },
    async versoes() {
      const { data, error } = await supabase
        .from('versoes_do_dna')
        .select('versao, origem, situacao, conteudo, modelo, criado_em, aprovado_em')
        .order('versao', { ascending: false })
        .limit(50);
      if (error) throw falha('dna_versoes', error);
      return z
        .array(VERSAO_DO_DNA)
        .parse(data ?? [])
        .flatMap((linha): VersaoDoDna[] => {
          const conteudo = DnaSalvoSchema.safeParse(linha.conteudo);
          if (!conteudo.success) return [];
          return [
            {
              versao: linha.versao,
              origem: linha.origem,
              situacao: linha.situacao,
              conteudo: conteudo.data,
              modelo: linha.modelo,
              criadoEm: linha.criado_em,
              aprovadoEm: linha.aprovado_em,
            },
          ];
        });
    },
    async salvarEditado(versaoBase, conteudo) {
      const { data, error } = await supabase.rpc('salvar_dna_editado', { p_versao_base: versaoBase, p_conteudo: conteudo });
      if (error) throw falha('dna_editar', error);
      return z.number().parse(data);
    },
    async aprovar(versao) {
      const { error } = await supabase.rpc('aprovar_dna', { p_versao: versao });
      if (error) throw falha('dna_aprovar', error);
    },
    async restaurar(versaoBase, versaoAntiga) {
      const { data, error } = await supabase.rpc('restaurar_versao_do_dna', {
        p_versao_base: versaoBase,
        p_versao_antiga: versaoAntiga,
      });
      if (error) throw falha('dna_restaurar', error);
      return z.number().parse(data);
    },
  };
}

const NARRATIVA = z.object({
  id: z.string(),
  categoria: z.string(),
  titulo: z.string(),
  campos: z.unknown(),
  situacao: z.enum(SITUACOES_DA_NARRATIVA),
  versao: z.number(),
  criado_em: z.string(),
  atualizado_em: z.string(),
});

function fonteDasNarrativasDoSupabase(supabase: SupabaseClient): FonteDasNarrativas {
  return {
    async listar() {
      const { data, error } = await supabase
        .from('narrativas')
        .select('id, categoria, titulo, campos, situacao, versao, criado_em, atualizado_em')
        .order('atualizado_em', { ascending: false })
        .limit(LIMITE_DE_NARRATIVAS);
      if (error) throw falha('narrativas_listar', error);
      return z
        .array(NARRATIVA)
        .parse(data ?? [])
        .map((linha) => ({
          id: linha.id,
          categoria: linha.categoria,
          titulo: linha.titulo,
          campos: lerCamposDaNarrativa(linha.campos),
          situacao: linha.situacao,
          versao: linha.versao,
          criadoEm: linha.criado_em,
          atualizadoEm: linha.atualizado_em,
        }));
    },
    async salvar(dados) {
      const { data, error } = await supabase.rpc('salvar_narrativa', {
        p_id: dados.id,
        p_versao_esperada: dados.versaoEsperada,
        p_categoria: dados.categoria,
        p_titulo: dados.titulo,
        p_campos: dados.campos,
        p_situacao: dados.situacao,
      });
      if (error) throw falha('narrativas_salvar', error);
      return z.string().parse(data);
    },
    async excluir(id) {
      const { error } = await supabase.rpc('excluir_narrativa', { p_id: id });
      if (error) throw falha('narrativas_excluir', error);
    },
    async concluirEtapa() {
      const { error } = await supabase.rpc('concluir_etapa', { p_etapa: 3 });
      if (error) throw falha('narrativas_concluir', error);
    },
  };
}

function fonteDaAutoridadeDoSupabase(supabase: SupabaseClient): FonteDaAutoridade {
  return {
    async mapa() {
      const { data, error } = await supabase
        .from('mapas_de_autoridade')
        .select('fontes, territorios, atividades, plano, plano_gerado_em, plano_versao, atualizado_em')
        .maybeSingle();
      if (error) throw falha('autoridade_mapa', error);
      return lerMapa(data);
    },
    async salvarMapa(fontes, territorios) {
      const { error } = await supabase.rpc('salvar_mapa_de_autoridade', { p_fontes: fontes, p_territorios: territorios });
      if (error) throw falha('autoridade_salvar_mapa', error);
    },
    async registrarAtividade(codigo, feita, registro) {
      const { error } = await supabase.rpc('registrar_atividade_de_autoridade', {
        p_codigo: codigo,
        p_feita: feita,
        p_registro: registro,
      });
      if (error) throw falha('autoridade_atividade', error);
    },
    async editarPlano(versaoEsperada, plano) {
      const { data, error } = await supabase.rpc('editar_plano_de_autoridade', {
        p_versao_esperada: versaoEsperada,
        p_plano: plano,
      });
      if (error) throw falha('autoridade_editar_plano', error);
      return z.number().parse(data);
    },
    async concluirEtapa() {
      const { error } = await supabase.rpc('concluir_etapa', { p_etapa: 4 });
      if (error) throw falha('autoridade_concluir', error);
    },
  };
}

export async function fonteDaSessaoDoSupabase(): Promise<FonteDaSessao> {
  // Ler os cookies primeiro marca a página como dinâmica (nunca pré-montada na publicação).
  const loja = await cookies();
  const { url, chavePublica } = configuracao();
  const supabase = createServerClient(url, chavePublica, {
    cookies: {
      getAll: () => loja.getAll(),
      setAll: (lista) => {
        try {
          for (const { name, value, options } of lista) loja.set(name, value, options);
        } catch {
          // Componentes do servidor não gravam cookies; o proxy.ts renova a sessão.
        }
      },
    },
  });

  return {
    async pessoa() {
      const { data, error } = await supabase.auth.getClaims();
      if (error || !data?.claims?.sub) return null;
      const email = typeof data.claims.email === 'string' ? data.claims.email : '';
      return { id: data.claims.sub, email };
    },

    async perfil(): Promise<Perfil | null> {
      const { data, error } = await supabase
        .from('perfis')
        .select('email, nome, papel, termos_versao, termos_aceitos_em, criado_em')
        .maybeSingle();
      if (error) throw new FalhaNoBanco(`perfil_${codigoDoErro(error)}`);
      if (!data) return null;
      const perfil = PERFIL.parse(data);
      return {
        email: perfil.email,
        nome: perfil.nome,
        papel: perfil.papel,
        termosVersao: perfil.termos_versao,
        termosAceitosEm: perfil.termos_aceitos_em,
        criadoEm: perfil.criado_em,
      };
    },

    async acessoAtivo(agora) {
      const momento = agora.toISOString();
      const { data, error } = await supabase
        .from('acessos')
        .select('origem, inicio, fim')
        .is('encerrado_em', null)
        .lte('inicio', momento)
        .gt('fim', momento)
        .order('fim', { ascending: false })
        .limit(1)
        .maybeSingle();
      if (error) throw new FalhaNoBanco(`acesso_${codigoDoErro(error)}`);
      return paraAcesso(data);
    },

    async ultimoAcesso() {
      const { data, error } = await supabase
        .from('acessos')
        .select('origem, inicio, fim')
        .order('fim', { ascending: false })
        .limit(1)
        .maybeSingle();
      if (error) throw new FalhaNoBanco(`ultimo_acesso_${codigoDoErro(error)}`);
      return paraAcesso(data);
    },

    async etapas() {
      const { data, error } = await supabase.from('etapas_da_configuracao').select('etapa, iniciada_em, concluida_em');
      if (error) throw new FalhaNoBanco(`etapas_${codigoDoErro(error)}`);
      return z
        .array(ETAPA)
        .parse(data ?? [])
        .map((linha) => ({ etapa: linha.etapa, iniciadaEm: linha.iniciada_em, concluidaEm: linha.concluida_em }));
    },

    async registrarBoasVindas(nome, versaoDosTermos) {
      const { error } = await supabase.rpc('registrar_boas_vindas', { p_nome: nome, p_versao_dos_termos: versaoDosTermos });
      if (error) throw new FalhaNoBanco(`boas_vindas_${codigoDoErro(error)}`);
    },

    async atualizarNome(nome) {
      const { error } = await supabase.rpc('atualizar_meu_nome', { p_nome: nome });
      if (error) throw new FalhaNoBanco(`nome_${codigoDoErro(error)}`);
    },

    async exportarDados() {
      const { data, error } = await supabase.rpc('exportar_meus_dados');
      if (error) throw new FalhaNoBanco(`exportar_${codigoDoErro(error)}`);
      return data;
    },

    async conferirCodigo(email, codigo) {
      const { data, error } = await supabase.auth.verifyOtp({ email, token: codigo, type: 'email' });
      if (!error && data.session) return 'certo';
      // Código errado ou vencido é resposta normal; limite e erro do serviço, não.
      const status = (error as { status?: number } | null)?.status;
      if (error && status !== undefined && (status >= 500 || status === 429)) {
        throw new FalhaNoBanco(`conferir_${status}_${codigoDoErro(error)}`);
      }
      return 'errado';
    },

    async sair() {
      await supabase.auth.signOut({ scope: 'local' });
    },

    conteudo: fonteDoConteudoDoSupabase(supabase),
    diagnostico: fonteDoDiagnosticoDoSupabase(supabase),
    ia: fonteDoUsoDeIaDoSupabase(supabase),
    dna: fonteDoDnaDoSupabase(supabase),
    narrativas: fonteDasNarrativasDoSupabase(supabase),
    autoridade: fonteDaAutoridadeDoSupabase(supabase),
  };
}

let clienteSecreto: SupabaseClient | null = null;

function clienteDoServidor(): SupabaseClient {
  if (clienteSecreto) return clienteSecreto;
  const { url } = configuracao();
  const chave = lerChaveSecreta();
  if (!chave) throw new FalhaNoBanco('chave_secreta_nao_configurada');
  clienteSecreto = createClient(url, chave, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  return clienteSecreto;
}

const PEDIDO = z.object({
  permitido: z.boolean(),
  motivo: z.enum(['recente', 'limite']).nullable(),
  esperar_segundos: z.number(),
});

const TENTATIVA = z.object({ permitido: z.boolean(), motivo: z.enum(['vencido', 'tentativas']).nullable() });

const SITUACAO = z.object({ usuario_id: z.string(), acesso_ativo: z.boolean() }).nullable();

export function fonteDoServidorDoSupabase(): FonteDoServidor {
  const supabase = clienteDoServidor();

  async function rpc(funcao: string, argumentos: Record<string, unknown>): Promise<unknown> {
    const { data, error } = await supabase.rpc(funcao, argumentos);
    if (error) throw falha(funcao, error);
    return data;
  }

  async function procurarPorEmail(email: string) {
    const situacao = SITUACAO.parse((await rpc('acesso_para_login', { p_email: email })) ?? null);
    return situacao ? { usuarioId: situacao.usuario_id, acessoAtivo: situacao.acesso_ativo } : null;
  }

  return {
    async registrarPedido(emailHash, redeHash): Promise<ResultadoDoPedido> {
      const resultado = PEDIDO.parse(
        await rpc('registrar_pedido_de_codigo', {
          p_email_hash: emailHash,
          p_rede_hash: redeHash,
          p_limite_por_email: LIMITES_DA_ENTRADA.pedidosPorEmail,
          p_limite_por_rede: LIMITES_DA_ENTRADA.pedidosPorRede,
          p_janela_em_minutos: LIMITES_DA_ENTRADA.janelaEmMinutos,
          p_intervalo_em_segundos: LIMITES_DA_ENTRADA.intervaloEmSegundos,
        }),
      );
      return { permitido: resultado.permitido, motivo: resultado.motivo, esperarSegundos: resultado.esperar_segundos };
    },

    async registrarTentativa(emailHash): Promise<ResultadoDaTentativa> {
      return TENTATIVA.parse(
        await rpc('registrar_tentativa_de_codigo', {
          p_email_hash: emailHash,
          p_limite_de_tentativas: LIMITES_DA_ENTRADA.tentativasPorCodigo,
          p_validade_em_minutos: LIMITES_DA_ENTRADA.validadeEmMinutos,
        }),
      );
    },

    async marcarCodigoComoUsado(emailHash) {
      await rpc('marcar_codigo_como_usado', { p_email_hash: emailHash });
    },

    situacaoParaLogin: procurarPorEmail,

    async criarPessoa(email) {
      const { data, error } = await supabase.auth.admin.createUser({ email, email_confirm: true });
      if (!error && data.user) return data.user.id;
      // Dois pedidos ao mesmo tempo: a pessoa já foi criada pelo outro.
      if (error?.code === 'email_exists') {
        const existente = await procurarPorEmail(email);
        if (existente) return existente.usuarioId;
      }
      throw new FalhaNoBanco(`criar_pessoa_${codigoDoErro(error)}`);
    },

    async garantirAcessoDeTeste(usuarioId) {
      await rpc('garantir_acesso_de_teste', { p_usuario: usuarioId });
    },

    async gerarCodigo(email) {
      const { data, error } = await supabase.auth.admin.generateLink({ type: 'magiclink', email });
      const codigo = data?.properties?.email_otp;
      if (error || !codigo) throw new FalhaNoBanco(`gerar_codigo_${codigoDoErro(error)}`);
      return codigo;
    },

    async excluirPessoa(usuarioId) {
      const { error } = await supabase.auth.admin.deleteUser(usuarioId);
      if (error) throw new FalhaNoBanco(`excluir_pessoa_${codigoDoErro(error)}`);
    },

    async sincronizarPapeis(autoras, equipe) {
      await rpc('sincronizar_papeis', { p_autoras: [...autoras], p_equipe: [...equipe] });
    },

    async reservarGeracao(usuarioId, tarefa, etapa) {
      const { data, error } = await supabase.rpc('reservar_geracao', { p_usuario: usuarioId, p_tarefa: tarefa, p_etapa: etapa });
      if (error) throw falha('reservar_geracao', error);
      return z.string().parse(data);
    },

    async finalizarGeracao(id, fim) {
      await rpc('finalizar_geracao', {
        p_id: id,
        p_situacao: fim.situacao,
        p_modelo: fim.modelo,
        p_uso: fim.uso,
        p_custo_usd: fim.custoUsd,
        p_chamadas: fim.chamadas,
        p_erro: fim.erro,
      });
    },

    async salvarDnaGerado(usuarioId, conteudo, modelo) {
      return z.number().parse(await rpc('salvar_dna_gerado', { p_usuario: usuarioId, p_conteudo: conteudo, p_modelo: modelo }));
    },

    async salvarPlanoDeAutoridade(usuarioId, plano) {
      return z.number().parse(await rpc('salvar_plano_de_autoridade', { p_usuario: usuarioId, p_plano: plano }));
    },

    async salvarInterpretacao(usuarioId, diagnosticoId, interpretacao) {
      await rpc('salvar_interpretacao_do_diagnostico', {
        p_usuario: usuarioId,
        p_id: diagnosticoId,
        p_interpretacao: interpretacao,
      });
    },
  };
}
