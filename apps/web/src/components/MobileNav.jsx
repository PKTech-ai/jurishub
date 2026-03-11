import { NavLink } from "react-router-dom";

const navItems = [
  { to: "/index", icon: "home", label: "Início" },
  { to: "/dashboard", icon: "dashboard", label: "Dashboard" },
  { to: "/clientes", icon: "group", label: "Clientes" },
  { to: "/processos", icon: "gavel", label: "Processos" },
  { to: "/prazos", icon: "event", label: "Prazos" },
  { to: "/financeiro", icon: "account_balance_wallet", label: "Financeiro" },
  { to: "/documentos", icon: "folder", label: "Documentos" },
  { to: "/jurisprudencia", icon: "manage_search", label: "Jurisprudencia" },
  { to: "/chat", icon: "chat", label: "Chat" },
  { to: "/atendimento", icon: "support_agent", label: "Atendimento" },
];

export default function MobileNav({ open, onClose }) {
  if (!open) return null;
  return (
    <div className="md:hidden">
      <div
        className="fixed inset-0 z-40 bg-black/40"
        onClick={onClose}
        role="button"
        tabIndex={0}
        aria-label="Fechar menu"
      />
      <div className="fixed left-4 right-4 top-20 z-50 rounded-xl border border-border-light bg-card-light p-4 shadow-soft dark:border-border-dark dark:bg-card-dark">
        <div className="flex items-center justify-between">
          <span className="text-xs uppercase tracking-wider text-text-light-secondary dark:text-dark-secondary">
            Navegação
          </span>
          <button
            type="button"
            onClick={onClose}
            className="material-icons-outlined text-text-light-secondary dark:text-dark-secondary"
          >
            close
          </button>
        </div>
        <nav className="mt-3 grid grid-cols-2 gap-2 text-sm">
          {navItems.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              className={({ isActive }) =>
                `flex items-center gap-2 rounded-md px-3 py-2 hover:bg-background-light dark:hover:bg-background-dark ${
                  isActive ? "bg-background-light dark:bg-background-dark" : ""
                }`
              }
            >
              <span className="material-icons-outlined text-base text-text-light-secondary dark:text-dark-secondary">
                {item.icon}
              </span>
              <span>{item.label}</span>
            </NavLink>
          ))}
        </nav>
      </div>
    </div>
  );
}
