import { useState, useEffect, useLayoutEffect, useRef } from "react";
import { NavLink, Outlet, useNavigate, useLocation } from "react-router-dom";
import {
  LayoutDashboard, Warehouse, Package, PackageOpen,
  ArrowRightLeft, Tags, Hourglass, Receipt, ClipboardCheck, Wrench, Lightbulb, ScrollText, BarChart3,
  Settings as SettingsIcon, Menu, X, LogOut, Sun, Moon, Keyboard,
  PanelLeftClose, PanelLeft, Users, SlidersHorizontal, Globe, ChevronDown, ChevronsUpDown, UserRound,
} from "lucide-react";
import { useTranslation } from "react-i18next";
import { setAppLocale, type SupportedLocale } from "../i18n";
import { useAuth } from "../auth/authContext";
import { useQuery } from "convex/react";
import { api } from "../../../convex/_generated/api";
import { useData } from "../contexts/ConvexDataContext";
import { useOrganization } from "../contexts/OrganizationContext";
import { ActionMenu, ActionMenuItem } from "../components/ui/ActionMenu";
import { useTheme } from "../contexts/ThemeContext";
import { useToast } from "../components/Toast";
import { OrganizationSelector } from "../components/OrganizationSelector";
import OfflineBanner from "../components/OfflineBanner";
import NotificationPanel from "../components/ConvexNotificationPanel";
import { BRAND } from "../config/brand";
import { getDomainConfig } from "../config/domain";
import { useGlobalKeyboardShortcuts } from "../hooks/useAccessibility";
import { useStackedTables } from "../hooks/useStackedTables";
import { useFocusTrap } from "../hooks/useFocusTrap";
import {
  SkipNavLink,
  AriaLiveRegions,
  KeyboardShortcutsHelp,
} from "../components/AccessibilityUI";

import { applyWorkspaceWords } from "../i18n/workspaceWords";
import BrandMark from "../components/BrandMark";
import { useModules, ROUTE_MODULE } from "../hooks/useModules";
import { useApplyBranding } from "../hooks/useBranding";

const NAV = [
  { to: "/", key: "nav.dashboard", icon: LayoutDashboard, section: null },
  { to: "/warehouses", key: "nav.warehouses", term: "warehouses", icon: Warehouse, section: "nav.sectionStock" },
  { to: "/items", key: "nav.items", term: "items", icon: Package, section: "nav.sectionStock" },
  { to: "/resources", key: "nav.resources", term: "resources", icon: PackageOpen, section: "nav.sectionStock" },
  { to: "/allocations", key: "nav.allocations", term: "allocations", icon: ArrowRightLeft, section: "nav.sectionStock" },
  { to: "/lots", key: "nav.lots", icon: Tags, section: "nav.sectionStock" },
  { to: "/expiry", key: "nav.expiry", icon: Hourglass, section: "nav.sectionStock" },
  { to: "/sales-orders", key: "nav.salesOrders", icon: Receipt, section: "nav.sectionOrders" },
  { to: "/cycle-counts", key: "nav.cycleCounts", icon: ClipboardCheck, section: "nav.sectionOrders" },
  { to: "/work-orders", key: "nav.workOrders", icon: Wrench, section: "nav.sectionOrders" },
  { to: "/ai-insights", key: "nav.aiInsights", icon: Lightbulb, section: "nav.sectionReports" },
  { to: "/reports", key: "nav.reports", icon: BarChart3, section: "nav.sectionReports" },
  { to: "/audit-log", key: "nav.auditLog", icon: ScrollText, section: "nav.sectionReports" },
  { to: "/team", key: "nav.team", icon: Users, section: "nav.sectionWorkspace" },
  { to: "/settings", key: "nav.settings", icon: SettingsIcon, section: "nav.sectionWorkspace" },
  { to: "/custom-fields", key: "nav.customFields", icon: SlidersHorizontal, section: "nav.sectionWorkspace" },
] as const;

const SECTIONS = [null, "nav.sectionStock", "nav.sectionOrders", "nav.sectionReports", "nav.sectionWorkspace"] as const;
const RAIL_KEY = "stockwell_sidebar";

export default function MainLayout() {
  const [sidebarOpen, setSidebarOpen] = useState(() => {
    try {
      return localStorage.getItem(RAIL_KEY) !== "closed";
    } catch {
      return true;
    }
  });
  function toggleSidebar() {
    setSidebarOpen(!sidebarOpen);
    try {
      localStorage.setItem(RAIL_KEY, sidebarOpen ? "closed" : "open");
    } catch {
      /* storage unavailable */
    }
  }
  const [mobileOpen, setMobileOpen] = useState(false);
  const mobileNavRef = useRef<HTMLElement>(null);
  useFocusTrap(mobileOpen, mobileNavRef);
  useEffect(() => {
    if (!mobileOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMobileOpen(false);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [mobileOpen]);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const { signOut } = useAuth();
  const { organizationName } = useData();
  const { selectedOrganization } = useOrganization();
  const domain = getDomainConfig(selectedOrganization?.industry, selectedOrganization?.customDomainConfig);
  const words = JSON.stringify(domain.terms);
  useLayoutEffect(() => {
    applyWorkspaceWords(JSON.parse(words));
    return () => applyWorkspaceWords(null);
  }, [words]);
  const { theme, toggleTheme } = useTheme();
  const { addToast } = useToast();
  const navigate = useNavigate();
  const location = useLocation();

  const { t, i18n } = useTranslation();
  const mainRef = useRef<HTMLElement>(null);
  useStackedTables(mainRef);
  const currentUser = useQuery(api.auth.getCurrentUser);

  useGlobalKeyboardShortcuts({
    navigate_dashboard: () => navigate("/"),
    navigate_warehouses: () => navigate("/warehouses"),
    navigate_items: () => navigate("/items"),
    navigate_resources: () => navigate("/resources"),
    navigate_allocations: () => navigate("/allocations"),
    navigate_ai_insights: () => navigate("/ai-insights"),
    navigate_audit_log: () => navigate("/audit-log"),
    navigate_reports: () => navigate("/reports"),
    show_shortcuts: () => setShortcutsOpen(true),
    focus_search: () => {
      const box = document.querySelector<HTMLInputElement>("main [data-search-input]");
      box?.focus();
    },
  });

  const pathname = location.pathname;
  // On a short screen the open page's link may be below the edge of the menu
  useEffect(() => {
    document.querySelectorAll(".rail-scroll .active").forEach((el) => el.scrollIntoView({ block: "nearest" }));
  }, [pathname, sidebarOpen]);
  useEffect(() => {
    if (mobileOpen) {
      const timer = requestAnimationFrame(() => setMobileOpen(false));
      return () => cancelAnimationFrame(timer);
    }
  }, [pathname]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const handler = () => {
      if (window.innerWidth >= 768) setMobileOpen(false);
    };
    window.addEventListener("resize", handler);
    return () => window.removeEventListener("resize", handler);
  }, []);

  async function handleLogout() {
    await signOut();
    try {
      localStorage.removeItem("stockwell_current_org");
    } catch {
      /* ignore */
    }
    addToast(t("common.signedOut"), "info");
    navigate("/login");
  }

  const { isEnabled: moduleOn } = useModules();
  const branding = useApplyBranding();
  const navItems = NAV.filter((item) => !ROUTE_MODULE[item.to] || moduleOn(ROUTE_MODULE[item.to])).map((item) => ({
    ...item,
    label: "term" in item ? domain.terms[item.term] : t(item.key),
  }));

  const seg = location.pathname.split("/")[1] ?? "";
  const currentPage = seg === "account" ? t("account.title") : navItems.find((n) => n.to === `/${seg}`)?.label ?? seg.replace(/-/g, " ");

  useEffect(() => {
    document.title = `${currentPage} — ${BRAND.name}`;
  }, [currentPage]);

  const userName = currentUser?.name || currentUser?.email || "User";
  const userInitial = userName.charAt(0).toUpperCase();

  // Menu groups the person has folded away. The group that holds the open page always stays open.
  const [foldedGroups, setFoldedGroups] = useState<string[]>(() => {
    try {
      const saved = JSON.parse(localStorage.getItem("stockwell_nav_folded") ?? "[]");
      return Array.isArray(saved) ? saved.filter((x): x is string => typeof x === "string") : [];
    } catch {
      return [];
    }
  });
  function toggleGroup(section: string) {
    setFoldedGroups((cur) => {
      const next = cur.includes(section) ? cur.filter((s) => s !== section) : [...cur, section];
      try {
        localStorage.setItem("stockwell_nav_folded", JSON.stringify(next));
      } catch {
        /* storage unavailable */
      }
      return next;
    });
  }

  const sidebarContent = (isDesktop: boolean) => {
    const expanded = isDesktop ? sidebarOpen : true;
    return (
      <>
        {/* Brand */}
        <div className={`flex items-center gap-3 min-h-[56px] ${expanded ? "px-4" : "justify-center"}`}>
          <div
            className="w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0"
            style={{ background: "var(--rail-active-bg)", color: "var(--rail-active-text)" }}
            aria-hidden="true"
          >
            {branding?.logoUrl ? (
              <img src={branding.logoUrl} alt="" className="h-full w-full rounded-lg bg-white object-contain p-0.5" />
            ) : (
              <BrandMark size={17} />
            )}
          </div>
          {expanded && (
            <div className="overflow-hidden min-w-0">
              <p className="font-display font-semibold text-base leading-none truncate" style={{ color: "var(--rail-text)" }}>
                {BRAND.shortName}
              </p>
              <p className="text-[11px] mt-1 truncate" style={{ color: "var(--rail-text-muted)" }}>
                {organizationName || t("nav.noWorkspace")}
              </p>
            </div>
          )}
          {!isDesktop && (
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              aria-label={t("nav.closeMenu")}
              className="ml-auto p-1.5 rounded-md md:hidden"
              style={{ color: "var(--rail-text-muted)" }}
            >
              <X size={18} aria-hidden="true" />
            </button>
          )}
        </div>

        {/* Navigation */}
        <nav aria-label={t("nav.primary")} className="rail-scroll flex-1 px-3 pb-4 pt-1 overflow-y-auto">
          {SECTIONS.map((section) => {
            const items = navItems.filter((n) => n.section === section);
            if (items.length === 0) return null;
            const holdsCurrentPage = items.some((n) => (n.to === "/" ? location.pathname === "/" : location.pathname.startsWith(n.to)));
            const groupOpen = !section || !expanded || holdsCurrentPage || !foldedGroups.includes(section);
            return (
              <div key={section ?? "top"} className={section ? (expanded ? "mt-4" : "mt-2 pt-2 border-t border-[var(--rail-border)]") : ""}>
                {expanded && section && (
                  <button type="button" onClick={() => toggleGroup(section)} aria-expanded={groupOpen} className="rail-group">
                    {t(section)}
                    <ChevronDown size={14} aria-hidden="true" className={`transition-transform ${groupOpen ? "" : "-rotate-90"}`} />
                  </button>
                )}
                <div className="fold" data-open={groupOpen}><div className="space-y-0.5">
                  {items.map(({ to, label, icon: Icon }) => (
                    <NavLink
                      key={to}
                      to={to}
                      end={to === "/"}
                      className={({ isActive }) => `sidebar-nav-item ${isActive ? "active" : ""} ${expanded ? "" : "justify-center px-0"}`}
                      aria-label={expanded ? undefined : label}
                      title={expanded ? undefined : label}
                    >
                      <Icon size={17} strokeWidth={1.75} className="flex-shrink-0" aria-hidden="true" />
                      {expanded && <span className="truncate">{label}</span>}
                    </NavLink>
                  ))}
                </div></div>
              </div>
            );
          })}
        </nav>

        {/* Account */}
        <div className="p-2 border-t border-[var(--rail-border)]">
          <ActionMenu
            up
            label={t("nav.accountMenu", { name: userName })}
            triggerClassName={`rail-account ${expanded ? "" : "justify-center px-0"}`}
            trigger={
              <>
                <span className="rail-avatar" aria-hidden="true">{userInitial}</span>
                {expanded && (
                  <>
                    <span className="min-w-0 flex-1 text-left">
                      <span className="block truncate text-[13px] font-medium text-[var(--rail-text)]">{userName}</span>
                      <span className="block truncate text-xs text-[var(--rail-text-muted)]">{currentUser?.role ? t(`roles.${currentUser.role}`) : "—"}</span>
                    </span>
                    <ChevronsUpDown size={15} className="flex-shrink-0 text-[var(--rail-text-muted)]" aria-hidden="true" />
                  </>
                )}
              </>
            }
          >
            <ActionMenuItem onClick={() => navigate("/account")}>
              <UserRound size={16} aria-hidden="true" /> {t("account.link")}
            </ActionMenuItem>
            <ActionMenuItem onClick={() => setAppLocale(i18n.language === "hi" ? "en" : "hi")}>
              <Globe size={16} aria-hidden="true" /> {(i18n.language as SupportedLocale) === "hi" ? "English" : "हिन्दी"}
            </ActionMenuItem>
            <ActionMenuItem onClick={toggleTheme}>
              {theme === "dark" ? <Sun size={16} aria-hidden="true" /> : <Moon size={16} aria-hidden="true" />}
              {t(theme === "dark" ? "nav.lightTheme" : "nav.darkTheme")}
            </ActionMenuItem>
            <div className="my-1 border-t border-[var(--border)]" role="separator" />
            <ActionMenuItem onClick={handleLogout}>
              <LogOut size={16} aria-hidden="true" /> {t("common.signOut")}
            </ActionMenuItem>
          </ActionMenu>
        </div>
      </>
    );
  };

  return (
    <div className="flex min-h-screen" style={{ background: "var(--bg-primary)" }}>
      <SkipNavLink />
      <AriaLiveRegions />

      {/* Keyboard Shortcuts Modal */}
      {shortcutsOpen && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center"
          onClick={() => setShortcutsOpen(false)}
        >
          <div className="fixed inset-0 bg-black/40" aria-hidden="true" />
          <div
            className="relative card p-6 max-w-lg w-full mx-4 max-h-[80vh] overflow-y-auto"
            style={{ boxShadow: "var(--shadow-lg)" }}
            onClick={(e) => e.stopPropagation()}
          >
            <KeyboardShortcutsHelp onClose={() => setShortcutsOpen(false)} />
          </div>
        </div>
      )}

      {/* Mobile backdrop */}
      {mobileOpen && (
        <div
          className="fixed inset-0 bg-black/35 z-40 md:hidden"
          onClick={() => setMobileOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Mobile sidebar */}
      <aside
        ref={mobileNavRef}
        aria-label={t("nav.mobile")}
        inert={!mobileOpen}
        tabIndex={-1}
        className="fixed inset-y-0 left-0 z-50 w-[272px] max-w-[85vw] flex flex-col transition-transform duration-200 md:hidden"
        style={{
          background: "var(--rail-bg)",
          borderRight: "1px solid var(--rail-border)",
          transform: mobileOpen ? "translateX(0)" : "translateX(-100%)",
        }}
      >
        {sidebarContent(false)}
      </aside>

      {/* Desktop sidebar */}
      <aside
        aria-label={t("nav.sidebar")}
        className="hidden md:flex flex-col flex-shrink-0 sticky top-0 z-20 h-screen transition-[width] duration-200"
        style={{
          borderRight: "1px solid var(--rail-border)",
          background: "var(--rail-bg)",
          width: sidebarOpen ? "var(--sidebar-width)" : "var(--sidebar-collapsed)",
        }}
      >
        {sidebarContent(true)}
      </aside>

      {/* Main content */}
      <div className="flex flex-col flex-1 min-w-0">
        <header
          className="sticky top-0 flex items-center gap-3 px-4 md:px-6 min-h-[56px] z-10 bg-[var(--bg-primary)]/90 backdrop-blur-sm"
        >
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            aria-label={t("nav.openMenu")}
            className="p-2 rounded-md hover:bg-[var(--surface-subtle)] text-[var(--text-secondary)] md:hidden"
          >
            <Menu size={18} aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={toggleSidebar}
            aria-label={t(sidebarOpen ? "nav.collapse" : "nav.expand")}
            className="p-2 rounded-md hover:bg-[var(--surface-subtle)] text-[var(--text-secondary)] hidden md:flex items-center justify-center"
            title={t(sidebarOpen ? "nav.collapse" : "nav.expand")}
          >
            {sidebarOpen ? (
              <PanelLeftClose size={17} aria-hidden="true" />
            ) : (
              <PanelLeft size={17} aria-hidden="true" />
            )}
          </button>

          <div className="ml-auto flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setShortcutsOpen(true)}
              aria-label={t("a11y.keyboardShortcutsLower")}
              className="p-2 rounded-md hover:bg-[var(--surface-subtle)] text-[var(--text-secondary)] hidden md:flex items-center justify-center"
              title={t("a11y.keyboardShortcutsHint")}
            >
              <Keyboard size={16} aria-hidden="true" />
            </button>
            <NotificationPanel />
            <div className="hidden md:block">
              <OrganizationSelector />
            </div>
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
              className="p-2 rounded-md hover:bg-[var(--surface-subtle)] text-[var(--text-secondary)] md:hidden"
            >
              {theme === "dark" ? (
                <Sun size={17} aria-hidden="true" />
              ) : (
                <Moon size={17} aria-hidden="true" />
              )}
            </button>
          </div>
        </header>

        <OfflineBanner />

        <main id="main-content" ref={mainRef} inert={mobileOpen} className="flex-1 px-4 pb-16 pt-4 md:px-10">
          <div className="max-w-[1400px] mx-auto page-enter">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  );
}
