import { type Favorite, invalidate, request, setCached, type SkinDetail } from "./api";
import { toast } from "./toast";

/** Favorita ou tira das favoritas, atualiza as telas que mostram isso e avisa embaixo. */
export async function setFavorite(skin: { uuid: string; name: string }, favorite: boolean, quiet = false): Promise<void> {
  try {
    const res = favorite
      ? await request<{ favorites: Favorite[] }>("/api/favs", { method: "POST", json: { uuid: skin.uuid } })
      : await request<{ favorites: Favorite[] }>(`/api/favs/${skin.uuid}`, { method: "DELETE" });
    setCached("/api/favs", () => res);
    setCached<SkinDetail>(`/api/skins/${skin.uuid}`, (old) => old && { ...old, favorite });
    invalidate("/api/store");
    if (quiet) return;
    if (favorite) toast(`${skin.name} nas favoritas. O bot avisa quando ela aparecer na sua loja.`, { tone: "ok" });
    else toast(`${skin.name} saiu das favoritas.`, { action: { label: "Desfazer", run: () => void setFavorite(skin, true, true) } });
  } catch (error) {
    toast((error as Error).message, { tone: "error" });
    throw error;
  }
}
