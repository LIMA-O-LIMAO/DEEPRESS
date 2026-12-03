const GROUPS = [
  {
    label: "OPERAÇÃO",
    items: [
      ["overview", "Visão geral", "overview"],
      ["monitoring", "Monitoramento", "monitoring"],
      ["twin", "Gêmeo digital 3D", "twin"],
    ],
  },
  {
    label: "INTELIGÊNCIA E ANÁLISE",
    items: [
      ["wells", "Poços", "wells"],
      ["episodes", "Sessões", "episodes"],
      ["reports", "Relatórios", "reports"],
    ],
  },
  {
    label: "SISTEMA",
    items: [
      ["data", "Dados e fontes", "data"],
      ["parameters", "Parâmetros", "parameters"],
    ],
  },
];

const ICONS = {
  overview: <><rect x="3" y="3" width="7" height="7" rx="1" /><rect x="14" y="3" width="7" height="7" rx="1" /><rect x="3" y="14" width="7" height="7" rx="1" /><rect x="14" y="14" width="7" height="7" rx="1" /></>,
  wells: <><path d="M4 20V8l8-5 8 5v12" /><path d="M9 20v-6h6v6" /><path d="M2 20h20" /></>,
  episodes: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>,
  monitoring: <><path d="M3 12h4l3-8 4 16 3-8h4" /><path d="M3 21h18" /></>,
  twin: <><path d="m12 3 8 4.5v9L12 21l-8-4.5v-9zM4 7.5l8 4.5 8-4.5M12 12v9" /></>,
  reports: <><path d="M5 3h10l4 4v14H5z" /><path d="M14 3v5h5M8 12h8M8 16h8" /></>,
  data: <><ellipse cx="12" cy="5" rx="8" ry="3" /><path d="M4 5v14c0 1.7 3.6 3 8 3s8-1.3 8-3V5M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3" /></>,
  parameters: <><path d="M4 6h16M4 12h16M4 18h16" /><circle cx="9" cy="6" r="2" /><circle cx="15" cy="12" r="2" /><circle cx="11" cy="18" r="2" /></>,
};

function NavIcon({ name }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="nav-icon">
      {ICONS[name]}
    </svg>
  );
}

export default function Sidebar({
  activePage, darkMode, onToggleTheme, collapsed, onToggleCollapse,
}) {
  const closeMobileMenu = () => {
    if (!collapsed && window.matchMedia("(max-width: 760px)").matches) {
      onToggleCollapse();
    }
  };

  return (
    <aside className={`sidebar ${collapsed ? "collapsed" : ""}`}>
      <div className="sidebar-top">
        <a className="sidebar-brand" href="#/overview" aria-label="DEEPRESS — visão geral" onClick={closeMobileMenu}>
          <span className="sidebar-brand-mark" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M5 5h6a7 7 0 0 1 0 14H5V5Zm0 9h4l2-4 2 4h4" /></svg></span>
          <span className="sidebar-brand-wordmark">DEEPRESS<span className="brand-period">.</span><small>Monitoramento de pressão</small></span>
        </a>
        <button
          type="button"
          className="sidebar-collapse"
          aria-label={collapsed ? "Abrir menu lateral" : "Fechar menu lateral"}
          aria-expanded={!collapsed}
          aria-controls="primary-navigation"
          title={collapsed ? "Abrir menu lateral" : "Fechar menu lateral"}
          onClick={onToggleCollapse}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            {collapsed
              ? <path d="m9 18 6-6-6-6" />
              : <path d="m15 18-6-6 6-6" />}
          </svg>
        </button>
      </div>

      <nav className="sidebar-nav" id="primary-navigation" aria-label="Navegação principal">
        {GROUPS.map((group) => (
          <div className="nav-group" key={group.label}>
            <p className="nav-group-title">{group.label}</p>
            {group.items.map(([id, label, icon]) => (
              <a
                className={`nav-link ${activePage === id ? "active" : ""}`}
                href={`#/${id}`}
                key={id}
                aria-current={activePage === id ? "page" : undefined}
                aria-label={label}
                title={label}
                onClick={closeMobileMenu}
              >
                <NavIcon name={icon} />
                <span>{label}</span>
              </a>
            ))}
          </div>
        ))}
      </nav>

      <button
        type="button"
        className="theme-toggle"
        aria-pressed={darkMode}
        aria-label={darkMode ? "Ativar modo claro" : "Ativar modo escuro"}
        title={darkMode ? "Ativar modo claro" : "Ativar modo escuro"}
        onClick={onToggleTheme}
      >
        <svg viewBox="0 0 24 24" aria-hidden="true" className="nav-icon">
          <circle cx="12" cy="12" r="4" />
          <path d="M12 2v2M12 20v2M4.93 4.93l1.42 1.42m11.3 11.3 1.42 1.42M2 12h2m16 0h2M4.93 19.07l1.42-1.42m11.3-11.3 1.42-1.42" />
        </svg>
        <span>Modo escuro</span>
        <span className={`theme-switch ${darkMode ? "on" : ""}`} aria-hidden="true"><i /></span>
      </button>

      <div className="sidebar-profile">
        <span className="profile-avatar" aria-hidden="true">EP</span>
        <span className="profile-copy">
          <strong>Eng. de produção</strong>
          <small>@nandocrvlh</small>
        </span>
        <span className="demo-indicator" title="Perfil demonstrativo">DEMO</span>
      </div>
    </aside>
  );
}
