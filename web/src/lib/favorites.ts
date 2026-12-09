import { toast } from "sonner";
import { type Favorite, invalidate, isOwner, request, setCached, type SkinDetail } from "./api";

export async function setFavorite(skin: { uuid: string; name: string }, favorite: boolean, quiet = false): Promise<void> {
  try {
    const res = favorite
      ? await request<{ favorites: Favorite[] }>("/api/favs", { method: "POST", json: { uuid: skin.uuid } })
      : await request<{ favorites: Favorite[] }>(`/api/favs/${skin.uuid}`, { method: "DELETE" });
    setCached("/api/favs", () => res);
    setCached<SkinDetail>(`/api/skins/${skin.uuid}`, (old) => old && { ...old, favorite });
    invalidate("/api/store");
    if (quiet) return;
    if (favorite) toast.success(`${skin.name} nas favoritas`, { description: isOwner() ? "O bot avisa quando ela aparecer na sua loja." : "Ela ganha destaque aqui quando cair na sua loja." });
    else toast(`${skin.name} saiu das favoritas`, { duration: 6000, action: { label: "Desfazer", onClick: () => void setFavorite(skin, true, true) } });
  } catch (error) {
    toast.error((error as Error).message);
    throw error;
  }
}
