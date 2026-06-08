/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { DoseLog, UserSettings } from '../types';

/**
 * Calculates FVIII level (%) at a specific target time based on dose history and user parameters.
 * Uses a single-compartment first-order elimination model with superposition.
 */
export function calculateFVIIILevelAtTime(
  doses: DoseLog[],
  settings: UserSettings,
  targetTime: Date
): number {
  const targetMs = targetTime.getTime();
  let remainingFactor = 0;

  // Filter and compute remaining factor for all historical doses relative to targetTime
  doses.forEach((dose) => {
    const doseMs = new Date(dose.dateTime).getTime();
    if (doseMs <= targetMs) {
      const elapsedHours = (targetMs - doseMs) / (1000 * 60 * 60);
      
      // Calculate immediate FVIII level increase from this specific dose
      // Increase (%) = (Dose in IU / Body weight in kg) * Recovery Factor
      const peakIncrease = (dose.amount / settings.weight) * settings.recoveryFactor;
      
      // Exponential decay: C(t) = C0 * (0.5 ^ (t / halfLife))
      const contribution = peakIncrease * Math.pow(0.5, elapsedHours / settings.halfLife);
      
      remainingFactor += contribution;
    }
  });

  // Level is at least the patient's baseline
  return parseFloat((settings.baseline + remainingFactor).toFixed(1));
}

/**
 * Generates continuous data points for plotting the FVIII PK decay curve.
 * Typically covers from 24 hours ago until 48 hours in the future.
 */
export interface PKChartPoint {
  timeLabel: string;
  timeLabelShort: string;
  timestamp: number;
  fviii: number;
  isFuture: boolean;
  isNow: boolean;
}

export function generatePKChartData(
  doses: DoseLog[],
  settings: UserSettings,
  pastHours = 24,
  futureHours = 48
): PKChartPoint[] {
  const now = new Date();
  const start = new Date(now.getTime() - pastHours * 60 * 60 * 1000);
  const end = new Date(now.getTime() + futureHours * 60 * 60 * 1000);
  
  const points: PKChartPoint[] = [];
  
  // Create a mark exactly for "Now" to reference where we are on the timeline
  const nowTimestamp = now.getTime();
  
  // Step in 1-hour increments for smooth graph curves
  for (let t = start.getTime(); t <= end.getTime(); t += 60 * 60 * 1000) {
    const timePoint = new Date(t);
    const fviiiVal = calculateFVIIILevelAtTime(doses, settings, timePoint);
    
    const displayHour = timePoint.toLocaleTimeString('mk-MK', { hour: '2-digit', minute: '2-digit' });
    const displayDay = timePoint.toLocaleDateString('mk-MK', { day: 'numeric', month: 'short' });
    
    points.push({
      timeLabel: `${displayDay}, ${displayHour}`,
      timeLabelShort: displayHour,
      timestamp: t,
      fviii: fviiiVal,
      isFuture: t > nowTimestamp,
      isNow: false
    });
  }

  // Inject a precise point for "Now" if not perfectly aligned
  const preciseNowFviii = calculateFVIIILevelAtTime(doses, settings, now);
  
  // Insert at its chronological position
  const nowPointIndex = points.findIndex(p => p.timestamp > nowTimestamp);
  const nowPoint: PKChartPoint = {
    timeLabel: `Сега (${now.toLocaleTimeString('mk-MK', { hour: '2-digit', minute: '2-digit' })})`,
    timeLabelShort: 'Сега',
    timestamp: nowTimestamp,
    fviii: preciseNowFviii,
    isFuture: false,
    isNow: true
  };
  
  if (nowPointIndex !== -1) {
    points.splice(nowPointIndex, 0, nowPoint);
  } else {
    points.push(nowPoint);
  }

  return points;
}

/**
 * Calculates current status and statistics:
 * 1. Current FVIII%
 * 2. Time remaining until FVIII drops below critical thresholds (5% and 1%)
 * 3. Hours spent in "safe" zone (>5%) in the last 7 days
 */
export interface PKStatusSummary {
  currentLevel: number;
  timeToFivePercent: string | null;  // Time or "Веднаш (под 5%)"
  timeToOnePercent: string | null;   // Time or "Веднаш (под 1%)"
  isSafe: boolean;                   // FVIII > 5%
  isProphylaxisRequired: boolean;    // FVIII < 1%
}

export function getPKStatusSummary(doses: DoseLog[], settings: UserSettings): PKStatusSummary {
  const now = new Date();
  const currentLevel = calculateFVIIILevelAtTime(doses, settings, now);
  
  // Calculate when it will drop below 5%
  let timeToFivePercent: string | null = null;
  let timeToOnePercent: string | null = null;
  
  if (currentLevel <= 5) {
    timeToFivePercent = 'Веднаш (под 5%)';
  } else {
    // Solve C(t) = 5% to find elapsed hours from peak
    // We can also just search forward hour-by-hour to handle superposition correctly
    let found = false;
    for (let h = 1; h <= 240; h++) { // Search up to 10 days
      const checkTime = new Date(now.getTime() + h * 60 * 60 * 1000);
      const level = calculateFVIIILevelAtTime(doses, settings, checkTime);
      if (level <= 5) {
        const days = Math.floor(h / 24);
        const hours = h % 24;
        timeToFivePercent = days > 0 ? `за ${days}д ${hours}ч` : `за ${hours}ч`;
        found = true;
        break;
      }
    }
    if (!found) timeToFivePercent = 'Н/А';
  }

  if (currentLevel <= 1) {
    timeToOnePercent = 'Веднаш (под 1%)';
  } else {
    let found = false;
    for (let h = 1; h <= 240; h++) {
      const checkTime = new Date(now.getTime() + h * 60 * 60 * 1000);
      const level = calculateFVIIILevelAtTime(doses, settings, checkTime);
      if (level <= 1) {
        const days = Math.floor(h / 24);
        const hours = h % 24;
        timeToOnePercent = days > 0 ? `за ${days}д ${hours}ч` : `за ${hours}ч`;
        found = true;
        break;
      }
    }
    if (!found) timeToOnePercent = 'Н/А';
  }

  return {
    currentLevel,
    timeToFivePercent,
    timeToOnePercent,
    isSafe: currentLevel > 5,
    isProphylaxisRequired: currentLevel < 1
  };
}
