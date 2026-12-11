import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import {
  ErroDeGeracao,
  TABELA_DE_PRECOS,
  analisarSaida,
  calcularCustoUsd,
  gerarEstruturado,
  mensagemParaOCliente,
  type PedidoDeGeracao,
} from '../src/nucleo/ia';
import { converterErroDaAnthropic, instrucaoDeFormato } from '../src/servidor/ia/anthropic';
import { ProvedorDeTeste, USO_PADRAO, resposta } from './apoio/provedor-de-teste';

/**
 * Núcleo de IA (o mesmo da Equipe de Marketing IA): geração com saída
 * estruturada, validação, pedido de correção, custos e mensagens de erro.
 * Sem chamadas reais: o provedor de teste devolve respostas programadas.
 */

const Ficha = z.object({ nome: z.string().min(1).max(20), nota: z.int().min(1).max(5) });
type Ficha = z.infer<typeof Ficha>;

function pedido(extras: Partial<PedidoDeGeracao<Ficha>> = {}): PedidoDeGeracao<Ficha> {
  return {
    rotulo: 'ficha',
    modelo: 'claude-sonnet-5-5',
    esforco: 'medium',
    maxTokens: 1000,
    sistema: [{ texto: 'instruções fixas', cache: true }],
    mensagem: [{ texto: 'dados do cliente' }],
    esquema: Ficha,
    ...extras,
  };
}

describe('geração com validação e correção', () => {
  it('devolve o resultado na primeira chamada quando a resposta é válida', async () => {
    const provedor = new ProvedorDeTeste().enfileirar(resposta({ nome: 'Ana', nota: 4 }, { idDaRequisicao: 'req_1' }));
    const resultado = await gerarEstruturado(provedor, pedido());
    expect(resultado).toMatchObject({ dados: { nome: 'Ana', nota: 4 }, chamadas: 1, avisos: [], idsDasRequisicoes: ['req_1'] });
    expect(resultado.uso).toEqual(USO_PADRAO);
    expect(resultado.custoUsd).toBeCloseTo((1000 * 2 + 500 * 10) / 1_000_000, 9);
  });

  it('pede correção quando a resposta reprova na validação e soma o consumo das duas chamadas', async () => {
    const provedor = new ProvedorDeTeste().enfileirar(
      resposta({ nome: 'x'.repeat(40), nota: 9 }),
      resposta({ nome: 'Ana', nota: 5 }),
    );
    const resultado = await gerarEstruturado(provedor, pedido());
    expect(resultado.dados).toEqual({ nome: 'Ana', nota: 5 });
    expect(resultado.chamadas).toBe(2);
    expect(resultado.uso).toEqual({ entrada: 2000, saida: 1000, cacheEscrita: 0, cacheLeitura: 0 });

    const correcao = provedor.mensagemDa(1);
    expect(correcao).toContain('<tentativa_anterior>');
    expect(correcao).toContain('nome: acima do limite (máximo 20 caracteres).');
    expect(correcao).toContain('nota: acima do limite');
    // As instruções fixas não mudam no pedido de correção: o trecho em cache é reaproveitado.
    expect(provedor.sistemaDa(1)).toBe(provedor.sistemaDa(0));
  });

  it('pede correção quando a conferência de conteúdo aponta erro', async () => {
    const provedor = new ProvedorDeTeste().enfileirar(
      resposta({ nome: 'Preço R$ 99', nota: 3 }),
      resposta({ nome: 'Sem preço', nota: 3 }),
    );
    const resultado = await gerarEstruturado(
      provedor,
      pedido({
        verificar: (dados) => ({
          erros: dados.nome.includes('R$') ? ['O valor "R$ 99" não aparece no briefing.'] : [],
          avisos: ['aviso mantido'],
        }),
      }),
    );
    expect(resultado.chamadas).toBe(2);
    expect(resultado.avisos).toEqual(['aviso mantido']);
    expect(provedor.mensagemDa(1)).toContain('O valor "R$ 99" não aparece no briefing.');
  });

  it('desiste depois dos reparos permitidos e informa o consumo acumulado', async () => {
    const provedor = new ProvedorDeTeste().responderSempre(resposta({ nome: '', nota: 0 }));
    const erro = await gerarEstruturado(provedor, pedido({ maxReparos: 2 })).catch((e: unknown) => e);
    expect(erro).toBeInstanceOf(ErroDeGeracao);
    const falha = erro as ErroDeGeracao;
    expect(falha.codigo).toBe('saida_invalida');
    expect(provedor.chamadas).toHaveLength(3);
    expect(falha.uso).toEqual({ entrada: 3000, saida: 1500, cacheEscrita: 0, cacheLeitura: 0 });
    expect(falha.custoUsd).toBeGreaterThan(0);
    expect(falha.podeTentarDeNovo).toBe(true);
  });

  it('não insiste quando o modelo recusa o pedido', async () => {
    const provedor = new ProvedorDeTeste().enfileirar(resposta('', { motivoDeParada: 'recusa' }));
    const erro = (await gerarEstruturado(provedor, pedido()).catch((e: unknown) => e)) as ErroDeGeracao;
    expect(erro.codigo).toBe('recusa');
    expect(provedor.chamadas).toHaveLength(1);
    expect(erro.uso).toEqual(USO_PADRAO);
  });

  it('refaz com mais espaço quando a resposta é cortada', async () => {
    const provedor = new ProvedorDeTeste().enfileirar(
      resposta('{"nome": "An', { motivoDeParada: 'limite_de_tokens' }),
      resposta({ nome: 'Ana', nota: 2 }),
    );
    const resultado = await gerarEstruturado(provedor, pedido({ maxTokens: 1000 }));
    expect(resultado.dados.nome).toBe('Ana');
    expect(provedor.chamadas[1]?.maxTokens).toBeGreaterThan(1000);
    // Resposta cortada é refeita do zero, sem o bloco de correção.
    expect(provedor.mensagemDa(1)).not.toContain('<tentativa_anterior>');
  });

  it('classifica como resposta cortada quando o corte persiste', async () => {
    const provedor = new ProvedorDeTeste().responderSempre(resposta('{', { motivoDeParada: 'limite_de_tokens' }));
    const erro = (await gerarEstruturado(provedor, pedido()).catch((e: unknown) => e)) as ErroDeGeracao;
    expect(erro.codigo).toBe('resposta_cortada');
  });

  it('preserva o consumo já gasto quando o provedor falha no meio do caminho', async () => {
    const provedor = new ProvedorDeTeste().enfileirar(
      resposta({ nome: '', nota: 1 }),
      new ErroDeGeracao('falha_do_provedor', { detalhes: ['RateLimitError (429)'], podeTentarDeNovo: true }),
    );
    const erro = (await gerarEstruturado(provedor, pedido()).catch((e: unknown) => e)) as ErroDeGeracao;
    expect(erro.codigo).toBe('falha_do_provedor');
    expect(erro.uso).toEqual(USO_PADRAO);
    expect(erro.podeTentarDeNovo).toBe(true);
  });

  it('registra aviso quando a resposta veio pelo modo alternativo', async () => {
    const provedor = new ProvedorDeTeste().enfileirar(resposta({ nome: 'Ana', nota: 1 }, { saidaEstruturada: false }));
    const resultado = await gerarEstruturado(provedor, pedido());
    expect(resultado.avisos.join(' ')).toContain('modo alternativo');
  });

  it('lê JSON puro ou cercado por marcação de código, e recusa texto que não é JSON', () => {
    expect(analisarSaida('{"nome":"Ana","nota":3}', Ficha)).toEqual({ ok: true, dados: { nome: 'Ana', nota: 3 } });
    expect(analisarSaida('```json\n{"nome":"Ana","nota":3}\n```', Ficha).ok).toBe(true);
    expect(analisarSaida('Claro! Aqui está.', Ficha)).toEqual({ ok: false, erros: ['A resposta não é um JSON válido.'] });
    const faltando = analisarSaida('{"nome":"Ana"}', Ficha);
    expect(faltando.ok).toBe(false);
    if (!faltando.ok) expect(faltando.erros[0]).toContain('nota: campo ausente ou com tipo errado');
  });
});

describe('custos e mensagens de erro', () => {
  it('calcula o custo com os preços de entrada, saída e cache', () => {
    const uso = { entrada: 1_000_000, saida: 100_000, cacheEscrita: 200_000, cacheLeitura: 2_000_000 };
    // Sonnet 5.5: 2 + 1 + 0,5 + 0,2 dólares
    expect(calcularCustoUsd(uso, 'claude-sonnet-5-5')).toBeCloseTo(3.7, 6);
    expect(calcularCustoUsd(uso, 'modelo-desconhecido')).toBeNull();
  });

  it('tem preço cadastrado para o modelo padrão e para as alternativas do arquivo de exemplo', () => {
    for (const modelo of ['claude-sonnet-5-5', 'claude-opus-5-5', 'claude-haiku-5-5']) {
      expect(TABELA_DE_PRECOS[modelo], modelo).toBeDefined();
    }
  });

  it('traduz erros em mensagens para o cliente, sem detalhes internos', () => {
    const erro = new ErroDeGeracao('saida_invalida', { detalhes: ['posicionamento.declaracao.texto: acima do limite'] });
    const mensagem = mensagemParaOCliente(erro);
    expect(mensagem).toContain('não foi descontada');
    expect(mensagem).not.toContain('posicionamento');
    expect(mensagemParaOCliente(new ErroDeGeracao('limite_atingido'))).toContain('todas as gerações desta etapa');
    expect(mensagemParaOCliente(new ErroDeGeracao('orcamento_esgotado'))).toContain('pausada');
    expect(mensagemParaOCliente(new Error('falha qualquer'))).not.toContain('falha qualquer');
  });

  it('converte erros desconhecidos do provedor em falha que permite nova tentativa', () => {
    const convertido = converterErroDaAnthropic(new TypeError('fetch failed'));
    expect(convertido.codigo).toBe('falha_do_provedor');
    expect(convertido.podeTentarDeNovo).toBe(true);
    expect(convertido.detalhes).toEqual(['TypeError']);
  });

  it('monta a instrução do modo alternativo com a estrutura esperada', () => {
    const bloco = instrucaoDeFormato({ type: 'object', properties: { nome: { type: 'string' } } });
    expect(bloco.texto).toContain('somente com um objeto JSON válido');
    expect(bloco.texto).toContain('"properties"');
  });
});
