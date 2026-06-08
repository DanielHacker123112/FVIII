/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState, useMemo, useEffect } from 'react';
import { useAppData } from './hooks/useAppData';
import { calculateFVIIILevelAtTime } from './utils/pkModel';
import { PKDashboard } from './components/PKDashboard';
import { DoseManager } from './components/DoseManager';
import { InventoryManager } from './components/InventoryManager';
import { ReportSettings } from './components/ReportSettings';
import { isFirebaseConfigured, loginWithGoogle, logoutUser } from './lib/firebase';
import {
  Activity,
  Calendar,
  Package,
  FileText,
  AlertTriangle,
  ShieldCheck,
  CheckCircle,
  LogIn,
  LogOut,
  Sparkles,
  Info
} from 'lucide-react';

enum ActiveTab {
  DASHBOARD = 'dashboard',
  DOSES = 'doses',
  INVENTORY = 'inventory',
  SETTINGS = 'settings'
}

export default function App() {
  const {
    user,
    loading,
    doses,
    inventories,
    settings,
    isSyncing,
    addDose,
    deleteDose,
    addInventoryRecord,
    deleteInventoryRecord,
    updateSettings
  } = useAppData();

  const [activeTab, setActiveTab] = useState<ActiveTab>(ActiveTab.DASHBOARD);
  const [currentLevel, setCurrentLevel] = useState(1.0);

  // Keep a ticking clock to update real-time FVIII level calculation dynamically
  useEffect(() => {
    const updateLevel = () => {
      const computed = calculateFVIIILevelAtTime(doses, settings, new Date());
      setCurrentLevel(computed);
    };

    updateLevel();
    const interval = setInterval(updateLevel, 30000); // refresh every 30 seconds
    return () => clearInterval(interval);
  }, [doses, settings]);

  // Determine current warning banner states
  const warningBanner = useMemo(() => {
    if (currentLevel < 1.0) {
      return {
        text: `КРИТИЧНА СОСТОЈБА: Нивото на Фактор VIII е под безбедниот минимум (${currentLevel}%). Ве молиме земете терапија за да превенирате спонтани крвавења!`,
        color: 'bg-rose-500 text-white animate-pulse-soft',
        icon: <AlertTriangle className="w-5 h-5 shrink-0" />
      };
    } else if (currentLevel < 5.0) {
      return {
        text: `НИСКА ЗАШТИТА: Нивото на фактор во крвта е под безбедната активна граница (${currentLevel}%). Внимателно со физички вежби и активности.`,
        color: 'bg-amber-500 text-white',
        icon: <AlertTriangle className="w-5 h-5 shrink-0" />
      };
    }
    return null;
  }, [currentLevel]);

  // Handle Auth clicks
  const handleLogin = async () => {
    try {
      await loginWithGoogle();
    } catch (err: any) {
      alert('Грешка при најава со Google: ' + err.message);
    }
  };

  const handleLogout = async () => {
    try {
      await logoutUser();
    } catch (err: any) {
      alert('Грешка при одјава: ' + err.message);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col antialiased text-slate-800">
      
      {/* 1. Global sticky top warning banner */}
      {warningBanner && (
        <div className={`py-3 px-4 font-bold text-xs sm:text-sm text-center flex items-center justify-center gap-2.5 shadow-xs transition-colors duration-500 ${warningBanner.color}`}>
          {warningBanner.icon}
          <span>{warningBanner.text}</span>
        </div>
      )}

      {/* 2. Primary Navigation Header */}
      <header className="bg-white border-b border-slate-200 px-6 py-4 sticky top-0 z-50 shrink-0 shadow-sm">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row justify-between items-center gap-4">
          
          {/* Logo & Headline */}
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 bg-blue-600 rounded-lg flex items-center justify-center text-white shadow-md shadow-blue-100">
              <Activity className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-xl font-bold tracking-tight text-slate-900 italic underline-offset-4 decoration-blue-600 leading-none">
                ХемоДневник <span className="text-blue-600 not-italic uppercase text-sm font-black tracking-widest ml-1 font-sans">PK</span>
              </h1>
              <p className="text-xs text-slate-500 mt-1 font-medium">Фармакокинетичко следење на залихи & дози во реално време</p>
            </div>
          </div>

          {/* Authentication Panel & Sync Indicator */}
          <div className="flex items-center gap-4 flex-wrap sm:flex-nowrap">
            {user && (
              <div className="flex items-center gap-2 px-3 py-1.5 bg-green-50 border border-green-250 rounded-full shrink-0">
                <div className="w-2 h-2 bg-green-500 rounded-full animate-pulse"></div>
                <span className="text-[11px] font-bold text-green-700 uppercase tracking-tighter">Систем: Синхронизиран</span>
              </div>
            )}

            <div className="flex items-center gap-3 border-slate-200 xs:border-l xs:pl-4">
              {loading ? (
                <span className="text-xs text-slate-400 font-medium">Се вчитува...</span>
              ) : user ? (
                <div className="flex items-center gap-3">
                  <div className="text-right">
                    <p className="text-[10px] font-medium text-slate-400 uppercase leading-none">Пациент</p>
                    <p className="text-xs font-bold text-slate-800 tracking-tight truncate max-w-[140px]" title={user.email || ''}>
                      {user.email ? user.email.split('@')[0] : 'Пациент'}
                    </p>
                  </div>
                  <button
                    onClick={handleLogout}
                    className="p-1.5 bg-slate-50 hover:bg-rose-50 text-slate-500 hover:text-rose-600 rounded-lg text-[11px] font-bold border border-slate-200 hover:border-rose-100 flex items-center gap-1 transition-all cursor-pointer shadow-2xs"
                    title="Одјави се"
                  >
                    <LogOut className="w-3 h-3" /> Одјава
                  </button>
                </div>
              ) : (
                <div className="flex items-center gap-2.5">
                  {isFirebaseConfigured ? (
                    <button
                      onClick={handleLogin}
                      className="bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs px-3.5 py-2 rounded-xl border border-blue-600 flex items-center gap-1.5 shadow-sm transition-all hover:translate-y-[-0.5px] cursor-pointer"
                    >
                      <LogIn className="w-3.5 h-3.5" /> Најава со Google
                    </button>
                  ) : (
                    <div className="flex items-center gap-3">
                      <div className="text-right">
                        <p className="text-[10px] font-medium text-slate-400 uppercase leading-none">Режим</p>
                        <p className="text-xs font-bold text-slate-800 tracking-tight">Локално Демо</p>
                      </div>
                      <div className="w-8 h-8 bg-slate-100 border border-slate-200 text-slate-500 flex items-center justify-center font-bold text-xs rounded-full">
                        D
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      </header>

      {/* 3. Main Dashboard Workspace Area */}
      <main className="flex-1 w-full max-w-7xl mx-auto p-4 sm:p-6 space-y-6">
        
        {/* Firebase Config Guide banner if not configured yet */}
        {!isFirebaseConfigured && (
          <div className="p-4 bg-white rounded-xl border border-slate-200 shadow-sm text-slate-600 text-xs flex flex-col sm:flex-row items-center justify-between gap-4">
            <div className="flex items-start gap-2.5">
              <Info className="w-5 h-5 text-blue-500 shrink-0 mt-0.5" />
              <div>
                <p className="font-bold text-slate-800">Офлајн сигурен режим со Локално чување</p>
                <p className="text-slate-500 mt-0.5">
                  Вашите дози, залихи на лекови и параметри за апликација моментално се чуваат локално во вашиот прелистувач. За да активирате безбеден пристап од сите ваши уреди одеднаш во реално време, прифатете ги условите на Firebase во десниот панел за автентикација.
                </p>
              </div>
            </div>
          </div>
        )}

        {/* Tab Selection Navigation Bar */}
        <div className="flex flex-wrap sm:flex-nowrap border border-slate-200 bg-white p-1 rounded-xl shadow-xs">
          {[
            { id: ActiveTab.DASHBOARD, label: 'ПК Преглед', icon: <Activity className="w-4 h-4" /> },
            { id: ActiveTab.DOSES, label: 'Аплицирање', icon: <Calendar className="w-4 h-4" /> },
            { id: ActiveTab.INVENTORY, label: 'Залихи на Кутии', icon: <Package className="w-4 h-4" /> },
            { id: ActiveTab.SETTINGS, label: 'Доктор & Настройки', icon: <FileText className="w-4 h-4" /> }
          ].map(tab => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`flex-1 sm:flex-initial flex items-center justify-center gap-2 py-2.5 px-4 sm:px-6 rounded-lg font-semibold text-xs sm:text-sm cursor-pointer transition-all ${
                activeTab === tab.id
                  ? 'bg-blue-50 text-blue-700 border border-blue-200/50 shadow-2xs font-bold'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50 border border-transparent'
              }`}
            >
              {tab.icon}
              <span>{tab.label}</span>
            </button>
          ))}
        </div>

        {/* Tab workspaces router based on selected Tab */}
        <div className="transition-all duration-300">
          
          {/* loading indicator */}
          {loading && activeTab !== ActiveTab.DASHBOARD && (
            <div className="py-20 text-center text-sm font-semibold text-slate-400">
              Вчитавање на дневникот од облак...
            </div>
          )}

          {!loading && (
            <>
              {activeTab === ActiveTab.DASHBOARD && (
                <div className="animate-fade-in">
                  <PKDashboard
                    doses={doses}
                    settings={settings}
                    isSyncing={isSyncing}
                  />
                </div>
              )}

              {activeTab === ActiveTab.DOSES && (
                <DoseManager
                  doses={doses}
                  inventories={inventories}
                  addDose={addDose}
                  deleteDose={deleteDose}
                  addInventoryRecord={addInventoryRecord}
                />
              )}

              {activeTab === ActiveTab.INVENTORY && (
                <InventoryManager
                  inventories={inventories}
                  doses={doses}
                  addInventoryRecord={addInventoryRecord}
                  deleteInventoryRecord={deleteInventoryRecord}
                />
              )}

              {activeTab === ActiveTab.SETTINGS && (
                <ReportSettings
                  settings={settings}
                  updateSettings={updateSettings}
                  doses={doses}
                  inventories={inventories}
                />
              )}
            </>
          )}

        </div>

      </main>

      {/* 4. Layout Footer details */}
      <footer className="bg-white border-t border-slate-100 py-6 text-center text-xs text-slate-400 mt-20">
        <div className="max-w-7xl mx-auto px-6 space-y-2">
          <p className="font-medium text-slate-500 flex items-center justify-center gap-1">
            <Sparkles className="w-3.5 h-3.5 text-indigo-500" />
            Електронски Дневник & Фармакокинетичко управување на Фактор VIII (Hemophilia A)
          </p>
          <p>
            Математичките пресметки на полуживотниот период се приближни проценки. Секогаш следете го советот на вашиот клинички лекар при промена на режимот на дозирање.
          </p>
          <p className="text-[10px] text-slate-300 font-mono mt-2">
            Реализирано за прелистувачи на сите смарт уреди. Локално време: {new Date().toLocaleDateString('mk-MK')}
          </p>
        </div>
      </footer>

    </div>
  );
}
