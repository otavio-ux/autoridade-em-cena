'use client';

import { useActionState } from 'react';
import { FORMULARIO_INICIAL, MensagemDeErro, MensagemDeSucesso } from '@/src/interface/Formulario';
import { DIMENSOES, type Dimensao } from '@/src/nucleo/indice';
import { comecarDiagnosticoAcao, concluirDiagnosticoAcao, escolherPrioridadesAcao, gerarInterpretacaoAcao } from './acoes';

export function BotaoDeComecar({ rotulo }: { rotulo: string }) {
  const [estado, comecar, comecando] = useActionState(comecarDiagnosticoAcao, FORMULARIO_INICIAL);
  return (
    <form action={comecar}>
      <button type="submit" className="botao-principal" disabled={comecando}>
        {comecando ? 'Um momento...' : rotulo}
      </button>
      {estado.situacao === 'erro' ? <MensagemDeErro>{estado.mensagem}</MensagemDeErro> : null}
    </form>
  );
}

export function FormularioDeConclusao({ id }: { id: string }) {
  const [estado, concluir, concluindo] = useActionState(concluirDiagnosticoAcao, FORMULARIO_INICIAL);
  return (
    <form action={concluir} className="mt-8">
      <input type="hidden" name="id" value={id} />
      <button type="submit" className="botao-principal" disabled={concluindo}>
        {concluindo ? 'Calculando...' : 'Concluir e ver meu resultado'}
      </button>
      {estado.situacao === 'erro' ? <MensagemDeErro>{estado.mensagem}</MensagemDeErro> : null}
    </form>
  );
}

export function AjusteDoPlano({
  id,
  atuais,
  automatico,
}: {
  id: string;
  atuais: Dimensao[];
  /** O plano atual é a sugestão automática (sem ajuste manual). */
  automatico: boolean;
}) {
  const [estado, salvar, salvando] = useActionState(escolherPrioridadesAcao, FORMULARIO_INICIAL);
  return (
    <form action={salvar} noValidate className="mt-6 grid gap-5 sm:max-w-[34rem]">
      <input type="hidden" name="id" value={id} />
      <div>
        <label htmlFor="primeira-prioridade" className="rotulo">
          Primeira prioridade
        </label>
        <select id="primeira-prioridade" name="primeira" defaultValue={atuais[0] ?? ''} className="campo mt-2">
          {DIMENSOES.map((dimensao) => (
            <option key={dimensao} value={dimensao}>
              {dimensao}
            </option>
          ))}
        </select>
      </div>
      <div>
        <label htmlFor="segunda-prioridade" className="rotulo">
          Segunda prioridade (opcional)
        </label>
        <select id="segunda-prioridade" name="segunda" defaultValue={atuais[1] ?? ''} className="campo mt-2">
          <option value="">Nenhuma</option>
          {DIMENSOES.map((dimensao) => (
            <option key={dimensao} value={dimensao}>
              {dimensao}
            </option>
          ))}
        </select>
      </div>
      <div className="flex flex-col gap-3 sm:flex-row">
        <button type="submit" name="intencao" value="escolher" className="botao-secundario" disabled={salvando}>
          {salvando ? 'Salvando...' : 'Salvar prioridades'}
        </button>
        {!automatico ? (
          <button type="submit" name="intencao" value="automatico" className="botao-secundario" disabled={salvando}>
            Voltar à sugestão automática
          </button>
        ) : null}
      </div>
      {estado.situacao === 'erro' ? <MensagemDeErro>{estado.mensagem}</MensagemDeErro> : null}
      {estado.situacao === 'ok' ? <MensagemDeSucesso>{estado.mensagem}</MensagemDeSucesso> : null}
    </form>
  );
}

/** Pede a leitura do diagnóstico à IA. Só roda com o clique da pessoa. */
export function GerarLeitura({
  id,
  restantes,
  limite,
  jaTem,
}: {
  id: string;
  restantes: number;
  limite: number;
  jaTem: boolean;
}) {
  const [estado, gerar, gerando] = useActionState(gerarInterpretacaoAcao, FORMULARIO_INICIAL);
  return (
    <form action={gerar} className="mt-6">
      <input type="hidden" name="id" value={id} />
      <button type="submit" className={jaTem ? 'botao-secundario' : 'botao-principal'} disabled={gerando || restantes <= 0}>
        {gerando ? 'Gerando a leitura...' : jaTem ? 'Gerar uma nova leitura' : 'Gerar a leitura com IA'}
      </button>
      <p aria-live="polite" className="mt-3 text-[0.9375rem]">
        {gerando
          ? 'Isso leva até um minuto. Pode continuar nesta página.'
          : restantes > 0
            ? `Você pode gerar até ${limite} ${limite === 1 ? 'leitura' : 'leituras'} nesta etapa: ${restantes === 1 ? 'resta 1' : `restam ${restantes}`}.`
            : 'Você já usou as leituras desta etapa.'}
      </p>
      {estado.situacao === 'erro' ? <MensagemDeErro>{estado.mensagem}</MensagemDeErro> : null}
    </form>
  );
}
