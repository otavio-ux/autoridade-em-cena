'use client';

import { useActionState } from 'react';
import { FORMULARIO_INICIAL, MensagemDeErro, MensagemDeSucesso } from '@/src/interface/Formulario';
import { excluirContaAcao, salvarNomeAcao } from './acoes';

export function FormularioDoNome({ nomeAtual }: { nomeAtual: string }) {
  const [estado, salvar, salvando] = useActionState(salvarNomeAcao, FORMULARIO_INICIAL);
  return (
    <form action={salvar} noValidate className="mt-6">
      <label htmlFor="nome" className="rotulo">
        Nome
      </label>
      <div className="mt-2 flex max-w-[30rem] flex-col gap-3 sm:flex-row">
        <input
          id="nome"
          name="nome"
          type="text"
          autoComplete="name"
          maxLength={60}
          required
          defaultValue={nomeAtual}
          aria-invalid={estado.situacao === 'erro' ? true : undefined}
          aria-describedby={estado.situacao === 'erro' ? 'erro-do-nome' : undefined}
          className="campo"
        />
        <button type="submit" className="botao-secundario flex-none" disabled={salvando}>
          {salvando ? 'Salvando...' : 'Salvar nome'}
        </button>
      </div>
      {estado.situacao === 'erro' ? <MensagemDeErro id="erro-do-nome">{estado.mensagem}</MensagemDeErro> : null}
      {estado.situacao === 'ok' ? <MensagemDeSucesso>{estado.mensagem}</MensagemDeSucesso> : null}
    </form>
  );
}

export function FormularioDeExclusao() {
  const [estado, excluir, excluindo] = useActionState(excluirContaAcao, FORMULARIO_INICIAL);
  return (
    <form action={excluir} noValidate className="mt-6">
      <div className="flex gap-3">
        <input
          id="confirmacao"
          name="confirmacao"
          type="checkbox"
          value="sim"
          className="marcador"
          aria-invalid={estado.situacao === 'erro' ? true : undefined}
          aria-describedby={estado.situacao === 'erro' ? 'erro-da-exclusao' : undefined}
        />
        <label htmlFor="confirmacao">Entendo que a exclusão apaga meus dados e não pode ser desfeita.</label>
      </div>
      {estado.situacao === 'erro' ? <MensagemDeErro id="erro-da-exclusao">{estado.mensagem}</MensagemDeErro> : null}
      <button type="submit" className="botao-perigo mt-6" disabled={excluindo}>
        {excluindo ? 'Excluindo...' : 'Excluir minha conta'}
      </button>
    </form>
  );
}
