import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Standrer — 대형을 한눈에",
  description: "음악에 맞춰 공연 대형을 만들고 재생하세요.",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="ko">
      <body>{children}</body>
    </html>
  );
}
