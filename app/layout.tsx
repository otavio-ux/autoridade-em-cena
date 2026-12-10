import type { Metadata, Viewport } from 'next';
import localFont from 'next/font/local';
import type { ReactNode } from 'react';
import { MARCA } from '@/src/nucleo/marca';
import './globals.css';

// Fontes servidas pelo próprio site (licença SIL Open Font License), sem depender do Google.
const titulo = localFont({
  src: [
    { path: './fontes/playfair-display-latin-wght-normal.woff2', weight: '400 900', style: 'normal' },
    { path: './fontes/playfair-display-latin-wght-italic.woff2', weight: '400 900', style: 'italic' },
  ],
  variable: '--fonte-titulo',
  display: 'swap',
});

const texto = localFont({
  src: [{ path: './fontes/inter-latin-wght-normal.woff2', weight: '100 900', style: 'normal' }],
  variable: '--fonte-texto',
  display: 'swap',
});

export const metadata: Metadata = {
  title: { default: MARCA.produto, template: `%s | ${MARCA.produto}` },
  description: MARCA.categoria,
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  themeColor: '#F5F1E8',
  colorScheme: 'light',
};

export default function RaizDoSite({ children }: { children: ReactNode }) {
  return (
    <html lang="pt-BR" className={`${titulo.variable} ${texto.variable}`}>
      <body>{children}</body>
    </html>
  );
}
