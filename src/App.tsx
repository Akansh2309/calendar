import React, { useEffect } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { AlertTriangle, RefreshCw } from 'lucide-react';
import { useEkaStore } from '@/store/useEkaStore';
import { hasEkaBridge, getEkaBridge } from '@/lib/bridge';
import { Sidebar } from '@/components/layout/Sidebar';
import { TopBar } from '@/components/layout/TopBar';
import { DashboardView } from '@/components/dashboard/DashboardView';
import { CalendarWorkspace } from '@/components/calendar/CalendarWorkspace';
import { TasksView } from '@/components/views/TasksView';
import { NotesView } from '@/components/views/NotesView';
import { SettingsView } from '@/components/views/SettingsView';
import { EventModal } from '@/components/modals/EventModal';
import { EventDetailDrawer } from '@/components/modals/EventDetailDrawer';
import { TaskEditorModal } from '@/components/modals/TaskEditorModal';
import { CalendarManagerModal } from '@/components/modals/CalendarManagerModal';
import { SearchPalette } from '@/components/modals/SearchPalette';
import { IcsImportExportModal } from '@/components/modals/IcsImportExportModal';
import { ToastStack } from '@/components/ui/ToastStack';

export const App: React.FC = () => {
  const {
    loading,
    error,
    activeSection,
    preferences,
    systemDark,
    bootstrap,
    setSystemDark,
    appendNotification,
    setActiveSection,
    setCalendarView,
    openEventModal,
    openTaskModal,
    createNote,
    setSearchOpen,
    jumpToToday,
    selectedDate,
    pushToast,
  } = useEkaStore();

  useEffect(() => {
    void bootstrap();
  }, [bootstrap]);

  // Sync light / dark appearance class
  useEffect(() => {
    const useDark =
      preferences.appearance === 'dark' ||
      (preferences.appearance === 'system' && systemDark);
    document.documentElement.classList.toggle('dark', useDark);
  }, [preferences.appearance, systemDark]);

  // Listen to macOS system appearance media query + Electron native events
  useEffect(() => {
    const mq = window.matchMedia?.('(prefers-color-scheme: dark)');
    const onMq = (e: MediaQueryListEvent) => setSystemDark(e.matches);
    mq?.addEventListener('change', onMq);

    if (!hasEkaBridge()) {
      return () => mq?.removeEventListener('change', onMq);
    }

    const bridge = getEkaBridge();
    const unsubNotif = bridge.onNotificationCreated((rec) => {
      appendNotification(rec);
      if (rec.status === 'delivered') {
        pushToast({ tone: 'info', title: rec.title, detail: rec.body });
      }
    });
    const unsubApp = bridge.onSystemAppearanceChanged((dark) => setSystemDark(dark));
    const unsubCmd = bridge.onAppCommand((cmd) => {
      switch (cmd.type) {
        case 'new-event':
          openEventModal({ initialDate: selectedDate });
          break;
        case 'new-task':
          openTaskModal(null);
          break;
        case 'new-note':
          void createNote({ title: 'Untitled note', body: '' }).then(() =>
            setActiveSection('notes'),
          );
          break;
        case 'open-search':
          setSearchOpen(true);
          break;
        case 'open-settings':
          setActiveSection('settings');
          break;
        case 'navigate':
          setActiveSection(cmd.view);
          break;
        case 'calendar-view':
          setCalendarView(cmd.mode);
          setActiveSection('calendar');
          break;
        case 'go-today':
          jumpToToday();
          break;
      }
    });

    return () => {
      mq?.removeEventListener('change', onMq);
      unsubNotif();
      unsubApp();
      unsubCmd();
    };
  }, [
    setSystemDark,
    appendNotification,
    pushToast,
    openEventModal,
    openTaskModal,
    createNote,
    setSearchOpen,
    setActiveSection,
    setCalendarView,
    jumpToToday,
    selectedDate,
  ]);

  // Local keyboard shortcuts for fast navigation
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isEditingText =
        target?.tagName === 'INPUT' ||
        target?.tagName === 'TEXTAREA' ||
        target?.tagName === 'SELECT' ||
        target?.isContentEditable;

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen(true);
        return;
      }

      if (isEditingText || e.metaKey || e.ctrlKey || e.altKey) return;

      const key = e.key.toLowerCase();
      if (key === 't') {
        jumpToToday();
      } else if (activeSection === 'calendar' && key === 'd') {
        setCalendarView('day');
      } else if (activeSection === 'calendar' && key === 'w') {
        setCalendarView('week');
      } else if (activeSection === 'calendar' && key === 'm') {
        setCalendarView('month');
      } else if (activeSection === 'calendar' && key === 'a') {
        setCalendarView('agenda');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeSection, jumpToToday, setCalendarView, setSearchOpen]);

  if (loading) {
    return (
      <div className="flex h-screen w-screen items-center justify-center bg-[var(--bg-chrome)]">
        <div className="flex flex-col items-center gap-3 text-center">
          <div
            className="flex h-10 w-10 items-center justify-center rounded-xl text-sm font-bold text-white"
            style={{ backgroundColor: 'var(--accent)' }}
          >
            E
          </div>
          <div className="text-sm font-medium text-[var(--text-primary)]">
            Opening Eka Calendar…
          </div>
          <div className="text-xs text-[var(--text-muted)]">Loading local workspace</div>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex h-screen w-screen items-center justify-center bg-[var(--bg-chrome)] p-6">
        <div
          className="max-w-md rounded-2xl border p-6 text-center space-y-4"
          style={{ backgroundColor: 'var(--bg-elevated)', borderColor: 'var(--border-strong)' }}
        >
          <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-[var(--danger-soft)] text-[var(--danger)]">
            <AlertTriangle className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-base font-semibold text-[var(--text-primary)]">
              Unable to load Eka workspace
            </h1>
            <p className="mt-1.5 text-xs leading-relaxed text-[var(--text-secondary)]">{error}</p>
          </div>
          <button
            type="button"
            onClick={() => void bootstrap()}
            className="inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-medium text-white cursor-pointer"
            style={{ backgroundColor: 'var(--accent)' }}
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Retry
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-[var(--bg-chrome)]">
      <Sidebar />

      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        <TopBar />

        <main className="relative flex-1 overflow-hidden bg-[var(--bg-canvas)]">
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={activeSection}
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.14 }}
              className="h-full w-full"
            >
              {activeSection === 'dashboard' && <DashboardView />}
              {activeSection === 'calendar' && <CalendarWorkspace />}
              {activeSection === 'tasks' && <TasksView />}
              {activeSection === 'notes' && <NotesView />}
              {activeSection === 'settings' && <SettingsView />}
            </motion.div>
          </AnimatePresence>
        </main>
      </div>

      {/* Global Overlays & Dialogs */}
      <EventModal />
      <EventDetailDrawer />
      <TaskEditorModal />
      <CalendarManagerModal />
      <SearchPalette />
      <IcsImportExportModal />
      <ToastStack />
    </div>
  );
};
