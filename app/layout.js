import './globals.css';
import { APP_NAME } from '@/lib/brand';

export const metadata = {
  title: APP_NAME,
  description: 'Employee records, plantilla, CSC IGHR, certificates and reports for the LGU-Asuncion HRMO.',
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link href="https://fonts.googleapis.com/css2?family=Poppins:wght@400;500;600;700;800&display=swap" rel="stylesheet" />
      </head>
      <body>{children}</body>
    </html>
  );
}
