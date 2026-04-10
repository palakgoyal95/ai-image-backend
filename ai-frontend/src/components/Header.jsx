import { motion } from "framer-motion";
import { ChevronDown, Moon, ShieldCheck, Sparkles, Sun } from "lucide-react";
import { NavLink } from "react-router-dom";

const navItems = [
  { label: "Home", href: "/" },
  { label: "Steps", href: "/tools/remove-background#steps" },
];

const toolNavItems = [
  { label: "Remove BG", href: "/tools/remove-background" },
  { label: "Art BG Effects", href: "/tools/artistic-background-effects" },
  { label: "Face Enhance", href: "/tools/face-enhancement" },
  { label: "Shape", href: "/tools/change-shape" },
];

export default function Header({ darkMode, setDarkMode }) {
  return (
    <header className="sticky top-0 z-40 px-4 pt-5 md:px-6">
      <motion.div
        className="site-header-shell mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3 md:px-6"
        initial={{ opacity: 0, y: -18 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.45 }}
      >
        <div className="flex items-center gap-3">
          <div className="brand-mark">
            <span className="brand-mark-orb" />
            <span className="brand-mark-core">
              <Sparkles className="h-4 w-4" />
            </span>
          </div>
          <div>
            <p className="brand-name text-lg font-semibold tracking-tight text-(--ink) md:text-[1.22rem]">
              Profile Picture Atelier
            </p>
            <div className="brand-sub flex items-center gap-2 text-(--muted)">
              <ShieldCheck className="h-3.5 w-3.5" />
              <span>Self-hosted builder with temporary uploads</span>
            </div>
          </div>
        </div>

        <nav className="header-nav hidden xl:flex">
          {navItems.map((item) => (
            <NavLink
              key={item.label}
              to={item.href}
              className={({ isActive }) => `nav-link-pill ${isActive ? "nav-link-pill-active" : ""}`}
            >
              {item.label}
            </NavLink>
          ))}

          <details className="tools-menu">
            <summary className="nav-link-pill tools-menu-trigger">
              <span>Tools</span>
              <ChevronDown className="h-4 w-4" />
            </summary>
            <div className="tools-menu-list">
              {toolNavItems.map((item) => (
                <NavLink key={item.label} to={item.href} className="tools-menu-item">
                  {item.label}
                </NavLink>
              ))}
            </div>
          </details>
        </nav>

        <div className="flex items-center gap-3">
          <div className="header-badge hidden rounded-full px-3 py-1 text-xs font-medium lg:flex">
            <ShieldCheck className="h-3.5 w-3.5" />
            <span>No sign-in required</span>
          </div>
          <button
            type="button"
            onClick={() => setDarkMode(!darkMode)}
            className="theme-toggle inline-flex h-11 w-11 items-center justify-center rounded-2xl border transition hover:-translate-y-0.5"
            aria-label={darkMode ? "Switch to light mode" : "Switch to dark mode"}
          >
            {darkMode ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}
          </button>
        </div>
      </motion.div>

      <motion.nav
        className="mx-auto mt-2 flex max-w-7xl gap-2 overflow-x-auto px-1 pb-1 xl:hidden"
        initial={{ opacity: 0, y: -10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35, delay: 0.1 }}
      >
        {navItems.map((item) => (
          <NavLink
            key={`mobile-${item.label}`}
            to={item.href}
            className={({ isActive }) => `nav-link-pill whitespace-nowrap ${isActive ? "nav-link-pill-active" : ""}`}
          >
            {item.label}
          </NavLink>
        ))}
        {toolNavItems.map((item) => (
          <NavLink key={`mobile-tool-${item.label}`} to={item.href} className="nav-link-pill whitespace-nowrap">
            {item.label}
          </NavLink>
        ))}
      </motion.nav>
    </header>
  );
}
