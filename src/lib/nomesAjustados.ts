import { supabase } from "@/lib/supabase";

/** Nomes que alguém corrigiu à mão (um por pessoa). Valem no crachá, na etiqueta de cama e nas demais listas da Secretaria 1. */
export async function carregarAjustes(edicao: string): Promise<Map<string, string>> {
  const { data, error } = await supabase.rpc("textos_ajustados_edicao", { p_edicao: edicao, p_tipo: "geral" });
  if (error) return new Map();
  return new Map(((data as { encontrista_id: string; texto: string }[]) ?? []).map((x) => [x.encontrista_id, x.texto]));
}

/** Texto vazio volta ao nome original. */
export async function salvarAjuste(id: string, texto: string): Promise<string | null> {
  const { error } = await supabase.rpc("salvar_texto_ajustado", { p_id: id, p_tipo: "geral", p_texto: texto });
  return error ? error.message : null;
}
