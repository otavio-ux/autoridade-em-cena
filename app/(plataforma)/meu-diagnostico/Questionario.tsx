'use client';

import { CircleAlert, CircleCheck } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { RespostaDeContexto, RespostaDoItem } from '@/src/nucleo/indice';
import { salvarRespostaAcao } from './acoes';

/**
 * Questionário do diagnóstico, uma parte por página. Cada resposta é salva
 * na hora (escolhas) ou ao sair do campo e depois de uma pausa na digitação
 * (textos), para a pessoa poder parar e continuar depois.
 */

export type PerguntaDoQuestionario =
  | {
      tipo: 'contexto';
      codigo: string;
      pergunta: string;
      resposta: 'aberta' | 'unica' | 'multipla';
      opcoes: string[];
      dica: string | null;
      opcional: boolean;
    }
  | { tipo: 'item'; codigo: string; texto: string };

type Valor = RespostaDoItem | RespostaDeContexto;
type Situacao = 'salvando' | 'salvo' | 'erro';

const ESPERA_DA_DIGITACAO = 1200;

const primeiraMaiuscula = (texto: string) => texto.charAt(0).toUpperCase() + texto.slice(1);

export function Questionario({
  id,
  perguntas,
  escala,
  iniciais,
  anterior,
  proxima,
}: {
  id: string;
  perguntas: PerguntaDoQuestionario[];
  escala: { niveis: { valor: 1 | 2 | 3 | 4 | 5; texto: string }[]; naoSeAplica: string } | null;
  iniciais: Record<string, Valor>;
  anterior: { href: string; rotulo: string } | null;
  proxima: { href: string; rotulo: string };
}) {
  const router = useRouter();
  const [valores, setValores] = useState<Record<string, Valor | undefined>>(iniciais);
  const [situacoes, setSituacoes] = useState<Record<string, Situacao>>({});
  const [mensagem, setMensagem] = useState<string | null>(null);
  const [saindo, setSaindo] = useState(false);
  const pendentes = useRef(new Map<string, Promise<boolean>>());
  const timers = useRef(new Map<string, ReturnType<typeof setTimeout>>());
  const erros = useRef(new Set<string>());
  const salvos = useRef(
    new Map<string, string>(Object.entries(iniciais).map(([codigo, valor]) => [codigo, JSON.stringify(valor)])),
  );
  const atuais = useRef(valores);
  atuais.current = valores;

  const salvar = useCallback(
    (codigo: string): Promise<boolean> => {
      const timer = timers.current.get(codigo);
      if (timer) clearTimeout(timer);
      timers.current.delete(codigo);
      const valor = atuais.current[codigo];
      const normalizado = typeof valor === 'string' ? valor.trim() : valor;
      const enviar =
        normalizado === undefined || normalizado === '' || (Array.isArray(normalizado) && normalizado.length === 0)
          ? null
          : normalizado;
      const assinatura = JSON.stringify(enviar ?? undefined);
      if (salvos.current.get(codigo) === assinatura && !erros.current.has(codigo)) return Promise.resolve(true);

      setSituacoes((antes) => ({ ...antes, [codigo]: 'salvando' }));
      const promessa = salvarRespostaAcao(id, codigo, enviar)
        .then((resultado) => {
          if (resultado.ok) {
            salvos.current.set(codigo, assinatura);
            erros.current.delete(codigo);
            setSituacoes((antes) => ({ ...antes, [codigo]: 'salvo' }));
            return true;
          }
          erros.current.add(codigo);
          setMensagem(resultado.mensagem);
          setSituacoes((antes) => ({ ...antes, [codigo]: 'erro' }));
          return false;
        })
        .catch(() => {
          erros.current.add(codigo);
          setMensagem('Não conseguimos salvar agora. Confira a conexão e tente de novo.');
          setSituacoes((antes) => ({ ...antes, [codigo]: 'erro' }));
          return false;
        });
      pendentes.current.set(codigo, promessa);
      void promessa.finally(() => {
        if (pendentes.current.get(codigo) === promessa) pendentes.current.delete(codigo);
      });
      return promessa;
    },
    [id],
  );

  const mudar = (codigo: string, valor: Valor | undefined, imediato: boolean) => {
    atuais.current = { ...atuais.current, [codigo]: valor };
    setValores(atuais.current);
    if (imediato) {
      void salvar(codigo);
      return;
    }
    const timer = timers.current.get(codigo);
    if (timer) clearTimeout(timer);
    timers.current.set(
      codigo,
      setTimeout(() => void salvar(codigo), ESPERA_DA_DIGITACAO),
    );
  };

  // Ao sair da página com texto ainda não enviado, o navegador avisa.
  useEffect(() => {
    const avisar = (evento: BeforeUnloadEvent) => {
      if (timers.current.size > 0 || pendentes.current.size > 0) evento.preventDefault();
    };
    window.addEventListener('beforeunload', avisar);
    return () => window.removeEventListener('beforeunload', avisar);
  }, []);

  async function irPara(destino: string) {
    setSaindo(true);
    setMensagem(null);
    const codigos = new Set([...timers.current.keys(), ...erros.current]);
    const resultados = await Promise.all([...[...codigos].map((codigo) => salvar(codigo)), ...pendentes.current.values()]);
    if (resultados.every(Boolean)) {
      router.push(destino);
      return;
    }
    setSaindo(false);
  }

  const lista = Object.values(situacoes);
  const status = lista.includes('erro')
    ? 'erro'
    : lista.includes('salvando') || saindo
      ? 'salvando'
      : lista.includes('salvo')
        ? 'salvo'
        : null;

  return (
    <div>
      <ol className="space-y-10">
        {perguntas.map((pergunta) => (
          <li key={pergunta.codigo}>
            {pergunta.tipo === 'item' ? (
              <ItemDaEscala
                codigo={pergunta.codigo}
                texto={pergunta.texto}
                escala={escala}
                valor={valores[pergunta.codigo] as RespostaDoItem | undefined}
                aoMudar={(valor) => mudar(pergunta.codigo, valor, true)}
              />
            ) : (
              <PerguntaDeContexto
                pergunta={pergunta}
                valor={valores[pergunta.codigo] as RespostaDeContexto | undefined}
                aoMudar={(valor, imediato) => mudar(pergunta.codigo, valor, imediato)}
                aoSair={() => void salvar(pergunta.codigo)}
              />
            )}
          </li>
        ))}
      </ol>

      <div className="sticky bottom-0 -mx-5 mt-12 border-t border-cinza-claro bg-marfim px-5 py-4 sm:-mx-8 sm:px-8 lg:mx-0 lg:px-0">
        <p aria-live="polite" className="mb-3 flex min-h-6 items-center gap-2 text-[0.9375rem]">
          {status === 'salvo' ? (
            <>
              <CircleCheck aria-hidden="true" size={18} strokeWidth={1.75} className="text-vinho" />
              Respostas salvas.
            </>
          ) : status === 'salvando' ? (
            'Salvando...'
          ) : status === 'erro' ? (
            <span className="flex items-center gap-2 text-vinho">
              <CircleAlert aria-hidden="true" size={18} strokeWidth={1.75} />
              {mensagem ?? 'Uma resposta não foi salva.'}
            </span>
          ) : (
            'Cada resposta fica salva assim que você responde.'
          )}
        </p>
        <div className={anterior ? 'grid grid-cols-2 gap-2 sm:flex sm:gap-3' : 'flex'}>
          {anterior ? (
            <button
              type="button"
              className="botao-secundario px-3 sm:px-6"
              disabled={saindo}
              onClick={() => irPara(anterior.href)}
            >
              {anterior.rotulo}
            </button>
          ) : null}
          <button
            type="button"
            className={`botao-principal ${anterior ? 'px-3 sm:px-6' : 'w-full sm:w-auto'}`}
            disabled={saindo}
            onClick={() => irPara(proxima.href)}
          >
            {saindo ? 'Salvando...' : status === 'erro' ? 'Tentar de novo e continuar' : proxima.rotulo}
          </button>
        </div>
      </div>
    </div>
  );
}

function ItemDaEscala({
  codigo,
  texto,
  escala,
  valor,
  aoMudar,
}: {
  codigo: string;
  texto: string;
  escala: { niveis: { valor: 1 | 2 | 3 | 4 | 5; texto: string }[]; naoSeAplica: string } | null;
  valor: RespostaDoItem | undefined;
  aoMudar: (valor: RespostaDoItem) => void;
}) {
  const opcoes: { valor: RespostaDoItem; rotulo: string }[] = [
    ...(escala?.niveis ?? []).map((nivel) => ({
      valor: nivel.valor,
      rotulo: `${nivel.valor}. ${primeiraMaiuscula(nivel.texto)}`,
    })),
    { valor: 'na', rotulo: escala?.naoSeAplica ?? 'Ainda não tive oportunidade / não se aplica' },
  ];
  return (
    <fieldset>
      <legend className="text-[1.0625rem] font-semibold">{texto}</legend>
      <div className="mt-4 grid gap-2">
        {opcoes.map((opcao) => (
          <label key={opcao.valor} className={`opcao ${opcao.valor === 'na' ? 'mt-2' : ''}`}>
            <input
              type="radio"
              className="losango"
              name={codigo}
              value={opcao.valor}
              checked={valor === opcao.valor}
              onChange={() => aoMudar(opcao.valor)}
            />
            <span>{opcao.rotulo}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function PerguntaDeContexto({
  pergunta,
  valor,
  aoMudar,
  aoSair,
}: {
  pergunta: Extract<PerguntaDoQuestionario, { tipo: 'contexto' }>;
  valor: RespostaDeContexto | undefined;
  aoMudar: (valor: RespostaDeContexto | undefined, imediato: boolean) => void;
  aoSair: () => void;
}) {
  const idDaDica = `dica-${pergunta.codigo}`;
  const titulo = (
    <>
      {pergunta.pergunta}
      {pergunta.opcional ? <span className="font-normal"> (opcional)</span> : null}
    </>
  );
  const dica = pergunta.dica ? (
    <p id={idDaDica} className="mt-1 text-[0.9375rem]">
      Dica: {pergunta.dica}.
    </p>
  ) : null;

  if (pergunta.resposta === 'aberta') {
    return (
      <div>
        <label htmlFor={`campo-${pergunta.codigo}`} className="block text-[1.0625rem] font-semibold">
          {titulo}
        </label>
        {dica}
        <textarea
          id={`campo-${pergunta.codigo}`}
          name={pergunta.codigo}
          rows={3}
          maxLength={3000}
          aria-describedby={pergunta.dica ? idDaDica : undefined}
          className="campo campo-que-cresce mt-3 resize-y"
          value={typeof valor === 'string' ? valor : ''}
          onChange={(evento) => aoMudar(evento.target.value, false)}
          onBlur={aoSair}
        />
      </div>
    );
  }

  const marcadas = Array.isArray(valor) ? valor : typeof valor === 'string' ? [valor] : [];
  return (
    <fieldset aria-describedby={pergunta.dica ? idDaDica : undefined}>
      <legend className="text-[1.0625rem] font-semibold">{titulo}</legend>
      {dica}
      {pergunta.resposta === 'multipla' ? <p className="mt-1 text-[0.9375rem]">Marque todas as que valem para você.</p> : null}
      <div className="mt-4 grid gap-2">
        {pergunta.opcoes.map((opcao) => {
          const marcada = marcadas.includes(opcao);
          return (
            <label key={opcao} className="opcao">
              {pergunta.resposta === 'multipla' ? (
                <input
                  type="checkbox"
                  className="marcador mt-0.5"
                  name={pergunta.codigo}
                  value={opcao}
                  checked={marcada}
                  onChange={() => {
                    const novas = marcada ? marcadas.filter((item) => item !== opcao) : [...marcadas, opcao];
                    aoMudar(novas.length ? pergunta.opcoes.filter((item) => novas.includes(item)) : undefined, true);
                  }}
                />
              ) : (
                <input
                  type="radio"
                  className="losango"
                  name={pergunta.codigo}
                  value={opcao}
                  checked={marcada}
                  onChange={() => aoMudar(opcao, true)}
                />
              )}
              <span>{primeiraMaiuscula(opcao)}</span>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}
