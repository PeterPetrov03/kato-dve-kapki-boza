import type { Metadata } from "next";
import "./styles.css";

export const metadata: Metadata = {
  title: "Като две капки боза",
  description: "Лагерно шоу за имитации, гласуване и класация"
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="bg">
      <body>
        <div className="app-shell">{children}</div>
      </body>
    </html>
  );
}
