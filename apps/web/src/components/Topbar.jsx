import logo from "../assets/Logo_SVG.svg";

export default function Topbar({ darkMode, onToggleDark, onToggleMobile }) {
  return (
    <header className="sticky top-0 z-40 flex h-20 items-center justify-between overflow-visible border-b border-border-light bg-card-light/80 px-4 py-0 backdrop-blur dark:border-border-dark dark:bg-card-dark/80 sm:px-6">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onToggleMobile}
          className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-border-light bg-background-light text-text-light-secondary shadow-softsm dark:border-border-dark dark:bg-background-dark dark:text-dark-secondary md:hidden"
        >
          <span className="material-icons-outlined text-base">menu</span>
        </button>
      </div>
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onToggleDark}
          className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-border-light bg-background-light text-text-light-secondary shadow-softsm dark:border-border-dark dark:bg-background-dark dark:text-dark-secondary"
          title="Alternar tema"
        >
          <span className="material-icons-outlined text-base">
            {darkMode ? "light_mode" : "dark_mode"}
          </span>
        </button>
        <img src={logo} alt="JurisHUB" className="h-64 w-auto" />
      </div>
    </header>
  );
}
