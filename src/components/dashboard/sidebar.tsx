"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useSession } from "next-auth/react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTrigger } from "@/components/ui/sheet";
import { Logo } from "@/components/ui/logo";
import {
  LayoutDashboard,
  Building2,
  FolderKanban,
  Settings,
  Shield,
  Users,
  Menu,
} from "lucide-react";

const navigation = [
  { name: "Dashboard", href: "/dashboard", icon: LayoutDashboard },
  { name: "Organizations", href: "/dashboard/organizations", icon: Building2 },
  { name: "Projects", href: "/dashboard/projects", icon: FolderKanban },
];

const adminNavigation = [
  { name: "Admin", href: "/admin", icon: Shield },
  { name: "All Users", href: "/admin/users", icon: Users },
  { name: "All Organizations", href: "/admin/organizations", icon: Building2 },
];

function SidebarContent({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname();
  const { data: session } = useSession();
  const isAdmin = session?.user?.role === "APP_ADMIN";

  return (
    <>
      <div className="flex items-center flex-shrink-0 px-4 py-2">
        <Link href="/dashboard" className="flex items-center" onClick={onNavigate}>
          <Logo size="md" animated={true} />
        </Link>
      </div>
      <div className="mt-8 flex-grow flex flex-col">
        <nav className="flex-1 px-2 space-y-1">
          {navigation.map((item) => {
            const isActive = pathname === item.href;
            return (
              <Link
                key={item.name}
                href={item.href}
                onClick={onNavigate}
                className={cn(
                  "group flex items-center px-3 py-2.5 text-sm font-medium rounded-lg transition-all duration-200",
                  isActive
                    ? "bg-[#00fff2]/10 text-[#00fff2] border border-[#00fff2]/30"
                    : "text-gray-400 hover:bg-white/5 hover:text-white border border-transparent"
                )}
              >
                <item.icon
                  className={cn(
                    "mr-3 flex-shrink-0 h-5 w-5 transition-colors",
                    isActive
                      ? "text-[#00fff2]"
                      : "text-gray-500 group-hover:text-[#00fff2]"
                  )}
                />
                {item.name}
              </Link>
            );
          })}

          {isAdmin && (
            <>
              <div className="pt-6 pb-2">
                <p className="px-3 text-xs font-semibold text-[#ff00ea] uppercase tracking-wider flex items-center gap-2">
                  <span className="h-px flex-1 bg-gradient-to-r from-[#ff00ea]/50 to-transparent" />
                  Admin
                  <span className="h-px flex-1 bg-gradient-to-l from-[#ff00ea]/50 to-transparent" />
                </p>
              </div>
              {adminNavigation.map((item) => {
                const isActive = pathname.startsWith(item.href);
                return (
                  <Link
                    key={item.name}
                    href={item.href}
                    onClick={onNavigate}
                    className={cn(
                      "group flex items-center px-3 py-2.5 text-sm font-medium rounded-lg transition-all duration-200",
                      isActive
                        ? "bg-[#ff00ea]/10 text-[#ff00ea] border border-[#ff00ea]/30"
                        : "text-gray-400 hover:bg-white/5 hover:text-white border border-transparent"
                    )}
                  >
                    <item.icon
                      className={cn(
                        "mr-3 flex-shrink-0 h-5 w-5 transition-colors",
                        isActive
                          ? "text-[#ff00ea]"
                          : "text-gray-500 group-hover:text-[#ff00ea]"
                      )}
                    />
                    {item.name}
                  </Link>
                );
              })}
            </>
          )}
        </nav>
      </div>
      <div className="flex-shrink-0 border-t border-[#222] p-4">
        <Link
          href="/profile"
          onClick={onNavigate}
          className="flex items-center px-3 py-2.5 text-sm font-medium text-gray-400 hover:text-white hover:bg-white/5 rounded-lg transition-all duration-200 group"
        >
          <Settings className="h-5 w-5 mr-3 text-gray-500 group-hover:text-[#00fff2] transition-colors" />
          Settings
        </Link>
      </div>
    </>
  );
}

export function MobileSidebar() {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();

  // Close mobile menu on navigation
  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <Button variant="ghost" size="icon" className="md:hidden">
          <Menu className="h-6 w-6" />
          <span className="sr-only">Open menu</span>
        </Button>
      </SheetTrigger>
      <SheetContent side="left" className="w-64 p-0 bg-[#050505] border-r border-[#222]">
        <div className="flex flex-col h-full pt-5 overflow-y-auto">
          <SidebarContent onNavigate={() => setOpen(false)} />
        </div>
      </SheetContent>
    </Sheet>
  );
}

export function Sidebar() {
  return (
    <div className="hidden md:flex md:w-64 md:flex-col">
      <div className="flex flex-col flex-grow pt-5 bg-[#050505] border-r border-[#222] overflow-y-auto">
        <SidebarContent />
      </div>
    </div>
  );
}
