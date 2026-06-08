/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useMemo } from 'react';
import { UserSettings, DoseLog, InventoryRecord, ReminderSetting } from '../types';
import { getPKStatusSummary } from '../utils/pkModel';
import { Settings, FileText, Mail, Bell, Shield, Plus, Trash2, CheckCircle, Smartphone } from 'lucide-react';

interface ReportSettingsProps {
  settings: UserSettings;
  updateSettings: (newSettings: Partial<UserSettings>) => Promise<void>;
  doses: DoseLog[];
  inventories: InventoryRecord[];
}

export function ReportSettings({ settings, updateSettings, doses, inventories }: ReportSettingsProps) {
  // Local params for Settings
  const [weight, setWeight] = useState(settings.weight);
  const [halfLife, setHalfLife] = useState(settings.halfLife);
  const [baseline, setBaseline] = useState(settings.baseline);
  const [recoveryFactor, setRecoveryFactor] = useState(settings.recoveryFactor);
  const [doctorEmail, setDoctorEmail] = useState(settings.doctorEmail || '');
  
  // Local lists for custom reminders
  const [reminders, setReminders] = useState<ReminderSetting[]>(() => {
    const saved = localStorage.getItem('fviii_reminders');
    return saved ? JSON.parse(saved) : [
      {
        id: 'rem_1',
        dateTime: new Date(Date.now() + 14 * 60 * 60 * 1000).toISOString().slice(0, 16), // in 14 hours
        reminderType: 'dose',
        message: 'Потсетник за редовна доза Фактор VIII',
        isCompleted: false
      },
      {
        id: 'rem_2',
        dateTime: new Date(Date.now() + 72 * 60 * 60 * 1000).toISOString().slice(0, 16), // in 3 days
        reminderType: 'pickup',
        message: 'Подигнување на нова терапија од аптека',
        isCompleted: false
      }
    ];
  });

  const [newReminderType, setNewReminderType] = useState<'dose' | 'pickup' | 'custom'>('dose');
  const [newReminderTime, setNewReminderTime] = useState(() => {
    const d = new Date(Date.now() + 24 * 60 * 60 * 1000);
    const tzoffset = d.getTimezoneOffset() * 60000;
    return (new Date(d.getTime() - tzoffset)).toISOString().slice(0, 16);
  });
  const [newReminderMsg, setNewReminderMsg] = useState('');

  const [isSaved, setIsSaved] = useState(false);

  // Save general parameters
  const handleSaveParams = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaved(false);
    await updateSettings({
      weight: Number(weight),
      halfLife: Number(halfLife),
      baseline: Number(baseline),
      recoveryFactor: Number(recoveryFactor),
      doctorEmail: doctorEmail.trim()
    });
    setIsSaved(true);
    setTimeout(() => setIsSaved(false), 3000);
  };

  // Add custom reminder
  const handleAddReminder = (e: React.FormEvent) => {
    e.preventDefault();
    const typeLabel = newReminderType === 'dose' ? 'Доза за инфузија' : newReminderType === 'pickup' ? 'Подигнување терапија' : 'Општ потсетник';
    const msg = newReminderMsg.trim() || `Потсетник: ${typeLabel}`;
    const item: ReminderSetting = {
      id: 'rem_' + Math.random().toString(36).substr(2, 9),
      dateTime: new Date(newReminderTime).toISOString(),
      reminderType: newReminderType,
      message: msg,
      isCompleted: false
    };

    const updated = [...reminders, item];
    setReminders(updated);
    localStorage.setItem('fviii_reminders', JSON.stringify(updated));
    setNewReminderMsg('');
  };

  const handleDeleteReminder = (id: string) => {
    const updated = reminders.filter(r => r.id !== id);
    setReminders(updated);
    localStorage.setItem('fviii_reminders', JSON.stringify(updated));
  };

  const handleToggleReminder = (id: string) => {
    const updated = reminders.map(r => r.id === id ? { ...r, isCompleted: !r.isCompleted } : r);
    setReminders(updated);
    localStorage.setItem('fviii_reminders', JSON.stringify(updated));
  };

  // Aggregate stats in last 30 days
  const doseStats30Days = useMemo(() => {
    const limitDate = new Date();
    limitDate.setDate(limitDate.getDate() - 30);
    const filtered = doses.filter(d => new Date(d.dateTime) >= limitDate);
    
    const count = filtered.length;
    const totalIU = filtered.reduce((sum, d) => sum + d.amount, 0);
    const averageDose = count > 0 ? Math.round(totalIU / count) : 0;

    return { count, totalIU, averageDose };
  }, [doses]);

  // Request native permission for reminder test simulation
  const handleRequestNativeNotification = () => {
    if ('Notification' in window) {
      Notification.requestPermission().then(permission => {
        if (permission === 'granted') {
          new Notification('FVIII Дневник', {
            body: 'Овозможени нотификации за безбедни граници на Фактор VIII!',
            icon: 'https://cdn-icons-png.flaticon.com/512/822/822153.png'
          });
        } else {
          alert('Нотификациите се блокирани. Ве молиме прифатете ги во вашиот прелистувач.');
        }
      });
    } else {
      alert('Вашиот прелистувач не поддржува известувања.');
    }
  };

  // GENERATE FULL DOCTOR PRINT HTML (Saves as PDF seamlessly via browser)
  const handlePrintReport = () => {
    const printWindow = window.open('', '_blank');
    if (!printWindow) {
      alert('Ве молиме овозможете скокачки прозорци (popups) за прелистувачот.');
      return;
    }

    const currentPK = getPKStatusSummary(doses, settings);

    const dosesRows = doses.map(dose => {
      const d = new Date(dose.dateTime);
      let tLabel = 'Превентива';
      if (dose.type === 'on_demand') tLabel = 'По потреба';
      if (dose.type === 'bleeding') tLabel = 'Крвавење';

      return `
        <tr>
          <td style="padding: 8px; border: 1px solid #ddd; font-family: monospace;">
            ${d.toLocaleDateString('mk-MK')} ${d.toLocaleTimeString('mk-MK', {hour: '2-digit', minute:'2-digit'})}
          </td>
          <td style="padding: 8px; border: 1px solid #ddd; font-weight: bold; font-family: monospace; text-align: right;">
            ${dose.amount} IU
          </td>
          <td style="padding: 8px; border: 1px solid #ddd; text-align: center;">
            <span style="background: #eef2ff; color: #4338ca; padding: 2px 6px; border-radius: 4px; font-size: 11px;">
              ${tLabel}
            </span>
          </td>
          <td style="padding: 8px; border: 1px solid #ddd; font-family: monospace;">
            ${dose.lotNumber || '—'}
          </td>
          <td style="padding: 8px; border: 1px solid #ddd; font-size: 11px; color: #555;">
            ${dose.note || ''}
          </td>
        </tr>
      `;
    }).join('');

    printWindow.document.write(`
      <html>
        <head>
          <title>Фактор VIII - Извештај за лекар</title>
          <style>
            body { font-family: 'Helvetica Neue', Arial, sans-serif; padding: 30px; color: #333; line-height: 1.5; }
            h1 { color: #1e3a8a; border-bottom: 2px solid #1e3a8a; padding-bottom: 8px; margin-top: 0; }
            .meta-box { background: #f3f4f6; border-radius: 8px; padding: 15px; margin-bottom: 25px; }
            .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 15px; }
            .grid-3 { display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 15px; margin-bottom: 25px; }
            .card { border: 1px solid #e5e7eb; border-radius: 8px; padding: 12px; }
            .label { font-size: 11px; text-transform: uppercase; color: #6b7280; font-weight: bold; }
            .val { font-size: 16px; font-weight: bold; margin-top: 2px; }
            table { width: 100%; border-collapse: collapse; margin-top: 20px; font-size: 13px; }
            th { background: #f3f4f6; text-align: left; padding: 10px; border: 1px solid #ddd; }
            .no-print-btn { background: #2563eb; color: white; border: none; padding: 10px 20px; font-size: 14px; font-weight: bold; border-radius: 6px; cursor: pointer; margin-bottom: 20px; }
            @media print {
              .no-print-btn { display: none; }
              body { padding: 0; }
            }
          </style>
        </head>
        <body>
          <button class="no-print-btn" onclick="window.print()">Печати или Сними како PDF</button>
          
          <div style="float: right; text-align: right; font-size: 12px; color: #6b7280;">
            Генерирано на: ${new Date().toLocaleString('mk-MK')}
          </div>
          <h1>КЛИНИЧКИ ИЗВЕШТАЈ ЗА АПЛИКАЦИИ НА ФАКТОР VIII</h1>
          
          <div class="meta-box">
            <h3 style="margin-top:0; color:#1e3a8a; font-size:14px; text-transform:uppercase;">Пациент и ФК Параметри</h3>
            <div class="grid">
              <div>
                <strong>Тежина:</strong> ${settings.weight} кг<br>
                <strong>Време на полуживот (t½):</strong> ${settings.halfLife} часа<br>
                <strong>Базно ниво на фактор:</strong> ${settings.baseline}%
              </div>
              <div>
                <strong>Фактор на закрепнување (Recovery):</strong> ${settings.recoveryFactor} %/IU/kg<br>
                <strong>Моментално пресметано ниво на Ф8:</strong> ${currentPK.currentLevel}% од нормала<br>
                <strong>Лекар е-пошта:</strong> ${settings.doctorEmail || 'Не е внесена'}
              </div>
            </div>
          </div>

          <div class="grid-3">
            <div class="card">
              <div class="label">Апликации во последни 30 дена</div>
              <div class="val">${doseStats30Days.count} пати</div>
            </div>
            <div class="card">
              <div class="label">Вкупно инфундиран Фактор VIII</div>
              <div class="val">${doseStats30Days.totalIU} IU</div>
            </div>
            <div class="card">
              <div class="label">Просечна аплицирана доза</div>
              <div class="val">${doseStats30Days.averageDose} IU</div>
            </div>
          </div>

          <h3 style="color:#1e3a8a; border-bottom: 1px solid #ccc; padding-bottom: 4px; margin-top:30px;">Историја на инфузии (Дневник)</h3>
          <table>
            <thead>
              <tr>
                <th>Датум и време</th>
                <th style="text-align: right;">Доза во единици (IU)</th>
                <th style="text-align: center;">Тип</th>
                <th>Лот / Серија</th>
                <th>Забелешка / Симптом</th>
              </tr>
            </thead>
            <tbody>
              ${dosesRows || '<tr><td colspan="5" style="text-align:center; padding:15px; color:#999;">Нема внесено податоци</td></tr>'}
            </tbody>
          </table>

          <div style="margin-top: 50px; font-size: 11px; text-align: center; color: #999; border-t: 1px solid #eee; padding-top:15px;">
            Овој извештај е генериран преку Електронскиот Дневник со ПК модел за Фактор VIII.
          </div>
        </body>
      </html>
    `);
    printWindow.document.close();
  };

  // SEND MAIL TO DOCTOR PREFILLED
  const getMailToLink = () => {
    const to = doctorEmail || '';
    const subject = encodeURIComponent('Фактор VIII: Дневник и податоци за пациент');
    
    // Build textual log breakdown
    const logsText = doses.slice(0, 10).map(d => {
      const dt = new Date(d.dateTime);
      return `- ${dt.toLocaleDateString('mk-MK')} во ${dt.toLocaleTimeString('mk-MK', {hour:'2-digit', minute:'2-digit'})}: ${d.amount} IU (${d.type === 'prophylaxis' ? 'Превентива' : d.type === 'bleeding' ? 'Крвавење' : 'По потреба'}) [Лот: ${d.lotNumber || '—'}]`;
    }).join('\n');

    const bodyText = encodeURIComponent(
      `Почитуван Докторе,\n\n` +
      `Ви ги испраќам моите неодамнешни клинички податоци и Дневникот за апликација на Фактор VIII.\n\n` +
      `ФК ПАРАМЕТРИ:\n` +
      `- Телесна тежина: ${settings.weight} кг\n` +
      `- Претпоставен полуживот на Ф8: ${settings.halfLife} часа\n` +
      `- Индивидуален фактор на закрепнување: ${settings.recoveryFactor} %/IU/kg\n` +
      `- Базно ниво на фактор: ${settings.baseline}%\n\n` +
      `СТАТИСТИКА ВО ПОСЛЕДНИТЕ 30 ДЕНА:\n` +
      `- Број на апликации: ${doseStats30Days.count} пати\n` +
      `- Вкупно потрошена количина фактор: ${doseStats30Days.totalIU} IU\n` +
      `- Просечна поединечна доза: ${doseStats30Days.averageDose} IU\n\n` +
      `ПОСЛЕДНИ 10 АПЛИКАЦИИ:\n` +
      `${logsText}\n\n` +
      `Срдечен поздрав,\n` +
      `Испратено преку мојот Електронски Дневник со ПК Фактор VIII`
    );

    return `mailto:${to}?subject=${subject}&body=${bodyText}`;
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      
      {/* 1. PK Parameters form & Stats */}
      <div className="lg:col-span-4 bg-white rounded-xl shadow-sm border border-slate-200 p-6 self-start space-y-6">
        <div>
          <h3 className="font-bold text-slate-900 flex items-center gap-2">
            <Settings className="w-5 h-5 text-blue-500" />
            Фармакокинетски настройки
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">Влијаат на пресметката на ниво во крвта</p>
        </div>

        <form onSubmit={handleSaveParams} className="space-y-4">
          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase tracking-tight mb-1">
              Телесна тежина (кг)
            </label>
            <input
              type="number"
              value={weight}
              min="1"
              max="200"
              onChange={(e) => setWeight(Number(e.target.value))}
              required
              className="w-full bg-slate-50 border border-slate-200 focus:border-blue-500 rounded-xl px-3 py-2 outline-hidden text-sm font-mono font-bold shadow-2xs"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase tracking-tight mb-1">
              Полуживот на Фактор VIII (часови)
            </label>
            <input
              type="number"
              step="0.1"
              value={halfLife}
              min="4"
              max="24"
              onChange={(e) => setHalfLife(Number(e.target.value))}
              required
              className="w-full bg-slate-50 border border-slate-200 focus:border-blue-500 rounded-xl px-3 py-2 outline-hidden text-sm font-mono font-bold shadow-2xs"
            />
            <span className="text-[10px] text-slate-400 font-medium">Вообичаено за Ф8 t½ кај возрасни е 12 часа.</span>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase tracking-tight mb-1">
              Фактор на закрепнување (In-vivo Recovery)
            </label>
            <input
              type="number"
              step="0.1"
              value={recoveryFactor}
              min="0.5"
              max="5.0"
              onChange={(e) => setRecoveryFactor(Number(e.target.value))}
              required
              className="w-full bg-slate-50 border border-slate-200 focus:border-blue-500 rounded-xl px-3 py-2 outline-hidden text-sm font-mono font-bold shadow-2xs"
            />
            <span className="text-[10px] text-slate-400 font-medium">Зголемување на FVIII% по единица IU/kg. Стандард: 2.0%.</span>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase tracking-tight mb-1">
              Базно ниско ниво (%)
            </label>
            <input
              type="number"
              step="0.1"
              value={baseline}
              min="0"
              max="10"
              onChange={(e) => setBaseline(Number(e.target.value))}
              required
              className="w-full bg-slate-50 border border-slate-200 focus:border-blue-500 rounded-xl px-3 py-2 outline-hidden text-sm font-mono font-bold shadow-2xs"
            />
            <span className="text-[10px] text-slate-400 font-medium">Вашето сопствено ниво без инфузија (обично &lt;1%).</span>
          </div>

          <div className="border-t border-slate-250 pt-3">
            <label className="block text-xs font-bold text-slate-700 uppercase tracking-tight mb-1">
              Е-маил адреса на лекар
            </label>
            <input
              type="email"
              placeholder="doktor@hematologija.mk"
              value={doctorEmail}
              onChange={(e) => setDoctorEmail(e.target.value)}
              className="w-full bg-slate-50 border border-slate-200 focus:border-blue-500 rounded-xl px-3 py-2 outline-hidden text-sm text-slate-700 shadow-2xs"
            />
          </div>

          {isSaved && (
            <div className="text-xs text-emerald-600 font-bold flex items-center gap-1.5 bg-emerald-50 p-2.5 rounded-lg border border-emerald-100">
              <CheckCircle className="w-4 h-4" /> Настройките се успешно ажурирани!
            </div>
          )}

          <button
            type="submit"
            className="w-full bg-blue-600 hover:bg-blue-700 text-white font-bold py-2.5 rounded-xl transition text-sm cursor-pointer shadow-xs"
          >
            Зачувај настройки
          </button>
        </form>
      </div>

      {/* 2. Export / Doctor Hub (Doctor Reports) */}
      <div className="lg:col-span-4 bg-white rounded-xl shadow-sm border border-slate-200 p-6 self-start space-y-6">
        <div>
          <h3 className="font-bold text-slate-900 flex items-center gap-2">
            <FileText className="w-5 h-5 text-blue-500" />
            Извештаи за лекарот
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">Извезете го вашето списание редовно за контрола</p>
        </div>

        <div className="p-4 bg-slate-50/50 rounded-xl space-y-4 border border-slate-200 shadow-2xs">
          <div className="space-y-1">
            <div className="text-xs font-bold text-slate-800 uppercase tracking-tight">Извештај со податоци</div>
            <p className="text-[11px] text-slate-500 font-medium">
              Генерира уредно структуриран клинички преглед со сите апликации, lot броеви на вијалите и тековни PK перформанси, идеално за зачувување како PDF.
            </p>
          </div>

          <button
            onClick={handlePrintReport}
            className="w-full bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold py-2.5 rounded-xl hover:shadow-xs transition-colors flex items-center justify-center gap-2 cursor-pointer shadow-xs"
          >
            <FileText className="w-4 h-4" /> Генерирај PDF / Печати
          </button>
        </div>

        <div className="p-4 bg-slate-50/50 rounded-xl space-y-4 border border-slate-200 shadow-2xs">
          <div className="space-y-1">
            <div className="text-xs font-bold text-slate-800 uppercase tracking-tight font-sans">Прати преку е-пошта</div>
            <p className="text-[11px] text-slate-500 font-medium">
              Автоматски подготвува детална табела и статистика со вашите вкупни дози во последните 30 дена за полесно праќање на лекарскиот преглед.
            </p>
          </div>

          <a
            href={getMailToLink()}
            className="w-full bg-slate-800 hover:bg-slate-900 text-white text-xs font-bold py-2.5 rounded-xl text-center block hover:shadow-xs transition-colors flex items-center justify-center gap-2 cursor-pointer shadow-xs"
          >
            <Mail className="w-4 h-4" /> Испрати е-маил до лекар
          </a>
          {!doctorEmail && (
            <p className="text-[9px] text-amber-600 font-bold text-center mt-1">
              * Закачете лекарски е-маил погоре за испраќање со еден клик.
            </p>
          )}
        </div>
      </div>

      {/* 3. Notification system settings (Browser notifications and mock alarms) */}
      <div className="lg:col-span-4 bg-white rounded-xl shadow-sm border border-slate-200 p-6 self-start space-y-5">
        <div>
          <h3 className="font-bold text-slate-900 flex items-center gap-2">
            <Bell className="w-5 h-5 text-blue-500" />
            Интелигентни потсетници
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">Време на администрација и медицински контроли</p>
        </div>

        {/* Request system push alerts */}
        <div className="p-3 bg-blue-50/70 border border-blue-150 rounded-xl flex items-center justify-between gap-2.5 shadow-2xs">
          <div className="flex items-center gap-2 text-blue-900">
            <Smartphone className="w-4 h-4 shrink-0 text-blue-600" />
            <span className="text-[11px] font-bold text-blue-950">Известувања на прелистувач</span>
          </div>
          <button
            onClick={handleRequestNativeNotification}
            className="text-[10px] bg-blue-600 hover:bg-blue-700 text-white font-bold py-1 px-2.5 rounded-md transition shadow-xs cursor-pointer"
          >
            АКТИВИРАЈ
          </button>
        </div>

        {/* Existing active list */}
        <div className="space-y-3">
          <span className="text-[10px] font-bold text-slate-500 uppercase tracking-widest block">Активни аларми</span>
          
          <div className="space-y-2 max-h-[140px] overflow-y-auto pr-1">
            {reminders.map((rem) => {
              const dt = new Date(rem.dateTime);
              return (
                <div key={rem.id} className="p-2.5 bg-slate-50 hover:bg-slate-100/40 border border-slate-200 rounded-lg flex items-start justify-between gap-1 shadow-2xs hover:border-slate-300 transition-all">
                  <div className="flex items-start gap-2">
                    <input
                      type="checkbox"
                      checked={rem.isCompleted}
                      onChange={() => handleToggleReminder(rem.id)}
                      className="mt-0.5 rounded-xs border-slate-300 text-blue-600 focus:ring-blue-500 w-3.5 h-3.5 cursor-pointerAccent"
                    />
                    <div>
                      <p className={`text-xs font-semibold ${rem.isCompleted ? 'line-through text-slate-400 font-semibold' : 'text-slate-700 font-semibold'}`}>
                        {rem.message}
                      </p>
                      <span className="text-[9px] text-slate-400 font-mono font-medium">
                        {dt.toLocaleDateString('mk-MK')} во {dt.toLocaleTimeString('mk-MK', {hour:'2-digit', minute:'2-digit'})}
                      </span>
                    </div>
                  </div>
                  <button
                    onClick={() => handleDeleteReminder(rem.id)}
                    className="text-slate-400 hover:text-rose-500 p-0.5 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              );
            })}
          </div>
        </div>

        {/* Add custom reminder form */}
        <form onSubmit={handleAddReminder} className="pt-3 border-t border-slate-250 space-y-3">
          <span className="text-[10px] font-bold text-slate-500 uppercase tracking-widest block">Нов потсетник</span>
          
          <div className="grid grid-cols-2 gap-2 font-semibold">
            <select
              value={newReminderType}
              onChange={(e) => setNewReminderType(e.target.value as any)}
              className="bg-slate-50 border border-slate-200 text-[11px] rounded-lg px-2 py-1.5 focus:border-blue-500 text-slate-700"
            >
              <option value="dose">Инфузија</option>
              <option value="pickup">Аптека</option>
              <option value="custom">Општо</option>
            </select>

            <input
              type="datetime-local"
              value={newReminderTime}
              onChange={(e) => setNewReminderTime(e.target.value)}
              required
              className="bg-slate-50 border border-slate-200 text-[11px] rounded-lg px-2 py-1.5 focus:border-blue-500 text-slate-700 font-mono"
            />
          </div>

          <div className="flex gap-2 font-semibold">
            <input
              type="text"
              placeholder="пр. Потсетник за доза Среда наутро"
              required
              value={newReminderMsg}
              onChange={(e) => setNewReminderMsg(e.target.value)}
              className="w-full bg-slate-50 border border-slate-200 text-xs rounded-lg px-3 py-1.5 focus:border-blue-500 font-medium font-sans"
            />
            <button
              type="submit"
              className="bg-slate-800 hover:bg-slate-900 text-white font-bold p-2 rounded-lg transition shrink-0 cursor-pointer shadow-xs"
              title="Додај потсетник"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          </div>
        </form>
      </div>

    </div>
  );
}
