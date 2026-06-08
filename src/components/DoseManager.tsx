/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useMemo } from 'react';
import { DoseLog, DoseType, LotAllocation, InventoryRecord, InventoryType } from '../types';
import { Calendar, Plus, Trash2, Syringe, Tag, Info, AlertCircle } from 'lucide-react';

interface DoseManagerProps {
  doses: DoseLog[];
  inventories: InventoryRecord[];
  addDose: (dose: Omit<DoseLog, 'id' | 'userId' | 'createdAt'>) => Promise<void>;
  deleteDose: (id: string) => Promise<void>;
  addInventoryRecord: (record: Omit<InventoryRecord, 'id' | 'userId' | 'createdAt'>) => Promise<void>;
}

export function DoseManager({ doses, inventories, addDose, deleteDose, addInventoryRecord }: DoseManagerProps) {
  // Local states for Dose form
  const [dateTime, setDateTime] = useState(() => {
    const d = new Date();
    // Format to yyyy-MM-ddThh:mm for datetime-local input safely
    const tzoffset = d.getTimezoneOffset() * 60000; 
    return (new Date(d.getTime() - tzoffset)).toISOString().slice(0, 16);
  });
  const [doseType, setDoseType] = useState<DoseType>(DoseType.PROPHYLAXIS);
  const [note, setNote] = useState('');
  
  // Array of lot allocations inside the form to support multi-vial logging!
  const [lotAllocations, setLotAllocations] = useState<LotAllocation[]>([
    { lotNumber: '', vialSize: 1000, vialCount: 1 }
  ]);

  // Form error validation
  const [error, setError] = useState<string | null>(null);

  // Compute live available stock items grouped by Lot and vial size
  const stockBalances = useMemo(() => {
    const balances: { [key: string]: { lotNumber: string; vialSize: number; count: number } } = {};
    
    // Process all inventory events (pickups count as positive, adjust could be anything)
    inventories.forEach((item) => {
      const key = `${item.lotNumber}_${item.vialSize}`;
      if (!balances[key]) {
        balances[key] = { lotNumber: item.lotNumber, vialSize: item.vialSize, count: 0 };
      }
      if (item.type === InventoryType.PICKUP) {
        balances[key].count += item.vialCount;
      } else if (item.type === InventoryType.USAGE) {
        balances[key].count -= item.vialCount;
      } else if (item.type === InventoryType.ADJUSTMENT) {
        balances[key].count = item.vialCount; // override
      }
    });

    // Also subtract vials used in registered Doses that contain lotDetails
    doses.forEach((dose) => {
      if (dose.lotDetails && dose.lotDetails.length > 0) {
        dose.lotDetails.forEach((alloc) => {
          const key = `${alloc.lotNumber}_${alloc.vialSize}`;
          if (!balances[key]) {
            balances[key] = { lotNumber: alloc.lotNumber, vialSize: alloc.vialSize, count: 0 };
          }
          balances[key].count -= alloc.vialCount;
        });
      } else if (dose.lotNumber && dose.amount) {
        // Fallback for simple legacy records: assume 1 vial of peak size
        const assumedSize = dose.amount;
        const key = `${dose.lotNumber}_${assumedSize}`;
        if (!balances[key]) {
          balances[key] = { lotNumber: dose.lotNumber, vialSize: assumedSize, count: 0 };
        }
        balances[key].count -= 1;
      }
    });

    // Convert to list and filter out non-existent stock (let's keep all, but highlight available ones)
    return Object.values(balances).filter(b => b.count !== 0 || b.lotNumber !== '');
  }, [inventories, doses]);

  // Total IU calculated in real-time in the form based on vials count
  const totalCalculatedDose = useMemo(() => {
    return lotAllocations.reduce((sum, item) => sum + (item.vialSize * item.vialCount), 0);
  }, [lotAllocations]);

  // Add a new row to multi-vial selection
  const handleAddAllocationRow = () => {
    // autofill with first stock option if available
    const nextLot = stockBalances.length > 0 ? stockBalances[0].lotNumber : '';
    const nextSize = stockBalances.length > 0 ? stockBalances[0].vialSize : 1000;
    setLotAllocations([...lotAllocations, { lotNumber: nextLot, vialSize: nextSize, vialCount: 1 }]);
  };

  // Remove a row from multi-vial selection
  const handleRemoveAllocationRow = (index: number) => {
    if (lotAllocations.length === 1) return;
    setLotAllocations(lotAllocations.filter((_, i) => i !== index));
  };

  const handleUpdateAllocation = (index: number, fields: Partial<LotAllocation>) => {
    const updated = [...lotAllocations];
    updated[index] = { ...updated[index], ...fields };
    setLotAllocations(updated);
  };

  // Submit Dose infusion entry
  const handleSubmitDose = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    // Validate inputs
    if (totalCalculatedDose <= 0) {
      setError('Ве молиме додадете барем една вијала со валидна доза.');
      return;
    }

    const invalidAlloc = lotAllocations.find(a => !a.lotNumber.trim());
    if (invalidAlloc) {
      setError('Ве молиме внесете лот број за сите вијали.');
      return;
    }

    try {
      // 1. Add dose log entry
      const mainLot = lotAllocations[0].lotNumber;
      await addDose({
        dateTime: new Date(dateTime).toISOString(),
        amount: totalCalculatedDose,
        type: doseType,
        lotNumber: mainLot,
        lotDetails: lotAllocations,
        note: note.trim() || undefined
      });

      // 2. We can automatically register "Usage" inventory records in database to subtract stock as well!
      // This synchronizes logs perfectly since we computed stockBalances using both Pickups, manual Usages, and Doses Allocations!
      // (Our derived stockBalances already automatically handles this, so no need for double insertions, keeping Firestore reads/writes clean & simple)

      // Reset form variables
      setNote('');
      setLotAllocations([{ lotNumber: stockBalances[0]?.lotNumber || '', vialSize: stockBalances[0]?.vialSize || 1000, vialCount: 1 }]);
      
      // Auto success alert message (can be standard timer)
    } catch (err) {
      setError('Настана грешка при зачувување на дозата.');
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      
      {/* 1. Add Infusion Form (Left Column) */}
      <div className="lg:col-span-5 bg-white rounded-xl shadow-sm border border-slate-200 p-6 self-start">
        <div className="flex items-center gap-2.5 pb-4 border-b border-slate-150 mb-6">
          <div className="p-2 bg-blue-50 text-blue-600 rounded-lg">
            <Syringe className="w-5 h-5" />
          </div>
          <div>
            <h3 className="font-bold text-slate-900">Внеси нова инфузија</h3>
            <p className="text-xs text-slate-500">Запишете го времето, количината и лотот</p>
          </div>
        </div>

        {error && (
          <div className="mb-4 p-3 bg-rose-50 text-rose-600 border border-rose-100 rounded-xl flex items-start gap-2 text-xs">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmitDose} className="space-y-5">
          {/* Date and Time */}
          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase tracking-tight mb-1.5">
              Датум и време на администрација
            </label>
            <div className="relative">
              <input
                type="datetime-local"
                value={dateTime}
                onChange={(e) => setDateTime(e.target.value)}
                required
                className="w-full bg-slate-50 hover:bg-slate-100/70 focus:bg-white text-slate-800 border border-slate-200 focus:border-blue-500 rounded-xl px-3 py-2.5 outline-hidden text-sm font-mono transition-all shadow-2xs"
              />
            </div>
          </div>

          {/* Infusion Type Dial Buttons */}
          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase tracking-tight mb-1.5">
              Тип на апликација
            </label>
            <div className="grid grid-cols-3 gap-2">
              {[
                { type: DoseType.PROPHYLAXIS, label: 'Превентива' },
                { type: DoseType.ON_DEMAND, label: 'По потреба' },
                { type: DoseType.BLEEDING, label: 'Крвавење' }
              ].map((item) => (
                <button
                  key={item.type}
                  type="button"
                  onClick={() => setDoseType(item.type)}
                  className={`py-2 px-1 text-xs font-semibold rounded-lg text-center transition-all border ${
                    doseType === item.type
                      ? 'bg-blue-600 border-blue-600 text-white shadow-xs'
                      : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100/80 cursor-pointer'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>

          {/* Electronic Diary Section: Lot allocations per vial */}
          <div className="p-4 bg-slate-50/70 border border-slate-200 rounded-xl space-y-3.5 shadow-2xs">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-800 flex items-center gap-1">
                <Tag className="w-3.5 h-3.5 text-blue-500" />
                Спецификација на вијали (Лот)
              </span>
              <button
                type="button"
                onClick={handleAddAllocationRow}
                className="text-[11px] text-blue-600 hover:text-blue-700 font-bold flex items-center gap-0.5 bg-blue-50 hover:bg-blue-100 px-2 py-1 rounded-md transition cursor-pointer"
              >
                <Plus className="w-3 h-3" /> Додај серија
              </button>
            </div>

            {lotAllocations.map((alloc, index) => (
              <div key={index} className="flex flex-col gap-2 p-3 bg-white border border-slate-200 rounded-lg shadow-2xs relative">
                
                {/* Delete allocation row button */}
                {lotAllocations.length > 1 && (
                  <button
                    type="button"
                    onClick={() => handleRemoveAllocationRow(index)}
                    className="absolute -top-1.5 -right-1.5 p-1 bg-rose-50 text-rose-500 hover:bg-rose-100 rounded-full border border-rose-100 transition cursor-pointer shadow-xs"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                )}

                {/* Lot selection & text input */}
                <div>
                  <label className="text-[10px] font-bold text-slate-500 block mb-0.5">
                    Лот број (Серија)
                  </label>
                  <div className="flex gap-1">
                    {/* Auto-suggest from current stock if any */}
                    <input
                      type="text"
                      placeholder="Внеси лот..."
                      value={alloc.lotNumber}
                      required
                      list="vial-lots-datalist"
                      onChange={(e) => handleUpdateAllocation(index, { lotNumber: e.target.value.toUpperCase() })}
                      className="w-full bg-slate-50 text-xs border border-slate-200 rounded-md px-2 py-1.5 focus:border-blue-500 font-bold font-mono outline-hidden shadow-2xs"
                    />
                    <datalist id="vial-lots-datalist">
                      {stockBalances.map((b) => (
                        <option key={`${b.lotNumber}_${b.vialSize}`} value={b.lotNumber}>
                          {b.lotNumber} ({b.vialSize} IU – остануваат {b.count} ком.)
                        </option>
                      ))}
                    </datalist>
                  </div>
                </div>

                {/* Vial size and Count */}
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="text-[10px] font-bold text-slate-500 block mb-0.5">
                      Големина (IU)
                    </label>
                    <select
                      value={alloc.vialSize}
                      onChange={(e) => handleUpdateAllocation(index, { vialSize: Number(e.target.value) })}
                      className="w-full bg-slate-50 text-xs border border-slate-200 rounded-md px-2 py-1.5 focus:border-blue-500 outline-hidden font-mono"
                    >
                      {[250, 500, 1000, 1500, 2000, 2500, 3000].map(sz => (
                        <option key={sz} value={sz}>{sz} IU</option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="text-[10px] font-bold text-slate-500 block mb-0.5">
                      Количина вијали
                    </label>
                    <input
                      type="number"
                      min="1"
                      max="20"
                      value={alloc.vialCount}
                      onChange={(e) => handleUpdateAllocation(index, { vialCount: Math.max(1, Number(e.target.value)) })}
                      required
                      className="w-full bg-slate-50 text-xs border border-slate-200 rounded-md px-2 py-1 focus:border-blue-500 outline-hidden font-bold font-mono"
                    />
                  </div>
                </div>
              </div>
            ))}

            {/* Total Auto counter area */}
            <div className="pt-2 flex items-center justify-between border-t border-slate-200">
              <span className="text-xs text-slate-500 font-medium font-sans">Вкупна пресметана доза:</span>
              <span className="text-sm font-black font-mono text-blue-600 bg-blue-50 px-2.5 py-1 rounded-md border border-blue-105">
                {totalCalculatedDose} IU
              </span>
            </div>
          </div>

          {/* Notes */}
          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase tracking-tight mb-1.5">
              Забелешка / Симптоми
            </label>
            <textarea
              placeholder="Внесете коментар (на пр. болка во десно колено, превентивна доза за тренинг...)"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              className="w-full bg-slate-50 hover:bg-slate-100/70 focus:bg-white text-slate-800 border border-slate-200 focus:border-blue-500 rounded-xl px-3 py-2 text-sm outline-hidden h-20 transition-all resize-none shadow-2xs"
            />
          </div>

          <button
            type="submit"
            className="w-full bg-blue-600 hover:bg-blue-700 text-white font-bold py-3 rounded-xl shadow-xs hover:shadow-md transition-all text-sm cursor-pointer flex items-center justify-center gap-2"
          >
            <Plus className="w-4 h-4" /> Зачувај ја апликацијата
          </button>
        </form>
      </div>

      {/* 2. Infusion Logs Timeline (Right Column) */}
      <div className="lg:col-span-7 bg-white rounded-xl shadow-sm border border-slate-200 p-6 flex flex-col">
        <h3 className="font-bold text-slate-900 pb-3 border-b border-slate-150 mb-6 flex items-center gap-2">
          <Calendar className="w-5 h-5 text-blue-500" />
          Дневник на апликации (Историја)
        </h3>

        {doses.length === 0 ? (
          <div className="flex-1 flex flex-col items-center justify-center text-center p-8 border-2 border-dashed border-slate-200 rounded-xl">
            <Info className="w-10 h-10 text-slate-300 mb-2" />
            <p className="text-sm font-bold text-slate-600">Дневникот е празен</p>
            <p className="text-xs text-slate-400 max-w-xs mt-1 font-medium">
              Внесете ја вашата прва доза лево за да започне пресметката на нивото во крвта.
            </p>
          </div>
        ) : (
          <div className="space-y-4 max-h-[520px] overflow-y-auto pr-1">
            {doses.map((dose) => {
              const dateObj = new Date(dose.dateTime);
              const isToday = new Date().toDateString() === dateObj.toDateString();
              
              // Formatting dose types in Macedonian
              let labelText = 'Превентива';
              let badgeStyle = 'bg-blue-50 text-blue-700 border-blue-150';
              if (dose.type === DoseType.ON_DEMAND) {
                labelText = 'По потреба';
                badgeStyle = 'bg-amber-50 text-amber-700 border-amber-150';
              } else if (dose.type === DoseType.BLEEDING) {
                labelText = 'Крвавење';
                badgeStyle = 'bg-rose-50 text-rose-700 border-rose-150';
              }

              return (
                <div
                  key={dose.id}
                  className="p-4 rounded-xl border border-slate-200 hover:border-slate-300 bg-slate-50/20 hover:bg-white transition-all flex justify-between items-start gap-4 shadow-2xs"
                >
                  <div className="space-y-2">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-base font-black font-mono text-slate-900">
                        {dose.amount} IU
                      </span>
                      <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${badgeStyle}`}>
                        {labelText}
                      </span>
                      {isToday && (
                        <span className="text-[9px] font-bold bg-amber-500 text-white px-1.5 py-0.5 rounded-md">
                          ДЕНЕС
                        </span>
                      )}
                    </div>

                    <div className="text-[11px] text-slate-500 flex flex-wrap items-center gap-x-2 gap-y-1">
                      <span className="font-semibold text-slate-600">
                        {dateObj.toLocaleDateString('mk-MK', {
                          weekday: 'short',
                          day: 'numeric',
                          month: 'short',
                          year: 'numeric'
                        })}
                      </span>
                      <span>во</span>
                      <span className="font-bold font-mono text-slate-700">
                        {dateObj.toLocaleTimeString('mk-MK', { hour: '2-digit', minute: '2-digit' })}
                      </span>
                    </div>

                    {/* Lot Details breakdown */}
                    {dose.lotDetails && dose.lotDetails.length > 0 ? (
                      <div className="flex flex-wrap gap-1 items-center">
                        <span className="text-[10px] text-slate-400 font-bold">Вијали:</span>
                        {dose.lotDetails.map((det, i) => (
                          <span
                            key={i}
                            className="inline-flex items-center gap-0.5 bg-slate-100 text-slate-700 text-[10px] font-bold px-2 py-0.5 rounded-md font-mono border border-slate-200"
                          >
                            {det.vialCount}x {det.vialSize}IU (лот: {det.lotNumber})
                          </span>
                        ))}
                      </div>
                    ) : (
                      dose.lotNumber && (
                        <div className="text-[10px] font-mono text-slate-500 bg-slate-100 placeholder:inline-block px-1.5 py-0.5 rounded-md border border-slate-200">
                          Лот: <span className="font-bold">{dose.lotNumber}</span>
                        </div>
                      )
                    )}

                    {dose.note && (
                      <p className="text-xs text-slate-600 bg-white/80 p-2 rounded-lg border border-slate-150 flex items-start gap-1">
                        <Info className="w-3.5 h-3.5 text-blue-500 shrink-0 mt-0.5" />
                        <span>{dose.note}</span>
                      </p>
                    )}
                  </div>

                  <button
                    onClick={() => {
                      if (confirm('Дали сте сигурни дека сакате да ја избришете оваа апликација?')) {
                        deleteDose(dose.id);
                      }
                    }}
                    className="p-1.5 text-slate-400 hover:text-rose-500 hover:bg-rose-50 border border-transparent hover:border-rose-100 rounded-lg transition-all cursor-pointer"
                    title="Избриши запис"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
