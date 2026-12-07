import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'AI Business Tycoon 3D | Interactive Venture & AI Automation Simulator',
  description:
    'Interactive 3D business simulation game with $1,000 starting capital, selectable business types, fake email client, BYOK AI automation, financial investments, and competitive leaderboard.',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="dark">
      <body className="min-h-screen bg-slate-950 text-slate-100 antialiased selection:bg-sky-500/30 selection:text-sky-100">
        {children}
      </body>
    </html>
  );
}
