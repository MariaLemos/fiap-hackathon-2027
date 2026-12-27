import type { Metadata } from 'next';
import type { PropsWithChildren } from 'react';
import { AppProviders } from './providers';
import './global.css';

export const metadata: Metadata = { title: 'Hackathon 2027' };

export default function RootLayout({ children }: PropsWithChildren) {
  return (
    <html lang="pt-BR">
      <body><AppProviders>{children}</AppProviders></body>
    </html>
  );
}
