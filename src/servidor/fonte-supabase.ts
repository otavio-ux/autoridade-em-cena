import 'server-only';
import { createServerClient } from '@supabase/ssr';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { cookies } from 'next/headers';
import { z } from 'zod';
import { LIMITES_DA_ENTRADA } from '../nucleo/entrada';
import { lerChaveSecreta, lerSupabase } from './ambiente';
import {
  FalhaNoBanco,
  type Acesso,
  type FonteDaSessao,
  type FonteDoServidor,
  type Perfil,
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

const PERFIL = z.object({
  email: z.string(),
  nome: z.string().nullable(),
  papel: z.enum(['cliente', 'administradora']),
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
    if (error) throw new FalhaNoBanco(`${funcao}_${codigoDoErro(error)}`);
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
  };
}
