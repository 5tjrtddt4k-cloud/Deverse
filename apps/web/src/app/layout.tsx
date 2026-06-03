import type { Metadata } from "next";
import localFont from "next/font/local";
import "./globals.css";
import { Toaster } from "@/components/ui/sonner";
import { AuthProvider } from "@/context/AuthContext";

const deverseFont = localFont({
  src: "../../public/font/GoogleSansFlex.ttf",
  variable: "--font-deverse",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Deverse",
  description: "Welcome to Deverse",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body
        className={`${deverseFont.variable} font-sans antialiased`}
      >
        <AuthProvider>
          {children}
          <Toaster />
        </AuthProvider>
      </body>
    </html>
  );
}
