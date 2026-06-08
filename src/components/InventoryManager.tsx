/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useMemo } from 'react';
import { InventoryRecord, InventoryType, DoseLog } from '../types';
import { Package, Plus, ClipboardList, Trash2, Tag, AlertCircle, Info } from 'lucide-react';

interface InventoryManagerProps {
  inventories: InventoryRecord[];
  doses: DoseLog[];
  addInventoryRecord: (record: Omit<InventoryRecord, 'id' | 'userId' | 'createdAt'>) => Promise<void>;
  deleteInventoryRecord: (id: string) => Promise<void>;
}

export function InventoryManager({ inventories, doses, addInventoryRecord, deleteInventoryRecord }: InventoryManagerProps) {
  // Local form states
  const [dateTime, setDateTime] = useState(() => {
    const d = new Date();
    const tzoffset = d.getTimezoneOffset() * 60000;
    return (new Date(d.getTime() - tzoffset)).toISOString().slice(0, 16);
  });
  const [lotNumber, setLotNumber] = useState('');
  const [vialSize, setVialSize] = useState<number>(1000);
  const [vialCount, setVialCount] = useState<number>(5); // default to 5 vials per lot as requested by user ("на пример 5 вијали со ист лот")
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);

  // Auto calculated total sum
  const calculatedTotalAmount = useMemo(() => {
    return vialSize * vialCount;
  }, [vialSize, vialCount]);

  // Compute live current inventory balances per Lot + vialSize group (registered pickups - used in infusions)
  const currentBalances = useMemo(() => {
    const groupBalances: { [key: string]: { lotNumber: string; vialSize: number; loaded: number; used: number; remaining: number } } = {};

    // 1. Accumulate pickups
    inventories.forEach((item) => {
      const key = `${item.lotNumber}_${item.vialSize}`;
      if (!groupBalances[key]) {
        groupBalances[key] = { lotNumber: item.lotNumber, vialSize: item.vialSize, loaded: 0, used: 0, remaining: 0 };
      }
      if (item.type === InventoryType.PICKUP) {
        groupBalances[key].loaded += item.vialCount;
      } else if (item.type === InventoryType.USAGE) {
        groupBalances[key].used += item.vialCount;
      } else if (item.type === InventoryType.ADJUSTMENT) {
        // override loading
        groupBalances[key].loaded = item.vialCount;
        groupBalances[key].used = 0;
      }
    });

    // 2. Subtract from infusions
    doses.forEach((dose) => {
      if (dose.lotDetails && dose.lotDetails.length > 0) {
        dose.lotDetails.forEach((alloc) => {
          const key = `${alloc.lotNumber}_${alloc.vialSize}`;
          if (!groupBalances[key]) {
            groupBalances[key] = { lotNumber: alloc.lotNumber, vialSize: alloc.vialSize, loaded: 0, used: 0, remaining: 0 };
          }
          groupBalances[key].used += alloc.vialCount;
        });
      } else if (dose.lotNumber && dose.amount) {
        // Fallback for simple single lot
        const key = `${dose.lotNumber}_${dose.amount}`;
        if (!groupBalances[key]) {
          groupBalances[key] = { lotNumber: dose.lotNumber, vialSize: dose.amount, loaded: 0, used: 0, remaining: 0 };
        }
        groupBalances[key].used += 1;
      }
    });

    // 3. Compute remaining
    const results = Object.values(groupBalances).map((b) => {
      const remaining = b.loaded - b.used;
      return {
        ...b,
        remaining: Math.max(0, remaining) // clamp negative stocks
      };
    }).filter(i => i.remaining > 0 || i.loaded > 0); // show only items with registered balance

    // Sort by Lot number primarily
    return results.sort((a, b) => a.lotNumber.localeCompare(b.lotNumber));
  }, [inventories, doses]);

  // Aggregate global stock totals
  const globalTotals = useMemo(() => {
    let totalIU = 0;
    let totalVials = 0;
    currentBalances.forEach((b) => {
      totalIU += b.remaining * b.vialSize;
      totalVials += b.remaining;
    });
    return { totalIU, totalVials };
  }, [currentBalances]);

  // Submit Inventory register
  const handleSubmitPickup = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const cleanedLot = lotNumber.trim().toUpperCase();
    if (!cleanedLot) {
      setError('Ве молиме внесете валиден Лот број (серија).');
      return;
    }

    if (vialCount <= 0 || vialSize <= 0) {
      setError('Количината и големината мора да бидат поголеми од нула.');
      return;
    }

    try {
      await addInventoryRecord({
        dateTime: new Date(dateTime).toISOString(),
        type: InventoryType.PICKUP,
        lotNumber: cleanedLot,
        vialSize,
        vialCount,
        totalAmount: calculatedTotalAmount,
        note: note.trim() || undefined
      });

      // Clear form inputs
      setLotNumber('');
      setNote('');
      alert('Податоците за подигнатата терапија се зачувани на залиха!');
    } catch (err) {
      setError('Настана грешка при зачувување на залихата.');
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      
      {/* 1. Register stock pickup (Left Column) */}
      <div className="lg:col-span-5 bg-white rounded-xl shadow-sm border border-slate-200 p-6 self-start">
        <div className="flex items-center gap-2.5 pb-4 border-b border-slate-150 mb-6">
          <div className="p-2 bg-emerald-50 text-emerald-600 rounded-lg border border-emerald-100">
            <Package className="w-5 h-5" />
          </div>
          <div>
            <h3 className="font-bold text-slate-900">Евидентирај преземена терапија</h3>
            <p className="text-xs text-slate-500">Додадете подигнати вијали со одреден Лот број</p>
          </div>
        </div>

        {error && (
          <div className="mb-4 p-3 bg-rose-50 text-rose-600 border border-rose-100 rounded-xl flex items-start gap-2 text-xs">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmitPickup} className="space-y-5">
          {/* Date and Time */}
          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase tracking-tight mb-1.5">
              Датум и време на подикнување од аптека
            </label>
            <input
              type="datetime-local"
              value={dateTime}
              onChange={(e) => setDateTime(e.target.value)}
              required
              className="w-full bg-slate-50 border border-slate-200 focus:border-emerald-500 rounded-xl px-3 py-2.5 outline-hidden text-sm font-mono shadow-2xs transition-all"
            />
          </div>

          {/* Lot Number input */}
          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase tracking-tight mb-1.5">
              Лот број (Сериски број на пакување)
            </label>
            <input
              type="text"
              placeholder="пр. LOT2026B"
              required
              value={lotNumber}
              onChange={(e) => setLotNumber(e.target.value)}
              className="w-full bg-slate-50 hover:bg-slate-100/70 focus:bg-white text-slate-800 border border-slate-200 focus:border-emerald-500 rounded-xl px-3 py-2.5 outline-hidden text-sm uppercase font-mono font-bold transition-all shadow-2xs"
            />
          </div>

          {/* Vial Size selection */}
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-tight mb-1.5">
                Големина (IU по вијала)
              </label>
              <select
                value={vialSize}
                onChange={(e) => setVialSize(Number(e.target.value))}
                className="w-full bg-slate-50 border border-slate-200 focus:border-emerald-500 rounded-xl px-3 py-2.5 outline-hidden text-sm font-mono"
              >
                {[250, 500, 1000, 1500, 2000, 2500, 3000].map(val => (
                  <option key={val} value={val}>{val} IU</option>
                ))}
              </select>
            </div>

            {/* Vial Unit count */}
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-tight mb-1.5">
                Број на вијали со овој лот
              </label>
              <input
                type="number"
                min="1"
                max="50"
                required
                value={vialCount}
                onChange={(e) => setVialCount(Math.max(1, Number(e.target.value)))}
                className="w-full bg-slate-50 border border-slate-200 focus:border-emerald-500 rounded-xl px-3 py-2.5 outline-hidden text-sm font-mono font-bold"
              />
            </div>
          </div>

          {/* Dynamic Auto calculatings box */}
          <div className="p-3.5 bg-emerald-50 text-emerald-800 rounded-xl text-xs font-semibold flex justify-between items-center border border-emerald-150 shadow-2xs">
            <span className="font-sans text-emerald-800">Вкупно подигната количина во ИУ:</span>
            <span className="text-sm font-black font-mono text-emerald-705">{calculatedTotalAmount} IU</span>
          </div>

          {/* Notes */}
          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase tracking-tight mb-1.5">
              Дополнителен коментар / Аптека
            </label>
            <textarea
              placeholder="пр. Подигнати од клиничка аптека со рецепт..."
              value={note}
              onChange={(e) => setNote(e.target.value)}
              className="w-full bg-slate-50 hover:bg-slate-100/70 focus:bg-white text-slate-800 border border-slate-200 focus:border-emerald-500 rounded-xl px-3 py-2 text-sm outline-hidden h-20 transition-all resize-none shadow-2xs"
            />
          </div>

          <button
            type="submit"
            className="w-full bg-emerald-600 hover:bg-emerald-700 text-white font-bold py-3 rounded-xl shadow-xs hover:shadow-md transition-all text-sm cursor-pointer flex items-center justify-center gap-2"
          >
            <Plus className="w-4 h-4" /> Заведи во залиха
          </button>
        </form>
      </div>

      {/* 2. Stock inventory listings (Right Column) */}
      <div className="lg:col-span-7 bg-white rounded-xl shadow-sm border border-slate-200 p-6 flex flex-col">
        <div className="flex flex-col sm:flex-row justify-between sm:items-center gap-4 pb-4 border-b border-slate-150 mb-6">
          <h3 className="font-bold text-slate-900 flex items-center gap-2">
            <ClipboardList className="w-5 h-5 text-emerald-600" />
            Моментална достапна залиха на лекови
          </h3>
          
          {/* Total aggregate summary card */}
          <div className="bg-emerald-50 border border-emerald-150 rounded-xl px-3.5 py-1.5 text-right self-start sm:self-auto flex items-center gap-3 shadow-2xs">
            <div className="text-left font-sans">
              <span className="block text-[9px] font-bold text-emerald-800 uppercase tracking-widest leading-none">Вкупно залиха</span>
              <span className="text-[10px] text-slate-500 font-medium">во домашни залихи</span>
            </div>
            <span className="text-xl font-black font-mono text-emerald-600">
              {globalTotals.totalIU} IU
            </span>
          </div>
        </div>

        {/* List of remaining lots */}
        <div className="space-y-6 flex-1">
          <div>
            <h4 className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-3">Состојба на вијали по Лот број</h4>
            {currentBalances.length === 0 ? (
              <div className="text-center py-8 border border-dashed border-slate-200 rounded-xl">
                <Package className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                <p className="text-xs font-bold text-slate-600">Нема заведени кутии на залиха</p>
                <p className="text-[11px] text-slate-400 max-w-xs mx-auto mt-1 font-medium">
                  Ако имате кутии дома, внесете ги преку формата лево за да можете лесно да го следите лотот на секоја вијала.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-h-[280px] overflow-y-auto pr-1">
                {currentBalances.map((item, i) => (
                  <div
                    key={i}
                    className="p-3 rounded-xl border border-slate-200 bg-slate-50/15 flex items-center justify-between shadow-2xs hover:border-slate-300 transition-all"
                  >
                    <div>
                      <div className="flex items-center gap-1.5">
                        <Tag className="w-3.5 h-3.5 text-emerald-500" />
                        <span className="font-mono font-bold text-slate-700">{item.lotNumber}</span>
                      </div>
                      <div className="text-[10px] text-slate-500 font-medium mt-1">
                        Големина: <span className="font-mono text-slate-700 font-semibold">{item.vialSize} IU</span>
                      </div>
                      <div className="text-[10px] text-slate-400 font-medium leading-none mt-1">
                        Подигнато {item.loaded} ком. • Искористено {item.used} ком.
                      </div>
                    </div>

                    <div className="text-right font-sans">
                      <span className={`inline-block px-2 py-1 rounded-lg font-mono font-black text-xs border ${
                        item.remaining > 2 
                          ? 'bg-emerald-50 border-emerald-150 text-emerald-700' 
                          : item.remaining > 0 
                            ? 'bg-amber-50 border-amber-150 text-amber-700'
                            : 'bg-rose-50 border-rose-150 text-rose-700'
                      }`}>
                        {item.remaining} вијала(и)
                      </span>
                      <div className="text-[9px] font-bold font-mono text-slate-500 tracking-tight mt-1">
                        {item.remaining * item.vialSize} IU преостанато
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Historical pickup transactions */}
          <div>
            <h4 className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-3">Хронологија на повлекување терапија</h4>
            <div className="max-h-[170px] overflow-y-auto pr-1 space-y-2">
              {inventories.filter(i => i.type === InventoryType.PICKUP).length === 0 ? (
                <p className="text-xs text-slate-400 italic text-center py-4 font-medium">Нема историја на подигната терапија во табелата.</p>
              ) : (
                inventories
                  .filter(i => i.type === InventoryType.PICKUP)
                  .map((rec) => {
                    const d = new Date(rec.dateTime);
                    return (
                      <div key={rec.id} className="p-3 bg-slate-50/15 rounded-lg border border-slate-200 flex items-center justify-between text-xs shadow-2xs hover:border-slate-300 transition-all">
                        <div className="space-y-1">
                          <div className="font-bold text-slate-700">
                            Подигнати {rec.vialCount} вијали x {rec.vialSize} IU ({rec.totalAmount} IU)
                          </div>
                          <div className="text-[10px] text-slate-400 font-medium">
                            Лот: <span className="font-mono font-bold text-slate-800">{rec.lotNumber}</span> • {d.toLocaleDateString('mk-MK')} {d.toLocaleTimeString('mk-MK', { hour: '2-digit', minute: '2-digit' })}
                          </div>
                          {rec.note && <div className="text-[10px] text-slate-500 italic bg-white p-2 rounded-md border border-slate-150 mt-1">{rec.note}</div>}
                        </div>
                        <button
                          onClick={() => {
                            if (confirm('Дали сте сигурни дека сакате да го избришете овој запис за повлечена терапија?')) {
                              deleteInventoryRecord(rec.id);
                            }
                          }}
                          className="p-1 text-slate-400 hover:text-rose-500 hover:bg-rose-50 rounded-md border border-transparent hover:border-rose-100 transition-colors cursor-pointer"
                          title="Избриши запис"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    );
                  })
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
