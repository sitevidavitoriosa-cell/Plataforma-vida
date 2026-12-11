import { temaDe, descricaoEd } from "./cores";
import type { Edicao } from "./tipos";

export type LinhaCheckin = { nome: string; quarto: string | null };
const hexRgb = (h: string): [number, number, number] => { const n = parseInt(h.replace("#", ""), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
const ordenar = (l: LinhaCheckin[]) => l.slice().sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));

/** Lista de presença para o check-in presencial: Nº, nome, quarto e uma lacuna para assinar. A4 em pé, em ordem alfabética. */
export async function pdfCheckin(ed: Edicao, rotulo: string, linhas: LinhaCheckin[]): Promise<Blob> {
  const { jsPDF } = await import("jspdf");
  const d = new jsPDF({ unit: "mm", format: "a4", orientation: "portrait" });
  const W = 210, H = 297, M = 10, LH = 9.2;
  const marca = hexRgb(temaDe(ed).marca);
  const lista = ordenar(linhas);
  const agora = new Date().toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" });
  const cols = { n: M + 2, nome: M + 13, quarto: M + 90, ass: M + 112 };
  const cabecalho = (primeira: boolean) => {
    let y = M;
    if (primeira) {
      d.setFillColor(...marca); d.rect(0, 0, W, 20, "F");
      d.setTextColor(255, 255, 255); d.setFont("helvetica", "bold"); d.setFontSize(16); d.text(`Check-in · ${ed.nome}`, M, 10);
      d.setFont("helvetica", "normal"); d.setFontSize(9); d.text(`${rotulo} · ${lista.length} ${lista.length === 1 ? "pessoa" : "pessoas"} · ${descricaoEd(ed)} · gerado em ${agora}`, M, 16);
      y = 24;
    }
    d.setFillColor(40, 40, 40); d.rect(M, y, W - 2 * M, 7, "F");
    d.setTextColor(255, 255, 255); d.setFont("helvetica", "bold"); d.setFontSize(9);
    d.text("Nº", cols.n, y + 4.8); d.text("NOME", cols.nome, y + 4.8); d.text("QUARTO", cols.quarto, y + 4.8); d.text("ASSINATURA", cols.ass, y + 4.8);
    return y + 7;
  };
  let y = cabecalho(true);
  lista.forEach((p, i) => {
    if (y + LH > H - 12) { d.addPage(); y = cabecalho(false); }
    if (i % 2 === 1) { d.setFillColor(245, 246, 248); d.rect(M, y, W - 2 * M, LH, "F"); }
    d.setTextColor(30, 30, 30); d.setFont("helvetica", "normal"); d.setFontSize(8); d.text(String(i + 1), cols.n, y + 5.8);
    d.setFont("helvetica", "bold"); let fs = 10.5; d.setFontSize(fs); while (fs > 6.5 && d.getTextWidth(p.nome) > 74) { fs -= 0.5; d.setFontSize(fs); } d.text(p.nome, cols.nome, y + 5.9);
    d.setFont("helvetica", "normal"); d.setFontSize(10); d.text(p.quarto ?? "—", cols.quarto, y + 5.9);
    d.setDrawColor(150, 150, 150); d.setLineWidth(0.25); d.line(cols.ass, y + LH - 1.8, W - M - 2, y + LH - 1.8); // lacuna da assinatura
    d.setDrawColor(225, 225, 225); d.setLineWidth(0.15); d.line(M, y + LH, W - M, y + LH);
    y += LH;
  });
  const n = d.getNumberOfPages();
  for (let p = 1; p <= n; p++) { d.setPage(p); d.setTextColor(120, 120, 120); d.setFont("helvetica", "normal"); d.setFontSize(8); d.text(`Página ${p} de ${n}`, W - M, H - 6, { align: "right" }); }
  return d.output("blob");
}

export async function excelCheckin(rotulo: string, linhas: LinhaCheckin[]): Promise<Blob> {
  const XLSX = await import("xlsx");
  const ws = XLSX.utils.aoa_to_sheet([["Nº", "Nome", "Quarto", "Assinatura"], ...ordenar(linhas).map((l, i) => [i + 1, l.nome, l.quarto ?? "", ""])]);
  ws["!cols"] = [{ wch: 5 }, { wch: 44 }, { wch: 12 }, { wch: 38 }];
  const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, rotulo.slice(0, 30));
  return new Blob([XLSX.write(wb, { type: "array", bookType: "xlsx" })], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
}
