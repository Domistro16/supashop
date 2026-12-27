import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useLocation } from "@/lib/react-router-compat";
import { ChevronDownIcon, HorizontaLDots } from "../icons";
import { useSidebar } from "../context/SidebarContext";
import {
  LayoutDashboard,
  ScanLine,
  Receipt,
  BookOpenCheck,
  Landmark,
  BarChart3,
  TrendingDown,
  Wallet,
  Package,
  Truck,
  ClipboardList,
  Building2,
  Users,
  Award,
  Store,
  UserCog,
  Upload,
} from "lucide-react";

type NavItem = {
  name: string;
  icon: React.ReactNode;
  path?: string;
  badge?: string;
  subItems?: {
    name: string;
    path: string;
  }[];
};

type NavSection = {
  label: string;
  items: NavItem[];
};

const navSections: NavSection[] = [
  {
    label: "Daily Operations",
    items: [
      {
        icon: <LayoutDashboard className="w-5 h-5" />,
        name: "Dashboard",
        path: "/dashboard",
      },
      {
        icon: <ScanLine className="w-5 h-5" />,
        name: "Point of Sale",
        path: "/pos",
        badge: "Sell",
      },
      {
        icon: <Receipt className="w-5 h-5" />,
        name: "Transactions",
        path: "/sales",
      },
    ],
  },
  {
    label: "Money & Books",
    items: [
      {
        icon: <BookOpenCheck className="w-5 h-5" />,
        name: "Daily Cashbook",
        path: "/reconciliation",
      },
      {
        icon: <ClipboardList className="w-5 h-5" />,
        name: "BOD / EOD Reports",
        path: "/reports/daily",
      },
      {
        icon: <Landmark className="w-5 h-5" />,
        name: "Bank Reconciliation",
        path: "/bank-reconciliation",
      },
      {
        icon: <BarChart3 className="w-5 h-5" />,
        name: "Financial Reports",
        path: "/reports/sales",
      },
      {
        icon: <TrendingDown className="w-5 h-5" />,
        name: "Expenses",
        path: "/dashboard/expenses",
      },
      {
        icon: <Wallet className="w-5 h-5" />,
        name: "Debtors & Credit",
        path: "/dashboard/debtors",
      },
    ],
  },
  {
    label: "Inventory & Supply",
    items: [
      {
        icon: <Package className="w-5 h-5" />,
        name: "Products",
        path: "/products",
      },
      {
        icon: <Truck className="w-5 h-5" />,
        name: "Suppliers",
        path: "/suppliers",
      },
      {
        icon: <ClipboardList className="w-5 h-5" />,
        name: "Purchase Orders",
        path: "/purchase-orders",
      },
      {
        icon: <Building2 className="w-5 h-5" />,
        name: "Branches",
        path: "/dashboard/branches",
      },
      {
        icon: <Upload className="w-5 h-5" />,
        name: "Import Books / Data",
        path: "/dashboard/import",
      },
    ],
  },
  {
    label: "Customers & Store",
    items: [
      {
        icon: <Users className="w-5 h-5" />,
        name: "Customers",
        path: "/customers",
      },
      {
        icon: <Award className="w-5 h-5" />,
        name: "Loyalty",
        path: "/dashboard/loyalty",
      },
      {
        icon: <Store className="w-5 h-5" />,
        name: "Online Store",
        path: "/dashboard/shop-settings",
      },
      {
        icon: <UserCog className="w-5 h-5" />,
        name: "Team & Access",
        subItems: [
          { name: "Team Members", path: "/staff" },
          { name: "Sent Invites", path: "/staff/invites" },
          { name: "Roles & Permissions", path: "/roles" },
        ],
      },
    ],
  },
];

const AppSidebar: React.FC = () => {
  const { isExpanded, isMobileOpen, isHovered, setIsHovered, toggleMobileSidebar } = useSidebar();
  const location = useLocation();
  const [openSubmenu, setOpenSubmenu] = useState<string | null>(null);
  const [subMenuHeight, setSubMenuHeight] = useState<Record<string, number>>({});
  const subMenuRefs = useRef<Record<string, HTMLDivElement | null>>({});

  const showLabels = isExpanded || isHovered || isMobileOpen;

  const isActive = useCallback(
    (path: string) => {
      if (path === "/dashboard") return location.pathname === "/dashboard";
      if (path === "/staff") return location.pathname === "/staff" || location.pathname === "/staff/add";
      return location.pathname === path || location.pathname.startsWith(`${path}/`);
    },
    [location.pathname]
  );

  useEffect(() => {
    let matched: string | null = null;
    navSections.forEach((section) => {
      section.items.forEach((nav) => {
        if (nav.subItems?.some((sub) => isActive(sub.path))) {
          matched = nav.name;
        }
      });
    });
    if (matched) setOpenSubmenu(matched);
  }, [location.pathname, isActive]);

  useEffect(() => {
    if (openSubmenu && subMenuRefs.current[openSubmenu]) {
      setSubMenuHeight((prev) => ({
        ...prev,
        [openSubmenu]: subMenuRefs.current[openSubmenu]?.scrollHeight || 0,
      }));
    }
  }, [openSubmenu]);

  const handleLinkClick = () => {
    if (isMobileOpen) {
      toggleMobileSidebar();
    }
  };

  return (
    <aside
      className={`fixed mt-16 flex flex-col lg:mt-0 top-0 px-4 left-0 bg-white dark:bg-gray-900 dark:border-gray-800 text-gray-900 h-screen transition-all duration-300 ease-in-out z-50 border-r border-gray-200
        ${showLabels ? "w-[272px]" : "w-[84px]"}
        ${isMobileOpen ? "translate-x-0" : "-translate-x-full"}
        lg:translate-x-0`}
      onMouseEnter={() => !isExpanded && setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
    >
      <div
        className={`py-4 sm:py-5 flex ${!showLabels ? "lg:justify-center" : "justify-start"}`}
      >
        <Link href="/dashboard" onClick={handleLinkClick} className="flex items-center gap-2.5">
          <img src="/logo.png" alt="Supashop" className="w-8 h-8 rounded-lg shrink-0" />
          {showLabels && (
            <div className="min-w-0">
              <span className="block text-lg font-bold tracking-tight text-gray-900 dark:text-white leading-tight">
                Supashop
              </span>
              <span className="block text-[11px] text-gray-500 dark:text-gray-400 leading-tight">
                Shop & Finance OS
              </span>
            </div>
          )}
        </Link>
      </div>

      <div className="flex flex-col overflow-y-auto duration-300 ease-linear no-scrollbar pb-6">
        <nav className="space-y-5">
          {navSections.map((section) => (
            <div key={section.label}>
              <h2
                className={`mb-2 px-2 text-[11px] font-semibold uppercase tracking-wider flex leading-[18px] text-gray-400 dark:text-gray-500 ${
                  !showLabels ? "lg:justify-center" : "justify-start"
                }`}
              >
                {showLabels ? section.label : <HorizontaLDots className="size-5" />}
              </h2>

              <ul className="flex flex-col gap-1">
                {section.items.map((nav) => {
                  const hasSub = Boolean(nav.subItems?.length);
                  const subActive = nav.subItems?.some((s) => isActive(s.path)) ?? false;
                  const active = nav.path ? isActive(nav.path) : subActive;
                  const isOpen = openSubmenu === nav.name;

                  return (
                    <li key={nav.name}>
                      {hasSub ? (
                        <>
                          <button
                            type="button"
                            onClick={() => setOpenSubmenu(isOpen ? null : nav.name)}
                            className={`menu-item group cursor-pointer ${
                              active || isOpen ? "menu-item-active" : "menu-item-inactive"
                            } ${!showLabels ? "lg:justify-center" : "lg:justify-start"}`}
                          >
                            <span
                              className={`menu-item-icon-size ${
                                active || isOpen ? "menu-item-icon-active" : "menu-item-icon-inactive"
                              }`}
                            >
                              {nav.icon}
                            </span>
                            {showLabels && (
                              <>
                                <span className="menu-item-text">{nav.name}</span>
                                <ChevronDownIcon
                                  className={`ml-auto w-4 h-4 transition-transform duration-200 ${
                                    isOpen ? "rotate-180 text-brand-500" : ""
                                  }`}
                                />
                              </>
                            )}
                          </button>

                          {showLabels && (
                            <div
                              ref={(el) => {
                                subMenuRefs.current[nav.name] = el;
                              }}
                              className="overflow-hidden transition-all duration-300"
                              style={{
                                height: isOpen ? `${subMenuHeight[nav.name] || 120}px` : "0px",
                              }}
                            >
                              <ul className="mt-1 space-y-0.5 ml-8">
                                {nav.subItems!.map((subItem) => (
                                  <li key={subItem.path}>
                                    <Link
                                      href={subItem.path}
                                      onClick={handleLinkClick}
                                      className={`menu-dropdown-item ${
                                        isActive(subItem.path)
                                          ? "menu-dropdown-item-active"
                                          : "menu-dropdown-item-inactive"
                                      }`}
                                    >
                                      {subItem.name}
                                    </Link>
                                  </li>
                                ))}
                              </ul>
                            </div>
                          )}
                        </>
                      ) : (
                        nav.path && (
                          <Link
                            href={nav.path}
                            onClick={handleLinkClick}
                            className={`menu-item group ${
                              active ? "menu-item-active" : "menu-item-inactive"
                            } ${!showLabels ? "lg:justify-center" : "lg:justify-start"}`}
                          >
                            <span
                              className={`menu-item-icon-size ${
                                active ? "menu-item-icon-active" : "menu-item-icon-inactive"
                              }`}
                            >
                              {nav.icon}
                            </span>
                            {showLabels && (
                              <>
                                <span className="menu-item-text">{nav.name}</span>
                                {nav.badge && (
                                  <span
                                    className={`ml-auto rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                                      active
                                        ? "bg-brand-100 text-brand-700 dark:bg-brand-500/20 dark:text-brand-300"
                                        : "bg-blue-50 text-blue-700 dark:bg-blue-500/15 dark:text-blue-300"
                                    }`}
                                  >
                                    {nav.badge}
                                  </span>
                                )}
                              </>
                            )}
                          </Link>
                        )
                      )}
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </nav>
      </div>
    </aside>
  );
};

export default AppSidebar;
