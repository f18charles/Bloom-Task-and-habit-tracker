import { ReactNode, useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { 
  LayoutDashboard, 
  Trello, 
  Calendar, 
  CheckCircle2, 
  BarChart3, 
  Settings as SettingsIcon,
  LogOut,
  Flower2,
  Smartphone,
  Download,
  Bell,
  CheckCheck,
  Trash2,
  ListChecks
} from "lucide-react";
import { formatDistanceToNow } from "date-fns";
import { useAuthStore } from "../store/useAuthStore.ts";
import { useNotificationStore } from "../store/useNotificationStore.ts";
import InstallApkModal from "./InstallApkModal.tsx";
import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export default function Layout({ children }: { children: ReactNode }) {
  const { user, logout, isLoading } = useAuthStore();
  const location = useLocation();
  const navigate = useNavigate();
  const [isApkModalOpen, setIsApkModalOpen] = useState(false);
  const [isNotifOpen, setIsNotifOpen] = useState(false);
  const notifRef = useRef<HTMLDivElement>(null);

  const notifications = useNotificationStore((s) => s.notifications);
  const markRead = useNotificationStore((s) => s.markRead);
  const markAllRead = useNotificationStore((s) => s.markAllRead);
  const clearAll = useNotificationStore((s) => s.clearAll);
  const unreadCount = notifications.filter((n) => !n.read).length;

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setIsNotifOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  if (isLoading) {
    return (
      <div className="min-h-screen grid place-items-center bg-bloom-pink-light">
        <Flower2 className="w-12 h-12 text-bloom-pink animate-spin" />
      </div>
    );
  }

  if (!user) {
    return <>{children}</>;
  }

  const navItems = [
    { name: "Dashboard", href: "/", icon: LayoutDashboard },
    { name: "Board", href: "/kanban", icon: Trello },
    { name: "Calendar", href: "/calendar", icon: Calendar },
    { name: "Habits", href: "/habits", icon: CheckCircle2 },
    { name: "Progress", href: "/progress", icon: BarChart3 },
    { name: "Settings", href: "/settings", icon: SettingsIcon },
  ];

  return (
    <div className="flex min-h-screen bg-bloom-bg dark:bg-slate-900 transition-colors">
      <InstallApkModal 
        isOpen={isApkModalOpen} 
        onClose={() => setIsApkModalOpen(false)} 
      />

      {/* Sidebar - Desktop Only */}
      <aside className="w-64 bg-white/60 dark:bg-slate-800/60 border-r border-bloom-pink/30 dark:border-slate-800 flex flex-col fixed h-full backdrop-blur-md hidden lg:flex z-50">
        <div className="p-8 flex items-center gap-3">
          <div className="w-10 h-10 bg-bloom-green dark:bg-slate-700 rounded-xl grid place-items-center shadow-sm">
            <Flower2 className="text-bloom-dark-green dark:text-bloom-green w-5 h-5" />
          </div>
          <span className="text-2xl font-bold text-bloom-purple dark:text-[#f8a5c2] tracking-tight">
            Bloom
          </span>
        </div>

        <nav className="flex-1 px-4 space-y-2 overflow-y-auto">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = location.pathname === item.href;
            return (
              <Link
                key={item.href}
                to={item.href}
                className={cn(
                  "flex items-center gap-3 px-4 py-3 rounded-2xl transition-all duration-200 group",
                  isActive 
                    ? "bg-white dark:bg-slate-700 text-bloom-pink font-bold shadow-sm" 
                    : "text-slate-500 dark:text-slate-300 hover:bg-white/40 dark:hover:bg-slate-700/40"
                )}
              >
                <Icon className={cn("w-5 h-5", isActive ? "text-bloom-pink" : "text-slate-400 group-hover:text-slate-600 dark:text-slate-400 dark:group-hover:text-slate-200")} />
                {item.name}
              </Link>
            );
          })}
        </nav>

        <div className="p-4 space-y-3 border-t border-bloom-pink/10 dark:border-slate-700">
          {/* Android App Widget in Sidebar */}
          <div className="bg-gradient-to-br from-bloom-pink/10 via-bloom-purple/10 to-bloom-pink/5 dark:from-bloom-pink/20 dark:to-slate-800 p-3.5 rounded-2xl border border-bloom-pink/20 dark:border-slate-700 relative overflow-hidden group">
            <div className="flex items-center gap-2.5 mb-2">
              <div className="w-8 h-8 rounded-xl bg-bloom-pink text-white flex items-center justify-center shrink-0 shadow-sm">
                <Smartphone className="w-4 h-4" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1">
                  <span className="text-[10px] font-black uppercase text-bloom-pink dark:text-bloom-pink tracking-wider">Android App</span>
                  <span className="text-[9px] font-bold bg-bloom-green text-bloom-dark-green px-1.5 rounded-full">Mobile</span>
                </div>
                <p className="text-xs font-bold text-slate-800 dark:text-white truncate">Android Edition</p>
              </div>
            </div>
            <button 
              onClick={() => setIsApkModalOpen(true)}
              className="w-full py-2 px-3 bg-bloom-pink hover:bg-bloom-pink/90 text-white font-bold text-xs rounded-xl shadow-md shadow-bloom-pink/20 flex items-center justify-center gap-1.5 transition-all cursor-pointer"
            >
              <Smartphone className="w-3.5 h-3.5" />
              Android App
            </button>
          </div>

          <div className="bg-bloom-green-light/50 dark:bg-slate-700/45 p-3.5 rounded-2xl flex items-center justify-between border border-bloom-green/20 dark:border-slate-700/30">
            <div className="flex items-center gap-2 min-w-0">
              <div className="w-8 h-8 rounded-full bg-bloom-pink flex items-center justify-center text-white text-xs font-bold shadow-sm shrink-0">
                {user.displayName[0]}
              </div>
              <div className="flex flex-col min-w-0">
                <span className="text-xs font-semibold truncate text-bloom-dark-green dark:text-[#86efac]">{user.displayName}</span>
              </div>
            </div>
            <button 
              type="button"
              onClick={logout}
              aria-label="Log out"
              title="Log out"
              className="p-1.5 hover:bg-white dark:hover:bg-slate-700 rounded-lg text-slate-500 hover:text-red-500 transition-colors shrink-0"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 lg:ml-64 p-3 sm:p-6 md:p-8 pb-24 sm:pb-28 lg:pb-8 min-w-0 max-w-full">
        {/* Top Navbar */}
        <header className="flex items-center justify-between mb-4 sm:mb-8 gap-3 sm:gap-4 relative z-40">
          <div className="flex items-center gap-2 min-w-0">
            <div className="lg:hidden w-8 h-8 sm:w-10 sm:h-10 bg-bloom-green dark:bg-slate-700 rounded-lg sm:rounded-xl flex items-center justify-center shadow-sm shrink-0">
               <Flower2 className="text-bloom-dark-green dark:text-bloom-green w-4 h-4 sm:w-5 sm:h-5" />
            </div>
            <div className="flex flex-col items-start ml-1 sm:ml-2 md:ml-0 min-w-0">
              <h1 className="text-lg sm:text-xl md:text-2xl font-bold text-slate-800 dark:text-white truncate">
                Hi, {user.displayName}!
              </h1>
              <p className="text-[11px] sm:text-xs md:text-sm text-slate-500 dark:text-slate-400 truncate">Keep up the great progress.</p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {/* Notification Bell & Center */}
            <div className="relative" ref={notifRef}>
              <button
                type="button"
                onClick={() => setIsNotifOpen((prev) => !prev)}
                aria-label="Notifications"
                className="relative p-2.5 bg-white dark:bg-slate-800 rounded-xl border border-slate-200/80 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-bloom-pink/40 hover:text-bloom-pink transition-all shadow-xs cursor-pointer"
              >
                <Bell className="w-4 h-4 sm:w-5 sm:h-5" />
                {unreadCount > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 bg-bloom-pink text-white text-[10px] font-black rounded-full flex items-center justify-center shadow-sm">
                    {unreadCount > 9 ? "9+" : unreadCount}
                  </span>
                )}
              </button>

              {isNotifOpen && (
                <div className="absolute right-0 mt-2 w-80 sm:w-96 bg-white dark:bg-slate-800 rounded-2xl shadow-2xl border border-slate-100 dark:border-slate-700 overflow-hidden z-50">
                  <div className="px-4 py-3 border-b border-slate-100 dark:border-slate-700 flex items-center justify-between bg-slate-50/70 dark:bg-slate-800/90">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-black text-slate-800 dark:text-white">Notifications</span>
                      {unreadCount > 0 && (
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-bloom-pink/10 text-bloom-pink">
                          {unreadCount} new
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      {unreadCount > 0 && (
                        <button
                          type="button"
                          onClick={markAllRead}
                          className="text-[11px] font-bold text-bloom-pink hover:underline flex items-center gap-1 cursor-pointer"
                        >
                          <CheckCheck className="w-3.5 h-3.5" />
                          Mark read
                        </button>
                      )}
                      {notifications.length > 0 && (
                        <button
                          type="button"
                          onClick={clearAll}
                          aria-label="Clear notifications"
                          className="p-1 text-slate-400 hover:text-red-500 transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="max-h-80 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-700/60">
                    {notifications.length === 0 ? (
                      <div className="p-8 text-center">
                        <div className="w-10 h-10 rounded-full bg-bloom-pink/10 text-bloom-pink flex items-center justify-center mx-auto mb-2.5">
                          <Bell className="w-5 h-5" />
                        </div>
                        <p className="text-xs font-bold text-slate-700 dark:text-slate-200">You&apos;re all caught up</p>
                        <p className="text-[11px] text-slate-400 mt-1">Task, habit, and event reminders will appear here.</p>
                      </div>
                    ) : (
                      notifications.map((n) => {
                        const Icon =
                          n.category === "habit"
                            ? CheckCircle2
                            : n.category === "event"
                              ? Calendar
                              : n.category === "task"
                                ? ListChecks
                                : Bell;
                        return (
                          <button
                            key={n.id}
                            type="button"
                            onClick={() => {
                              markRead(n.id);
                              setIsNotifOpen(false);
                              if (n.href) navigate(n.href);
                            }}
                            className={cn(
                              "w-full text-left px-4 py-3 flex items-start gap-3 hover:bg-slate-50 dark:hover:bg-slate-700/40 transition-colors cursor-pointer",
                              !n.read && "bg-bloom-pink/5 dark:bg-bloom-pink/10"
                            )}
                          >
                            <div className="w-8 h-8 rounded-xl bg-bloom-pink/10 text-bloom-pink flex items-center justify-center shrink-0 mt-0.5">
                              <Icon className="w-4 h-4" />
                            </div>
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center justify-between gap-2">
                                <p className="text-xs font-bold text-slate-800 dark:text-white truncate">{n.title}</p>
                                {!n.read && <span className="w-2 h-2 rounded-full bg-bloom-pink shrink-0" />}
                              </div>
                              <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-2 mt-0.5">{n.body}</p>
                              <p className="text-[10px] text-slate-400 mt-1">
                                {formatDistanceToNow(new Date(n.createdAt), { addSuffix: true })}
                              </p>
                            </div>
                          </button>
                        );
                      })
                    )}
                  </div>

                  <div className="px-4 py-2.5 bg-slate-50/70 dark:bg-slate-800/90 border-t border-slate-100 dark:border-slate-700 text-center">
                    <button
                      type="button"
                      onClick={() => {
                        setIsNotifOpen(false);
                        navigate("/settings");
                      }}
                      className="text-[11px] font-bold text-slate-500 hover:text-bloom-pink transition-colors cursor-pointer"
                    >
                      Notification Preferences &rarr;
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Mobile APK Quick Button */}
            <button 
              onClick={() => setIsApkModalOpen(true)}
              className="lg:hidden flex items-center gap-1.5 px-3 py-2 bg-bloom-pink/10 dark:bg-bloom-pink/20 text-bloom-pink font-bold text-xs rounded-xl border border-bloom-pink/20 transition-all cursor-pointer hover:bg-bloom-pink/20 active:scale-95"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Get App</span>
            </button>
          </div>
        </header>

        <div className="max-w-7xl mx-auto">
          {children}
        </div>
      </main>

      {/* Mobile Bottom Navigation Drawer (Fixed to bottom of screen) */}
      <nav 
        id="mobile-bottom-drawer"
        aria-label="Mobile Navigation"
        className="fixed bottom-0 inset-x-0 lg:hidden bg-white/95 dark:bg-slate-900/95 backdrop-blur-xl border-t border-bloom-pink/20 dark:border-slate-800 shadow-[0_-6px_25px_rgba(0,0,0,0.08)] dark:shadow-[0_-6px_30px_rgba(0,0,0,0.5)] px-2 pt-1.5 pb-[max(0.5rem,env(safe-area-inset-bottom,0.5rem))] flex justify-between items-center z-50"
      >
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = location.pathname === item.href;
          return (
            <Link
              key={item.href}
              to={item.href}
              className={cn(
                "flex-1 flex flex-col items-center justify-center gap-0.5 py-1 px-1 rounded-xl transition-all min-h-[46px] min-w-0 text-center relative",
                isActive 
                  ? "text-bloom-pink font-extrabold bg-bloom-pink/10 dark:bg-bloom-pink/20" 
                  : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100"
              )}
            >
              <Icon className={cn("w-5 h-5 shrink-0 transition-transform", isActive && "scale-110 text-bloom-pink")} />
              <span className={cn("text-[9.5px] sm:text-[10px] tracking-tight leading-none truncate max-w-full block", isActive ? "font-bold" : "font-semibold text-slate-600 dark:text-slate-400")}>
                {item.name}
              </span>
              {isActive && (
                <span className="absolute -top-1 w-5 h-1 bg-bloom-pink rounded-full" />
              )}
            </Link>
          );
        })}
      </nav>
    </div>
  );
}

