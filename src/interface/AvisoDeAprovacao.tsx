import { Eye } from 'lucide-react';

/** Para quem tem acesso de teste: o conteúdo mostrado ainda aguarda a aprovação da Aliny. */
export function AvisoDeAprovacao() {
  return (
    <div className="flex gap-4 border-l-2 border-vinho py-1 pl-5">
      <Eye aria-hidden="true" size={22} strokeWidth={1.5} className="mt-0.5 flex-none text-vinho" />
      <div>
        <p className="font-semibold">Prévia para teste</p>
        <p className="mt-1">
          Parte deste conteúdo ainda aguarda a aprovação da Aliny. Você vê porque tem acesso de teste; clientes só veem o que foi
          aprovado.
        </p>
      </div>
    </div>
  );
}
