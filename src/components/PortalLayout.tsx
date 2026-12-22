import React, { useState } from 'react';
import {
  Home,
  Waves,
  FileText,
  Activity,
  ClipboardList,
  CloudSun,
  FlaskConical,
  Users,
  MessageSquare,
  TrendingUp,
  Landmark,
  BarChart3,
  Calendar,
  History,
  ShieldCheck,
  HelpCircle,
  LogOut,
  Menu,
  X,
  Bell,
  RotateCcw,
  MoreHorizontal,
  User as UserIcon,
} from 'lucide-react';
import { useLanguage } from '../i18n/LanguageContext';
import type { AnalysisResult, CalendarTask, User } from '../../shared/types';

export type PageId =
  | 'dashboard'
  | 'ponds'
  | 'reports'
  | 'analysis'
  | 'daily'
  | 'weather'
  | 'labs'
  | 'experts'
  | 'assistant'
  | 'markets'
  | 'schemes'
  | 'compare'
  | 'calendar'
  | 'history'
  | 'profile'
  | 'admin';

export const AQUA_LOGO_SRC = '/assets/aistudio/Screenshot_2026-12-20_165542_04736ffe.png';

export function AquaLogo({ className = 'h-9 w-auto' }: { className?: string }) {
  return (
    <img
      src={AQUA_LOGO_SRC}
      alt="AquaFarm AI"
      className={`${className} object-contain shrink-0 select-none`}
    />
  );
}

interface PortalLayoutProps {
  user: User;
  activePage: PageId;
  onNavigate: (page: PageId) => void;
  onSignOut: () => void;
  onLanguageChange: (lang: 'en' | 'te') => void;
  demoMode?: boolean;
  onResetDemo?: () => void;
  analyses?: AnalysisResult[];
  pendingTasks?: CalendarTask[];
  children: React.ReactNode;
}

export function PortalLayout({
  user,
  activePage,
  onNavigate,
  onSignOut,
  onLanguageChange,
  demoMode = false,
  onResetDemo,
  analyses = [],
  pendingTasks = [],
  children,
}: PortalLayoutProps) {
  const { language, t, tArray } = useLanguage();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [modal, setModal] = useState<'help' | 'privacy' | 'disclaimer' | 'reset' | null>(null);

  const isAdmin = user.role === 'admin';
  const alertAnalyses = analyses.filter((a) => a.overallStatus === 'critical' || a.overallStatus === 'caution');
  const notifCount = alertAnalyses.length + pendingTasks.length;

  const navGroups = isAdmin
    ? [
        {
          label: t('navAdmin'),
          items: [
            { id: 'admin' as PageId, label: t('navAdmin'), icon: ShieldCheck },
            { id: 'profile' as PageId, label: t('navProfile'), icon: UserIcon },
          ],
        },
        {
          label: t('svcCatWeatherAssist'),
          items: [
            { id: 'labs' as PageId, label: t('navLabs'), icon: FlaskConical },
            { id: 'experts' as PageId, label: t('navExperts'), icon: Users },
            { id: 'markets' as PageId, label: t('navMarkets'), icon: TrendingUp },
            { id: 'schemes' as PageId, label: t('navSchemes'), icon: Landmark },
          ],
        },
      ]
    : [
        {
          label: t('svcCatPond'),
          items: [
            { id: 'dashboard' as PageId, label: t('navDashboard'), icon: Home },
            { id: 'ponds' as PageId, label: t('navPonds'), icon: Waves },
          ],
        },
        {
          label: t('svcCatWater'),
          items: [
            { id: 'reports' as PageId, label: t('navReports'), icon: FileText },
            { id: 'analysis' as PageId, label: t('navAnalysis'), icon: Activity },
          ],
        },
        {
          label: t('svcCatDaily'),
          items: [{ id: 'daily' as PageId, label: t('navDaily'), icon: ClipboardList }],
        },
        {
          label: t('svcCatWeatherAssist'),
          items: [
            { id: 'weather' as PageId, label: t('navWeather'), icon: CloudSun },
            { id: 'assistant' as PageId, label: t('navAssistant'), icon: MessageSquare },
            { id: 'labs' as PageId, label: t('navLabs'), icon: FlaskConical },
            { id: 'experts' as PageId, label: t('navExperts'), icon: Users },
          ],
        },
        {
          label: t('svcCatMarketGov'),
          items: [
            { id: 'markets' as PageId, label: t('navMarkets'), icon: TrendingUp },
            { id: 'schemes' as PageId, label: t('navSchemes'), icon: Landmark },
          ],
        },
        {
          label: t('svcCatHistoryPlan'),
          items: [
            { id: 'compare' as PageId, label: t('navCompare'), icon: BarChart3 },
            { id: 'calendar' as PageId, label: t('navCalendar'), icon: Calendar },
            { id: 'history' as PageId, label: t('navHistory'), icon: History },
            { id: 'profile' as PageId, label: t('navProfile'), icon: UserIcon },
          ],
        },
      ];

  const handleNav = (id: PageId) => {
    onNavigate(id);
    setMobileMenuOpen(false);
    setNotifOpen(false);
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const mobileShortcuts: Array<{
    id: PageId | 'more' | 'alerts';
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = isAdmin
    ? [
        { id: 'admin', label: t('navAdmin'), icon: ShieldCheck },
        { id: 'labs', label: t('navLabs'), icon: FlaskConical },
        { id: 'experts', label: t('navExperts'), icon: Users },
        { id: 'markets', label: t('navMarkets'), icon: TrendingUp },
        { id: 'more', label: t('moreFeatures'), icon: MoreHorizontal },
      ]
    : [
        { id: 'dashboard', label: t('navDashboard'), icon: Home },
        { id: 'ponds', label: t('navPonds'), icon: Waves },
        { id: 'assistant', label: t('navAssistant'), icon: MessageSquare },
        { id: 'alerts', label: t('notificationsTitle'), icon: Bell },
        { id: 'profile', label: t('navProfile'), icon: UserIcon },
      ];

  return (
    <div className="min-h-screen flex flex-col bg-[#F7F9FB] text-[#14212E]">
      {/* Notice Strip */}
      <div className="bg-[#0A2B4B] text-white/95 text-xs sm:text-sm py-1.5 px-4 no-print">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-2">
          <span className="flex items-center gap-2">
            <span>{t('portalNotice')}</span>
          </span>
          <span className="hidden sm:inline text-white/85">
            {user.name}
            {user.location ? ` · ${user.location}` : ''}
          </span>
        </div>
      </div>

      {/* Main Portal Header */}
      <header className="sticky top-0 z-30 bg-white border-b border-[#D8E0E8] no-print">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden min-h-[44px] min-w-[44px] flex items-center justify-center rounded border border-[#D8E0E8] text-[#0E3A63] hover:bg-[#EEF4FA] shrink-0"
              aria-label={t('menu')}
            >
              <Menu className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={() => handleNav(isAdmin ? 'admin' : 'dashboard')}
              className="flex items-center gap-2.5 text-left min-w-0"
            >
              <AquaLogo className="h-9 sm:h-10 w-auto" />
              <span className="text-lg sm:text-xl font-bold tracking-tight text-[#0E3A63] whitespace-nowrap">
                {t('brandName')}
              </span>
            </button>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {/* Mandatory Telugu / English Language Switcher */}
            <div
              className="inline-flex items-center rounded border border-[#0E3A63] overflow-hidden"
              role="group"
              aria-label={t('languageLabel')}
            >
              <button
                type="button"
                onClick={() => onLanguageChange('te')}
                className={`min-h-[38px] px-2.5 sm:px-3.5 text-sm font-semibold transition-colors whitespace-nowrap ${
                  language === 'te'
                    ? 'bg-[#0E3A63] text-white'
                    : 'bg-white text-[#0E3A63] hover:bg-[#EEF4FA]'
                }`}
              >
                తెలుగు
              </button>
              <button
                type="button"
                onClick={() => onLanguageChange('en')}
                className={`min-h-[38px] px-2.5 sm:px-3.5 text-sm font-semibold transition-colors whitespace-nowrap border-l border-[#0E3A63] ${
                  language === 'en'
                    ? 'bg-[#0E3A63] text-white'
                    : 'bg-white text-[#0E3A63] hover:bg-[#EEF4FA]'
                }`}
              >
                English
              </button>
            </div>

            {/* Notifications Bell */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setNotifOpen((v) => !v)}
                className="relative min-h-[40px] min-w-[40px] flex items-center justify-center rounded border border-[#D8E0E8] text-[#0E3A63] hover:bg-[#EEF4FA]"
                aria-label={t('notificationsTitle')}
              >
                <Bell className="w-4 h-4" />
                {notifCount > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-[#E86C2C] text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
                    {notifCount > 9 ? '9+' : notifCount}
                  </span>
                )}
              </button>
              {notifOpen && (
                <div className="fixed bottom-20 left-3 right-3 lg:absolute lg:bottom-auto lg:left-auto lg:right-0 lg:mt-2 lg:w-80 bg-white border border-[#D8E0E8] rounded-md shadow-lg p-3.5 z-40 space-y-2.5">
                  <div className="flex items-center justify-between border-b border-[#E6ECF2] pb-2">
                    <p className="text-sm font-bold text-[#0E3A63]">{t('notificationsTitle')}</p>
                    <button
                      type="button"
                      onClick={() => setNotifOpen(false)}
                      className="text-xs text-[#4A5A6A] hover:text-[#14212E]"
                      aria-label={t('close')}
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                  {notifCount === 0 ? (
                    <p className="text-xs text-[#4A5A6A] py-2">{t('noNotifications')}</p>
                  ) : (
                    <ul className="space-y-2 max-h-60 overflow-y-auto text-xs">
                      {alertAnalyses.map((a) => (
                        <li key={a.id} className="p-2 rounded bg-[#FFF8EB] border border-[#F0D399] text-[#7A4800]">
                          <button
                            type="button"
                            onClick={() => handleNav('analysis')}
                            className="text-left w-full"
                          >
                            <p className="font-semibold">{t('dashAlerts')}</p>
                            <p className="line-clamp-2 mt-0.5">{a.measuredSummary}</p>
                          </button>
                        </li>
                      ))}
                      {pendingTasks.slice(0, 4).map((tk) => (
                        <li key={tk.id} className="p-2 rounded bg-[#EEF4FA] border border-[#C6D8EC] text-[#0E3A63]">
                          <button
                            type="button"
                            onClick={() => handleNav('calendar')}
                            className="text-left w-full"
                          >
                            <p className="font-semibold">{tk.title}</p>
                            <p className="tabular-nums mt-0.5">{tk.dueDate}</p>
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </div>



            <button
              type="button"
              onClick={() => handleNav('profile')}
              className={`hidden sm:inline-flex items-center gap-1.5 min-h-[40px] px-3 rounded border text-sm font-medium whitespace-nowrap ${
                activePage === 'profile'
                  ? 'border-[#0E3A63] bg-[#EEF4FA] text-[#0E3A63]'
                  : 'border-[#D8E0E8] text-[#14212E] hover:bg-[#EEF4FA]'
              }`}
              title={t('navProfile')}
            >
              <UserIcon className="w-4 h-4 text-[#0E3A63]" />
              <span className="hidden xl:inline">{t('navProfile')}</span>
            </button>

            <button
              type="button"
              onClick={() => setModal('help')}
              className="hidden sm:inline-flex items-center gap-1.5 min-h-[40px] px-3 rounded border border-[#D8E0E8] text-sm font-medium text-[#14212E] hover:bg-[#EEF4FA] whitespace-nowrap"
              title={t('help')}
            >
              <HelpCircle className="w-4 h-4 text-[#0E3A63]" />
              <span className="hidden xl:inline">{t('help')}</span>
            </button>

            <button
              type="button"
              onClick={onSignOut}
              className="inline-flex items-center gap-1.5 min-h-[40px] px-2.5 sm:px-3 rounded border border-[#D8E0E8] text-sm font-medium text-[#14212E] hover:bg-red-50 hover:text-[#9E1C1C] hover:border-red-200 whitespace-nowrap"
              title={t('signOut')}
            >
              <LogOut className="w-4 h-4" />
              <span className="hidden xl:inline">{t('signOut')}</span>
            </button>
          </div>
        </div>
      </header>

      {/* Mobile Drawer Navigation */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex no-print">
          <div
            className="fixed inset-0 bg-black/40"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative z-10 w-72 max-w-[85vw] bg-white h-full overflow-y-auto flex flex-col border-r border-[#D8E0E8]">
            <div className="flex items-center justify-between px-4 h-16 border-b border-[#D8E0E8]">
              <div className="flex items-center gap-2 min-w-0">
                <AquaLogo className="h-8 w-auto" />
                <span className="font-bold text-[#0E3A63] whitespace-nowrap">{t('brandName')}</span>
              </div>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded hover:bg-[#EEF4FA]"
                aria-label={t('close')}
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="p-3 space-y-5 flex-1">
              {navGroups.map((group) => (
                <div key={group.label}>
                  <p className="px-3 mb-2 text-xs font-semibold text-[#4A5A6A]">
                    {group.label}
                  </p>
                  <div className="space-y-1">
                    {group.items.map((item) => {
                      const Icon = item.icon;
                      const active = activePage === item.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => handleNav(item.id)}
                          className={`w-full flex items-center gap-3 px-3 min-h-[46px] rounded text-left text-base font-medium transition-colors ${
                            active
                              ? 'bg-[#0E3A63] text-white'
                              : 'text-[#14212E] hover:bg-[#EEF4FA]'
                          }`}
                        >
                          <Icon className="w-5 h-5 shrink-0" />
                          <span>{item.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}

            </nav>
          </aside>
        </div>
      )}

      {/* Body Layout: Desktop Sidebar + Main Content */}
      <div className="flex-1 max-w-7xl w-full mx-auto flex">
        <aside className="hidden lg:block w-64 shrink-0 bg-white border-r border-[#D8E0E8] py-5 px-3 no-print">
          <nav className="space-y-5 sticky top-20">
            {navGroups.map((group) => (
              <div key={group.label}>
                <p className="px-3 mb-1.5 text-xs font-semibold text-[#4A5A6A]">
                  {group.label}
                </p>
                <div className="space-y-0.5">
                  {group.items.map((item) => {
                    const Icon = item.icon;
                    const active = activePage === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => handleNav(item.id)}
                        className={`w-full flex items-center gap-2.5 px-3 min-h-[42px] rounded text-left text-[14px] font-medium transition-colors ${
                          active
                            ? 'bg-[#0E3A63] text-white'
                            : 'text-[#14212E] hover:bg-[#EEF4FA]'
                        }`}
                      >
                        <Icon className="w-[18px] h-[18px] shrink-0" />
                        <span className="leading-snug">{item.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </nav>
        </aside>

        <main className="flex-1 min-w-0 px-4 sm:px-6 lg:px-8 py-6 pb-24 lg:pb-10 overflow-x-hidden">
          {children}
        </main>
      </div>

      {/* Footer */}
      <footer className="bg-white border-t border-[#D8E0E8] py-6 px-4 sm:px-6 pb-24 lg:pb-6 no-print">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-sm text-[#4A5A6A]">
          <div className="flex items-center gap-3">
            <AquaLogo className="h-8 w-auto" />
            <div>
              <p className="font-semibold text-[#0E3A63]">{t('brandName')}</p>
              <p className="mt-0.5">{t('brandTagline')}</p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-5">
            <button
              type="button"
              onClick={() => setModal('help')}
              className="hover:text-[#0E3A63] underline-offset-4 hover:underline"
            >
              {t('help')}
            </button>
            <button
              type="button"
              onClick={() => setModal('privacy')}
              className="hover:text-[#0E3A63] underline-offset-4 hover:underline"
            >
              {t('privacy')}
            </button>
            <button
              type="button"
              onClick={() => setModal('disclaimer')}
              className="hover:text-[#0E3A63] underline-offset-4 hover:underline"
            >
              {t('disclaimer')}
            </button>
          </div>
        </div>
      </footer>

      {/* Mobile Bottom Shortcut Strip + More Features */}
      <nav className="lg:hidden fixed bottom-0 left-0 right-0 z-30 bg-white border-t border-[#D8E0E8] grid grid-cols-5 h-16 no-print">
        {mobileShortcuts.map((item) => {
          const Icon = item.icon;
          const active = item.id === 'alerts' ? notifOpen : item.id !== 'more' && activePage === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                if (item.id === 'more') {
                  setMobileMenuOpen(true);
                } else if (item.id === 'alerts') {
                  setNotifOpen((open) => !open);
                } else {
                  handleNav(item.id);
                }
              }}
              className={`flex flex-col items-center justify-center px-1 text-[11px] font-medium transition-colors ${
                active ? 'text-[#0E3A63] bg-[#EEF4FA]' : 'text-[#4A5A6A]'
              }`}
            >
              <Icon className="w-5 h-5 mb-0.5 shrink-0" />
              <span className="truncate max-w-full">{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Help / Privacy / Disclaimer / Reset Modal */}
      {modal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/45 no-print">
          <div className="bg-white border border-[#D8E0E8] rounded-md max-w-lg w-full p-6 space-y-4">
            <div className="flex items-start justify-between gap-4">
              <h2 className="text-xl font-bold text-[#0E3A63]">
                {modal === 'help'
                  ? t('helpModalTitle')
                  : modal === 'privacy'
                  ? t('privacyModalTitle')
                  : modal === 'reset'
                  ? t('resetDemoBtn')
                  : t('disclaimerModalTitle')}
              </h2>
              <button
                type="button"
                onClick={() => setModal(null)}
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded hover:bg-[#EEF4FA]"
                aria-label={t('close')}
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            {modal === 'help' ? (
              <ul className="space-y-2.5 text-base text-[#14212E]">
                {tArray('helpSteps').map((step, i) => (
                  <li key={i}>{step}</li>
                ))}
              </ul>
            ) : modal === 'reset' ? (
              <p className="text-base text-[#14212E] leading-relaxed">{t('resetDemoConfirm')}</p>
            ) : (
              <p className="text-base text-[#14212E] leading-relaxed">
                {modal === 'privacy' ? t('privacyText') : t('disclaimerText')}
              </p>
            )}
            <div className="pt-2 flex justify-end gap-3">
              {modal === 'reset' ? (
                <>
                  <button
                    type="button"
                    onClick={() => setModal(null)}
                    className="min-h-[44px] px-4 rounded border border-[#D8E0E8] font-semibold"
                  >
                    {t('cancel')}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setModal(null);
                      onResetDemo?.();
                    }}
                    className="min-h-[44px] px-5 rounded bg-[#E86C2C] text-white font-semibold hover:bg-[#D15A1C]"
                  >
                    {t('resetDemoBtn')}
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => setModal(null)}
                  className="min-h-[44px] px-5 rounded bg-[#0E3A63] text-white font-semibold hover:bg-[#0A2B4B]"
                >
                  {t('close')}
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
