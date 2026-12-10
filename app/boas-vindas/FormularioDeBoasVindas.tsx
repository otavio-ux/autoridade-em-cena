'use client';

import Link from 'next/link';
import { useActionState } from 'react';
import { MensagemDeErro } from '@/src/interface/Formulario';
import { registrarBoasVindasAcao, type EstadoDasBoasVindas } from './acoes';

export function FormularioDeBoasVindas({ nomeAtual }: { nomeAtual: string }) {
  const inicial: EstadoDasBoasVindas = { erroNoNome: null, erroNosTermos: null, erroGeral: null, nome: nomeAtual };
  const [estado, enviar, enviando] = useActionState(registrarBoasVindasAcao, inicial);
  return (
    <form action={enviar} noValidate className="mt-10">
      <label htmlFor="nome" className="rotulo">
        Como podemos te chamar?
      </label>
      <input
        id="nome"
        name="nome"
        type="text"
        autoComplete="given-name"
        maxLength={60}
        required
        defaultValue={estado.nome}
        aria-invalid={estado.erroNoNome ? true : undefined}
        aria-describedby={estado.erroNoNome ? 'erro-do-nome' : undefined}
        className="campo mt-2 max-w-[24rem]"
      />
      {estado.erroNoNome ? <MensagemDeErro id="erro-do-nome">{estado.erroNoNome}</MensagemDeErro> : null}

      <div className="mt-10 border-t border-cinza-claro pt-8">
        <h2 className="text-[1.375rem]">Seus dados e a inteligência artificial</h2>
        <p className="mt-3 max-w-[36rem]">
          Em três momentos da configuração (o resultado do diagnóstico, o DNA de Comunicação e o plano de autoridade),
          a plataforma envia as suas respostas a um serviço de inteligência artificial para escrever o seu material.
          Fora disso, nada do que você salva passa por IA. A plataforma não usa os seus dados para treinar modelos de
          IA.
        </p>
        <div className="mt-6 flex gap-3">
          <input
            id="termos"
            name="termos"
            type="checkbox"
            value="sim"
            className="marcador"
            aria-invalid={estado.erroNosTermos ? true : undefined}
            aria-describedby={estado.erroNosTermos ? 'erro-dos-termos' : undefined}
          />
          <label htmlFor="termos">
            Li e aceito os{' '}
            <Link href="/termos" target="_blank" className="link">
              Termos de uso
            </Link>{' '}
            e a{' '}
            <Link href="/privacidade" target="_blank" className="link">
              Política de privacidade
            </Link>
            .
          </label>
        </div>
        {estado.erroNosTermos ? <MensagemDeErro id="erro-dos-termos">{estado.erroNosTermos}</MensagemDeErro> : null}
      </div>

      {estado.erroGeral ? <MensagemDeErro>{estado.erroGeral}</MensagemDeErro> : null}
      <button type="submit" className="botao-principal mt-10 w-full sm:w-auto" disabled={enviando} aria-disabled={enviando}>
        {enviando ? 'Salvando...' : 'Começar'}
      </button>
    </form>
  );
}
