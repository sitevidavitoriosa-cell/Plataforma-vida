"use client";
import { useEffect, useMemo, useState } from "react";
import { useParams } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { guardar, ler, quandoTxt, semRede } from "@/lib/offline";
import { ContatoLinha } from "@/components/contato";
import { tagsDe, TAGS } from "@/lib/saudePdf";

type P = { id: string; nome: string; idade: number | null; necessidade: string | null; observacao: string | null; contatos: string[]; quarto: string | null };
type Info = { ok: boolean; edicao?: string; pessoas?: P[] };
const limpa = (t: string) => t.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");

/** Página pública (sem login) da equipe de Saúde: SOMENTE a lista de saúde da edição. Sem perfil, ficha, endereço ou quartos. */
export default function LinkSaude() {
  const { token } = useParams<{ token: string }>();
  const [info, setInfo] = useState<Info | null>(null);
  const [falhou, setFalhou] = useState(false);
  const [copiaDe, setCopiaDe] = useState<number | null>(null);
  const [busca, setBusca] = useState("");
  const [tag, setTag] = useState("");

  useEffect(() => {
    const chave = "vv-s-" + token;
    supabase.rpc("saude_link_info", { p_token: token }).then(({ data, error }) => {
      if (error) {
        const c = semRede(error.message) ? ler<Info>(chave) : null;
        if (c) { setInfo(c.dados); setCopiaDe(c.quando); } else setFalhou(true);
      } else { setInfo(data as Info); if ((data as Info)?.ok) guardar(chave, data); }
    });
  }, [token]);

  const vis = useMemo(() => {
    const nq = limpa(busca.trim());
    return (info?.pessoas ?? []).filter((p) => (!tag || tagsDe(p.necessidade).includes(tag)) && (!nq || limpa(p.nome + " " + (p.necessidade ?? "") + " " + (p.quarto ?? "")).includes(nq)));
  }, [info, busca, tag]);

  const casca = (c: React.ReactNode) => (
    <div className="mx-auto min-h-dvh max-w-2xl px-4 pb-10 pt-4">
      <div className="mb-4 flex items-center gap-3"><div className="grid h-10 w-10 place-items-center rounded-xl bg-marca font-extrabold text-white">V</div>
        <div className="leading-tight"><b>Saúde</b><div className="text-xs text-suave">{info?.edicao ?? "Vida Vitoriosa"}</div></div></div>
      {c}
    </div>
  );
  if (falhou && !info) return casca(<p className="text-suave">Não consegui abrir agora. Verifique a internet e recarregue a página.</p>);
  if (!info) return casca(<p className="text-suave">Carregando…</p>);
  if (!info.ok) return casca(<div className="rounded-3xl border border-borda bg-white p-5"><b className="block text-lg">Link indisponível</b><p className="mb-0 text-suave">Este link foi desligado ou trocado. Peça o novo link à coordenação.</p></div>);

  return casca(
    <div className="flex flex-col gap-3">
      {copiaDe && <div role="status" className="rounded-2xl border border-amber-300 bg-amber-50 px-3 py-2 text-sm font-bold text-amber-900">Sem internet: mostrando a cópia guardada em {quandoTxt(copiaDe)}. Pode estar desatualizada.</div>}
      <p className="m-0 text-sm text-suave">{(info.pessoas ?? []).length} pessoas com necessidade de saúde. Informação reservada: não repasse.</p>
      <input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar nome, remédio ou quarto" aria-label="Buscar" className="min-h-12 rounded-2xl border border-borda bg-white px-4" />
      <div className="flex gap-2 overflow-x-auto">
        <button type="button" onClick={() => setTag("")} className={`min-h-10 shrink-0 rounded-full border px-4 text-sm font-bold ${!tag ? "border-marca bg-marca text-white" : "border-borda bg-white"}`}>Todos</button>
        {Object.keys(TAGS).map((t) => <button key={t} type="button" onClick={() => setTag(tag === t ? "" : t)} className={`min-h-10 shrink-0 rounded-full border px-4 text-sm font-bold ${tag === t ? "border-marca bg-marca text-white" : "border-borda bg-white"}`}>{t}</button>)}
      </div>
      {vis.length === 0 && <p className="text-suave">Ninguém encontrado.</p>}
      {vis.map((p) => (
        <div key={p.id} className="flex flex-col gap-2 rounded-3xl border border-borda bg-white p-4">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0"><b className="block text-lg leading-tight">{p.nome}</b><span className="text-sm text-suave">{p.idade ? `${p.idade} anos` : ""}</span></div>
            {p.quarto ? <span className="shrink-0 rounded-xl bg-marca px-3 py-1.5 text-sm font-extrabold text-white">{p.quarto}</span> : <span className="shrink-0 text-xs text-suave">sem quarto</span>}
          </div>
          <p className="m-0 text-[15px]">{p.necessidade}</p>
          {p.observacao && <p className="m-0 text-sm text-suave">Obs.: {p.observacao}</p>}
          {p.contatos.length > 0 && (
            <div className="flex flex-col border-t border-borda pt-1">
              <span className="text-[11px] font-bold uppercase text-suave">Contato de emergência</span>
              {p.contatos.map((c, i) => <ContatoLinha key={i} texto={c} />)}
            </div>
          )}
        </div>
      ))}
    </div>
  );
}
