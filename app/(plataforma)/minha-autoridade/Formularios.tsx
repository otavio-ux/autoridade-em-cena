'use client';

import { Check } from 'lucide-react';
import { useActionState, useRef, useState } from 'react';
import { FORMULARIO_INICIAL, MensagemDeErro, MensagemDeSucesso } from '@/src/interface/Formulario';
import { useEnvioSemLimpar } from '@/src/interface/useEnvioSemLimpar';
import {
  FONTES,
  LIMITE_DA_ENTRADA,
  LIMITE_DA_FONTE_E_PUBLICO,
  LIMITE_DO_REGISTRO,
  LIMITE_DO_TERRITORIO,
  MAXIMO_DE_TERRITORIOS,
  MAXIMO_POR_FONTE,
  MINIMO_DE_TERRITORIOS,
  NOMES_DAS_FONTES,
  NOMES_DOS_FORMATOS,
  PERGUNTAS_DAS_FONTES,
  type EntradaDaFonte,
  type Fonte,
  type PlanoSalvo,
  type RegistroDeAtividade,
} from '@/src/nucleo/autoridade';
import {
  concluirEtapaDaAutoridadeAcao,
  gerarPlanoAcao,
  marcarAcaoDoPlanoAcao,
  registrarAtividadeAcao,
  salvarMapaAcao,
  salvarPlanoEditadoAcao,
} from './acoes';

type EntradaComChave = EntradaDaFonte & { chave: number };

const BARRA_DE_SALVAR =
  'sticky bottom-0 -mx-5 mt-10 border-t border-cinza-claro bg-marfim px-5 py-4 sm:-mx-8 sm:px-8 lg:mx-0 lg:px-0';

export function EditorDoMapa({
  inicial,
  territoriosDoDna,
}: {
  inicial: { fontes: Record<Fonte, EntradaDaFonte[]>; territorios: string[] };
  /** O item "Territórios de comunicação" do DNA, como referência. */
  territoriosDoDna: string | null;
}) {
  const [estado, salvar, salvando] = useEnvioSemLimpar(salvarMapaAcao, FORMULARIO_INICIAL);
  const contador = useRef(0);
  const nova = (entrada?: EntradaDaFonte): EntradaComChave => ({
    texto: '',
    demonstravel: false,
    fonteEPublico: '',
    ...entrada,
    chave: (contador.current += 1),
  });
  const [fontes, setFontes] = useState<Record<Fonte, EntradaComChave[]>>(
    () =>
      Object.fromEntries(
        FONTES.map((fonte) => [
          fonte,
          inicial.fontes[fonte].length ? inicial.fontes[fonte].map((entrada) => nova(entrada)) : [nova()],
        ]),
      ) as Record<Fonte, EntradaComChave[]>,
  );
  const [territorios, setTerritorios] = useState<{ chave: number; texto: string }[]>(() => {
    const lista = [...inicial.territorios];
    while (lista.length < MINIMO_DE_TERRITORIOS) lista.push('');
    return lista.map((texto) => ({ chave: (contador.current += 1), texto }));
  });

  const mudar = (fonte: Fonte, chave: number, parcial: Partial<EntradaDaFonte>) =>
    setFontes((atual) => ({
      ...atual,
      [fonte]: atual[fonte].map((entrada) => (entrada.chave === chave ? { ...entrada, ...parcial } : entrada)),
    }));
  const enviado = JSON.stringify({
    fontes: Object.fromEntries(FONTES.map((fonte) => [fonte, fontes[fonte].map(({ chave: _chave, ...entrada }) => entrada)])),
    territorios: territorios.map((territorio) => territorio.texto),
  });

  return (
    <form onSubmit={salvar} method="post" noValidate className="mt-8">
      <input type="hidden" name="mapa" value={enviado} />
      <div className="max-w-[42rem] space-y-14">
        {FONTES.map((fonte) => (
          <fieldset key={fonte}>
            <legend className="font-titulo text-[1.625rem]">{NOMES_DAS_FONTES[fonte]}</legend>
            <p className="mt-1">{PERGUNTAS_DAS_FONTES[fonte]}</p>
            <ol className="mt-5 space-y-7">
              {fontes[fonte].map((entrada, indice) => (
                <li key={entrada.chave} className="border-l-2 border-cinza-claro pl-4">
                  <label htmlFor={`${fonte}-${entrada.chave}`} className="rotulo">
                    {NOMES_DAS_FONTES[fonte]} {indice + 1}
                  </label>
                  <textarea
                    id={`${fonte}-${entrada.chave}`}
                    rows={2}
                    maxLength={LIMITE_DA_ENTRADA}
                    value={entrada.texto}
                    onChange={(evento) => mudar(fonte, entrada.chave, { texto: evento.target.value })}
                    className="campo campo-que-cresce mt-2 resize-y"
                  />
                  <label htmlFor={`${fonte}-${entrada.chave}-fonte`} className="rotulo mt-4">
                    Fonte e público <span className="font-normal">(opcional)</span>
                  </label>
                  <p id={`dica-${fonte}-${entrada.chave}`} className="mt-1 text-[0.9375rem]">
                    De onde vem e para quem interessa.
                  </p>
                  <input
                    id={`${fonte}-${entrada.chave}-fonte`}
                    type="text"
                    maxLength={LIMITE_DA_FONTE_E_PUBLICO}
                    value={entrada.fonteEPublico}
                    onChange={(evento) => mudar(fonte, entrada.chave, { fonteEPublico: evento.target.value })}
                    aria-describedby={`dica-${fonte}-${entrada.chave}`}
                    className="campo mt-2"
                  />
                  <label className="mt-4 flex items-start gap-3">
                    <input
                      type="checkbox"
                      className="marcador"
                      checked={entrada.demonstravel}
                      onChange={(evento) => mudar(fonte, entrada.chave, { demonstravel: evento.target.checked })}
                    />
                    <span>Posso demonstrar, sem expor quem não autorizou</span>
                  </label>
                  <button
                    type="button"
                    className="link mt-3 text-[0.9375rem]"
                    onClick={() =>
                      setFontes((atual) => ({ ...atual, [fonte]: atual[fonte].filter((item) => item.chave !== entrada.chave) }))
                    }
                  >
                    Remover {NOMES_DAS_FONTES[fonte].toLowerCase()} {indice + 1}
                  </button>
                </li>
              ))}
            </ol>
            {fontes[fonte].length < MAXIMO_POR_FONTE ? (
              <button
                type="button"
                className="botao-secundario mt-5"
                onClick={() => setFontes((atual) => ({ ...atual, [fonte]: [...atual[fonte], nova()] }))}
              >
                Adicionar em {NOMES_DAS_FONTES[fonte]}
              </button>
            ) : (
              <p className="mt-5 text-[0.9375rem]">Cada fonte aceita até {MAXIMO_POR_FONTE} entradas.</p>
            )}
          </fieldset>
        ))}

        <fieldset>
          <legend className="font-titulo text-[1.625rem]">Territórios</legend>
          <p className="mt-1">
            Os temas que você quer que as pessoas associem a você. Escolha pelo menos {MINIMO_DE_TERRITORIOS}: poucos temas,
            repetidos com exemplos novos, ficam na memória.
          </p>
          {territoriosDoDna ? (
            <p className="mt-3 border-l-2 border-vinho py-1 pl-4 text-[0.9375rem]">
              <span className="font-semibold">No seu DNA de Comunicação:</span> {territoriosDoDna}
            </p>
          ) : null}
          <ol className="mt-5 space-y-4">
            {territorios.map((territorio, indice) => (
              <li key={territorio.chave}>
                <label htmlFor={`territorio-${territorio.chave}`} className="rotulo">
                  Território {indice + 1}
                </label>
                <div className="mt-2 flex items-center gap-3">
                  <input
                    id={`territorio-${territorio.chave}`}
                    type="text"
                    maxLength={LIMITE_DO_TERRITORIO}
                    value={territorio.texto}
                    onChange={(evento) =>
                      setTerritorios((atual) =>
                        atual.map((item) => (item.chave === territorio.chave ? { ...item, texto: evento.target.value } : item)),
                      )
                    }
                    className="campo"
                  />
                  <button
                    type="button"
                    className="link flex-none text-[0.9375rem]"
                    onClick={() => setTerritorios((atual) => atual.filter((item) => item.chave !== territorio.chave))}
                  >
                    Remover
                    <span className="sr-only"> o território {indice + 1}</span>
                  </button>
                </div>
              </li>
            ))}
          </ol>
          {territorios.length < MAXIMO_DE_TERRITORIOS ? (
            <button
              type="button"
              className="botao-secundario mt-5"
              onClick={() => setTerritorios((atual) => [...atual, { chave: (contador.current += 1), texto: '' }])}
            >
              Adicionar território
            </button>
          ) : null}
        </fieldset>
      </div>

      <div className={BARRA_DE_SALVAR}>
        <p className="mb-3 text-[0.9375rem]">Campos em branco são ignorados.</p>
        <button type="submit" className="botao-principal w-full sm:w-auto" disabled={salvando}>
          {salvando ? 'Salvando...' : 'Salvar o mapa'}
        </button>
        {estado.situacao === 'erro' ? <MensagemDeErro>{estado.mensagem}</MensagemDeErro> : null}
      </div>
    </form>
  );
}

export function RegistroDaAtividade({
  codigo,
  entrega,
  inicial,
}: {
  codigo: string;
  entrega: string;
  inicial: RegistroDeAtividade | null;
}) {
  const [estado, salvar, salvando] = useEnvioSemLimpar(registrarAtividadeAcao, FORMULARIO_INICIAL);
  return (
    <form onSubmit={salvar} method="post" noValidate className="mt-6 max-w-[40rem]">
      <input type="hidden" name="codigo" value={codigo} />
      <label htmlFor="registro" className="rotulo">
        Seu registro
      </label>
      {entrega ? (
        <p id="dica-registro" className="mt-1 text-[0.9375rem]">
          {entrega.charAt(0).toUpperCase()}
          {entrega.slice(1)}
        </p>
      ) : null}
      <textarea
        id="registro"
        name="registro"
        rows={5}
        maxLength={LIMITE_DO_REGISTRO}
        defaultValue={inicial?.registro ?? ''}
        aria-describedby={entrega ? 'dica-registro' : undefined}
        className="campo campo-que-cresce mt-2 resize-y"
      />
      <label className="mt-4 flex items-start gap-3">
        <input type="checkbox" name="feita" value="sim" defaultChecked={inicial?.feita ?? false} className="marcador" />
        <span>Fiz esta atividade</span>
      </label>
      <button type="submit" className="botao-principal mt-6" disabled={salvando}>
        {salvando ? 'Salvando...' : 'Salvar registro'}
      </button>
      {estado.situacao === 'erro' ? <MensagemDeErro>{estado.mensagem}</MensagemDeErro> : null}
    </form>
  );
}

export function GerarPlano({
  restantes,
  limite,
  jaTem,
  bloqueio,
}: {
  restantes: number;
  limite: number;
  jaTem: boolean;
  bloqueio: string | null;
}) {
  const [estado, gerar, gerando] = useEnvioSemLimpar(gerarPlanoAcao, FORMULARIO_INICIAL);
  return (
    <form onSubmit={gerar} method="post" noValidate className="mt-6 max-w-[38rem]">
      {jaTem ? (
        <label className="mb-4 flex items-start gap-3">
          <input type="checkbox" name="substituir" value="sim" className="marcador" />
          <span>Entendo que o plano novo substitui o atual, inclusive as edições e as ações marcadas como feitas.</span>
        </label>
      ) : null}
      <button
        type="submit"
        className={jaTem ? 'botao-secundario' : 'botao-principal'}
        disabled={gerando || restantes <= 0 || bloqueio !== null}
      >
        {gerando ? 'Montando o seu plano...' : jaTem ? 'Gerar um plano novo com IA' : 'Gerar meu plano com IA'}
      </button>
      <p aria-live="polite" className="mt-3 text-[0.9375rem]">
        {gerando
          ? 'Isso leva de um a dois minutos. Pode continuar nesta página.'
          : (bloqueio ??
            (restantes > 0
              ? `Você pode gerar até ${limite} ${limite === 1 ? 'plano' : 'planos'} com IA nesta etapa: ${restantes === 1 ? 'resta 1' : `restam ${restantes}`}.`
              : 'Você já usou as gerações com IA desta etapa. Você ainda pode editar o plano à mão.'))}
      </p>
      {estado.situacao === 'erro' ? <MensagemDeErro>{estado.mensagem}</MensagemDeErro> : null}
    </form>
  );
}

export function MarcarAcao({
  versao,
  semana,
  acao,
  feita,
}: {
  versao: number;
  /** Índices da semana e da ação no plano (a partir de 0). */
  semana: number;
  acao: number;
  feita: boolean;
}) {
  const [estado, marcar, marcando] = useActionState(marcarAcaoDoPlanoAcao, FORMULARIO_INICIAL);
  return (
    <form action={marcar} className="nao-imprimir mt-3">
      <input type="hidden" name="versao" value={versao} />
      <input type="hidden" name="semana" value={semana} />
      <input type="hidden" name="acao" value={acao} />
      <input type="hidden" name="feita" value={feita ? 'nao' : 'sim'} />
      <button
        type="submit"
        aria-pressed={feita}
        className="inline-flex min-h-11 items-center gap-2 text-[0.9375rem] font-semibold"
        disabled={marcando}
      >
        <span
          aria-hidden="true"
          className={`flex size-5 items-center justify-center rounded-sutil border ${feita ? 'border-vinho bg-vinho text-marfim' : 'border-cinza bg-marfim'}`}
        >
          {feita ? <Check size={14} strokeWidth={2.5} /> : null}
        </span>
        {marcando ? 'Salvando...' : 'Feita'}
        <span className="sr-only">
          : ação {acao + 1} da semana {semana + 1}
        </span>
      </button>
      {estado.situacao === 'erro' ? <MensagemDeErro>{estado.mensagem}</MensagemDeErro> : null}
      {estado.situacao === 'ok' ? (
        <span role="status" className="sr-only">
          {estado.mensagem}
        </span>
      ) : null}
    </form>
  );
}

export function EditorDoPlano({ versao, plano }: { versao: number; plano: PlanoSalvo }) {
  const [estado, salvar, salvando] = useEnvioSemLimpar(salvarPlanoEditadoAcao, FORMULARIO_INICIAL);
  return (
    <form onSubmit={salvar} method="post" noValidate className="mt-8">
      <input type="hidden" name="versao" value={versao} />
      <div className="max-w-[42rem] space-y-12">
        <div>
          <label htmlFor="associacao-central" className="block font-titulo text-[1.5rem]">
            Associação central
          </label>
          <textarea
            id="associacao-central"
            name="associacaoCentral"
            rows={2}
            maxLength={240}
            defaultValue={plano.associacaoCentral}
            className="campo campo-que-cresce mt-3 resize-y"
          />
        </div>
        {plano.territorios.length ? (
          <fieldset className="space-y-6">
            <legend className="font-titulo text-[1.5rem]">Territórios</legend>
            {plano.territorios.map((item, indice) => (
              <div key={item.territorio}>
                <label htmlFor={`territorio-${indice}`} className="rotulo">
                  Por que {item.territorio}
                </label>
                <textarea
                  id={`territorio-${indice}`}
                  name={`territorio-${indice}`}
                  rows={2}
                  maxLength={300}
                  defaultValue={item.porque}
                  className="campo campo-que-cresce mt-2 resize-y"
                />
              </div>
            ))}
          </fieldset>
        ) : null}
        {plano.semanas.map((semana, indice) => (
          <fieldset key={semana.semana} className="space-y-6">
            <legend className="font-titulo text-[1.5rem]">Semana {semana.semana}</legend>
            <div>
              <label htmlFor={`foco-${indice}`} className="rotulo">
                Foco da semana
              </label>
              <input
                id={`foco-${indice}`}
                name={`foco-${indice}`}
                type="text"
                maxLength={160}
                defaultValue={semana.foco}
                className="campo mt-2"
              />
            </div>
            {semana.acoes.map((acao, posicao) => (
              <div key={posicao} className="border-l-2 border-cinza-claro pl-4">
                <label htmlFor={`acao-${indice}-${posicao}`} className="rotulo">
                  Ação {posicao + 1} ({NOMES_DAS_FONTES[acao.fonte]}, {NOMES_DOS_FORMATOS[acao.formato].toLowerCase()})
                </label>
                <textarea
                  id={`acao-${indice}-${posicao}`}
                  name={`acao-${indice}-${posicao}`}
                  rows={3}
                  maxLength={300}
                  defaultValue={acao.acao}
                  className="campo campo-que-cresce mt-2 resize-y"
                />
                <label htmlFor={`entrega-${indice}-${posicao}`} className="rotulo mt-4">
                  O que registrar
                </label>
                <input
                  id={`entrega-${indice}-${posicao}`}
                  name={`entrega-${indice}-${posicao}`}
                  type="text"
                  maxLength={200}
                  defaultValue={acao.entrega}
                  className="campo mt-2"
                />
              </div>
            ))}
          </fieldset>
        ))}
        <div>
          <label htmlFor="provas-que-faltam" className="block font-titulo text-[1.5rem]">
            Provas que faltam
          </label>
          <p className="mt-1 text-[0.9375rem]">Uma por linha. Apague o que já conseguiu.</p>
          <textarea
            id="provas-que-faltam"
            name="provasQueFaltam"
            rows={4}
            defaultValue={plano.provasQueFaltam.join('\n')}
            className="campo campo-que-cresce mt-3 resize-y"
          />
        </div>
        <div>
          <label htmlFor="cuidados" className="block font-titulo text-[1.5rem]">
            Cuidados
          </label>
          <p className="mt-1 text-[0.9375rem]">Um por linha.</p>
          <textarea
            id="cuidados"
            name="cuidados"
            rows={3}
            defaultValue={plano.cuidados.join('\n')}
            className="campo campo-que-cresce mt-3 resize-y"
          />
        </div>
      </div>
      <div className={BARRA_DE_SALVAR}>
        <button type="submit" className="botao-principal w-full sm:w-auto" disabled={salvando}>
          {salvando ? 'Salvando...' : 'Salvar o plano'}
        </button>
        {estado.situacao === 'erro' ? <MensagemDeErro>{estado.mensagem}</MensagemDeErro> : null}
        {estado.situacao === 'ok' ? <MensagemDeSucesso>{estado.mensagem}</MensagemDeSucesso> : null}
      </div>
    </form>
  );
}

export function ConcluirEtapaDaAutoridade() {
  const [estado, concluir, concluindo] = useActionState(concluirEtapaDaAutoridadeAcao, FORMULARIO_INICIAL);
  return (
    <form action={concluir} className="mt-4">
      <button type="submit" className="botao-secundario" disabled={concluindo}>
        {concluindo ? 'Concluindo...' : 'Concluir esta etapa'}
      </button>
      {estado.situacao === 'erro' ? <MensagemDeErro>{estado.mensagem}</MensagemDeErro> : null}
    </form>
  );
}
