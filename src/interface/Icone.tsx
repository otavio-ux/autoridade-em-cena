import {
  Award,
  BookMarked,
  BookOpen,
  CalendarDays,
  CircleUser,
  Clapperboard,
  ClipboardCheck,
  Compass,
  Dna,
  Footprints,
  Library,
  Mic,
  MonitorPlay,
  Radar,
  ScrollText,
  SlidersHorizontal,
  TrendingUp,
  type LucideIcon,
} from 'lucide-react';
import type { NomeDoIcone } from '../nucleo/menu';

/** Ícones lineares do menu (traço fino, sem preenchimento). */
const ICONES: Record<NomeDoIcone, LucideIcon> = {
  'primeiros-passos': Footprints,
  'visao-geral': Compass,
  diagnostico: ClipboardCheck,
  dna: Dna,
  narrativas: BookOpen,
  autoridade: Award,
  evolucao: TrendingUp,
  radar: Radar,
  roteiros: ScrollText,
  teleprompter: MonitorPlay,
  conteudos: Library,
  calendario: CalendarDays,
  laboratorio: Mic,
  gravacao: Clapperboard,
  'configurar-ia': SlidersHorizontal,
  guia: BookMarked,
  conta: CircleUser,
};

export function Icone({ nome, tamanho = 18, className }: { nome: NomeDoIcone; tamanho?: number; className?: string }) {
  const Componente = ICONES[nome];
  return <Componente aria-hidden="true" size={tamanho} strokeWidth={1.5} className={className} />;
}
