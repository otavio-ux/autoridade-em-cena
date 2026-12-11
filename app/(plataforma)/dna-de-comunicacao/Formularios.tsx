'use client';

import { Printer } from 'lucide-react';
import { useActionState, useCallback } from 'react';
import { BarraDoQuestionario } from '@/src/interface/BarraDoQuestionario';
import { FORMULARIO_INICIAL, MensagemDeErro, MensagemDeSucesso } from '@/src/interface/Formulario';
import { useSalvamentoAutomatico } from '@/src/interface/useSalvamentoAutomatico';
import type { DnaSalvo, PerguntaDeIdentidade, RespostaDeIdentidade } from '@/src/nucleo/dna';
import { aprovarDnaAcao, gerarDnaAcao, restaurarDnaAcao, salvarDnaEditadoAcao, salvarRespostaDeIdentidadeAcao } from './acoes';

export function QuestionarioDeIdentidade({
  perguntas,
  iniciais,
  anterior,
  proxima,
}: {
  perguntas: PerguntaDeIdentidade[];
  iniciais: Record<string, RespostaDeIdentidade>;
  anterior: { href: string; rotulo: string } | null;
  proxima: { href: string; rotulo: string };
}) {
  const enviar = useCallback((codigo: string, valor: unknown) => salvarRespostaDeIdentidadeAcao(codigo, valor), []);
  const { valores, mudar, salvar, irPara, status, mensagem, saindo } = useSalvamentoAutomatico<RespostaDeIdentidade>(
    iniciais,
    enviar,
  );

  return (
    <div>
      <ol className="space-y-12">
        {perguntas.map((pergunta) => {
          const valor = valores[pergunta.codigo];
          const naoSei = valor !== undefined && 'naoSeiAinda' in valor;
          const texto = valor !== undefined && 'texto' in valor ? valor.texto : '';
          return (
            <li key={pergunta.codigo}>
              <label htmlFor={`campo-${pergunta.codigo}`} className="block text-[1.0625rem] font-semibold">
                {pergunta.pergunta}
              </label>
              <p id={`dica-${pergunta.codigo}`} className="mt-1 text-[0.9375rem]">
                Uma boa resposta traz: {pergunta.boaResposta.charAt(0).toLowerCase()}
                {pergunta.boaResposta.slice(1)}
              </p>
              <textarea
                id={`campo-${pergunta.codigo}`}
                name={pergunta.codigo}
                rows={4}
                maxLength={4000}
                aria-describedby={`dica-${pergunta.codigo}`}
                className="campo campo-que-cresce mt-3 resize-y"
                value={texto}
                disabled={naoSei}
                onChange={(evento) =>
                  mudar(pergunta.codigo, evento.target.value ? { texto: evento.target.value } : undefined, false)
                }
                onBlur={() => void salvar(pergunta.codigo)}
              />
              <label className="mt-3 flex items-start gap-3 text-[0.9375rem]">
                <input
                  type="checkbox"
                  className="marcador"
                  checked={naoSei}
                  onChange={(evento) => mudar(pergunta.codigo, evento.target.checked ? { naoSeiAinda: true } : undefined, true)}
                />
                <span>Não sei ainda</span>
              </label>
            </li>
          );
        })}
      </ol>
      <BarraDoQuestionario
        status={status}
        mensagem={mensagem}
        saindo={saindo}
        anterior={anterior}
        proxima={proxima}
        irPara={(destino) => void irPara(destino)}
      />
    </div>
  );
}

export function GerarDna({
  restantes,
  limite,
  jaTem,
  bloqueio,
}: {
  restantes: number;
  limite: number;
  jaTem: boolean;
  /** Motivo para não gerar ainda (ex.: poucas respostas), quando houver. */
  bloqueio: string | null;
}) {
  const [estado, gerar, gerando] = useActionState(gerarDnaAcao, FORMULARIO_INICIAL);
  return (
    <form action={gerar} className="mt-6">
      <button
        type="submit"
        className={jaTem ? 'botao-secundario' : 'botao-principal'}
        disabled={gerando || restantes <= 0 || bloqueio !== null}
      >
        {gerando ? 'Gerando o seu DNA...' : jaTem ? 'Gerar uma nova versão com IA' : 'Gerar meu DNA com IA'}
      </button>
      <p aria-live="polite" className="mt-3 text-[0.9375rem]">
        {gerando
          ? 'Isso leva de um a dois minutos. Pode continuar nesta página.'
          : (bloqueio ??
            (restantes > 0
              ? `Você pode gerar até ${limite} ${limite === 1 ? 'versão' : 'versões'} com IA nesta etapa: ${restantes === 1 ? 'resta 1' : `restam ${restantes}`}.`
              : 'Você já usou as gerações com IA desta etapa. Você ainda pode editar o seu DNA à mão.'))}
      </p>
      {estado.situacao === 'erro' ? <MensagemDeErro>{estado.mensagem}</MensagemDeErro> : null}
    </form>
  );
}

export function AprovarDna({ versao }: { versao: number }) {
  const [estado, aprovar, aprovando] = useActionState(aprovarDnaAcao, FORMULARIO_INICIAL);
  return (
    <form action={aprovar}>
      <input type="hidden" name="versao" value={versao} />
      <button type="submit" className="botao-principal" disabled={aprovando}>
        {aprovando ? 'Aprovando...' : 'Aprovar este DNA'}
      </button>
      {estado.situacao === 'erro' ? <MensagemDeErro>{estado.mensagem}</MensagemDeErro> : null}
    </form>
  );
}

export function RestaurarDna({ versao, versaoAntiga }: { versao: number; versaoAntiga: number }) {
  const [estado, restaurar, restaurando] = useActionState(restaurarDnaAcao, FORMULARIO_INICIAL);
  return (
    <form action={restaurar} className="mt-4">
      <input type="hidden" name="versao" value={versao} />
      <input type="hidden" name="versaoAntiga" value={versaoAntiga} />
      <button type="submit" className="botao-secundario" disabled={restaurando}>
        {restaurando ? 'Restaurando...' : `Restaurar a versão ${versaoAntiga}`}
      </button>
      <p className="mt-2 text-[0.875rem]">A versão restaurada vira uma versão nova, em rascunho, para você revisar e aprovar.</p>
      {estado.situacao === 'erro' ? <MensagemDeErro>{estado.mensagem}</MensagemDeErro> : null}
    </form>
  );
}

export function BotaoDeImprimir() {
  return (
    <button type="button" className="botao-secundario" onClick={() => window.print()}>
      <Printer aria-hidden="true" size={18} strokeWidth={1.5} />
      Imprimir ou salvar em PDF
    </button>
  );
}

export function EditorDoDna({ versao, conteudo }: { versao: number; conteudo: DnaSalvo }) {
  const [estado, salvar, salvando] = useActionState(salvarDnaEditadoAcao, FORMULARIO_INICIAL);
  return (
    <form action={salvar} noValidate className="mt-8 space-y-8">
      <input type="hidden" name="versao" value={versao} />
      <div>
        <label htmlFor="mensagem-central" className="block font-titulo text-[1.375rem]">
          Mensagem central
        </label>
        <textarea
          id="mensagem-central"
          name="mensagemCentral"
          rows={2}
          maxLength={300}
          defaultValue={conteudo.mensagemCentral}
          className="campo campo-que-cresce mt-3 resize-y"
        />
      </div>
      {conteudo.itens.map((item, indice) => (
        <div key={item.item}>
          <label htmlFor={`item-${indice}`} className="block font-titulo text-[1.375rem]">
            {item.item}
          </label>
          <textarea
            id={`item-${indice}`}
            name={`item-${indice}`}
            rows={3}
            maxLength={800}
            defaultValue={item.texto}
            className="campo campo-que-cresce mt-3 resize-y"
          />
        </div>
      ))}
      <div>
        <label htmlFor="pendencias" className="block font-titulo text-[1.375rem]">
          O que falta validar
        </label>
        <p className="mt-1 text-[0.9375rem]">Uma por linha. Apague o que já resolveu.</p>
        <textarea
          id="pendencias"
          name="pendencias"
          rows={4}
          defaultValue={conteudo.pendencias.join('\n')}
          className="campo campo-que-cresce mt-3 resize-y"
        />
      </div>
      <div className="sticky bottom-0 -mx-5 border-t border-cinza-claro bg-marfim px-5 py-4 sm:-mx-8 sm:px-8 lg:mx-0 lg:px-0">
        <p className="mb-3 text-[0.9375rem]">
          Ao salvar, as mudanças viram uma versão nova, em rascunho, que você aprova depois.
        </p>
        <button type="submit" className="botao-principal w-full sm:w-auto" disabled={salvando}>
          {salvando ? 'Salvando...' : 'Salvar nova versão'}
        </button>
        {estado.situacao === 'erro' ? <MensagemDeErro>{estado.mensagem}</MensagemDeErro> : null}
        {estado.situacao === 'ok' ? <MensagemDeSucesso>{estado.mensagem}</MensagemDeSucesso> : null}
      </div>
    </form>
  );
}
