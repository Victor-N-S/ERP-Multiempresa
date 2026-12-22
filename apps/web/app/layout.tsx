import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = { title: 'ERP Alan', description: 'Gestão para floricultura e paisagismo' };
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) { return <html lang="pt-BR"><body>{children}</body></html>; }
