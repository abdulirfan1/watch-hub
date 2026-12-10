import { Suspense } from "react";
import { useEffect, useRef, useState } from "react";
import { Link, NavLink, Outlet, useLocation, useNavigationType } from "react-router-dom";
import { ArrowUp, Moon, Sun } from "lucide-react";

const themePreference = window.matchMedia("(prefers-color-scheme: dark)");
const logo = `${import.meta.env.BASE_URL}watch-hub.svg`;

function getTheme() {
  return document.documentElement.dataset.theme ?? (themePreference.matches ? "dark" : "light");
}

function ThemeToggle() {
  const [theme, setTheme] = useState(getTheme);

  useEffect(() => {
    function syncTheme() {
      setTheme(getTheme());
    }

    function syncStorage(event: StorageEvent) {
      if (event.key !== "watch-hub-theme" && event.key !== null) return;
      if (event.newValue === "dark" || event.newValue === "light") {
        document.documentElement.dataset.theme = event.newValue;
      } else {
        delete document.documentElement.dataset.theme;
      }
      syncTheme();
    }

    themePreference.addEventListener("change", syncTheme);
    window.addEventListener("storage", syncStorage);
    return () => {
      themePreference.removeEventListener("change", syncTheme);
      window.removeEventListener("storage", syncStorage);
    };
  }, []);

  const next = theme === "dark" ? "light" : "dark";

  function toggleTheme() {
    document.documentElement.dataset.theme = next;
    setTheme(next);
    try {
      localStorage.setItem("watch-hub-theme", next);
    } catch {
      // The toggle still works when storage is unavailable.
    }
  }

  return (
    <button type="button" className="icon-button" onClick={toggleTheme}
      aria-label={`Switch to ${next} mode`} title={`Switch to ${next} mode`}>
      {theme === "dark" ? <Sun size={19} aria-hidden /> : <Moon size={19} aria-hidden />}
    </button>
  );
}

function Wordmark() {
  return (
    <Link to="/" className="wordmark">
      <img src={logo} width="36" height="36" alt="" />
      <span>Watch Hub</span>
    </Link>
  );
}

export default function Layout() {
  const { pathname } = useLocation();
  const navigationType = useNavigationType();
  const lastPath = useRef(pathname);
  const inCatalog = pathname !== "/" && pathname !== "/search" && pathname !== "/search/" && !/^\/contribute-photos\/?$/.test(pathname);

  useEffect(() => {
    if (lastPath.current === pathname) return;
    lastPath.current = pathname;
    document.getElementById("main-content")?.focus({ preventScroll: true });
    if (navigationType !== "POP") window.scrollTo({ top: 0, behavior: "instant" });
  }, [pathname, navigationType]);

  function scrollToTop() {
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    document.getElementById("site-top")?.focus({ preventScroll: true });
    window.scrollTo({ top: 0, behavior: reduceMotion ? "instant" : "smooth" });
  }

  return (
    <div className="site">
      <a href="#main-content" className="skip-link">Skip to content</a>
      <header id="site-top" tabIndex={-1} className="site-header">
        <nav className="shell site-nav" aria-label="Main navigation">
          <Wordmark />
          <div className="nav-links">
            <NavLink to="/" end className="nav-link">Home</NavLink>
            <NavLink to="/brands" className={`nav-link${inCatalog ? " nav-section-active" : ""}`}>Brands</NavLink>
            <NavLink to="/search" className="nav-link">Search</NavLink>
          </div>
          <ThemeToggle />
        </nav>
      </header>

      <main id="main-content" tabIndex={-1} className="site-main">
        <div key={pathname} className="page-enter">
          <Suspense fallback={<p className="shell interior" role="status">Loading catalog…</p>}><Outlet /></Suspense>
        </div>
      </main>

      <footer className="site-footer">
        <div className="shell">
          <div className="footer-main">
            <div>
              <Wordmark />
              <p>Independent watch reference research.</p>
            </div>
            <nav aria-label="Footer navigation" className="footer-links">
              <Link to="/brands">Browse brands</Link>
              <Link to="/search">Search references</Link>
              <Link to="/contribute-photos">Contribute photos</Link>
            </nav>
            <button type="button" className="back-to-top" onClick={scrollToTop}>
              Back to top <ArrowUp size={16} aria-hidden />
            </button>
          </div>
          <p className="footer-disclaimer">
            Outbound links go to third-party marketplaces. Watch Hub does not sell watches.
          </p>
        </div>
      </footer>
    </div>
  );
}
