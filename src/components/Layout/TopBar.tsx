import React, { useState } from 'react';
import { Bell, Home, Maximize2, Minimize2, Menu, Power, RefreshCw, Search, ShieldCheck } from 'lucide-react';
import { usePortal } from '../../context/PortalContext';

export const TopBar: React.FC = () => {
  const {
    db,
    session,
    setActivePage,
    sidebarOpen,
    setSidebarOpen,
    setCommandPaletteOpen,
    logout,
    switchBackToAdmin,
    markNotificationRead,
    markAllNotificationsRead,
    syncWithServer,
    showToast,
  } = usePortal();

  const [notifOpen, setNotifOpen] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [syncing, setSyncing] = useState(false);

  const handleSyncAll = async () => {
    if (syncing) return;
    setSyncing(true);
    const res = await syncWithServer();
    if (res.ok && res.supabaseSaved) {
      showToast('All portal records synced to online database');
    } else if (res.ok && res.error) {
      showToast(`Saved locally; online database needs setup (${res.error})`, 'error');
    } else if (res.ok && !res.supabaseConfigured) {
      showToast('Synced with local server storage (configure Supabase secrets for cloud sync)', 'info');
    } else {
      showToast(res.error || 'Could not reach online database', 'error');
    }
    setSyncing(false);
  };

  const unreadCount = db.notifications.filter((n) => !n.read).length;

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.().catch(() => {});
      setIsFullscreen(true);
    } else {
      document.exitFullscreen?.().catch(() => {});
      setIsFullscreen(false);
    }
  };

  return (
    <header className="no-print sticky top-0 z-40 flex h-14 w-full items-center justify-between gap-2.5 bg-[#0B0F17] px-3 sm:px-4 text-white shadow-sm">
      {/* Left: Brand & Sidebar Toggle */}
      <div className="flex items-center gap-2 sm:gap-4 shrink-0">
        <button
          type="button"
          onClick={() => setSidebarOpen(!sidebarOpen)}
          aria-label="Toggle navigation sidebar"
          className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-300 hover:bg-white/10 hover:text-white transition-colors cursor-pointer"
        >
          <Menu className="h-5 w-5" />
        </button>
        <button
          type="button"
          onClick={() => setActivePage('dashboard')}
          className="inline-flex items-baseline gap-1 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <span className="font-display text-sm sm:text-lg font-extrabold tracking-[0.1em] text-[#2DD4BF]">
            GLOLIGHT
          </span>
          <span className="hidden xs:inline text-[10px] sm:text-[11px] font-semibold tracking-wider text-slate-300 uppercase">
            by Leo
          </span>
        </button>
      </div>

      {/* Center: Command Palette Search Bar */}
      <div className="flex-1 max-w-xs sm:max-w-md mx-2">
        <button
          type="button"
          onClick={() => setCommandPaletteOpen(true)}
          className="flex w-full items-center justify-between gap-2 rounded-full border-2 border-[#2DD4BF]/70 bg-white px-2.5 py-1 text-left shadow-[0_0_12px_rgba(45,212,191,0.22)] hover:border-[#2DD4BF] transition-all cursor-pointer"
        >
          <span className="flex items-center gap-2 min-w-0">
            <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#20C997] text-white">
              <Search className="h-3 w-3" />
            </span>
            <span className="text-[11px] sm:text-xs font-medium text-slate-500 truncate">
              Jump to page...
            </span>
          </span>
          <kbd className="hidden md:inline-flex items-center rounded border border-slate-200 bg-slate-50 px-2 py-0.5 font-mono text-[10px] font-medium text-slate-500 shrink-0">
            Ctrl K
          </kbd>
        </button>
      </div>

      {/* Right: Actions */}
      <div className="flex items-center gap-2 shrink-0">
        {session?.role === 'staff' && session.impersonatedByAdmin && (
          <button
            type="button"
            onClick={switchBackToAdmin}
            className="hidden md:inline-flex items-center gap-1.5 rounded-md border border-teal-500/40 bg-teal-500/15 px-2.5 py-1 text-xs font-medium text-teal-200 hover:bg-teal-500/25 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ShieldCheck className="h-3.5 w-3.5" />
            Admin View
          </button>
        )}

        <button
          type="button"
          onClick={handleSyncAll}
          disabled={syncing}
          title="Sync everything to online database"
          aria-label="Sync everything to online database"
          className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-teal-500/40 bg-teal-500/15 px-2.5 text-xs font-semibold text-teal-200 hover:bg-teal-500/25 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${syncing ? 'animate-spin' : ''}`} />
          <span className="hidden sm:inline">{syncing ? 'Syncing...' : 'Sync Online'}</span>
        </button>

        <button
          type="button"
          onClick={() => setActivePage('dashboard')}
          title="Home Dashboard"
          aria-label="Go to dashboard"
          className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-300 hover:bg-white/10 hover:text-white transition-colors cursor-pointer"
        >
          <Home className="h-[18px] w-[18px]" />
        </button>

        {/* Notifications */}
        <div className="relative">
          <button
            type="button"
            onClick={() => setNotifOpen((prev) => !prev)}
            title="Notifications"
            aria-label="Open notifications"
            className="relative flex h-9 w-9 items-center justify-center rounded-lg text-slate-300 hover:bg-white/10 hover:text-white transition-colors cursor-pointer"
          >
            <Bell className="h-[18px] w-[18px]" />
            {unreadCount > 0 && (
              <span className="absolute -top-0.5 -right-0.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-rose-600 px-1 font-mono text-[10px] font-bold text-white">
                {unreadCount}
              </span>
            )}
          </button>

          {notifOpen && (
            <>
              <div
                className="fixed inset-0 z-40"
                onClick={() => setNotifOpen(false)}
              />
              <div className="absolute right-0 z-50 mt-2 w-80 rounded-xl border border-slate-200 bg-white text-slate-800 shadow-xl">
                <div className="flex items-center justify-between border-b border-slate-100 px-4 py-2.5">
                  <span className="font-display text-xs font-bold uppercase tracking-wider text-slate-700">
                    Portal Notifications ({unreadCount})
                  </span>
                  <button
                    type="button"
                    onClick={markAllNotificationsRead}
                    className="text-xs font-medium text-teal-600 hover:text-teal-700 cursor-pointer"
                  >
                    Mark all read
                  </button>
                </div>
                <div className="max-h-72 overflow-y-auto divide-y divide-slate-100">
                  {db.notifications.length === 0 ? (
                    <div className="px-4 py-8 text-center text-xs text-slate-400">
                      No notifications yet.
                    </div>
                  ) : (
                    db.notifications.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          markNotificationRead(item.id);
                          if (item.targetPage) setActivePage(item.targetPage);
                          setNotifOpen(false);
                        }}
                        className={`w-full px-4 py-2.5 text-left hover:bg-slate-50 transition-colors cursor-pointer ${
                          !item.read ? 'bg-teal-50/40' : ''
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-slate-800">
                            {item.title}
                          </span>
                          <span className="text-[10px] text-slate-400 shrink-0">
                            {item.time}
                          </span>
                        </div>
                        <p className="mt-0.5 text-[11px] text-slate-500 line-clamp-2">
                          {item.detail}
                        </p>
                      </button>
                    ))
                  )}
                </div>
              </div>
            </>
          )}
        </div>

        <button
          type="button"
          onClick={toggleFullscreen}
          title="Toggle Fullscreen"
          aria-label="Toggle fullscreen"
          className="hidden sm:flex h-9 w-9 items-center justify-center rounded-lg text-slate-300 hover:bg-white/10 hover:text-white transition-colors cursor-pointer"
        >
          {isFullscreen ? (
            <Minimize2 className="h-[18px] w-[18px]" />
          ) : (
            <Maximize2 className="h-[18px] w-[18px]" />
          )}
        </button>

        <button
          type="button"
          onClick={logout}
          title="Log Out / Switch Portal Account"
          aria-label="Log out"
          className="flex h-9 w-9 items-center justify-center rounded-lg text-rose-400 hover:bg-rose-500/15 hover:text-rose-300 transition-colors cursor-pointer"
        >
          <Power className="h-[18px] w-[18px]" />
        </button>
      </div>
    </header>
  );
};
