import { Geist, Geist_Mono, Noto_Sans_KR } from "next/font/google";
import "./globals.css";

const notoSansKr = Noto_Sans_KR({
  weight: ["400", "600"],
  preload: false,
});

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata = {
  title: "PacketLab 패킷 실험실",
  description: "ESP32 센서 통신을 엿보고, 위조하고, 막아 보는 네트워크 보안 실습",
};

export default function RootLayout({ children }) {
  return (
    <html
      lang="ko"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className={`${notoSansKr.className} min-h-full flex flex-col`}>
        {children}
      </body>
    </html>
  );
}
