'use client';

import { startTransition, useActionState, useCallback, type FormEvent } from 'react';

/**
 * Envia um formulário por uma ação do servidor sem apagar o que a pessoa
 * digitou. Com <form action={...}>, o React limpa os campos depois de toda
 * ação, inclusive quando ela devolve um erro; em textos longos isso faria a
 * pessoa perder a edição. Aqui o envio passa pelo onSubmit.
 */
export function useEnvioSemLimpar<Estado>(
  acao: (anterior: Awaited<Estado>, dados: FormData) => Promise<Estado>,
  inicial: Awaited<Estado>,
): [Awaited<Estado>, (evento: FormEvent<HTMLFormElement>) => void, boolean] {
  const [estado, despachar, pendente] = useActionState<Estado, FormData>(acao, inicial);
  const enviar = useCallback(
    (evento: FormEvent<HTMLFormElement>) => {
      evento.preventDefault();
      const dados = new FormData(evento.currentTarget);
      // O botão que enviou (ex.: "salvar e aprovar") entra nos dados, como num envio comum.
      const botao = (evento.nativeEvent as SubmitEvent).submitter;
      if (botao instanceof HTMLButtonElement && botao.name) dados.set(botao.name, botao.value);
      startTransition(() => despachar(dados));
    },
    [despachar],
  );
  return [estado, enviar, pendente];
}
