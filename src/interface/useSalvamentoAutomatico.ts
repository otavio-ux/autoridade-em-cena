'use client';

import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * Salvamento automático de questionários: escolhas salvam na hora; textos,
 * depois de uma pausa na digitação ou ao sair do campo. Antes de ir para
 * outra página, termina o que estiver pendente (e tenta de novo o que
 * falhou). Usado no diagnóstico e no questionário de identidade.
 */

export type SituacaoDoSalvamento = 'salvando' | 'salvo' | 'erro';

export type ResultadoDoSalvamento = { ok: true } | { ok: false; mensagem: string };

const ESPERA_DA_DIGITACAO = 1200;
const FALHA = 'Não conseguimos salvar agora. Confira a conexão e tente de novo.';

/** Vazio (texto em branco, lista vazia) vira null: apaga a resposta. */
function normalizar(valor: unknown): unknown {
  const limpo = typeof valor === 'string' ? valor.trim() : valor;
  return limpo === undefined || limpo === '' || (Array.isArray(limpo) && limpo.length === 0) ? null : limpo;
}

export function useSalvamentoAutomatico<V>(
  iniciais: Record<string, V>,
  enviar: (codigo: string, valor: unknown) => Promise<ResultadoDoSalvamento>,
) {
  const router = useRouter();
  const [valores, setValores] = useState<Record<string, V | undefined>>(iniciais);
  const [situacoes, setSituacoes] = useState<Record<string, SituacaoDoSalvamento>>({});
  const [mensagem, setMensagem] = useState<string | null>(null);
  const [saindo, setSaindo] = useState(false);
  const pendentes = useRef(new Map<string, Promise<boolean>>());
  const timers = useRef(new Map<string, ReturnType<typeof setTimeout>>());
  const erros = useRef(new Set<string>());
  const salvos = useRef(
    new Map<string, string>(Object.entries(iniciais).map(([codigo, valor]) => [codigo, JSON.stringify(normalizar(valor))])),
  );
  const atuais = useRef(valores);
  atuais.current = valores;

  const salvar = useCallback(
    (codigo: string): Promise<boolean> => {
      const timer = timers.current.get(codigo);
      if (timer) clearTimeout(timer);
      timers.current.delete(codigo);
      const valor = normalizar(atuais.current[codigo]);
      const assinatura = JSON.stringify(valor);
      if (salvos.current.get(codigo) === assinatura && !erros.current.has(codigo)) return Promise.resolve(true);
      if (!salvos.current.has(codigo) && valor === null && !erros.current.has(codigo)) return Promise.resolve(true);

      setSituacoes((antes) => ({ ...antes, [codigo]: 'salvando' }));
      const falhou = (texto: string) => {
        erros.current.add(codigo);
        setMensagem(texto);
        setSituacoes((antes) => ({ ...antes, [codigo]: 'erro' }));
        return false;
      };
      const promessa = enviar(codigo, valor)
        .then((resultado) => {
          if (!resultado.ok) return falhou(resultado.mensagem);
          salvos.current.set(codigo, assinatura);
          erros.current.delete(codigo);
          setSituacoes((antes) => ({ ...antes, [codigo]: 'salvo' }));
          return true;
        })
        .catch(() => falhou(FALHA));
      pendentes.current.set(codigo, promessa);
      void promessa.finally(() => {
        if (pendentes.current.get(codigo) === promessa) pendentes.current.delete(codigo);
      });
      return promessa;
    },
    [enviar],
  );

  /** Muda um valor; com imediato (escolhas), salva já; senão (textos), depois de uma pausa. */
  const mudar = (codigo: string, valor: V | undefined, imediato: boolean) => {
    atuais.current = { ...atuais.current, [codigo]: valor };
    setValores(atuais.current);
    const timer = timers.current.get(codigo);
    if (timer) clearTimeout(timer);
    if (imediato) {
      timers.current.delete(codigo);
      void salvar(codigo);
      return;
    }
    timers.current.set(
      codigo,
      setTimeout(() => void salvar(codigo), ESPERA_DA_DIGITACAO),
    );
  };

  // Ao fechar a página com algo ainda não enviado, o navegador avisa.
  useEffect(() => {
    const avisar = (evento: BeforeUnloadEvent) => {
      if (timers.current.size > 0 || pendentes.current.size > 0) evento.preventDefault();
    };
    window.addEventListener('beforeunload', avisar);
    return () => window.removeEventListener('beforeunload', avisar);
  }, []);

  /** Termina o que estiver pendente e, se tudo salvou, vai para o destino. */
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
  const status: SituacaoDoSalvamento | null = lista.includes('erro')
    ? 'erro'
    : lista.includes('salvando') || saindo
      ? 'salvando'
      : lista.includes('salvo')
        ? 'salvo'
        : null;

  return { valores, mudar, salvar, irPara, status, mensagem, saindo };
}
