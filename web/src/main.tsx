import "./styles.css";
import { MotionConfig } from "motion/react";
import { Fragment, StrictMode, useEffect } from "react";
import { createRoot } from "react-dom/client";
import { Shell } from "./components/Shell";
import { Toaster } from "./components/ui";
import { usePath } from "./lib/router";
import { CollectionPage } from "./pages/Collection";
import { FavoritesPage } from "./pages/Favorites";
import { FriendsPage } from "./pages/Friends";
import { LoginPage } from "./pages/Login";
import { MatchPage } from "./pages/Match";
import { MatchesPage } from "./pages/Matches";
import { ProfilePage } from "./pages/Profile";
import { SkinPage } from "./pages/Skin";
import { StorePage } from "./pages/Store";

const TITLES: [RegExp, string][] = [
  [/^\/favoritas/, "Favoritas"],
  [/^\/colecao/, "Coleção"],
  [/^\/partidas?(\/|$)/, "Partida"],
  [/^\/skin\//, "Skin"],
  [/\/partida\//, "Partida"],
  [/^\/perfil/, "Perfil"],
  [/^\/amigos/, "Amigos"],
  [/^\/jogador\//, "Jogador"],
  [/^\/entrar/, "Entrar"],
];

function page(path: string) {
  const skin = path.match(/^\/skin\/([\w-]+)/);
  if (skin) return <SkinPage uuid={skin[1]!} />;
  if (path.startsWith("/favoritas")) return <FavoritesPage />;
  if (path.startsWith("/colecao")) return <CollectionPage />;
  if (/^\/partidas?(\/|$)/.test(path)) return <MatchesPage />;
  const match = path.match(/^\/(?:perfil|jogador\/([\w-]+))\/partida\/([\w-]+)/);
  if (match) return <MatchPage id={match[2]!} puuid={match[1]} />;
  const player = path.match(/^\/jogador\/([\w-]+)/);
  if (player) return <ProfilePage puuid={player[1]!} />;
  if (path.startsWith("/perfil")) return <ProfilePage />;
  if (path.startsWith("/amigos")) return <FriendsPage />;
  return <StorePage />;
}

function App() {
  const path = usePath();
  useEffect(() => {
    const title = TITLES.find(([re]) => re.test(path))?.[1] ?? "Loja";
    document.title = `${title} · VALBOT`;
  }, [path]);

  return (
    <>
      {path.startsWith("/entrar") ? (
        <LoginPage />
      ) : (
        <Shell path={path}>
          <Fragment key={path}>{page(path)}</Fragment>
        </Shell>
      )}
      <Toaster />
    </>
  );
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <MotionConfig reducedMotion="user">
      <App />
    </MotionConfig>
  </StrictMode>,
);
