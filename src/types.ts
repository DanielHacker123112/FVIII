/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export enum DoseType {
  PROPHYLAXIS = 'prophylaxis',
  ON_DEMAND = 'on_demand',
  BLEEDING = 'bleeding'
}

export interface LotAllocation {
  lotNumber: string;
  vialSize: number; // e.g. 500, 1000, 1500
  vialCount: number; // e.g. 1, 2, 5
}

export interface DoseLog {
  id: string;
  userId: string;
  dateTime: string; // ISO String
  amount: number; // Total IU
  type: DoseType;
  lotNumber?: string; // Legacy single lot input
  lotDetails?: LotAllocation[]; // Detailed multi-vial/lot breakdown
  note?: string;
  createdAt: string;
}

export enum InventoryType {
  PICKUP = 'pickup',
  USAGE = 'usage',
  ADJUSTMENT = 'adjustment'
}

export interface InventoryRecord {
  id: string;
  userId: string;
  dateTime: string; // ISO String
  type: InventoryType;
  lotNumber: string;
  vialSize: number; // IU per vial
  vialCount: number; // Count of vials
  totalAmount: number; // calculated: vialSize * vialCount
  note?: string;
  createdAt: string;
}

export interface UserSettings {
  id: string;
  weight: number; // in kg, default 70
  halfLife: number; // in hours, default 12
  baseline: number; // in %, default 1
  recoveryFactor: number; // rise level in % per IU/kg, default 2.0
  doctorEmail?: string;
}

export interface ReminderSetting {
  id: string;
  dateTime: string;
  reminderType: 'dose' | 'pickup' | 'custom' | 'fviii_threshold';
  thresholdPercent?: number; // e.g. if FVIII drops below 5%
  message: string;
  isCompleted: boolean;
}
