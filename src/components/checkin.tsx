"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import { supabase } from "@/lib/supabase";
import { msgErro } from "@/lib/dados";
import { norm } from "@/lib/tipos";
import { tipoInscricao } from "@/lib/importar";
import { useAuth, useAviso, useEdicao } from "@/components/provedores";
import { Botao, Carregando, Cartao, Chip, Selo, Vazio } from "@/components/ui";

type Item = { id: string; nome: string; categoria: string | null; sexo: string | null; quarto: string | null; chegou_em: string | null; por: string | null };
type Info = { ativo: boolean; itens: Item[] };
const hora = (t: string) => new Date(t).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });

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

  const base = useMemo(() => (info?.itens ?? []).filter((i) => tipoInscricao(i.categoria) === tipo), [info, tipo]);
  const vis = useMemo(() => base.filter((i) => (filtro === "todos" || (filtro === "chegaram" ? !!i.chegou_em : !i.chegou_em)) && (!q || norm(i.nome + " " + (i.quarto ?? "")).includes(norm(q)))), [base, filtro, q]);

  if (!ed) return <Vazio>Crie uma edição primeiro.</Vazio>;
  if (!info) return <Carregando />;
  const chegaram = base.filter((i) => i.chegou_em).length;

  return (
    <div className="flex flex-col gap-3">
      <Cartao className="flex flex-wrap items-center justify-between gap-3 p-4">
        <div><b className="block">Check-in de {ed.nome}</b><span className="text-sm text-suave">{info.ativo ? "Ligado: toque em “Chegou” quando a pessoa chegar." : "Desligado: ninguém consegue marcar chegada."}</span></div>
        {gerencia && <Botao v={info.ativo ? "sec" : "primario"} onClick={() => alternar(!info.ativo)} className="!min-h-11">{info.ativo ? "Desligar check-in" : "Ligar check-in"}</Botao>}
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
          {vis.map((i) => (
            <Cartao key={i.id} className="flex items-center justify-between gap-3 p-3">
              <div className="min-w-0">
                <b className="block leading-tight">{i.nome}</b>
                <span className="text-sm text-suave">{i.quarto ? `Quarto ${i.quarto}` : "sem quarto"}</span>
                {i.chegou_em && <div className="mt-1"><Selo tom="ok">Chegou às {hora(i.chegou_em)}{i.por ? ` · ${i.por}` : ""}</Selo></div>}
              </div>
              {info.ativo && (i.chegou_em
                ? <Botao v="sec" disabled={ocupado === i.id} onClick={() => marcar(i, false)} className="!min-h-11 shrink-0">Desfazer</Botao>
                : <Botao disabled={ocupado === i.id} onClick={() => marcar(i, true)} className="!min-h-11 shrink-0">Chegou</Botao>)}
            </Cartao>
          ))}
        </>
      )}
    </div>
  );
}
