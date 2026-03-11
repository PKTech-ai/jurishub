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

export default function Sidebar({ collapsed, onToggleCollapse }) {
  return (
    <aside className="sidebar hidden md:flex md:w-64 md:flex-col border-r border-border-light bg-card-light dark:border-border-dark dark:bg-card-dark">
      <div className="flex h-full flex-col px-5 py-6">
        <div className="flex items-center justify-between">
          <div className="nav-title text-xs uppercase tracking-wider text-text-light-secondary dark:text-dark-secondary">
            Navegação
          </div>
          <button
            type="button"
            onClick={onToggleCollapse}
            className="hidden h-8 w-8 items-center justify-center rounded-full hover:bg-background-light dark:hover:bg-background-dark md:inline-flex"
            title={collapsed ? "Expandir barra lateral" : "Recolher barra lateral"}
          >
            <span className="material-icons-outlined text-sm text-text-light-secondary dark:text-dark-secondary">
              {collapsed ? "chevron_right" : "chevron_left"}
            </span>
          </button>
        </div>
        <nav className="mt-4 space-y-1 text-sm">
          {navItems.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              className={({ isActive }) =>
                `flex items-center gap-3 px-3 py-2 rounded-md hover:bg-background-light dark:hover:bg-background-dark ${
                  isActive ? "bg-background-light dark:bg-background-dark" : ""
                }`
              }
            >
              <span className="material-icons-outlined nav-icon text-base text-text-light-secondary dark:text-dark-secondary">
                {item.icon}
              </span>
              <span className="nav-text">{item.label}</span>
            </NavLink>
          ))}
        </nav>
        <div className="powered-by">
          <span>Powered by:</span>
          <svg width="120" viewBox="0 0 414 104" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false">
            <g filter="url(#filter0_d_22_14)">
              <path d="M404.937 91.2C403.832 91.2 402.937 90.3046 402.937 89.2V60.29C402.937 56.55 402.552 53.2133 401.782 50.28C401.048 47.3467 399.912 44.8533 398.372 42.8C396.868 40.7467 394.962 39.1883 392.652 38.125C390.378 37.0617 387.683 36.53 384.567 36.53C381.34 36.53 378.535 37.0983 376.152 38.235C373.805 39.335 371.862 40.8933 370.322 42.91C368.818 44.9267 367.682 47.3283 366.912 50.115C366.35 52.2196 366.004 54.4744 365.872 56.8796C365.807 58.0775 364.763 59.0082 363.572 58.8642L362.567 58.7427C361.562 58.6213 360.802 57.7687 360.835 56.7575C361.019 51.1345 362.091 46.4454 364.052 42.69C366.252 38.51 369.203 35.43 372.907 33.45C376.61 31.4333 380.772 30.425 385.392 30.425C388.655 30.425 391.57 30.9017 394.137 31.855C396.74 32.8083 398.995 34.165 400.902 35.925C402.808 37.6483 404.385 39.7017 405.632 42.085C406.878 44.4317 407.795 47.0167 408.382 49.84C409.005 52.6633 409.317 55.615 409.317 58.695V89.2C409.317 90.3046 408.421 91.2 407.317 91.2H404.937ZM361.432 91.2C360.327 91.2 359.432 90.3046 359.432 89.2V14C359.432 12.8954 360.327 12 361.432 12H363.207C364.311 12 365.207 12.8954 365.207 14V57.4575C365.207 57.6246 365.342 57.76 365.509 57.76C365.676 57.76 365.812 57.8954 365.812 58.0625V89.2C365.812 90.3046 364.916 91.2 363.812 91.2H361.432Z" fill="#1E1E1E"/>
            </g>
            <g filter="url(#filter1_d_22_14)">
              <path d="M325.73 90.7C319.79 90.7 314.785 89.38 310.715 86.74C306.645 84.0633 303.547 80.3783 301.42 75.685C299.33 70.955 298.249 65.51 298.175 59.35C298.249 53.08 299.349 47.5983 301.475 42.905C303.639 38.175 306.755 34.5083 310.825 31.905C314.895 29.3017 319.882 28 325.785 28C331.542 28 336.602 29.3933 340.965 32.18C344.795 34.5733 347.597 37.7582 349.371 41.7346C349.816 42.7322 349.272 43.8664 348.246 44.2419L345.749 45.1559C344.738 45.5263 343.624 45.0219 343.126 44.0663C341.633 41.2014 339.538 38.926 336.84 37.24C333.614 35.1867 329.91 34.16 325.73 34.16C321.037 34.16 317.169 35.2417 314.125 37.405C311.082 39.5317 308.809 42.4833 307.305 46.26C305.802 50.0367 305.014 54.4 304.94 59.35C305.05 66.94 306.829 73.045 310.275 77.665C313.759 82.2483 318.91 84.54 325.73 84.54C329.947 84.54 333.595 83.5683 336.675 81.625C339.315 79.9792 341.428 77.7023 343.016 74.7942C343.512 73.8855 344.576 73.4118 345.555 73.7469L348.001 74.5834C349.122 74.9669 349.671 76.2391 349.104 77.2795C346.893 81.3415 343.996 84.5133 340.415 86.795C336.272 89.3983 331.377 90.7 325.73 90.7Z" fill="#1E1E1E"/>
            </g>
            <g filter="url(#filter2_d_22_14)">
              <path d="M264.449 90.7C258.766 90.7 253.853 89.435 249.709 86.905C245.566 84.3383 242.358 80.7267 240.084 76.07C237.811 71.3767 236.674 65.84 236.674 59.46C236.674 52.97 237.793 47.3783 240.029 42.685C242.303 37.955 245.493 34.325 249.599 31.795C253.743 29.265 258.656 28 264.339 28C270.096 28 275.009 29.32 279.079 31.96C283.186 34.5633 286.303 38.34 288.429 43.29C290.386 47.7672 291.413 53.0693 291.51 59.1962C291.527 60.2884 290.633 61.165 289.541 61.165H286.909C285.805 61.165 284.909 60.2696 284.909 59.165V58.965C284.726 50.825 282.893 44.6283 279.409 40.375C275.926 36.1217 270.939 33.995 264.449 33.995C257.739 33.995 252.551 36.2133 248.884 40.65C245.254 45.05 243.439 51.2833 243.439 59.35C243.439 67.3433 245.254 73.54 248.884 77.94C252.551 82.34 257.703 84.54 264.339 84.54C268.923 84.54 272.919 83.4767 276.329 81.35C279.28 79.4976 281.708 76.9731 283.61 73.7766C284.155 72.8614 285.289 72.4481 286.263 72.8789L288.381 73.8161C289.405 74.2687 289.864 75.4766 289.328 76.4591C287.008 80.7183 283.866 84.0719 279.904 86.52C275.394 89.3067 270.243 90.7 264.449 90.7ZM243.019 61.165C241.915 61.165 241.019 60.2696 241.019 59.165V57.445C241.019 56.3404 241.915 55.445 243.019 55.445H285.934C287.039 55.445 287.934 56.3404 287.934 57.445V59.165C287.934 60.2696 287.039 61.165 285.934 61.165H243.019Z" fill="#1E1E1E"/>
            </g>
            <g filter="url(#filter3_d_22_14)">
              <path d="M209.45 91.2C208.346 91.2 207.45 90.3046 207.45 89.2V20.16C207.45 19.0554 206.555 18.16 205.45 18.16H181.07C179.966 18.16 179.07 17.2646 179.07 16.16V14C179.07 12.8954 179.966 12 181.07 12H240.155C241.26 12 242.155 12.8954 242.155 14V16.16C242.155 17.2646 241.26 18.16 240.155 18.16H215.775C214.671 18.16 213.775 19.0554 213.775 20.16V89.2C213.775 90.3046 212.88 91.2 211.775 91.2H209.45Z" fill="#1E1E1E"/>
            </g>
            <path d="M160 0C164.418 0 168 3.58172 168 8V96C168 100.418 164.418 104 160 104H8C3.58172 104 1.61069e-07 100.418 0 96V8C0 3.58172 3.58172 8.0532e-08 8 0H160ZM22.7002 12C20.4911 12 18.7002 13.7909 18.7002 16V87.2002C18.7003 89.4092 20.4911 91.2002 22.7002 91.2002H29.6602C31.8692 91.2001 33.6601 89.4092 33.6602 87.2002V68.3604C33.6602 66.1512 35.451 64.3604 37.6602 64.3604H52.1396C52.8729 64.3604 53.8999 64.3233 55.2197 64.25C56.5397 64.1767 57.7136 64.0666 58.7402 63.9199C63.4334 63.1866 67.2834 61.6284 70.29 59.2451C73.3333 56.8618 75.57 53.8735 77 50.2803C78.4667 46.6503 79.2002 42.6164 79.2002 38.1797C79.2002 33.7431 78.4846 29.728 77.0547 26.1348C75.6247 22.5049 73.388 19.4985 70.3447 17.1152C67.3381 14.732 63.4701 13.1738 58.7402 12.4404C57.7136 12.2571 56.5397 12.147 55.2197 12.1104C53.9365 12.037 52.9096 12 52.1396 12H22.7002ZM91.043 12C89.3861 12 88.043 13.3431 88.043 15V88.2002C88.0431 89.857 89.3862 91.2002 91.043 91.2002H100.003C101.66 91.2002 103.003 89.857 103.003 88.2002V63.1045C103.003 60.3344 106.437 59.0442 108.261 61.1289L133.677 90.1758C134.246 90.8267 135.07 91.2002 135.935 91.2002H146.873C149.452 91.2002 150.829 88.1618 149.129 86.2227L119.998 52.9951C119.018 51.8775 119.005 50.2108 119.966 49.0771L147.214 16.9404C148.867 14.9913 147.481 12 144.926 12H134.557C133.661 12.0001 132.813 12.4003 132.243 13.0908L108.316 42.0811C106.526 44.2506 103.003 42.9849 103.003 40.1719V15C103.003 13.3431 101.66 12 100.003 12H91.043ZM51.4805 25.9697C52.2503 25.9697 53.0934 26.0068 54.0098 26.0801C54.9264 26.1534 55.7701 26.2995 56.54 26.5195C58.5567 27.0695 60.1148 28.0052 61.2148 29.3252C62.3148 30.6085 63.0664 32.0567 63.4697 33.6699C63.9097 35.2465 64.1299 36.7498 64.1299 38.1797C64.1299 39.6097 63.9097 41.1318 63.4697 42.7451C63.0664 44.3217 62.3148 45.7699 61.2148 47.0898C60.1149 48.3732 58.5567 49.2898 56.54 49.8398C55.77 50.0598 54.9264 50.2069 54.0098 50.2803C53.0934 50.3536 52.2503 50.3896 51.4805 50.3896H37.6602C35.451 50.3896 33.6602 48.5988 33.6602 46.3896V29.9697C33.6603 27.7607 35.4511 25.9697 37.6602 25.9697H51.4805Z" fill="#1E1E1E"/>
            <defs>
              <filter id="filter0_d_22_14" x="355.432" y="8" width="57.885" height="87.2" filterUnits="userSpaceOnUse" colorInterpolationFilters="sRGB">
                <feFlood floodOpacity="0" result="BackgroundImageFix"/>
                <feColorMatrix in="SourceAlpha" type="matrix" values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 127 0" result="hardAlpha"/>
                <feOffset/>
                <feGaussianBlur stdDeviation="2"/>
                <feComposite in2="hardAlpha" operator="out"/>
                <feColorMatrix type="matrix" values="0 0 0 0 1 0 0 0 0 1 0 0 0 0 1 0 0 0 0.25 0"/>
                <feBlend mode="normal" in2="BackgroundImageFix" result="effect1_dropShadow_22_14"/>
                <feBlend mode="normal" in="SourceGraphic" in2="effect1_dropShadow_22_14" result="shape"/>
              </filter>
              <filter id="filter1_d_22_14" x="294.175" y="24" width="59.3519" height="70.7" filterUnits="userSpaceOnUse" colorInterpolationFilters="sRGB">
                <feFlood floodOpacity="0" result="BackgroundImageFix"/>
                <feColorMatrix in="SourceAlpha" type="matrix" values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 127 0" result="hardAlpha"/>
                <feOffset/>
                <feGaussianBlur stdDeviation="2"/>
                <feComposite in2="hardAlpha" operator="out"/>
                <feColorMatrix type="matrix" values="0 0 0 0 1 0 0 0 0 1 0 0 0 0 1 0 0 0 0.25 0"/>
                <feBlend mode="normal" in2="BackgroundImageFix" result="effect1_dropShadow_22_14"/>
                <feBlend mode="normal" in="SourceGraphic" in2="effect1_dropShadow_22_14" result="shape"/>
              </filter>
              <filter id="filter2_d_22_14" x="232.674" y="24" width="62.8357" height="70.7" filterUnits="userSpaceOnUse" colorInterpolationFilters="sRGB">
                <feFlood floodOpacity="0" result="BackgroundImageFix"/>
                <feColorMatrix in="SourceAlpha" type="matrix" values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 127 0" result="hardAlpha"/>
                <feOffset/>
                <feGaussianBlur stdDeviation="2"/>
                <feComposite in2="hardAlpha" operator="out"/>
                <feColorMatrix type="matrix" values="0 0 0 0 1 0 0 0 0 1 0 0 0 0 1 0 0 0 0.25 0"/>
                <feBlend mode="normal" in2="BackgroundImageFix" result="effect1_dropShadow_22_14"/>
                <feBlend mode="normal" in="SourceGraphic" in2="effect1_dropShadow_22_14" result="shape"/>
              </filter>
              <filter id="filter3_d_22_14" x="175.07" y="8" width="71.085" height="87.2" filterUnits="userSpaceOnUse" colorInterpolationFilters="sRGB">
                <feFlood floodOpacity="0" result="BackgroundImageFix"/>
                <feColorMatrix in="SourceAlpha" type="matrix" values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 127 0" result="hardAlpha"/>
                <feOffset/>
                <feGaussianBlur stdDeviation="2"/>
                <feComposite in2="hardAlpha" operator="out"/>
                <feColorMatrix type="matrix" values="0 0 0 0 1 0 0 0 0 1 0 0 0 0 1 0 0 0 0.25 0"/>
                <feBlend mode="normal" in2="BackgroundImageFix" result="effect1_dropShadow_22_14"/>
                <feBlend mode="normal" in="SourceGraphic" in2="effect1_dropShadow_22_14" result="shape"/>
              </filter>
            </defs>
          </svg>
        </div>
      </div>
    </aside>
  );
}
