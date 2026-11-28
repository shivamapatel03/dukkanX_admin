import type { Metadata } from "next";
import { ThemeProvider } from "@/components/theme/ThemeProvider";
import "./globals.css";

export const metadata: Metadata = {
  title: "DukaanX Super Admin — Platform Management Console",
  description:
    "Private DukaanX Super Admin dashboard for managing shop owners, subscriptions, Razorpay payments, FCM notifications, devices, and support.",
};

const THEME_INIT_SCRIPT = `
(function(){
  try {
    var t = localStorage.getItem('dx_admin_theme');
    var theme = t === 'light' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', theme);
    if (theme === 'dark') document.documentElement.classList.add('dark');
    else document.documentElement.classList.remove('dark');
  } catch (e) {}
})();
`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="dark" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="min-h-screen bg-[var(--dx-bg-primary)] text-[var(--dx-text-primary)] font-sans antialiased selection:bg-[#A3F45B] selection:text-[#050900]">
        <ThemeProvider>{children}</ThemeProvider>
      </body>
    </html>
  );
}
