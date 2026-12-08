import "./styles.css";
import { AnimatePresence, MotionConfig, motion } from "motion/react";
import { StrictMode, useEffect } from "react";
import { createRoot } from "react-dom/client";
import { Shell } from "./components/Shell";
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
  return (
    <Shell path={path}>
      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={path}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -4 }}
          transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
        >
          {page(path)}
        </motion.div>
      </AnimatePresence>
    </Shell>
  );
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <MotionConfig reducedMotion="user">
      <App />
    </MotionConfig>
  </StrictMode>,
);
