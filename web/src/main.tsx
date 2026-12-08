import "./styles.css";
import { MotionConfig } from "motion/react";
import { Fragment, StrictMode, useEffect } from "react";
import { createRoot } from "react-dom/client";
import { Shell } from "./components/Shell";
import { Toaster } from "./components/ui";
import { usePath } from "./lib/router";
import { CollectionPage } from "./pages/Collection";
import { FavoritesPage } from "./pages/Favorites";
import { LoginPage } from "./pages/Login";
import { MatchesPage } from "./pages/Matches";
import { SkinPage } from "./pages/Skin";
import { StorePage } from "./pages/Store";

const TITLES: [RegExp, string][] = [
  [/^\/favoritas/, "Favoritas"],
  [/^\/colecao/, "Coleção"],
  [/^\/partidas/, "Partidas"],
  [/^\/skin\//, "Skin"],
  [/^\/entrar/, "Entrar"],
];

function page(path: string) {
  const skin = path.match(/^\/skin\/([\w-]+)/);
  if (skin) return <SkinPage uuid={skin[1]!} />;
  if (path.startsWith("/favoritas")) return <FavoritesPage />;
  if (path.startsWith("/colecao")) return <CollectionPage />;
  if (path.startsWith("/partidas")) return <MatchesPage />;
  return <StorePage />;
}

function App() {
  const path = usePath();
  useEffect(() => {
    const title = TITLES.find(([re]) => re.test(path))?.[1] ?? "Loja";
    document.title = `${title} · valbot`;
  }, [path]);

  if (path.startsWith("/entrar")) return <LoginPage />;
  // A troca de página é animada pela transição de vista do navegador (lib/router).
  return (
    <>
      <Shell path={path}>
        <Fragment key={path}>{page(path)}</Fragment>
      </Shell>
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
