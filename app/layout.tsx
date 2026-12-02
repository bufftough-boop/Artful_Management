import type {Metadata} from 'next';
import './globals.css'; // Global styles

export const metadata: Metadata = {
  title: 'Expense and Cash Flow Tracker',
  description: 'Track expenses, freelance clients, invoices, cash flow forecast, and USD to INR conversions with real-time financial insights.',
  openGraph: {
    title: 'Expense and Cash Flow Tracker',
    description: 'Track expenses, freelance clients, invoices, cash flow forecast, and USD to INR conversions with real-time financial insights.',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Expense and Cash Flow Tracker',
    description: 'Track expenses, freelance clients, invoices, cash flow forecast, and USD to INR conversions with real-time financial insights.',
  },
};

export default function RootLayout({children}: {children: React.ReactNode}) {
  return (
    <html lang="en">
      <body suppressHydrationWarning>{children}</body>
    </html>
  );
}
