/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useMemo } from 'react';
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  ReferenceLine,
  ReferenceArea
} from 'recharts';
import { DoseLog, UserSettings } from '../types';
import { generatePKChartData, getPKStatusSummary } from '../utils/pkModel';
import { Activity, Clock, ShieldAlert, Heart, RefreshCw } from 'lucide-react';

interface PKDashboardProps {
  doses: DoseLog[];
  settings: UserSettings;
  isSyncing: boolean;
}

export function PKDashboard({ doses, settings, isSyncing }: PKDashboardProps) {
  // Generate 72-hour PK timeline (last 12 and next 48 hours for clear predictive trends)
  const chartData = useMemo(() => {
    return generatePKChartData(doses, settings, 12, 48);
  }, [doses, settings]);

  const status = useMemo(() => {
    return getPKStatusSummary(doses, settings);
  }, [doses, settings]);

  // Find index of the element represents "Now"
  const nowIndex = useMemo(() => {
    return chartData.findIndex((p) => p.isNow);
  }, [chartData]);

  const nowTimestamp = useMemo(() => {
    const point = chartData.find((p) => p.isNow);
    return point ? point.timestamp : Date.now();
  }, [chartData]);

  // Find max value for a sturdy static Y-axis boundary
  const maxYAxis = useMemo(() => {
    const maxVal = Math.max(100, ...chartData.map(p => p.fviii));
    return Math.ceil(maxVal / 10) * 10;
  }, [chartData]);

  // Determine styling for current level
  const statusColorClass = useMemo(() => {
    if (status.currentLevel > 15) return 'text-emerald-600 bg-emerald-50 border-emerald-200';
    if (status.currentLevel > 5) return 'text-blue-600 bg-blue-50 border-blue-200';
    if (status.currentLevel > 1) return 'text-amber-600 bg-amber-50 border-amber-200';
    return 'text-rose-600 bg-rose-50 border-rose-200 animate-pulse-soft';
  }, [status.currentLevel]);

  const statusBadgeLabel = useMemo(() => {
    if (status.currentLevel > 15) return 'Висока безбедна заштита';
    if (status.currentLevel > 5) return 'Безбедна активна зона';
    if (status.currentLevel > 1) return 'Умерена заштита (внимателно)';
    return 'КРИТИЧНО! Ризик од крвавење';
  }, [status.currentLevel]);

  return (
    <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-6 space-y-6">
      {/* Title & Status indicator */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-xl font-bold text-slate-900 tracking-tight">
              Фармакокинетика (ПК) на Фактор VIII
            </h2>
            {isSyncing && (
              <span className="flex items-center gap-1.5 text-[10px] text-blue-600 font-mono bg-blue-50 px-2.5 py-0.5 rounded-full border border-blue-200">
                <RefreshCw className="w-3 h-3 animate-spin" />
                СИНХРОНИЗАЦИЈА
              </span>
            )}
          </div>
          <p className="text-sm text-slate-500 font-medium font-sans">
            Реално време и прогноза за нивото на фактор во крвта врз основа на вашите параметри.
          </p>
        </div>

        {/* Current Factor VIII Level Badge */}
        <div className={`flex items-center gap-3 px-4 py-3 rounded-xl border ${statusColorClass} transition-all duration-300 shadow-2xs`}>
          <div className="p-1.5 bg-white/95 text-slate-800 rounded-lg shadow-xs border border-slate-100">
            <Activity className="w-5 h-5" />
          </div>
          <div>
            <div className="text-[10px] uppercase font-bold tracking-wider opacity-90">
              Моментален Фактор VIII
            </div>
            <div className="flex items-baseline gap-1">
              <span className="text-2xl font-black font-mono tracking-tight leading-none">
                {status.currentLevel}%
              </span>
              <span className="text-xs font-semibold">од нормала</span>
            </div>
          </div>
        </div>
      </div>

      {/* 3-Column Stats Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {/* Status Area */}
        <div className="bg-slate-50/50 rounded-xl p-4 border border-slate-200 hover:border-slate-350 transition-all flex flex-col justify-between shadow-xs">
          <div className="flex items-center gap-2 text-slate-500 text-xs font-bold uppercase tracking-tight mb-3">
            <Heart className="w-4 h-4 text-rose-500" />
            СТАТУС НА СИГУРНОСТ
          </div>
          <div>
            <div className={`text-base font-bold mb-1 ${status.currentLevel > 5 ? 'text-emerald-700' : 'text-rose-600'}`}>
              {statusBadgeLabel}
            </div>
            <div className="text-xs text-slate-500 font-medium font-sans">
              Тежина на телото: <span className="font-mono font-bold text-slate-700">{settings.weight} кг</span> • Полуживот на Ф8: <span className="font-mono font-bold text-slate-700">{settings.halfLife} ч</span>
            </div>
          </div>
        </div>

        {/* Level dropping to 5% */}
        <div className="bg-slate-50/50 rounded-xl p-4 border border-slate-200 hover:border-slate-350 transition-all flex flex-col justify-between shadow-xs">
          <div className="flex items-center gap-2 text-slate-500 text-xs font-bold uppercase tracking-tight mb-3">
            <Clock className="w-4 h-4 text-blue-500" />
            ВРЕМЕ ДО ПОД 5% (БЕЗБЕДНОСТ)
          </div>
          <div>
            <div className={`text-2xl font-black font-mono tracking-tight ${status.currentLevel > 5 ? 'text-blue-700' : 'text-slate-500'}`}>
              {status.timeToFivePercent}
            </div>
            <p className="text-xs text-slate-500 font-medium mt-1">
              Граница од 5% под која престанува безбедноста при тешка физичка активност.
            </p>
          </div>
        </div>

        {/* Level dropping to 1% */}
        <div className="bg-slate-50/50 rounded-xl p-4 border border-slate-200 hover:border-slate-350 transition-all flex flex-col justify-between shadow-xs">
          <div className="flex items-center gap-2 text-slate-500 text-xs font-bold uppercase tracking-tight mb-3">
            <ShieldAlert className="w-4 h-4 text-amber-500" />
            ВРЕМЕ ДО ПОД 1% (КРИТИЧНО)
          </div>
          <div>
            <div className={`text-2xl font-black font-mono tracking-tight ${status.currentLevel > 1 ? 'text-amber-700' : 'text-rose-600'}`}>
              {status.timeToOnePercent}
            </div>
            <p className="text-xs text-slate-500 font-medium mt-1">
              Ниво каде што ризикот за спонтано внатрешно крвавење значително се зголемува.
            </p>
          </div>
        </div>
      </div>

      {/* Curve Visualizer */}
      <div className="h-[300px] w-full pt-4 pr-4">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart
            data={chartData}
            margin={{ top: 10, right: 10, left: -20, bottom: 0 }}
          >
            <defs>
              <linearGradient id="colorFVIII" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="#2563eb" stopOpacity={0.15}/>
                <stop offset="95%" stopColor="#2563eb" stopOpacity={0.0}/>
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
            <XAxis
              dataKey="timestamp"
              type="number"
              domain={['dataMin', 'dataMax']}
              tickFormatter={(ts) => {
                const date = new Date(ts);
                const isNow = Math.abs(date.getTime() - Date.now()) < 30 * 60 * 1000;
                if (isNow) return 'Сега';
                return date.toLocaleTimeString('mk-MK', { hour: '2-digit', minute: '2-digit' });
              }}
              tick={{ fontSize: 10, fill: '#64748b', fontFamily: 'JetBrains Mono', fontWeight: 500 }}
              stroke="#cbd5e1"
            />
            <YAxis
              domain={[0, maxYAxis]}
              tickFormatter={(v) => `${v}%`}
              tick={{ fontSize: 10, fill: '#64748b', fontFamily: 'JetBrains Mono', fontWeight: 500 }}
              stroke="#cbd5e1"
            />
            <Tooltip
              labelFormatter={(ts) => {
                return new Date(ts).toLocaleString('mk-MK', {
                  weekday: 'short',
                  day: 'numeric',
                  month: 'short',
                  hour: '2-digit',
                  minute: '2-digit'
                });
              }}
              formatter={(value: any, name: any, props: any) => {
                const isFuture = props.payload.isFuture;
                return [
                  <span className="font-mono font-bold text-slate-800">{value}%</span>,
                  <span>Ниво на Ф8 ({isFuture ? 'Прогнозирано' : 'Пресметано'})</span>
                ];
              }}
              contentStyle={{
                backgroundColor: '#ffffff',
                border: '1px solid #cbd5e1',
                borderRadius: '12px',
                boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)',
                fontFamily: 'Inter, sans-serif'
              }}
            />

            {/* Threshold Reference Lines */}
            <ReferenceLine
              y={5}
              stroke="#d97706"
              strokeDasharray="4 4"
              label={{
                value: '5% - Безбедна граница',
                position: 'top',
                fill: '#b45309',
                fontSize: 9,
                fontFamily: 'Inter',
                fontWeight: 700
              }}
            />
            <ReferenceLine
              y={1}
              stroke="#ef4444"
              strokeDasharray="3 3"
              label={{
                value: '1% - Критичен ризик',
                position: 'top',
                fill: '#dc2626',
                fontSize: 9,
                fontFamily: 'Inter',
                fontWeight: 700
              }}
            />
            
            {/* Current temporal reference point */}
            <ReferenceLine
              x={nowTimestamp}
              stroke="#2563eb"
              strokeWidth={1.5}
              strokeDasharray="2 2"
              label={{
                value: 'Сега',
                position: 'insideTopLeft',
                fill: '#1d4ed8',
                fontSize: 10,
                fontFamily: 'Inter',
                fontWeight: 700
              }}
            />

            <Area
              type="monotone"
              dataKey="fviii"
              stroke="#2563eb"
              strokeWidth={3}
              fillOpacity={1}
              fill="url(#colorFVIII)"
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>

      <div className="flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-xs text-slate-500 pt-3 border-t border-slate-200">
        <div className="flex items-center gap-1.5">
          <span className="w-3 h-3 rounded-xs bg-blue-600"></span>
          <span className="font-semibold text-slate-655">Вкупно ниво на Фактор VIII %</span>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="w-3.5 h-0.5 border-t-2 border-dashed border-amber-600"></span>
          <span className="font-semibold text-slate-655">Умерена граница (5%)</span>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="w-3.5 h-0.5 border-t-2 border-dashed border-rose-500"></span>
          <span className="font-semibold text-slate-655">Минимална безбедност (1%)</span>
        </div>
      </div>
    </div>
  );
}
