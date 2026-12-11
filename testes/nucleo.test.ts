import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { lerEmailsDeTeste, normalizarCodigo, normalizarEmail } from '../src/nucleo/entrada';
import { ETAPAS, montarJornada } from '../src/nucleo/jornada';
import { MENU, PAGINAS, estaAberta, estaPublicada } from '../src/nucleo/menu';
import { dataCurta, dataDoArquivo, dataPorExtenso, limparNome, primeiroNome, saudacao, tempoDeEspera } from '../src/nucleo/textos';
import { modoDePrevia } from '../src/servidor/ambiente';

const RAIZ = join(import.meta.dirname, '..');

describe('menu', () => {
  it('tem os seis grupos e as 17 páginas do briefing, na ordem', () => {
    expect(MENU.map((grupo) => grupo.titulo)).toEqual([
      'COMECE AQUI',
      'MEU DESENVOLVIMENTO',
      'ESTÚDIO DE CONTEÚDO',
      'TREINAMENTO E PERFORMANCE',
      'MINHA IA DE COMUNICAÇÃO',
      'CONFIGURAÇÕES',
    ]);
    expect(PAGINAS.map((pagina) => pagina.titulo)).toEqual([
      'Primeiros passos',
      'Visão geral',
      'Meu diagnóstico',
      'DNA de Comunicação',
      'Minhas narrativas',
      'Minha autoridade',
      'Minha evolução',
      'Radar de temas',
      'Meus roteiros',
      'Teleprompter',
      'Meus conteúdos',
      'Calendário editorial',
      'Laboratório de comunicação',
      'Preparação de gravação',
      'Configurar minha IA',
      'Guia de utilização',
      'Minha conta',
    ]);
  });

  it('cada página do menu existe de verdade, com endereço único', () => {
    const caminhos = PAGINAS.map((pagina) => pagina.caminho);
    expect(new Set(caminhos).size).toBe(caminhos.length);
    for (const caminho of caminhos) {
      expect(existsSync(join(RAIZ, 'app', '(plataforma)', caminho.slice(1), 'page.tsx')), caminho).toBe(true);
    }
  });

  it('funcionam as páginas da fase 1 e as quatro adiantadas da fase 2; o resto diz o que vai ter', () => {
    expect(PAGINAS.filter((pagina) => estaPublicada(pagina)).map((pagina) => pagina.titulo)).toEqual([
      'Primeiros passos',
      'Visão geral',
      'Meu diagnóstico',
      'DNA de Comunicação',
      'Minhas narrativas',
      'Minha autoridade',
      'Minha conta',
    ]);
    for (const pagina of PAGINAS.filter((item) => !estaPublicada(item))) {
      expect(pagina.recursos.length, pagina.titulo).toBeGreaterThan(0);
      expect(pagina.fase, pagina.titulo).toBeGreaterThan(1);
    }
  });

  it('marca o item aberto, inclusive em páginas internas', () => {
    expect(estaAberta('/minha-conta', '/minha-conta')).toBe(true);
    expect(estaAberta('/minha-conta', '/minha-conta/exportar')).toBe(true);
    expect(estaAberta('/minha-conta', '/minha-contagem')).toBe(false);
  });
});

describe('jornada dos primeiros passos', () => {
  it('seis etapas com os títulos do briefing e um benefício para cada uma', () => {
    expect(ETAPAS.map((etapa) => etapa.titulo)).toEqual([
      'Conheça seu momento atual',
      'Descubra sua identidade',
      'Organize suas histórias',
      'Defina sua autoridade',
      'Prepare sua inteligência artificial',
      'Entre em cena',
    ]);
    for (const etapa of ETAPAS) expect(etapa.beneficio.length, etapa.titulo).toBeGreaterThan(40);
  });

  it('sem registros, nada concluído e a etapa 1 é a próxima', () => {
    const jornada = montarJornada([], 1, new Set());
    expect(jornada).toMatchObject({ concluidas: 0, total: 6, percentual: 0 });
    expect(jornada.proxima?.numero).toBe(1);
    expect(jornada.etapas.map((etapa) => etapa.situacao)).toEqual(Array(6).fill('em-construcao'));
  });

  it('as etapas 1 a 4 já funcionam antes do resto da fase 2; a 5 e a 6 seguem em construção', () => {
    const jornada = montarJornada([], 1);
    expect(jornada.etapas.map((etapa) => etapa.situacao)).toEqual([
      'nao-iniciada',
      'nao-iniciada',
      'nao-iniciada',
      'nao-iniciada',
      'em-construcao',
      'em-construcao',
    ]);
  });

  it('usa o progresso salvo: concluídas, em andamento e a próxima', () => {
    const agora = '2026-12-10T12:00:00Z';
    const jornada = montarJornada(
      [
        { etapa: 1, iniciadaEm: agora, concluidaEm: agora },
        { etapa: 3, iniciadaEm: agora, concluidaEm: null },
      ],
      5,
    );
    expect(jornada.etapas.map((etapa) => etapa.situacao)).toEqual([
      'concluida',
      'nao-iniciada',
      'em-andamento',
      'nao-iniciada',
      'nao-iniciada',
      'nao-iniciada',
    ]);
    expect(jornada.concluidas).toBe(1);
    expect(jornada.percentual).toBe(17);
    // Uma etapa em andamento vem antes de uma não iniciada: continuar de onde parou.
    expect(jornada.proxima?.numero).toBe(3);
  });

  it('com tudo concluído, não há próxima etapa', () => {
    const agora = '2026-12-10T12:00:00Z';
    const jornada = montarJornada(
      ETAPAS.map((etapa) => ({ etapa: etapa.numero, iniciadaEm: agora, concluidaEm: agora })),
      6,
    );
    expect(jornada).toMatchObject({ concluidas: 6, percentual: 100, proxima: null });
  });
});

describe('entrada', () => {
  it('normaliza e confere o e-mail', () => {
    expect(normalizarEmail('  Hemile@Exemplo.COM ')).toBe('hemile@exemplo.com');
    expect(normalizarEmail('nome.sobrenome+teste@empresa.com.br')).toBe('nome.sobrenome+teste@empresa.com.br');
    for (const invalido of ['', 'nome', 'nome@', '@empresa.com', 'nome@empresa', 'nome @empresa.com', 'a@b.c', null, 42]) {
      expect(normalizarEmail(invalido), String(invalido)).toBeNull();
    }
    expect(normalizarEmail(`${'a'.repeat(65)}@empresa.com`)).toBeNull();
  });

  it('aceita o código com espaços ou traços colados do e-mail', () => {
    expect(normalizarCodigo('123456')).toBe('123456');
    expect(normalizarCodigo(' 123 456 ')).toBe('123456');
    expect(normalizarCodigo('123-456')).toBe('123456');
    expect(normalizarCodigo('12345678')).toBe('12345678');
    for (const invalido of ['12345', '12345a', 'abcdef', '12345678901', '', undefined]) {
      expect(normalizarCodigo(invalido), String(invalido)).toBeNull();
    }
  });

  it('lê a lista de e-mails de teste, ignorando o que não é e-mail', () => {
    expect([...lerEmailsDeTeste(' Ana@Exemplo.com, bia@exemplo.com;\ncarla@exemplo.com  lixo ')]).toEqual([
      'ana@exemplo.com',
      'bia@exemplo.com',
      'carla@exemplo.com',
    ]);
    expect(lerEmailsDeTeste(undefined).size).toBe(0);
  });
});

describe('textos', () => {
  it('saúda pelo horário de São Paulo, não pelo do servidor', () => {
    expect(saudacao(new Date('2026-12-10T10:30:00Z'))).toBe('Bom dia'); // 7h30 em São Paulo
    expect(saudacao(new Date('2026-12-10T16:00:00Z'))).toBe('Boa tarde'); // 13h
    expect(saudacao(new Date('2026-12-10T23:00:00Z'))).toBe('Boa noite'); // 20h
    expect(saudacao(new Date('2026-12-11T04:00:00Z'))).toBe('Boa noite'); // 1h
  });

  it('usa o primeiro nome e limpa o nome digitado', () => {
    expect(primeiroNome('  Hemile   Schulz ')).toBe('Hemile');
    expect(primeiroNome('')).toBeNull();
    expect(primeiroNome(null)).toBeNull();
    expect(limparNome('  Aliny   Mariano ')).toBe('Aliny Mariano');
    expect(limparNome('   ')).toBeNull();
    expect(limparNome('x'.repeat(61))).toBeNull();
  });

  it('escreve datas em português, no fuso de São Paulo', () => {
    const virada = '2026-12-11T01:30:00Z'; // ainda dia 10 em São Paulo
    expect(dataPorExtenso(virada)).toBe('10 de dezembro de 2026');
    expect(dataCurta(virada)).toBe('10/12/2026');
    expect(dataDoArquivo(new Date(virada))).toBe('2026-12-10');
  });

  it('descreve o tempo de espera', () => {
    expect(tempoDeEspera(1)).toBe('1 segundo');
    expect(tempoDeEspera(29.2)).toBe('30 segundos');
    expect(tempoDeEspera(60)).toBe('1 minuto');
    expect(tempoDeEspera(3000)).toBe('50 minutos');
  });
});

describe('prévia local', () => {
  it('nunca liga na Vercel, mesmo com a variável definida', () => {
    expect(modoDePrevia({ PREVIA_LOCAL: '1' })).toBe(true);
    expect(modoDePrevia({ PREVIA_LOCAL: '1', VERCEL: '1' })).toBe(false);
    expect(modoDePrevia({ PREVIA_LOCAL: '1', VERCEL_ENV: 'production' })).toBe(false);
    expect(modoDePrevia({})).toBe(false);
  });
});
