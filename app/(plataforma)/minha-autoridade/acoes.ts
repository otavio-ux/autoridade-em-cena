'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import type { EstadoDoFormulario } from '@/src/interface/Formulario';
import {
  CODIGOS_DAS_ATIVIDADES,
  faltasDoMapa,
  FONTES,
  gerarPlano,
  juntarFaltas,
  LIMITE_DA_ENTRADA,
  LIMITE_DA_FONTE_E_PUBLICO,
  LIMITE_DO_REGISTRO,
  LIMITE_DO_TERRITORIO,
  MAXIMO_DE_TERRITORIOS,
  MAXIMO_POR_FONTE,
  type EntradaDaFonte,
  type Fonte,
  type PlanoSalvo,
} from '@/src/nucleo/autoridade';
import { calcularCustoUsd, ErroDeGeracao, mensagemParaOCliente, USO_ZERADO, type UsoDeTokens } from '@/src/nucleo/ia';
import { lerAutoridade } from '@/src/servidor/autoridade';
import { lerDiagnosticos } from '@/src/servidor/diagnostico';
import { lerDna } from '@/src/servidor/dna';
import { FalhaNoBanco, fonteDaSessao, fonteDoServidor } from '@/src/servidor/fontes';
import { dependenciasDeIA } from '@/src/servidor/ia/provedor';
import { exigirPessoa } from '@/src/servidor/sessao';

/**
 * Ações de Minha autoridade. O mapa, as atividades e as edições do plano são
 * da própria pessoa; a IA só roda quando ela pede o plano, dentro do limite
 * de gerações da etapa 4.
 */

const FALHA = 'Não conseguimos salvar agora. Confira a conexão e tente de novo.';

const MENSAGENS_DAS_RECUSAS: Partial<Record<string, string>> = {
  conflito_de_versao: 'O plano mudou em outra janela enquanto você editava. Recarregue a página e refaça a mudança.',
  nao_encontrado: 'Você ainda não tem um plano. Gere o plano primeiro.',
  dados_invalidos: 'Confira os campos: algum ficou fora do formato esperado.',
  sem_acesso: 'O seu acesso não está ativo.',
  etapa_incompleta: 'Complete o mapa para concluir esta etapa.',
};

function mensagemDaFalha(erro: unknown, acao: string): string {
  const conhecida = erro instanceof FalhaNoBanco && erro.recusa ? MENSAGENS_DAS_RECUSAS[erro.recusa] : undefined;
  if (conhecida) return conhecida;
  console.warn(`autoridade: falha ao ${acao} (${erro instanceof Error ? erro.message : 'desconhecida'})`);
  return FALHA;
}

function texto(dados: FormData, nome: string, limite: number): string {
  const valor = dados.get(nome);
  return typeof valor === 'string' ? valor.replace(/\r\n?/g, '\n').trim().slice(0, limite) : '';
}

const MAPA_ENVIADO = z.object({
  fontes: z.record(
    z.string(),
    z.array(z.object({ texto: z.string(), demonstravel: z.boolean(), fonteEPublico: z.string() })).max(50),
  ),
  territorios: z.array(z.string()).max(50),
});

export async function salvarMapaAcao(_anterior: EstadoDoFormulario, dados: FormData): Promise<EstadoDoFormulario> {
  await exigirPessoa();
  let enviado: z.infer<typeof MAPA_ENVIADO>;
  try {
    enviado = MAPA_ENVIADO.parse(JSON.parse(String(dados.get('mapa') ?? '')));
  } catch {
    return { situacao: 'erro', mensagem: 'Recarregue a página e tente de novo.' };
  }
  const fontes = {} as Record<Fonte, EntradaDaFonte[]>;
  for (const fonte of FONTES) {
    const entradas = (enviado.fontes[fonte] ?? [])
      .map((entrada) => ({
        texto: entrada.texto.replace(/\r\n?/g, '\n').trim(),
        demonstravel: entrada.demonstravel,
        fonteEPublico: entrada.fonteEPublico.replace(/\s+/g, ' ').trim(),
      }))
      .filter((entrada) => entrada.texto);
    if (entradas.length > MAXIMO_POR_FONTE) {
      return { situacao: 'erro', mensagem: `Cada fonte aceita até ${MAXIMO_POR_FONTE} entradas.` };
    }
    if (
      entradas.some(
        (entrada) => entrada.texto.length > LIMITE_DA_ENTRADA || entrada.fonteEPublico.length > LIMITE_DA_FONTE_E_PUBLICO,
      )
    ) {
      return { situacao: 'erro', mensagem: 'Alguma entrada ficou longa demais. Resuma em poucas linhas.' };
    }
    fontes[fonte] = entradas;
  }
  const territorios: string[] = [];
  for (const bruto of enviado.territorios) {
    const territorio = bruto.replace(/\s+/g, ' ').trim();
    if (!territorio) continue;
    if (territorio.length > LIMITE_DO_TERRITORIO) return { situacao: 'erro', mensagem: 'Algum território ficou longo demais.' };
    if (!territorios.some((existente) => existente.toLowerCase() === territorio.toLowerCase())) territorios.push(territorio);
  }
  if (territorios.length > MAXIMO_DE_TERRITORIOS) {
    return {
      situacao: 'erro',
      mensagem: `Escolha até ${MAXIMO_DE_TERRITORIOS} territórios: poucos temas, repetidos, são lembrados.`,
    };
  }
  try {
    await (await fonteDaSessao()).autoridade.salvarMapa(fontes, territorios);
  } catch (erro) {
    return { situacao: 'erro', mensagem: mensagemDaFalha(erro, 'salvar o mapa') };
  }
  revalidatePath('/', 'layout');
  redirect('/minha-autoridade?aviso=mapa');
}

export async function registrarAtividadeAcao(_anterior: EstadoDoFormulario, dados: FormData): Promise<EstadoDoFormulario> {
  await exigirPessoa();
  const codigo = texto(dados, 'codigo', 4);
  if (!CODIGOS_DAS_ATIVIDADES.includes(codigo)) return { situacao: 'erro', mensagem: 'Atividade desconhecida.' };
  const registro = texto(dados, 'registro', LIMITE_DO_REGISTRO);
  const feita = dados.get('feita') === 'sim';
  if (feita && !registro) {
    return { situacao: 'erro', mensagem: 'Para marcar como feita, registre a mensagem, a evidência ou a ação realizada.' };
  }
  try {
    await (await fonteDaSessao()).autoridade.registrarAtividade(codigo, feita, registro);
  } catch (erro) {
    return { situacao: 'erro', mensagem: mensagemDaFalha(erro, 'registrar a atividade') };
  }
  revalidatePath('/', 'layout');
  redirect(`/minha-autoridade/atividades/${codigo}?aviso=salva`);
}

const RECUSAS_DA_RESERVA: Partial<Record<string, ErroDeGeracao['codigo']>> = {
  em_andamento: 'em_andamento',
  limite_atingido: 'limite_atingido',
  orcamento_esgotado: 'orcamento_esgotado',
};

export async function gerarPlanoAcao(_anterior: EstadoDoFormulario, dados: FormData): Promise<EstadoDoFormulario> {
  const contexto = await exigirPessoa();
  const { conteudo, mapa } = await lerAutoridade();
  const faltas = faltasDoMapa(mapa);
  if (faltas.length) return { situacao: 'erro', mensagem: `Para gerar o plano, falta no mapa: ${juntarFaltas(faltas)}.` };
  if (mapa.plano && dados.get('substituir') !== 'sim') {
    return {
      situacao: 'erro',
      mensagem: 'Marque a confirmação: o plano novo substitui o atual, com as ações marcadas como feitas.',
    };
  }

  const servidor = await fonteDoServidor();
  let reserva: string;
  try {
    reserva = await servidor.reservarGeracao(contexto.pessoa.id, 'plano_de_autoridade', 4);
  } catch (erro) {
    const codigo = erro instanceof FalhaNoBanco && erro.recusa ? RECUSAS_DA_RESERVA[erro.recusa] : undefined;
    if (!codigo)
      console.warn(`autoridade: falha ao reservar a geração (${erro instanceof Error ? erro.message : 'desconhecida'})`);
    return { situacao: 'erro', mensagem: mensagemParaOCliente(new ErroDeGeracao(codigo ?? 'falha_do_provedor')) };
  }

  const deps = dependenciasDeIA();
  let uso: UsoDeTokens = { ...USO_ZERADO };
  let custo: number | null = null;
  let chamadas = 0;
  let modelo: string | null = deps.config.modelo;
  try {
    const [metodo, diagnosticos, dna] = await Promise.all([
      (await fonteDaSessao()).conteudo.itens({ secoes: ['palco', 'indice', 'ia_pessoal'] }),
      lerDiagnosticos(),
      lerDna(),
    ]);
    const ultimo = diagnosticos.concluidos[0] ?? null;
    const versaoDoDna = dna.aprovada ?? dna.atual;
    const resultado = await gerarPlano(deps, {
      conteudo,
      metodo,
      mapa,
      dna: versaoDoDna ? { conteudo: versaoDoDna.conteudo, aprovado: versaoDoDna.situacao === 'aprovado' } : null,
      diagnostico: ultimo ? { diagnostico: ultimo, conteudo: diagnosticos.conteudo } : null,
    });
    ({ uso, custoUsd: custo, chamadas, modelo } = resultado);
    await servidor.salvarPlanoDeAutoridade(contexto.pessoa.id, resultado.dados);
    await servidor.finalizarGeracao(reserva, { situacao: 'concluida', modelo, uso, custoUsd: custo, chamadas, erro: null });
    if (resultado.avisos.length) console.warn(`ia: avisos do plano de autoridade (${resultado.avisos.join(' | ')})`);
  } catch (erro) {
    const falha =
      erro instanceof ErroDeGeracao
        ? erro
        : new ErroDeGeracao('falha_do_provedor', {
            detalhes: [erro instanceof Error ? erro.message : 'desconhecida'],
            uso,
            custoUsd: custo,
          });
    console.warn(`ia: falha no plano de autoridade (${falha.codigo}: ${falha.detalhes.join(' | ').slice(0, 300)})`);
    await servidor
      .finalizarGeracao(reserva, {
        situacao: 'falhou',
        modelo,
        uso: falha.uso,
        custoUsd: falha.custoUsd ?? calcularCustoUsd(falha.uso, modelo ?? ''),
        chamadas,
        erro: falha.codigo,
      })
      .catch((outro: unknown) =>
        console.warn(
          `autoridade: falha ao registrar a falha da geração (${outro instanceof Error ? outro.message : 'desconhecida'})`,
        ),
      );
    return { situacao: 'erro', mensagem: mensagemParaOCliente(falha) };
  }
  revalidatePath('/', 'layout');
  redirect('/minha-autoridade?aviso=plano');
}

export async function marcarAcaoDoPlanoAcao(_anterior: EstadoDoFormulario, dados: FormData): Promise<EstadoDoFormulario> {
  await exigirPessoa();
  const versao = Number(dados.get('versao'));
  const semana = Number(dados.get('semana'));
  const posicao = Number(dados.get('acao'));
  const feita = dados.get('feita') === 'sim';
  const { mapa } = await lerAutoridade();
  const plano = mapa.plano;
  const acao = plano?.semanas[semana]?.acoes[posicao];
  if (!plano || !acao) return { situacao: 'erro', mensagem: 'Ação desconhecida. Recarregue a página.' };
  if (versao !== mapa.planoVersao) return { situacao: 'erro', mensagem: MENSAGENS_DAS_RECUSAS.conflito_de_versao! };
  const novo: PlanoSalvo = structuredClone(plano);
  novo.semanas[semana]!.acoes[posicao]!.feita = feita;
  try {
    await (await fonteDaSessao()).autoridade.editarPlano(versao, novo);
  } catch (erro) {
    return { situacao: 'erro', mensagem: mensagemDaFalha(erro, 'marcar a ação') };
  }
  revalidatePath('/', 'layout');
  return { situacao: 'ok', mensagem: feita ? 'Ação marcada como feita.' : 'Ação desmarcada.' };
}

function linhas(dados: FormData, nome: string, maximo: number, limite: number): string[] {
  return texto(dados, nome, maximo * (limite + 4))
    .split('\n')
    .map((linha) => linha.replace(/^[-•]\s*/, '').trim())
    .filter(Boolean)
    .slice(0, maximo)
    .map((linha) => linha.slice(0, limite));
}

export async function salvarPlanoEditadoAcao(_anterior: EstadoDoFormulario, dados: FormData): Promise<EstadoDoFormulario> {
  await exigirPessoa();
  const versao = Number(dados.get('versao'));
  const { mapa } = await lerAutoridade();
  const atual = mapa.plano;
  if (!atual) return { situacao: 'erro', mensagem: MENSAGENS_DAS_RECUSAS.nao_encontrado! };
  if (versao !== mapa.planoVersao) return { situacao: 'erro', mensagem: MENSAGENS_DAS_RECUSAS.conflito_de_versao! };

  const associacaoCentral = texto(dados, 'associacaoCentral', 240);
  if (!associacaoCentral) return { situacao: 'erro', mensagem: 'Escreva a associação central.' };
  const novo: PlanoSalvo = structuredClone(atual);
  novo.associacaoCentral = associacaoCentral;
  for (const [indice, item] of novo.territorios.entries()) {
    const porque = texto(dados, `territorio-${indice}`, 300);
    if (!porque) return { situacao: 'erro', mensagem: `Explique por que "${item.territorio}" entra no plano.` };
    item.porque = porque;
  }
  for (const [indice, semana] of novo.semanas.entries()) {
    const foco = texto(dados, `foco-${indice}`, 160);
    if (!foco) return { situacao: 'erro', mensagem: `O foco da semana ${semana.semana} ficou vazio.` };
    semana.foco = foco;
    for (const [posicao, acao] of semana.acoes.entries()) {
      const descricao = texto(dados, `acao-${indice}-${posicao}`, 300);
      const entrega = texto(dados, `entrega-${indice}-${posicao}`, 200);
      if (!descricao || !entrega) {
        return {
          situacao: 'erro',
          mensagem: `Uma ação da semana ${semana.semana} ficou vazia. Escreva a ação e o que registrar.`,
        };
      }
      acao.acao = descricao;
      acao.entrega = entrega;
    }
  }
  novo.provasQueFaltam = linhas(dados, 'provasQueFaltam', 5, 260);
  novo.cuidados = linhas(dados, 'cuidados', 4, 260);
  if (JSON.stringify(novo) === JSON.stringify(atual)) return { situacao: 'ok', mensagem: 'Nada mudou no plano.' };
  try {
    await (await fonteDaSessao()).autoridade.editarPlano(versao, novo);
  } catch (erro) {
    return { situacao: 'erro', mensagem: mensagemDaFalha(erro, 'editar o plano') };
  }
  revalidatePath('/', 'layout');
  redirect('/minha-autoridade?aviso=plano-editado');
}

export async function concluirEtapaDaAutoridadeAcao(_anterior: EstadoDoFormulario): Promise<EstadoDoFormulario> {
  await exigirPessoa();
  try {
    await (await fonteDaSessao()).autoridade.concluirEtapa();
  } catch (erro) {
    return { situacao: 'erro', mensagem: mensagemDaFalha(erro, 'concluir a etapa') };
  }
  revalidatePath('/', 'layout');
  redirect('/minha-autoridade?aviso=etapa');
}
