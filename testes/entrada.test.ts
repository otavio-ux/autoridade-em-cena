import { describe, expect, it, vi } from 'vitest';
import { MENSAGENS_DA_ENTRADA } from '../src/nucleo/entrada';
import { conteudoDoEmailDoCodigo, emailDoResend, FalhaNoEmail, type EnvioDeEmail } from '../src/servidor/email';
import { conferirCodigo, pedirCodigo, resumir } from '../src/servidor/entrada';
import { FalhaNoBanco, type FonteDoServidor } from '../src/servidor/fontes';

/** Servidor de mentira, com o mínimo para exercitar as regras do login. */
function servidorDeTeste(inicial: Record<string, { usuarioId: string; acessoAtivo: boolean }> = {}) {
  const pessoas = new Map(Object.entries(inicial));
  const servidor: FonteDoServidor & { pessoas: typeof pessoas } = {
    pessoas,
    registrarPedido: vi.fn(async () => ({ permitido: true, motivo: null, esperarSegundos: 0 })),
    registrarTentativa: vi.fn(async () => ({ permitido: true, motivo: null })),
    marcarCodigoComoUsado: vi.fn(async () => undefined),
    situacaoParaLogin: vi.fn(async (email: string) => pessoas.get(email) ?? null),
    criarPessoa: vi.fn(async (email: string) => {
      const usuarioId = `id-${email}`;
      pessoas.set(email, { usuarioId, acessoAtivo: false });
      return usuarioId;
    }),
    garantirAcessoDeTeste: vi.fn(async (usuarioId: string) => {
      for (const [email, pessoa] of pessoas) if (pessoa.usuarioId === usuarioId) pessoas.set(email, { ...pessoa, acessoAtivo: true });
    }),
    gerarCodigo: vi.fn(async () => '482913'),
    excluirPessoa: vi.fn(async () => undefined),
    sincronizarPapeis: vi.fn(async () => undefined),
    reservarGeracao: vi.fn(async () => 'geracao'),
    finalizarGeracao: vi.fn(async () => undefined),
    salvarInterpretacao: vi.fn(async () => undefined),
    salvarDnaGerado: vi.fn(async () => 1),
    salvarPlanoDeAutoridade: vi.fn(async () => 1),
  };
  return servidor;
}

function emailDeTeste(): EnvioDeEmail & { enviados: { para: string; codigo: string; chaveDeIdempotencia: string }[] } {
  const enviados: { para: string; codigo: string; chaveDeIdempotencia: string }[] = [];
  return { enviados, enviarCodigo: async (dados) => void enviados.push(dados) };
}

const SEM_TESTE = new Set<string>();

describe('pedir código', () => {
  it('confere o papel de quem é da equipe ou autora, sem travar o login se falhar', async () => {
    const servidor = servidorDeTeste({
      'autora@exemplo.com': { usuarioId: 'autora', acessoAtivo: true },
      'ana@exemplo.com': { usuarioId: 'ana', acessoAtivo: true },
    });
    const papeis = { autoras: new Set(['autora@exemplo.com']), equipe: new Set(['equipe@exemplo.com']) };
    const email = emailDeTeste();
    const registrar = vi.fn();
    await pedirCodigo({ email: 'ana@exemplo.com', rede: 'r' }, { servidor, email, emailsDeTeste: SEM_TESTE, papeis, registrar });
    expect(servidor.sincronizarPapeis).not.toHaveBeenCalled();

    vi.mocked(servidor.sincronizarPapeis).mockRejectedValueOnce(new FalhaNoBanco('sincronizar_papeis_XX000'));
    const resposta = await pedirCodigo(
      { email: 'autora@exemplo.com', rede: 'r' },
      { servidor, email, emailsDeTeste: SEM_TESTE, papeis, registrar },
    );
    expect(servidor.sincronizarPapeis).toHaveBeenCalledWith(['autora@exemplo.com'], ['equipe@exemplo.com']);
    expect(resposta).toEqual({ tipo: 'enviado', email: 'autora@exemplo.com' });
    expect(registrar).toHaveBeenCalledWith('entrada: falha ao conferir o papel (banco: sincronizar_papeis_XX000)');
    expect(email.enviados.map((enviado) => enviado.para)).toEqual(['ana@exemplo.com', 'autora@exemplo.com']);
  });

  it('envia o código para quem tem acesso ativo', async () => {
    const servidor = servidorDeTeste({ 'ana@exemplo.com': { usuarioId: 'ana', acessoAtivo: true } });
    const email = emailDeTeste();
    const resposta = await pedirCodigo(
      { email: ' Ana@Exemplo.com ', rede: '200.1.2.3' },
      { servidor, email, emailsDeTeste: SEM_TESTE, registrar: () => undefined },
    );
    expect(resposta).toEqual({ tipo: 'enviado', email: 'ana@exemplo.com' });
    expect(email.enviados).toHaveLength(1);
    expect(email.enviados[0]).toMatchObject({ para: 'ana@exemplo.com', codigo: '482913' });
    // O banco recebe só resumos do e-mail e da rede.
    expect(servidor.registrarPedido).toHaveBeenCalledWith(resumir('email', 'ana@exemplo.com'), resumir('rede', '200.1.2.3'));
  });

  it('não revela quem tem acesso: sem acesso, responde igual e não envia nada', async () => {
    const servidor = servidorDeTeste({ 'bia@exemplo.com': { usuarioId: 'bia', acessoAtivo: false } });
    const email = emailDeTeste();
    const registrar = vi.fn();
    for (const pessoa of ['bia@exemplo.com', 'ninguem@exemplo.com']) {
      expect(await pedirCodigo({ email: pessoa, rede: 'r' }, { servidor, email, emailsDeTeste: SEM_TESTE, registrar })).toEqual({
        tipo: 'enviado',
        email: pessoa,
      });
    }
    expect(email.enviados).toEqual([]);
    expect(servidor.gerarCodigo).not.toHaveBeenCalled();
    expect(registrar).toHaveBeenCalledTimes(2);
  });

  it('cria a pessoa e o acesso de teste para quem está na lista do servidor', async () => {
    const servidor = servidorDeTeste();
    const email = emailDeTeste();
    const resposta = await pedirCodigo(
      { email: 'aliny@exemplo.com', rede: 'r' },
      { servidor, email, emailsDeTeste: new Set(['aliny@exemplo.com']), registrar: () => undefined },
    );
    expect(resposta.tipo).toBe('enviado');
    expect(servidor.criarPessoa).toHaveBeenCalledWith('aliny@exemplo.com');
    expect(servidor.garantirAcessoDeTeste).toHaveBeenCalledWith('id-aliny@exemplo.com');
    expect(email.enviados).toHaveLength(1);
  });

  it('respeita os limites do banco', async () => {
    const servidor = servidorDeTeste({ 'ana@exemplo.com': { usuarioId: 'ana', acessoAtivo: true } });
    vi.mocked(servidor.registrarPedido).mockResolvedValueOnce({ permitido: false, motivo: 'recente', esperarSegundos: 22 });
    const email = emailDeTeste();
    expect(
      await pedirCodigo({ email: 'ana@exemplo.com', rede: 'r' }, { servidor, email, emailsDeTeste: SEM_TESTE, registrar: () => undefined }),
    ).toEqual({ tipo: 'aguarde', segundos: 22, motivo: 'recente' });
    expect(email.enviados).toEqual([]);
  });

  it('e-mail inválido não chega ao banco', async () => {
    const servidor = servidorDeTeste();
    expect(
      await pedirCodigo({ email: 'ana@', rede: 'r' }, { servidor, email: emailDeTeste(), emailsDeTeste: SEM_TESTE, registrar: () => undefined }),
    ).toEqual({ tipo: 'erro', mensagem: MENSAGENS_DA_ENTRADA.emailInvalido });
    expect(servidor.registrarPedido).not.toHaveBeenCalled();
  });

  it('sem o envio configurado, avisa que não conseguiu enviar e registra o motivo', async () => {
    const servidor = servidorDeTeste({ 'ana@exemplo.com': { usuarioId: 'ana', acessoAtivo: true } });
    const registrar = vi.fn();
    expect(
      await pedirCodigo({ email: 'ana@exemplo.com', rede: 'r' }, { servidor, email: null, emailsDeTeste: SEM_TESTE, registrar }),
    ).toEqual({ tipo: 'erro', mensagem: MENSAGENS_DA_ENTRADA.falhaNoEnvio });
    expect(registrar).toHaveBeenCalledWith(expect.stringContaining('RESEND_API_KEY'));
    expect(servidor.gerarCodigo).not.toHaveBeenCalled();
  });

  it('falhas do banco ou do e-mail viram uma mensagem clara, sem dados no registro', async () => {
    const servidor = servidorDeTeste({ 'ana@exemplo.com': { usuarioId: 'ana', acessoAtivo: true } });
    vi.mocked(servidor.gerarCodigo).mockRejectedValueOnce(new FalhaNoBanco('gerar_codigo_unexpected_failure'));
    const registrar = vi.fn();
    const falho: EnvioDeEmail = { enviarCodigo: async () => Promise.reject(new FalhaNoEmail('status_500')) };
    const primeira = await pedirCodigo({ email: 'ana@exemplo.com', rede: 'r' }, { servidor, email: falho, emailsDeTeste: SEM_TESTE, registrar });
    const segunda = await pedirCodigo({ email: 'ana@exemplo.com', rede: 'r' }, { servidor, email: falho, emailsDeTeste: SEM_TESTE, registrar });
    expect(primeira).toEqual({ tipo: 'erro', mensagem: MENSAGENS_DA_ENTRADA.falhaNoEnvio });
    expect(segunda).toEqual({ tipo: 'erro', mensagem: MENSAGENS_DA_ENTRADA.falhaNoEnvio });
    const registros = registrar.mock.calls.map(([texto]) => String(texto)).join('\n');
    expect(registros).toContain('gerar_codigo_unexpected_failure');
    expect(registros).toContain('status_500');
    expect(registros).not.toContain('ana@exemplo.com');
  });

  it('a chave contra envio duplicado é a mesma para o mesmo código, e outra para um código novo', async () => {
    const servidor = servidorDeTeste({ 'ana@exemplo.com': { usuarioId: 'ana', acessoAtivo: true } });
    const email = emailDeTeste();
    const deps = { servidor, email, emailsDeTeste: SEM_TESTE, registrar: () => undefined };
    await pedirCodigo({ email: 'ana@exemplo.com', rede: 'r' }, deps);
    await pedirCodigo({ email: 'ana@exemplo.com', rede: 'r' }, deps);
    vi.mocked(servidor.gerarCodigo).mockResolvedValueOnce('111222');
    await pedirCodigo({ email: 'ana@exemplo.com', rede: 'r' }, deps);
    const [a, b, c] = email.enviados.map((enviado) => enviado.chaveDeIdempotencia);
    expect(a).toBe(b);
    expect(c).not.toBe(a);
    expect(a).not.toContain('ana');
  });
});

describe('conferir código', () => {
  const sessao = (resultado: 'certo' | 'errado') => ({ conferirCodigo: vi.fn(async () => resultado) });

  it('código certo abre a sessão e inutiliza o código', async () => {
    const servidor = servidorDeTeste();
    const conferidor = sessao('certo');
    expect(await conferirCodigo({ email: 'ana@exemplo.com', codigo: '482 913' }, { servidor, sessao: conferidor, registrar: () => undefined })).toEqual({
      tipo: 'entrou',
    });
    expect(conferidor.conferirCodigo).toHaveBeenCalledWith('ana@exemplo.com', '482913');
    expect(servidor.marcarCodigoComoUsado).toHaveBeenCalledWith(resumir('email', 'ana@exemplo.com'));
  });

  it('código errado conta a tentativa e pede para conferir', async () => {
    const servidor = servidorDeTeste();
    expect(
      await conferirCodigo({ email: 'ana@exemplo.com', codigo: '000000' }, { servidor, sessao: sessao('errado'), registrar: () => undefined }),
    ).toEqual({ tipo: 'erro', mensagem: MENSAGENS_DA_ENTRADA.codigoIncorreto, pedirOutro: false });
    expect(servidor.registrarTentativa).toHaveBeenCalledTimes(1);
    expect(servidor.marcarCodigoComoUsado).not.toHaveBeenCalled();
  });

  it('código vencido ou tentativas esgotadas pedem um código novo, sem consultar o Supabase', async () => {
    for (const motivo of ['vencido', 'tentativas'] as const) {
      const servidor = servidorDeTeste();
      vi.mocked(servidor.registrarTentativa).mockResolvedValueOnce({ permitido: false, motivo });
      const conferidor = sessao('certo');
      const resposta = await conferirCodigo({ email: 'ana@exemplo.com', codigo: '482913' }, { servidor, sessao: conferidor, registrar: () => undefined });
      expect(resposta).toEqual({
        tipo: 'erro',
        mensagem: motivo === 'vencido' ? MENSAGENS_DA_ENTRADA.codigoVencido : MENSAGENS_DA_ENTRADA.tentativas,
        pedirOutro: true,
      });
      expect(conferidor.conferirCodigo).not.toHaveBeenCalled();
    }
  });

  it('formato errado não gasta tentativa; sem e-mail, pede um código', async () => {
    const servidor = servidorDeTeste();
    const deps = { servidor, sessao: sessao('certo'), registrar: () => undefined };
    expect(await conferirCodigo({ email: 'ana@exemplo.com', codigo: '12ab' }, deps)).toMatchObject({ tipo: 'erro', pedirOutro: false });
    expect(await conferirCodigo({ email: undefined, codigo: '482913' }, deps)).toMatchObject({ tipo: 'erro', pedirOutro: true });
    expect(servidor.registrarTentativa).not.toHaveBeenCalled();
  });

  it('falha do serviço vira mensagem clara', async () => {
    const servidor = servidorDeTeste();
    const conferidor = { conferirCodigo: vi.fn(async () => Promise.reject(new FalhaNoBanco('conferir_429_over_request_rate_limit'))) };
    expect(await conferirCodigo({ email: 'ana@exemplo.com', codigo: '482913' }, { servidor, sessao: conferidor, registrar: () => undefined })).toEqual({
      tipo: 'erro',
      mensagem: MENSAGENS_DA_ENTRADA.falhaNaConferencia,
      pedirOutro: false,
    });
  });
});

describe('e-mail do código', () => {
  it('traz o código no assunto e no corpo, com a validade', () => {
    const { assunto, texto, html } = conteudoDoEmailDoCodigo('482913');
    expect(assunto).toBe('482913 é o seu código de acesso à Autoridade em Cena');
    expect(texto).toContain('482913');
    expect(texto).toContain('15 minutos');
    expect(html).toContain('482913');
    expect(html).toContain('#741F2A');
  });

  it('sem chave ou sem remetente, o envio fica desligado', () => {
    expect(emailDoResend({})).toBeNull();
    expect(emailDoResend({ RESEND_API_KEY: 're_x' })).toBeNull();
    expect(emailDoResend({ EMAIL_REMETENTE: 'Autoridade em Cena <acesso@exemplo.com>' })).toBeNull();
  });

  it('envia pelo Resend com a chave contra duplicidade', async () => {
    const chamadas: { url: string; init: RequestInit }[] = [];
    const envio = emailDoResend(
      { RESEND_API_KEY: 're_teste', EMAIL_REMETENTE: 'Autoridade em Cena <acesso@exemplo.com>' },
      {
        fetch: (async (url: string, init: RequestInit) => {
          chamadas.push({ url, init });
          return new Response('{"id":"1"}', { status: 200 });
        }) as unknown as typeof fetch,
      },
    );
    await envio!.enviarCodigo({ para: 'ana@exemplo.com', codigo: '482913', chaveDeIdempotencia: 'chave-1' });
    expect(chamadas[0]?.url).toBe('https://api.resend.com/emails');
    const cabecalhos = chamadas[0]?.init.headers as Record<string, string>;
    expect(cabecalhos['idempotency-key']).toBe('chave-1');
    expect(JSON.parse(String(chamadas[0]?.init.body))).toMatchObject({
      from: 'Autoridade em Cena <acesso@exemplo.com>',
      to: ['ana@exemplo.com'],
    });
  });

  it('erro do Resend vira FalhaNoEmail com o status', async () => {
    const envio = emailDoResend(
      { RESEND_API_KEY: 're_teste', EMAIL_REMETENTE: 'x <a@exemplo.com>' },
      { fetch: (async () => new Response('{}', { status: 403 })) as unknown as typeof fetch },
    );
    await expect(envio!.enviarCodigo({ para: 'a@exemplo.com', codigo: '1', chaveDeIdempotencia: 'k' })).rejects.toThrow('status_403');
  });
});
