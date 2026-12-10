import { MARCA } from '../nucleo/marca';
import { LIMITES_DA_ENTRADA } from '../nucleo/entrada';

/**
 * E-mail do código de entrada, enviado pelo Resend.
 *
 * Precisa de RESEND_API_KEY e EMAIL_REMETENTE no servidor, com o domínio do
 * remetente verificado no Resend. Sem elas, o pedido de código avisa que
 * não conseguiu enviar e registra o motivo.
 */

const API_DO_RESEND = 'https://api.resend.com/emails';

export interface EnvioDeEmail {
  enviarCodigo(dados: { para: string; codigo: string; chaveDeIdempotencia: string }): Promise<void>;
}

export class FalhaNoEmail extends Error {
  constructor(readonly motivo: string) {
    super(`e-mail: ${motivo}`);
    this.name = 'FalhaNoEmail';
  }
}

function escapar(texto: string): string {
  return texto.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

export function conteudoDoEmailDoCodigo(codigo: string): { assunto: string; texto: string; html: string } {
  const validade = `${LIMITES_DA_ENTRADA.validadeEmMinutos} minutos`;
  const assunto = `${codigo} é o seu código de acesso à ${MARCA.produto}`;
  const texto = [
    `Seu código para entrar na ${MARCA.produto}:`,
    '',
    codigo,
    '',
    `Ele vale por ${validade} e só pode ser usado uma vez.`,
    'Se você não pediu este código, ignore este e-mail. Sem ele, ninguém entra na sua conta.',
    '',
    `${MARCA.produto}, ${MARCA.criadora}`,
  ].join('\n');
  const html = `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="color-scheme" content="light"></head>
<body style="margin:0;padding:32px 16px;background:#F5F1E8;color:#181818;font-family:Arial,Helvetica,sans-serif">
<div style="max-width:480px;margin:0 auto">
<p style="font-family:Georgia,'Times New Roman',serif;font-size:22px;line-height:1.3;margin:0">${escapar(MARCA.produto)}</p>
<p style="font-family:Georgia,'Times New Roman',serif;font-style:italic;font-size:15px;color:#741F2A;margin:2px 0 28px">${escapar(MARCA.criadora)}</p>
<div style="border-top:1px solid #E2E2E2;padding-top:24px">
<p style="font-size:16px;line-height:1.5;margin:0 0 16px">Seu código para entrar na ${escapar(MARCA.produto)}:</p>
<p style="font-family:Georgia,'Times New Roman',serif;font-size:34px;letter-spacing:8px;color:#741F2A;margin:0 0 16px">${escapar(codigo)}</p>
<p style="font-size:15px;line-height:1.5;margin:0 0 12px">Ele vale por ${validade} e só pode ser usado uma vez.</p>
<p style="font-size:15px;line-height:1.5;margin:0">Se você não pediu este código, ignore este e-mail. Sem ele, ninguém entra na sua conta.</p>
</div>
</div></body></html>`;
  return { assunto, texto, html };
}

/** Envio pelo Resend, ou null quando falta a chave ou o remetente. */
export function emailDoResend(
  ambiente: Record<string, string | undefined> = process.env,
  opcoes: { fetch?: typeof fetch } = {},
): EnvioDeEmail | null {
  const chave = ambiente.RESEND_API_KEY?.trim();
  const remetente = ambiente.EMAIL_REMETENTE?.trim();
  if (!chave || !remetente) return null;
  return {
    async enviarCodigo({ para, codigo, chaveDeIdempotencia }) {
      const conteudo = conteudoDoEmailDoCodigo(codigo);
      let resposta: Response;
      try {
        resposta = await (opcoes.fetch ?? fetch)(API_DO_RESEND, {
          method: 'POST',
          headers: {
            authorization: `Bearer ${chave}`,
            'content-type': 'application/json',
            'idempotency-key': chaveDeIdempotencia,
          },
          body: JSON.stringify({
            from: remetente,
            to: [para],
            subject: conteudo.assunto,
            text: conteudo.texto,
            html: conteudo.html,
          }),
          signal: AbortSignal.timeout(10_000),
        });
      } catch {
        throw new FalhaNoEmail('sem_resposta');
      }
      if (!resposta.ok) throw new FalhaNoEmail(`status_${resposta.status}`);
    },
  };
}
