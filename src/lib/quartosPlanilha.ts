import { norm } from "./tipos";

/** Modelo vazio com a coluna Encontrista (uma linha por vaga do quarto). */
export async function baixarModeloQuarto(vagas: number, nomeQuarto: string) {
  const XLSX = await import("xlsx");
  const linhas = Array.from({ length: Math.max(1, vagas) }, () => [""]);
  const ws = XLSX.utils.aoa_to_sheet([["Encontrista"], ...linhas]);
  ws["!cols"] = [{ wch: 42 }];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, (nomeQuarto || "Quarto").slice(0, 28));
  XLSX.writeFile(wb, "Modelo_quarto.xlsx");
}

/** Lê os nomes da primeira coluna (ignora o cabeçalho "Encontrista" e linhas vazias). */
export async function lerNomesQuarto(f: File): Promise<string[]> {
  const XLSX = await import("xlsx");
  const wb = XLSX.read(await f.arrayBuffer(), { type: "array" });
  const rows = XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets[wb.SheetNames[0]], { header: 1, blankrows: false, defval: "" }) as unknown[][];
  return rows.map((r) => String(r[0] ?? "").trim()).filter((n, i) => n && !(i === 0 && norm(n).startsWith("encontrista")));
}

const limpo = (t: string) => norm(t).replace(/[^a-z0-9]+/g, " ").trim();

/** Acha a pessoa pelo nome: igual, ou todas as palavras contidas no nome (se só uma pessoa servir). */
export function acharPessoa<T extends { nome: string }>(nome: string, pessoas: T[]): T | null {
  const n = limpo(nome);
  if (!n) return null;
  const igual = pessoas.filter((p) => limpo(p.nome) === n);
  if (igual.length === 1) return igual[0];
  if (igual.length > 1) return null;
  const palavras = n.split(" ");
  const parecidos = pessoas.filter((p) => { const pn = " " + limpo(p.nome) + " "; return palavras.every((w) => pn.includes(" " + w + " ")); });
  return parecidos.length === 1 ? parecidos[0] : null;
}

export type QuartoPlanilha = { nome: string; sexo: "Feminino" | "Masculino"; vagas: number; nomes: string[]; nums: number[] };

/**
 * Lê a planilha com vários quartos em blocos (um título "QUARTO FEMININO - Nº 05", depois Nº / Nome / Sexo / Idade / Quarto,
 * e no fim a linha da EQUIPE ou do ANJO). A linha do servo (equipe/anjo) é ignorada: só entram os encontristas.
 */
export function quartosDeLinhas(rows: unknown[][]): QuartoPlanilha[] {
  const out: QuartoPlanilha[] = [];
  let atual: QuartoPlanilha | null = null;
  let colNome = 1;
  for (const r of rows) {
    const cel = r.map((c) => String(c ?? "").trim());
    const texto = norm(cel.join(" "));
    const t = /quarto\s+(feminino|masculino)\D*?(\d+)/.exec(texto);
    if (t && !/^\d+$/.test(cel[0] ?? "")) {
      atual = { nome: String(parseInt(t[2], 10)), sexo: t[1] === "feminino" ? "Feminino" : "Masculino", vagas: 0, nomes: [], nums: [] };
      out.push(atual);
      continue;
    }
    if (!atual) continue;
    const h = cel.findIndex((c) => norm(c) === "nome");
    if (h >= 0) { colNome = h; continue; }
    if (!/^\d+$/.test(cel[0] ?? "")) continue;
    if (cel.some((c) => /^(equipe|anjo)$/.test(norm(c)))) continue; // linha do servo/anjo
    atual.vagas++;
    const nome = (cel[colNome] ?? "").replace(/\s+/g, " ").trim();
    if (nome) { atual.nomes.push(nome); atual.nums.push(parseInt(cel[0], 10)); }
  }
  const unico = new Map<string, QuartoPlanilha>();
  out.forEach((q) => unico.set(q.sexo + q.nome, q));
  return [...unico.values()];
}

/** Lê todas as abas do arquivo e junta os quartos encontrados. */
export async function lerQuartosEmBloco(f: File): Promise<QuartoPlanilha[]> {
  const XLSX = await import("xlsx");
  const wb = XLSX.read(await f.arrayBuffer(), { type: "array" });
  return wb.SheetNames.flatMap((n) => quartosDeLinhas(XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets[n], { header: 1, blankrows: false, defval: "" }) as unknown[][]));
}
