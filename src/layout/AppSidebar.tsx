import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useLocation } from "@/lib/react-router-compat";

// Assume these icons are imported from an icon library
import {
  BoxCubeIcon,
  CalenderIcon,
  ChevronDownIcon,
  GridIcon,
  HorizontaLDots,
  ListIcon,
  PageIcon,
  PieChartIcon,
  PlugInIcon,
  TableIcon,
  UserCircleIcon,
  BoltIcon,
} from "../icons";
import { useSidebar } from "../context/SidebarContext";
import SidebarWidget from "./SidebarWidget";
import { Network, ShoppingCart, Shield, Store, Award, Wallet, Building2, Receipt, BarChart3 } from "lucide-react";

type NavItem = {
  name: string;
  icon: React.ReactNode;
  path?: string;
  subItems?: {
    name: string;
    path: string;
    pro?: boolean;
    new?: boolean;
    hidden: boolean;
  }[];
};

const navItems: NavItem[] = [
  {
    icon: <GridIcon />,
    name: "Dashboard",
    subItems: [{ name: "Home", path: "/dashboard", pro: false, hidden: false }],
  },
  {
    icon: <ShoppingCart />,
    name: "Products",
    path: "/products",
    subItems: [
      { name: "Product List", path: "/products", pro: false, hidden: false },
      { name: "Add Product", path: "/products/add", pro: false, hidden: false },
    ],
  },
  {
    icon: <Receipt />,
    name: "Transactions",
    path: "/sales",
  },
  {
    icon: <BarChart3 />,
    name: "Reports",
    path: "/reports/sales",
  },
  {
    icon: <CalenderIcon />,
    name: "Calendar",
    path: "/calendar",
  },
  {
    icon: <Network />,
    name: "Staff",
    path: "/staff",
    subItems: [
      { name: "Team Members", path: "/staff", pro: false, hidden: false },
      {
        name: "Sent Invites",
        path: "/staff/invites",
        pro: false,
        hidden: false,
      },
      { name: "Add Staff", path: "/staff/add", pro: false, hidden: false },
    ],
  },
  {
    icon: <UserCircleIcon />,
    name: "Customers",
    path: "/customers",
  },
  {
    icon: <Award />,
    name: "Loyalty",
    path: "/dashboard/loyalty",
  },
  {
    icon: <Wallet />,
    name: "Debtors",
    path: "/dashboard/debtors",
  },
  {
    icon: <Receipt />,
    name: "Expenses",
    path: "/dashboard/expenses",
  },
  {
    icon: <Building2 />,
    name: "Branches",
    path: "/dashboard/branches",
  },
  {
    icon: <BoxCubeIcon />,
    name: "Suppliers",
    path: "/suppliers",
  },
  {
    icon: <ShoppingCart />,
    name: "Purchase Orders",
    path: "/purchase-orders",
  },
  {
    icon: <Shield />,
    name: "Roles & Permissions",
    path: "/roles",
  },
  {
    icon: <Store />,
    name: "Online Store",
    path: "/dashboard/shop-settings",
  }
];

/* const othersItems: NavItem[] = [
  {
    icon: <PieChartIcon />,
    name: "Charts",
    subItems: [
      { name: "Line Chart", path: "/line-chart", pro: false, hidden: false },
      { name: "Bar Chart", path: "/bar-chart", pro: false, hidden: false },
    ],
  },
  {
    icon: <BoxCubeIcon />,
    name: "UI Elements",
    subItems: [
      { name: "Alerts", path: "/alerts", pro: false, hidden: false },
      { name: "Avatar", path: "/avatars", pro: false, hidden: false },
      { name: "Badge", path: "/badge", pro: false, hidden: false },
      { name: "Buttons", path: "/buttons", pro: false, hidden: false },
      { name: "Images", path: "/images", pro: false, hidden: false },
      { name: "Videos", path: "/videos", pro: false, hidden: false },
    ],
  },
  {
    icon: <PlugInIcon />,
    name: "Authentication",
    subItems: [
      { name: "Sign In", path: "/signin", pro: false, hidden: false },
      { name: "Sign Up", path: "/signup", pro: false, hidden: false },
    ],
  },
]; */

const AppSidebar: React.FC = () => {
  const { isExpanded, isMobileOpen, isHovered, setIsHovered } = useSidebar();
  const location = useLocation();

  const [openSubmenu, setOpenSubmenu] = useState<{
    type: "main" | "others";
    index: number;
  } | null>(null);
  const [subMenuHeight, setSubMenuHeight] = useState<Record<string, number>>(
    {}
  );
  const subMenuRefs = useRef<Record<string, HTMLDivElement | null>>({});

  // const isActive = (path: string) => location.pathname === path;
  const isActive = useCallback(
    (path: string) => {
      if (path === "/dashboard") return location.pathname === path;
      return location.pathname === path || location.pathname.startsWith(`${path}/`);
    },
    [location.pathname]
  );

  const isDropdownActive = useCallback(
    (path: string) => {
      if (path === "/products" || path === "/staff") return location.pathname === path;
      return location.pathname === path || location.pathname.startsWith(`${path}/`);
    },
    [location.pathname]
  );

  useEffect(() => {
    let matchedSubmenu: { type: "main"; index: number } | null = null;

    ["main"].forEach((menuType) => {
      const items = navItems;
      items.forEach((nav, index) => {
        if (nav.subItems) {
          nav.subItems.forEach((subItem) => {
            if (isActive(subItem.path)) {
              matchedSubmenu = {
                type: menuType as "main",
                index,
              };
            }
          });
        }
      });
    });

    // Only update state if the value actually changed
    setOpenSubmenu((prev) => {
      if (matchedSubmenu === null && prev === null) return prev;
      if (
        matchedSubmenu !== null &&
        prev !== null &&
        matchedSubmenu.type === prev.type &&
        matchedSubmenu.index === prev.index
      ) {
        return prev;
      }
      return matchedSubmenu;
    });
  }, [location.pathname, isActive]);

  useEffect(() => {
    if (openSubmenu !== null) {
      const key = `${openSubmenu.type}-${openSubmenu.index}`;
      if (subMenuRefs.current[key]) {
        setSubMenuHeight((prevHeights) => ({
          ...prevHeights,
          [key]: subMenuRefs.current[key]?.scrollHeight || 0,
        }));
      }
    }
  }, [openSubmenu]);

  const handleSubmenuToggle = (index: number, menuType: "main" | "others") => {
    setOpenSubmenu((prevOpenSubmenu) => {
      if (
        prevOpenSubmenu &&
        prevOpenSubmenu.type === menuType &&
        prevOpenSubmenu.index === index
      ) {
        return null;
      }
      return { type: menuType, index };
    });
  };

  const renderMenuItems = (items: NavItem[], menuType: "main" | "others") => (
    <ul className="flex flex-col gap-1.5 sm:gap-2">
      {items.map((nav, index) => (
        <li key={nav.name}>
          {nav.subItems ? (
            <button
              onClick={() => handleSubmenuToggle(index, menuType)}
              className={`menu-item group ${openSubmenu?.type === menuType && openSubmenu?.index === index
                ? "menu-item-active"
                : "menu-item-inactive"
                } cursor-pointer ${!isExpanded && !isHovered
                  ? "lg:justify-center"
                  : "lg:justify-start"
                }`}
            >
              <span
                className={`menu-item-icon-size  ${openSubmenu?.type === menuType && openSubmenu?.index === index
                  ? "menu-item-icon-active"
                  : "menu-item-icon-inactive"
                  }`}
              >
                {nav.icon}
              </span>
              {(isExpanded || isHovered || isMobileOpen) && (
                <span className="menu-item-text">{nav.name}</span>
              )}
              {(isExpanded || isHovered || isMobileOpen) && (
                <ChevronDownIcon
                  className={`ml-auto w-5 h-5 transition-transform duration-200 ${openSubmenu?.type === menuType &&
                    openSubmenu?.index === index
                    ? "rotate-180 text-brand-500"
                    : ""
                    }`}
                />
              )}
            </button>
          ) : (
            nav.path && (
              <Link
                href={nav.path}
                className={`menu-item group ${isActive(nav.path) ? "menu-item-active" : "menu-item-inactive"
                  }`}
              >
                <span
                  className={`menu-item-icon-size ${isActive(nav.path)
                    ? "menu-item-icon-active"
                    : "menu-item-icon-inactive"
                    }`}
                >
                  {nav.icon}
                </span>
                {(isExpanded || isHovered || isMobileOpen) && (
                  <span className="menu-item-text">{nav.name}</span>
                )}
              </Link>
            )
          )}
          {nav.subItems && (isExpanded || isHovered || isMobileOpen) && (
            <div
              ref={(el) => {
                subMenuRefs.current[`${menuType}-${index}`] = el;
              }}
              className="overflow-hidden transition-all duration-300"
              style={{
                height:
                  openSubmenu?.type === menuType && openSubmenu?.index === index
                    ? `${subMenuHeight[`${menuType}-${index}`]}px`
                    : "0px",
              }}
            >
              <ul className="mt-1.5 space-y-0.5 ml-7 sm:ml-9">
                {nav.subItems.map((subItem) => (
                  <li key={subItem.name}>
                    <Link
                      href={subItem.path}
                      className={`menu-dropdown-item ${isDropdownActive(subItem.path)
                        ? "menu-dropdown-item-active"
                        : "menu-dropdown-item-inactive"
                        }`}
                    >
                      {subItem.name}
                      <span className="flex items-center gap-1 ml-auto">
                        {subItem.new && (
                          <span
                            className={`ml-auto ${isDropdownActive(subItem.path)
                              ? "menu-dropdown-badge-active"
                              : "menu-dropdown-badge-inactive"
                              } menu-dropdown-badge`}
                          >
                            new
                          </span>
                        )}
                        {subItem.pro && (
                          <span
                            className={`ml-auto ${isDropdownActive(subItem.path)
                              ? "menu-dropdown-badge-active"
                              : "menu-dropdown-badge-inactive"
                              } menu-dropdown-badge`}
                          >
                            pro
                          </span>
                        )}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </li>
      ))}
    </ul>
  );

  return (
    <aside
      className={`fixed mt-16 flex flex-col lg:mt-0 top-0 px-5 left-0 bg-white dark:bg-gray-900 dark:border-gray-800 text-gray-900 h-screen transition-all duration-300 ease-in-out z-50 border-r border-gray-200 
        ${isExpanded || isMobileOpen
          ? "w-[290px]"
          : isHovered
            ? "w-[290px]"
            : "w-[90px]"
        }
        ${isMobileOpen ? "translate-x-0" : "-translate-x-full"}
        lg:translate-x-0`}
      onMouseEnter={() => !isExpanded && setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
    >
      <div
        className={`py-4 sm:py-6 flex ${!isExpanded && !isHovered ? "lg:justify-center" : "justify-start"
          }`}
      >
        <Link href="/" className="flex items-center gap-1.5 sm:gap-2">
          {isExpanded || isHovered || isMobileOpen ? (
            <>
              <img src="/logo.png" alt="Supashop" className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg" />
              <span className="text-xl sm:text-2xl font-bold text-gray-900 dark:text-white">
                Supashop
              </span>
            </>
          ) : (
            <img src="/logo.png" alt="Supashop" className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg" />
          )}
        </Link>
      </div>
      <div className="flex flex-col overflow-y-auto duration-300 ease-linear no-scrollbar">
        <nav className="mb-4">
          <div className="flex flex-col gap-3">
            <div>
              <h2
                className={`mb-2 sm:mb-3 text-[10px] sm:text-xs uppercase flex leading-[18px] text-gray-400 ${!isExpanded && !isHovered
                  ? "lg:justify-center"
                  : "justify-start"
                  }`}
              >
                {isExpanded || isHovered || isMobileOpen ? (
                  "Menu"
                ) : (
                  <HorizontaLDots className="size-6" />
                )}
              </h2>
              {renderMenuItems(navItems, "main")}
            </div>
            <div className="">
              {/* <h2
                className={`mb-4 text-xs uppercase flex leading-[20px] text-gray-400 ${
                  !isExpanded && !isHovered
                    ? "lg:justify-center"
                    : "justify-start"
                }`}
              >
                {isExpanded || isHovered || isMobileOpen ? (
                  "Others"
                ) : (
                  <HorizontaLDots />
                )}
              </h2> */}
              {/*      {renderMenuItems(othersItems, "others")} */}
            </div>
          </div>
        </nav>
      </div>
    </aside>
  );
};

export default AppSidebar;
