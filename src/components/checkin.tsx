"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import { supabase } from "@/lib/supabase";
import { msgErro } from "@/lib/dados";
import { norm } from "@/lib/tipos";
import { tipoInscricao } from "@/lib/importar";
import { useAuth, useAviso, useEdicao } from "@/components/provedores";
import { Botao, Carregando, Cartao, Chip, Vazio } from "@/components/ui";
import { baixarBlob, nomeArq } from "@/lib/estoquePdf";
import { pdfCheckin, excelCheckin } from "@/lib/checkinLista";
import { carregarAjustes } from "@/lib/nomesAjustados";
import { IconeWhats, linkWhats, telDe } from "@/components/contato";

type Item = { id: string; nome: string; categoria: string | null; sexo: string | null; quarto: string | null; fone: string | null; chegou_em: string | null; por: string | null };
type Info = { ativo: boolean; itens: Item[] };

/** Check-in da chegada: liga/desliga por edição; um toque marca "chegou" (com hora e quem marcou). */
export function Checkin() {
  const { ed } = useEdicao();
  const { acesso } = useAuth();
  const aviso = useAviso();
  const [info, setInfo] = useState<Info | null>(null);
  const [q, setQ] = useState("");
  const [tipo, setTipo] = useState<"Encontrista" | "Equipe">("Encontrista");
  const [filtro, setFiltro] = useState<"faltam" | "chegaram" | "todos">("faltam");
  const [ocupado, setOcupado] = useState("");
  const [aberto, setAberto] = useState<string | null>(null);
  const gerencia = acesso?.perfil === "admin" || acesso?.perfil === "admin_edicao";

  const carregar = useCallback(async () => {
    if (!ed) return;
    const { data, error } = await supabase.rpc("checkin_info", { p_edicao: ed.id });
    if (error) { aviso(msgErro(error)); setInfo({ ativo: false, itens: [] }); return; }
    setInfo(data as Info);
  }, [ed, aviso]);
  useEffect(() => { setInfo(null); carregar(); }, [carregar]);

  async function alternar(ligar: boolean) {
    if (!ed) return;
    const { error } = await supabase.rpc("ligar_checkin", { p_edicao: ed.id, p_ativo: ligar });
    if (error) { aviso(msgErro(error)); return; }
    aviso(ligar ? "Check-in ligado." : "Check-in desligado."); carregar();
  }
  async function marcar(i: Item, chegou: boolean) {
    setOcupado(i.id);
    const { error } = await supabase.rpc("marcar_checkin", { p_id: i.id, p_chegou: chegou });
    setOcupado("");
    if (error) { aviso(msgErro(error)); return; }
    carregar();
  }

  /** Lista de presença (nome, quarto e lacuna para assinar) de quem está na aba aberta (Encontristas ou Equipe), com todos, tenham chegado ou não. */
  async function exportar(formato: "pdf" | "xlsx") {
    if (!ed) return;
    const aj = await carregarAjustes(ed.id);
    const linhas = base.map((i) => ({ nome: aj.get(i.id) ?? i.nome, quarto: i.quarto }));
    const rotulo = tipo === "Equipe" ? "Equipe" : "Encontristas";
    try {
      const arq = `Checkin_${rotulo}_${nomeArq(ed.nome)}`;
      if (formato === "pdf") baixarBlob(await pdfCheckin(ed, rotulo, linhas), arq + ".pdf"); else baixarBlob(await excelCheckin(rotulo, linhas), arq + ".xlsx");
      aviso(formato === "pdf" ? "PDF gerado." : "Planilha gerada.");
    } catch { aviso("Não consegui gerar o arquivo agora."); }
  }

  const base = useMemo(() => (info?.itens ?? []).filter((i) => tipoInscricao(i.categoria) === tipo), [info, tipo]);
  const vis = useMemo(() => base.filter((i) => (filtro === "todos" || (filtro === "chegaram" ? !!i.chegou_em : !i.chegou_em)) && (!q || norm(i.nome + " " + (i.quarto ?? "")).includes(norm(q)))), [base, filtro, q]);

  if (!ed) return <Vazio>Crie uma edição primeiro.</Vazio>;
  if (!info) return <Carregando />;
  const chegaram = base.filter((i) => i.chegou_em).length;

  return (
    <div className="flex flex-col gap-3">
      <Cartao className="flex flex-wrap items-center justify-between gap-3 p-4">
        <div><b className="block">Check-in de {ed.nome}</b><span className="text-sm text-suave">{info.ativo ? "Ligado: toque em “Chegou” quando a pessoa chegar." : "Desligado: ninguém consegue marcar chegada."}</span></div>
        <div className="flex flex-wrap gap-2">
          <Botao v="sec" onClick={() => exportar("pdf")} className="!min-h-11">Exportar lista (PDF)</Botao>
          <Botao v="sec" onClick={() => exportar("xlsx")} className="!min-h-11">Excel</Botao>
        {gerencia && <Botao v={info.ativo ? "sec" : "primario"} onClick={() => alternar(!info.ativo)} className="!min-h-11">{info.ativo ? "Desligar check-in" : "Ligar check-in"}</Botao>}
        </div>
      </Cartao>
      {!info.ativo && !gerencia && <Vazio>O check-in desta edição ainda não foi ligado. Peça à coordenação.</Vazio>}
      {(info.ativo || gerencia) && (
        <>
          <div className="flex gap-2">
            <Chip ativo={tipo === "Encontrista"} onClick={() => setTipo("Encontrista")}>Encontristas</Chip>
            <Chip ativo={tipo === "Equipe"} onClick={() => setTipo("Equipe")}>Equipe (servos)</Chip>
          </div>
          <div className="rounded-2xl bg-marca px-4 py-3 text-white"><b className="text-2xl">{chegaram}</b> de <b>{base.length}</b> chegaram · faltam <b>{base.length - chegaram}</b></div>
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar nome ou quarto" aria-label="Buscar" className="min-h-12 rounded-2xl border border-borda bg-white px-4" />
          <div className="flex gap-2 overflow-x-auto">
            <Chip ativo={filtro === "faltam"} onClick={() => setFiltro("faltam")}>Faltam</Chip>
            <Chip ativo={filtro === "chegaram"} onClick={() => setFiltro("chegaram")}>Chegaram</Chip>
            <Chip ativo={filtro === "todos"} onClick={() => setFiltro("todos")}>Todos</Chip>
          </div>
          {vis.length === 0 && <Vazio>Ninguém nesta lista.</Vazio>}
          <div className="flex flex-col gap-1.5">
            {vis.map((i) => {
              const tel = i.fone ? telDe(i.fone) : null, zap = i.fone ? linkWhats(i.fone) : null;
              const abre = aberto === i.id;
              return (
                <div key={i.id} className={`rounded-2xl border bg-white ${i.chegou_em ? "border-[#9bd5ab]" : "border-borda"}`}>
                  <div className="flex items-center gap-2 px-3 py-2">
                    <button type="button" aria-expanded={abre} onClick={() => setAberto(abre ? null : i.id)} className="flex min-w-0 flex-1 items-center gap-2 text-left">
                      <span aria-hidden className={`h-2.5 w-2.5 shrink-0 rounded-full ${i.chegou_em ? "bg-[#2f9e44]" : "bg-[#c9ccd1]"}`} />
                      <span className="min-w-0 flex-1"><b className="block truncate text-[15px] leading-tight">{i.nome}</b><span className="text-xs text-suave">{i.quarto ? `Quarto ${i.quarto}` : "sem quarto"}{i.chegou_em ? " · chegou" : ""}</span></span>
                      <span aria-hidden className={`shrink-0 text-suave transition-transform ${abre ? "rotate-180" : ""}`}>▾</span>
                    </button>
                    {info.ativo && (i.chegou_em
                      ? <button type="button" disabled={ocupado === i.id} onClick={() => marcar(i, false)} className="min-h-10 shrink-0 rounded-xl border border-borda bg-white px-3 text-sm font-bold">Desfazer</button>
                      : <button type="button" disabled={ocupado === i.id} onClick={() => marcar(i, true)} className="min-h-10 shrink-0 rounded-xl bg-marca px-4 text-sm font-extrabold text-white">Chegou</button>)}
                  </div>
                  {abre && (
                    <div className="flex items-center justify-between gap-3 border-t border-borda px-3 py-2">
                      {i.fone ? (
                        <>
                          <span className="min-w-0 flex-1 text-[15px] font-bold">{i.fone}</span>
                          <div className="flex shrink-0 gap-2">
                            {tel && <a href={`tel:${tel}`} aria-label={`Ligar para ${i.nome}`} className="grid h-11 w-11 place-items-center rounded-full bg-marca text-white"><svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor" aria-hidden="true"><path d="M6.6 10.8a15.1 15.1 0 0 0 6.6 6.6l2.2-2.2a1 1 0 0 1 1-.25 11.4 11.4 0 0 0 3.6.57 1 1 0 0 1 1 1V20a1 1 0 0 1-1 1A17 17 0 0 1 3 4a1 1 0 0 1 1-1h3.5a1 1 0 0 1 1 1c0 1.25.2 2.45.57 3.57a1 1 0 0 1-.25 1Z" /></svg></a>}
                            {zap && <a href={zap} target="_blank" rel="noopener noreferrer" aria-label={`Chamar ${i.nome} no WhatsApp`} className="grid h-11 w-11 place-items-center rounded-full bg-[#25D366] text-white"><IconeWhats /></a>}
                          </div>
                        </>
                      ) : <span className="text-sm text-suave">Sem telefone na inscrição.</span>}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}
