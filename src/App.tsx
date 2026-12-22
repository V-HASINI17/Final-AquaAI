import React, { useCallback, useEffect, useState } from 'react';
import { LanguageProvider, useLanguage } from './i18n/LanguageContext';
import { apiRequest, setAuthToken } from './api/client';
import { AuthPage } from './components/AuthPage';
import { PortalLayout, type PageId } from './components/PortalLayout';
import { FarmerDashboard } from './components/FarmerDashboard';
import { PondsPage } from './components/PondsPage';
import { WaterReportsPage } from './components/WaterReportsPage';
import { WaterAnalysisPage } from './components/WaterAnalysisPage';
import { DailyRecordsPage } from './components/DailyRecordsPage';
import { WeatherPage } from './components/WeatherPage';
import { LabsPage } from './components/LabsPage';
import { ExpertsPage } from './components/ExpertsPage';
import { AssistantPage } from './components/AssistantPage';
import { MarketsPage, SchemesPage } from './components/MarketsAndSchemes';
import { CalendarPage, ComparePage, HistoryPage } from './components/CompareAndHistory';
import { ProfilePage } from './components/ProfilePage';
import { AdminDashboard } from './components/AdminDashboard';
import type { BootstrapPayload, ExpertContact, Language, User } from '../shared/types';

function AquaFarmApp() {
  const { language, setLanguage, t } = useLanguage();
  const [user, setUser] = useState<User | null>(null);
  const [data, setData] = useState<BootstrapPayload | null>(null);
  const [loadingBoot, setLoadingBoot] = useState(false);
  const [bootError, setBootError] = useState<string | null>(null);
  const [activePage, setActivePage] = useState<PageId>('dashboard');
  const [selectedPondId, setSelectedPondId] = useState<string>('');

  const loadBootstrap = useCallback(async () => {
    setLoadingBoot(true);
    setBootError(null);
    try {
      const payload = await apiRequest<BootstrapPayload>('/api/data/bootstrap');
      setUser(payload.user);
      setData(payload);
      setSelectedPondId((prev) => {
        if (prev && payload.ponds.some((p) => p.id === prev)) return prev;
        return payload.ponds[0]?.id || '';
      });
    } catch (err) {
      setBootError(err instanceof Error ? err.message : t('networkError'));
    } finally {
      setLoadingBoot(false);
    }
  }, [t]);

  useEffect(() => {
    if (user?.preferredLanguage) {
      setLanguage(user.preferredLanguage);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleAuthenticated = async (token: string, authedUser: User) => {
    // Store JWT strictly in JS memory — never localStorage/sessionStorage.
    setAuthToken(token);
    setUser(authedUser);
    setLanguage(authedUser.preferredLanguage || 'te');
    setActivePage(authedUser.role === 'admin' ? 'admin' : 'dashboard');
    await loadBootstrap();
  };

  const handleSignOut = async () => {
    try {
      await apiRequest('/api/auth/logout', { method: 'POST' });
    } catch {
      // Clear local session even if server is unreachable
    }
    setAuthToken(null);
    setUser(null);
    setData(null);
    setSelectedPondId('');
    setBootError(null);
  };

  const handleLanguageChange = async (lang: Language) => {
    setLanguage(lang);
    if (user) {
      const updatedUser = { ...user, preferredLanguage: lang };
      setUser(updatedUser);
      try {
        await apiRequest('/api/auth/profile', {
          method: 'PATCH',
          body: JSON.stringify({ preferredLanguage: lang }),
        });
      } catch {
        // Non-blocking preference sync
      }
    }
  };

  const handleNavigate = (page: PageId) => {
    setActivePage(page);
  };

  const handleExpertsChange = (nextExperts: ExpertContact[]) => {
    setData((prev) => (prev ? { ...prev, experts: nextExperts } : prev));
  };

  if (!user) {
    return <AuthPage onAuthenticated={handleAuthenticated} />;
  }

  if (!data) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F7F9FB] p-6">
        <div className="bg-white border border-[#D8E0E8] rounded-md p-6 max-w-md w-full text-center space-y-4">
          {loadingBoot ? (
            <p className="text-[#0E3A63] font-semibold">{t('loading')}</p>
          ) : (
            <>
              <p className="text-[#9E1C1C] text-sm">{bootError || t('networkError')}</p>
              <div className="flex gap-2 justify-center">
                <button
                  type="button"
                  onClick={loadBootstrap}
                  className="min-h-[42px] px-4 rounded bg-[#0E3A63] text-white font-semibold text-sm"
                >
                  {language === 'te' ? 'మళ్లీ ప్రయత్నించండి' : 'Retry'}
                </button>
                <button
                  type="button"
                  onClick={handleSignOut}
                  className="min-h-[42px] px-4 rounded border border-[#D8E0E8] text-sm font-semibold"
                >
                  {t('signOut')}
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    );
  }

  const pendingTasks = data.calendarTasks.filter((tk) => !tk.completed);

  const renderPage = () => {
    if (activePage === 'admin' && user.role === 'admin') {
      return (
        <AdminDashboard
          farmers={data.adminData?.farmers || []}
          labs={data.labs}
          experts={data.experts}
          references={data.references}
          marketPrices={data.marketPrices}
          schemes={data.schemes}
          aiErrors={data.adminData?.aiErrors || []}
          activityLogs={data.adminData?.activityLogs || []}
          serverCapabilities={data.serverCapabilities}
          demoMode={false}
          onExpertsChange={handleExpertsChange}
          onRefresh={loadBootstrap}
        />
      );
    }

    switch (activePage) {
      case 'profile':
        return (
          <ProfilePage
            user={user}
            demoMode={false}
            onUserUpdated={(updated) => {
              setUser(updated);
              setData((prev) => (prev ? { ...prev, user: updated } : prev));
            }}
            onLanguageChange={handleLanguageChange}
          />
        );
      case 'ponds':
        return (
          <PondsPage
            ponds={data.ponds}
            reports={data.reports}
            dailyLogs={data.dailyLogs}
            selectedPondId={selectedPondId}
            onSelectPond={setSelectedPondId}
            onPondsChange={(ponds) => setData((prev) => (prev ? { ...prev, ponds } : prev))}
            onNavigate={handleNavigate}
          />
        );
      case 'reports':
        return (
          <WaterReportsPage
            ponds={data.ponds}
            reports={data.reports}
            analyses={data.analyses}
            selectedPondId={selectedPondId}
            onSelectPond={setSelectedPondId}
            onReportsChange={(reports) => setData((prev) => (prev ? { ...prev, reports } : prev))}
            onAnalysesChange={(analyses) => setData((prev) => (prev ? { ...prev, analyses } : prev))}
            onNavigate={handleNavigate}
          />
        );
      case 'analysis':
        return (
          <WaterAnalysisPage
            ponds={data.ponds}
            reports={data.reports}
            analyses={data.analyses}
            references={data.references}
            selectedPondId={selectedPondId}
            onSelectPond={setSelectedPondId}
            onNavigate={handleNavigate}
          />
        );
      case 'daily':
        return (
          <DailyRecordsPage
            ponds={data.ponds}
            dailyLogs={data.dailyLogs}
            selectedPondId={selectedPondId}
            onSelectPond={setSelectedPondId}
            onLogsChange={(dailyLogs) => setData((prev) => (prev ? { ...prev, dailyLogs } : prev))}
            onNavigate={handleNavigate}
          />
        );
      case 'weather':
        return (
          <WeatherPage
            defaultState={user.state || 'Andhra Pradesh'}
            defaultDistrict={user.district || ''}
            defaultLocality={user.locality || ''}
            ponds={data.ponds}
            onPondsChange={(ponds) => setData((prev) => (prev ? { ...prev, ponds } : prev))}
          />
        );
      case 'labs':
        return (
          <LabsPage
            labs={data.labs}
            defaultState={user.state || 'Andhra Pradesh'}
            defaultDistrict={user.district || ''}
          />
        );
      case 'experts':
        return (
          <ExpertsPage
            user={user}
            ponds={data.ponds}
            experts={data.experts}
            onNavigate={handleNavigate}
          />
        );
      case 'assistant':
        return (
          <AssistantPage
            ponds={data.ponds}
            selectedPondId={selectedPondId}
            demoMode={false}
            onSelectPond={setSelectedPondId}
            onNavigate={handleNavigate}
          />
        );
      case 'markets':
        return (
          <MarketsPage
            marketPrices={data.marketPrices}
            serverCapabilities={data.serverCapabilities}
            demoMode={false}
            onPricesChange={(marketPrices) => setData((prev) => (prev ? { ...prev, marketPrices } : prev))}
          />
        );
      case 'schemes':
        return (
          <SchemesPage
            schemes={data.schemes}
            serverCapabilities={data.serverCapabilities}
          />
        );
      case 'compare':
        return (
          <ComparePage
            ponds={data.ponds}
            reports={data.reports}
            dailyLogs={data.dailyLogs}
          />
        );
      case 'calendar':
        return (
          <CalendarPage
            ponds={data.ponds}
            tasks={data.calendarTasks}
            demoMode={false}
            onTasksChange={(calendarTasks) => setData((prev) => (prev ? { ...prev, calendarTasks } : prev))}
          />
        );
      case 'history':
        return (
          <HistoryPage
            ponds={data.ponds}
            reports={data.reports}
            analyses={data.analyses}
            dailyLogs={data.dailyLogs}
            calendarTasks={data.calendarTasks}
            demoMode={false}
            references={data.references}
            onAnalysesChange={(analyses) => setData((prev) => (prev ? { ...prev, analyses } : prev))}
            onNavigate={handleNavigate}
          />
        );
      default:
        return (
          <FarmerDashboard
            user={user}
            ponds={data.ponds}
            analyses={data.analyses}
            selectedPondId={selectedPondId}
            onSelectPond={setSelectedPondId}
            onNavigate={handleNavigate}
          />
        );
    }
  };

  return (
    <PortalLayout
      user={user}
      activePage={activePage}
      onNavigate={handleNavigate}
      onSignOut={handleSignOut}
      onLanguageChange={handleLanguageChange}
      demoMode={false}
      analyses={data.analyses}
      pendingTasks={pendingTasks}
    >
      {renderPage()}
    </PortalLayout>
  );
}

export default function App() {
  return (
    <LanguageProvider>
      <AquaFarmApp />
    </LanguageProvider>
  );
}
