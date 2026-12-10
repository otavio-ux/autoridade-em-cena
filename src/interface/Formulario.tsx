import { CircleAlert, CircleCheck } from 'lucide-react';
import type { ReactNode } from 'react';

/** Mensagem de erro de um campo ou formulário, em vinho, lida pelos leitores de tela. */
export function MensagemDeErro({ id, children }: { id?: string; children: ReactNode }) {
  return (
    <p id={id} role="alert" className="mt-2 flex gap-2 text-[0.9375rem] text-vinho">
      <CircleAlert aria-hidden="true" size={18} strokeWidth={1.75} className="mt-0.5 flex-none" />
      <span>{children}</span>
    </p>
  );
}

/** Confirmação discreta de que deu certo. */
export function MensagemDeSucesso({ children }: { children: ReactNode }) {
  return (
    <p role="status" className="mt-3 flex gap-2 text-[0.9375rem]">
      <CircleCheck aria-hidden="true" size={18} strokeWidth={1.75} className="mt-0.5 flex-none text-vinho" />
      <span>{children}</span>
    </p>
  );
}

export interface EstadoDoFormulario {
  situacao: 'inicial' | 'ok' | 'erro';
  mensagem: string;
}

export const FORMULARIO_INICIAL: EstadoDoFormulario = { situacao: 'inicial', mensagem: '' };
