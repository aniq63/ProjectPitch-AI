import { useEffect, useState } from "react";

import { Landing } from "./components/Landing";
import { Workspace } from "./components/Workspace";
import type { View } from "./types";

function App() {
  const [view, setView] = useState<View>("landing");
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 10);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const goTo = (nextView: View) => {
    setView(nextView);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  return (
    <div className="app">
      <div className="aurora" aria-hidden="true">
        <span />
      </div>

      <header className={`site-header ${scrolled ? "is-scrolled" : ""}`}>
        <div className="shell header-inner">
          <button
            type="button"
            className="brand"
            onClick={() => goTo("landing")}
            aria-label="ImpactLine home"
          >
            <span className="brand-mark">IL</span>
            <span>ImpactLine</span>
          </button>

          {view === "landing" ? (
            <nav className="site-nav" aria-label="Primary">
              <a href="#what-it-does">What it does</a>
              <a href="#how-it-works">How it works</a>
              <a href="#features">Features</a>
              <a href="#faq">FAQ</a>
            </nav>
          ) : (
            <span className="workspace-chip">Workspace</span>
          )}

          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => goTo(view === "landing" ? "workspace" : "landing")}
          >
            {view === "landing" ? "Open workspace" : "Back to landing"}
          </button>
        </div>
      </header>

      {view === "landing" ? (
        <Landing onOpenWorkspace={() => goTo("workspace")} />
      ) : (
        <Workspace onBack={() => goTo("landing")} />
      )}
    </div>
  );
}

export default App;
