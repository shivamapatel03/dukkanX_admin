"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  LayoutDashboard,
  Users,
  CreditCard,
  ReceiptIndianRupee,
  Bell,
  Smartphone,
  LifeBuoy,
  Tag,
  BarChart3,
  ShieldCheck,
  Settings,
  LogOut,
  Menu,
  X,
  Search,
  BookOpen,
  Megaphone,
  UserCheck,
  Image as ImageIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { adminFetch, type AdminProfile } from "@/lib/admin-client";

const NAV_ITEMS = [
  { href: "/", label: "Overview", icon: LayoutDashboard, perm: "overview.read" },
  { href: "/owners", label: "Shop Owners", icon: Users, perm: "owners.read" },
  { href: "/subscriptions", label: "Subscriptions", icon: CreditCard, perm: "subscriptions.read" },
  { href: "/payments", label: "Payments", icon: ReceiptIndianRupee, perm: "payments.read" },
  { href: "/banners", label: "App Banners", icon: ImageIcon, perm: "banners.read" },
  { href: "/notifications", label: "Notifications", icon: Bell, perm: "notifications.read" },
  { href: "/announcements", label: "Web Updates", icon: Megaphone, perm: "notifications.read" },
  { href: "/devices", label: "Devices", icon: Smartphone, perm: "devices.read" },
  { href: "/support", label: "Support", icon: LifeBuoy, perm: "support.read" },
  { href: "/coupons", label: "Offers & Coupons", icon: Tag, perm: "coupons.read" },
  { href: "/analytics", label: "Analytics", icon: BarChart3, perm: "analytics.read" },
  { href: "/activity-logs", label: "Activity Logs", icon: ShieldCheck, perm: "logs.read" },
  { href: "/settings", label: "Admin Settings", icon: Settings, perm: "settings.read" },
];

export function AdminShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [admin, setAdmin] = useState<AdminProfile | null>(null);
  const [searchTerm, setSearchTerm] = useState("");
  const [authChecked, setAuthChecked] = useState(false);

  useEffect(() => {
    let active = true;
    adminFetch<{ admin: AdminProfile }>("/api/admin/auth/me")
      .then((res) => {
        if (active) {
          setAdmin(res.admin);
          setAuthChecked(true);
        }
      })
      .catch(() => {
        if (active) {
          setAuthChecked(true);
        }
      });
    return () => {
      active = false;
    };
  }, []);

  async function handleLogout() {
    try {
      await adminFetch("/api/admin/auth/logout", { method: "POST" });
    } finally {
      router.push("/login");
    }
  }

  function handleSearchSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (searchTerm.trim()) {
      router.push(`/owners?search=${encodeURIComponent(searchTerm.trim())}`);
    }
  }

  const todayDisplay = new Date().toLocaleDateString("en-IN", {
    weekday: "short",
    day: "2-digit",
    month: "short",
    year: "numeric",
  });

  const visibleNav = NAV_ITEMS.filter(
    (item) =>
      !admin ||
      admin.roleSlug === "super_admin" ||
      admin.permissions.includes(item.perm)
  );

  const SidebarContent = (
    <div className="flex h-full flex-col bg-[var(--dx-bg-secondary)] border-r border-[var(--dx-border)]">
      {/* Top sidebar: DukaanX logo + Super Admin label */}
      <div className="flex items-center justify-between border-b border-[var(--dx-border)] px-4 py-4">
        <Link href="/" className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--dx-lime)] text-[var(--dx-on-lime)] font-bold text-sm">
            DX
          </div>
          <div>
            <div className="text-sm font-semibold text-[var(--dx-text-primary)] leading-none">
              DukaanX
            </div>
            <div className="mt-1 inline-block rounded bg-[var(--dx-warning-bg)] border border-[var(--dx-warning-border)] px-1.5 py-0.5 text-[10px] font-semibold tracking-wider text-[var(--dx-warning-text)] uppercase">
              Super Admin
            </div>
          </div>
        </Link>
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          className="lg:hidden rounded-lg p-1 text-[var(--dx-text-secondary)] hover:text-[var(--dx-text-primary)] cursor-pointer"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Navigation items */}
      <nav className="flex-1 overflow-y-auto px-3 py-3 space-y-1">
        {visibleNav.map((item) => {
          const isActive =
            item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={() => setMobileOpen(false)}
              className={cn(
                "flex items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-medium transition-colors",
                isActive
                  ? "bg-[var(--dx-lime)] text-[var(--dx-on-lime)] font-semibold"
                  : "text-[var(--dx-text-secondary)] hover:bg-[var(--dx-card-primary)] hover:text-[var(--dx-text-primary)]"
              )}
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span>{item.label}</span>
            </Link>
          );
        })}

        <div className="pt-3 mt-3 border-t border-[var(--dx-border)]">
          <Link
            href="/api-docs"
            onClick={() => setMobileOpen(false)}
            className={cn(
              "flex items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-medium transition-colors",
              pathname.startsWith("/api-docs")
                ? "bg-[var(--dx-card-primary)] text-[var(--dx-yellow-text)] border border-[var(--dx-border)]"
                : "text-[var(--dx-text-secondary)] hover:bg-[var(--dx-card-primary)] hover:text-[var(--dx-text-primary)]"
            )}
          >
            <BookOpen className="h-4 w-4 shrink-0" />
            <span>OpenAPI Docs</span>
          </Link>
        </div>
      </nav>

      {/* Bottom sidebar: Admin profile, Settings, Logout */}
      <div className="border-t border-[var(--dx-border)] p-3 space-y-2">
        <div className="flex items-center gap-2.5 rounded-lg bg-[var(--dx-card-secondary)] border border-[var(--dx-border)] px-2.5 py-2">
          <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-[var(--dx-card-primary)] border border-[var(--dx-border)] text-[var(--dx-lime-text)]">
            <UserCheck className="h-3.5 w-3.5" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="truncate text-xs font-medium text-[var(--dx-text-primary)]">
              {admin?.fullName || "Administrator"}
            </div>
            <div className="truncate text-[10px] text-[var(--dx-text-secondary)]">
              {admin?.roleName || "Verifying session..."}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-1.5">
          <Link
            href="/settings"
            onClick={() => setMobileOpen(false)}
            className="flex items-center justify-center gap-1.5 rounded-lg border border-[var(--dx-border)] bg-[var(--dx-card-secondary)] px-2.5 py-1.5 text-[11px] font-medium text-[var(--dx-text-secondary)] hover:text-[var(--dx-text-primary)] hover:bg-[var(--dx-card-primary)]"
          >
            <Settings className="h-3.5 w-3.5" />
            <span>Settings</span>
          </Link>
          <button
            type="button"
            onClick={handleLogout}
            className="flex items-center justify-center gap-1.5 rounded-lg border border-[var(--dx-danger-border)] bg-[var(--dx-danger-bg)] px-2.5 py-1.5 text-[11px] font-medium text-[var(--dx-danger-text)] hover:bg-[var(--dx-danger-hover)] cursor-pointer"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>Logout</span>
          </button>
        </div>
      </div>
    </div>
  );

  if (!authChecked) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[var(--dx-bg-primary)] text-xs text-[var(--dx-text-secondary)]">
        <div className="h-4 w-4 rounded-full border-2 border-[var(--dx-border)] border-t-[var(--dx-lime-text)] animate-spin mr-2" />
        Authenticating DukaanX Console...
      </div>
    );
  }

  return (
    <div className="flex min-h-screen bg-[var(--dx-bg-primary)] text-[var(--dx-text-primary)]">
      {/* Desktop fixed sidebar */}
      <aside className="hidden lg:fixed lg:inset-y-0 lg:left-0 lg:flex lg:w-60 lg:flex-col z-30">
        {SidebarContent}
      </aside>

      {/* Mobile drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0"
            style={{ backgroundColor: "var(--dx-overlay)" }}
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative w-64 max-w-xs h-full z-10">{SidebarContent}</aside>
        </div>
      )}

      {/* Main content area */}
      <div className="flex flex-1 flex-col lg:pl-60 min-w-0">
        {/* Top header */}
        <header className="sticky top-0 z-20 flex h-14 items-center justify-between gap-3 border-b border-[var(--dx-border)] bg-[var(--dx-bg-secondary)] px-4 lg:px-6">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="lg:hidden rounded-lg border border-[var(--dx-border)] bg-[var(--dx-card-secondary)] p-1.5 text-[var(--dx-text-primary)] cursor-pointer"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div className="min-w-0">
              <p className="truncate text-xs sm:text-sm font-medium text-[var(--dx-text-primary)]">
                Welcome back, {admin?.fullName?.split(" ")[0] || "Admin"}
              </p>
              <p className="text-[11px] text-[var(--dx-text-secondary)]">{todayDisplay}</p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <form onSubmit={handleSearchSubmit} className="hidden sm:flex items-center relative">
              <Search className="h-3.5 w-3.5 text-[var(--dx-text-secondary)] absolute left-2.5 pointer-events-none" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search owner, email, shop..."
                className="w-56 rounded-lg border border-[var(--dx-border)] bg-[var(--dx-card-secondary)] pl-8 pr-3 py-1.5 text-xs text-[var(--dx-text-primary)] placeholder:text-[var(--dx-text-muted)] focus:border-[var(--dx-lime-text)] focus:outline-none"
              />
            </form>

            <Link
              href="/notifications"
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--dx-border)] bg-[var(--dx-card-secondary)] text-[var(--dx-text-secondary)] hover:text-[var(--dx-lime-text)]"
              title="Notification Centre"
            >
              <Bell className="h-4 w-4" />
            </Link>

            <Link
              href="/settings"
              className="hidden md:flex items-center gap-2 rounded-lg border border-[var(--dx-border)] bg-[var(--dx-card-secondary)] px-2.5 py-1 text-xs text-[var(--dx-text-primary)] hover:border-[var(--dx-lime-text)]"
            >
              <span className="h-2 w-2 rounded-full bg-[var(--dx-lime)] border border-[var(--dx-border)]" />
              <span className="max-w-[140px] truncate">{admin?.email}</span>
            </Link>
          </div>
        </header>

        <main className="flex-1 p-4 lg:p-6 space-y-5 max-w-[1440px] w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
