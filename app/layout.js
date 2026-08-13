import './globals.css';

export const metadata = {
  title: 'noteAccounting',
  description: 'Pencatatan pengeluaran dan pendapatan harian',
};

export default function RootLayout({ children }) {
  return (
    <html lang="id">
      <body>{children}</body>
    </html>
  );
}
