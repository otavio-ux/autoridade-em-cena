'use client';

import { useActionState } from 'react';
import { MensagemDeErro, MensagemDeSucesso } from '@/src/interface/Formulario';
import { conferirCodigoAcao, pedirCodigoAcao, reenviarCodigoAcao, trocarEmailAcao } from './acoes';
import { ENTRADA_INICIAL } from './estado';

/** Passo 1: o e-mail da compra. */
export function FormularioDoEmail() {
  const [estado, pedir, pedindo] = useActionState(pedirCodigoAcao, ENTRADA_INICIAL);
  return (
    <form action={pedir} noValidate>
      <h1 className="text-[1.875rem] sm:text-[2.125rem]">Entre com seu e-mail</h1>
      <p className="mt-3">Use o e-mail da sua compra. Você recebe um código de acesso, sem precisar de senha.</p>
      <label htmlFor="email" className="rotulo mt-8">
        E-mail
      </label>
      <input
        id="email"
        name="email"
        type="email"
        inputMode="email"
        autoComplete="email"
        autoCapitalize="none"
        spellCheck={false}
        required
        maxLength={254}
        defaultValue={estado.email ?? ''}
        aria-invalid={estado.erro ? true : undefined}
        aria-describedby={estado.erro ? 'erro-do-email' : undefined}
        className="campo mt-2"
      />
      {estado.erro ? <MensagemDeErro id="erro-do-email">{estado.erro}</MensagemDeErro> : null}
      <button type="submit" className="botao-principal mt-6 w-full" disabled={pedindo} aria-disabled={pedindo}>
        {pedindo ? 'Enviando o código...' : 'Receber código'}
      </button>
    </form>
  );
}

/** Passo 2: o código do e-mail. */
export function FormularioDoCodigo({ email }: { email: string }) {
  const [estado, conferir, conferindo] = useActionState(conferirCodigoAcao, ENTRADA_INICIAL);
  const [reenvio, reenviar, reenviando] = useActionState(reenviarCodigoAcao, ENTRADA_INICIAL);
  return (
    <div>
      <form action={conferir} noValidate>
        <h1 className="text-[1.875rem] sm:text-[2.125rem]">Digite o código</h1>
        <p className="mt-3">
          Se <strong className="font-semibold break-all">{email}</strong> tiver acesso à plataforma, o código chega
          em até 1 minuto. Confira também a caixa de spam.
        </p>
        <label htmlFor="codigo" className="rotulo mt-8">
          Código de acesso
        </label>
        <input
          id="codigo"
          name="codigo"
          type="text"
          inputMode="numeric"
          autoComplete="one-time-code"
          pattern="[0-9 ]*"
          maxLength={14}
          required
          autoFocus
          defaultValue={estado.codigo ?? ''}
          aria-invalid={estado.erro ? true : undefined}
          aria-describedby={estado.erro ? 'erro-do-codigo' : 'ajuda-do-codigo'}
          className="campo mt-2 text-[1.375rem] tracking-[0.3em]"
        />
        <p id="ajuda-do-codigo" className="mt-2 text-[0.9375rem]">
          O código vale por 15 minutos.
        </p>
        {estado.erro ? <MensagemDeErro id="erro-do-codigo">{estado.erro}</MensagemDeErro> : null}
        <button type="submit" className="botao-principal mt-6 w-full" disabled={conferindo} aria-disabled={conferindo}>
          {conferindo ? 'Conferindo...' : 'Entrar'}
        </button>
      </form>

      <div className="mt-8 flex flex-wrap gap-x-8 gap-y-3 border-t border-cinza-claro pt-6 text-[0.9375rem]">
        <form action={reenviar}>
          <button type="submit" className="link min-h-11" disabled={reenviando}>
            {reenviando ? 'Pedindo...' : 'Pedir um código novo'}
          </button>
        </form>
        <form action={trocarEmailAcao}>
          <button type="submit" className="link min-h-11">
            Usar outro e-mail
          </button>
        </form>
      </div>
      {reenvio.erro ? <MensagemDeErro>{reenvio.erro}</MensagemDeErro> : null}
      {reenvio.aviso ? <MensagemDeSucesso>{reenvio.aviso}</MensagemDeSucesso> : null}
    </div>
  );
}
