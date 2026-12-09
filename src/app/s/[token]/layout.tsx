import type { Metadata } from "next";

// página reservada: nunca aparece em buscadores
export const metadata: Metadata = { title: "Saúde · Vida Vitoriosa", robots: { index: false, follow: false } };

export default function LayoutSaude({ children }: { children: React.ReactNode }) {
  return children;
}
