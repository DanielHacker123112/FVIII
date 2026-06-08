/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState, useEffect } from 'react';
import { auth, db, isFirebaseConfigured, handleFirestoreError, OperationType } from '../lib/firebase';
import { onAuthStateChanged, User } from 'firebase/auth';
import {
  collection,
  doc,
  setDoc,
  deleteDoc,
  query,
  where,
  onSnapshot
} from 'firebase/firestore';
import { DoseLog, InventoryRecord, UserSettings, DoseType, InventoryType } from '../types';

const DEFAULT_SETTINGS: UserSettings = {
  id: 'default',
  weight: 75,
  halfLife: 12,
  baseline: 1.0,
  recoveryFactor: 2.0,
  doctorEmail: ''
};

export function useAppData() {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [doses, setDoses] = useState<DoseLog[]>([]);
  const [inventories, setInventories] = useState<InventoryRecord[]>([]);
  const [settings, setSettings] = useState<UserSettings>(DEFAULT_SETTINGS);
  
  // Real-time synchronization active state indicators
  const [isSyncing, setIsSyncing] = useState(false);

  // Initialize Auth state listener
  useEffect(() => {
    if (!isFirebaseConfigured || !auth) {
      setUser(null);
      setLoading(false);
      loadLocalData();
      return;
    }

    const unsubscribe = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      if (!firebaseUser) {
        // Fall back to local data when not authenticated
        loadLocalData();
        setLoading(false);
      }
    });

    return () => unsubscribe();
  }, []);

  // Helper to load data from LocalStorage
  const loadLocalData = () => {
    try {
      const localDoses = localStorage.getItem('fviii_doses');
      const localInventories = localStorage.getItem('fviii_inventories');
      const localSettings = localStorage.getItem('fviii_settings');

      if (localDoses) setDoses(JSON.parse(localDoses));
      else {
        // Seed initial mock sample data for premium feel and easy testing if empty
        const initialDoses: DoseLog[] = [
          {
            id: 'dose_sample_1',
            userId: 'local',
            dateTime: new Date(Date.now() - 36 * 60 * 60 * 1000).toISOString(), // 36 hours ago
            amount: 1500,
            type: DoseType.PROPHYLAXIS,
            lotNumber: 'LOT2026A',
            createdAt: new Date(Date.now() - 36 * 60 * 60 * 1000).toISOString(),
            note: 'Редовна доза во недела наутро'
          },
          {
            id: 'dose_sample_2',
            userId: 'local',
            dateTime: new Date(Date.now() - 12 * 60 * 60 * 1000).toISOString(), // 12 hours ago
            amount: 2000,
            type: DoseType.PROPHYLAXIS,
            lotNumber: 'LOT2026B',
            createdAt: new Date(Date.now() - 12 * 60 * 60 * 1000).toISOString(),
            note: 'Редовна доза во понеделник наутро'
          }
        ];
        setDoses(initialDoses);
        localStorage.setItem('fviii_doses', JSON.stringify(initialDoses));
      }

      if (localInventories) setInventories(JSON.parse(localInventories));
      else {
        // Seed initial sample inventory
        const initialInventories: InventoryRecord[] = [
          {
            id: 'inv_sample_1',
            userId: 'local',
            dateTime: new Date(Date.now() - 40 * 60 * 60 * 1000).toISOString(),
            type: InventoryType.PICKUP,
            lotNumber: 'LOT2026A',
            vialSize: 500,
            vialCount: 10,
            totalAmount: 5000,
            note: 'Подигнати од аптека',
            createdAt: new Date().toISOString()
          },
          {
            id: 'inv_sample_2',
            userId: 'local',
            dateTime: new Date(Date.now() - 40 * 60 * 60 * 1000).toISOString(),
            type: InventoryType.PICKUP,
            lotNumber: 'LOT2026B',
            vialSize: 1000,
            vialCount: 5,
            totalAmount: 5000,
            note: 'Подигнати од аптека',
            createdAt: new Date().toISOString()
          }
        ];
        setInventories(initialInventories);
        localStorage.setItem('fviii_inventories', JSON.stringify(initialInventories));
      }

      if (localSettings) {
        setSettings(JSON.parse(localSettings));
      } else {
        setSettings(DEFAULT_SETTINGS);
        localStorage.setItem('fviii_settings', JSON.stringify(DEFAULT_SETTINGS));
      }
    } catch (err) {
      console.error('Error loading offline state data:', err);
    }
  };

  // Setup Firestore real-time active listeners if signed in
  useEffect(() => {
    if (!user || !db) return;

    setIsSyncing(true);
    setLoading(true);

    const dosesPath = 'doses';
    const qDoses = query(collection(db, dosesPath), where('userId', '==', user.uid));
    const unsubDoses = onSnapshot(qDoses, (snapshot) => {
      const items: DoseLog[] = [];
      snapshot.forEach((docSnap) => {
        items.push(docSnap.data() as DoseLog);
      });
      // Sort descending by date
      items.sort((a, b) => new Date(b.dateTime).getTime() - new Date(a.dateTime).getTime());
      setDoses(items);
    }, (error) => {
      handleFirestoreError(error, OperationType.LIST, dosesPath);
    });

    const invPath = 'inventories';
    const qInv = query(collection(db, invPath), where('userId', '==', user.uid));
    const unsubInv = onSnapshot(qInv, (snapshot) => {
      const items: InventoryRecord[] = [];
      snapshot.forEach((docSnap) => {
        items.push(docSnap.data() as InventoryRecord);
      });
      // Sort descending by date
      items.sort((a, b) => new Date(b.dateTime).getTime() - new Date(a.dateTime).getTime());
      setInventories(items);
    }, (error) => {
      handleFirestoreError(error, OperationType.LIST, invPath);
    });

    const settingsPath = 'settings';
    const docRef = doc(db, settingsPath, user.uid);
    const unsubSettings = onSnapshot(docRef, (docSnap) => {
      if (docSnap.exists()) {
        setSettings(docSnap.data() as UserSettings);
      } else {
        // Create initial settings document in cloud if not exist
        const initialCloudSettings = { ...DEFAULT_SETTINGS, id: user.uid };
        setSettings(initialCloudSettings);
        setDoc(docRef, initialCloudSettings).catch((err) => {
          handleFirestoreError(err, OperationType.CREATE, `${settingsPath}/${user.uid}`);
        });
      }
      setLoading(false);
      setIsSyncing(false);
    }, (error) => {
      handleFirestoreError(error, OperationType.GET, `${settingsPath}/${user.uid}`);
    });

    return () => {
      unsubDoses();
      unsubInv();
      unsubSettings();
    };
  }, [user]);

  // Handle adding an infusion dose
  const addDose = async (dose: Omit<DoseLog, 'id' | 'userId' | 'createdAt'>) => {
    const freshId = 'dose_' + Math.random().toString(36).substr(2, 9);
    const userId = user ? user.uid : 'local';
    
    const newDose: DoseLog = {
      ...dose,
      id: freshId,
      userId,
      createdAt: new Date().toISOString()
    };

    if (user && db) {
      const dosesPath = 'doses';
      try {
        await setDoc(doc(db, dosesPath, freshId), newDose);
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `${dosesPath}/${freshId}`);
      }
    } else {
      const updated = [newDose, ...doses];
      setDoses(updated);
      localStorage.setItem('fviii_doses', JSON.stringify(updated));
    }
  };

  // Handle deleting an infusion dose
  const deleteDose = async (doseId: string) => {
    if (user && db) {
      const dosesPath = 'doses';
      try {
        await deleteDoc(doc(db, dosesPath, doseId));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `${dosesPath}/${doseId}`);
      }
    } else {
      const updated = doses.filter(d => d.id !== doseId);
      setDoses(updated);
      localStorage.setItem('fviii_doses', JSON.stringify(updated));
    }
  };

  // Handle saving an inventory record
  const addInventoryRecord = async (record: Omit<InventoryRecord, 'id' | 'userId' | 'createdAt'>) => {
    const freshId = 'inv_' + Math.random().toString(36).substr(2, 9);
    const userId = user ? user.uid : 'local';

    const newRecord: InventoryRecord = {
      ...record,
      id: freshId,
      userId,
      createdAt: new Date().toISOString()
    };

    if (user && db) {
      const invPath = 'inventories';
      try {
        await setDoc(doc(db, invPath, freshId), newRecord);
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `${invPath}/${freshId}`);
      }
    } else {
      const updated = [newRecord, ...inventories];
      setInventories(updated);
      localStorage.setItem('fviii_inventories', JSON.stringify(updated));
    }
  };

  // Handle deleting an inventory record
  const deleteInventoryRecord = async (recordId: string) => {
    if (user && db) {
      const invPath = 'inventories';
      try {
        await deleteDoc(doc(db, invPath, recordId));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `${invPath}/${recordId}`);
      }
    } else {
      const updated = inventories.filter(i => i.id !== recordId);
      setInventories(updated);
      localStorage.setItem('fviii_inventories', JSON.stringify(updated));
    }
  };

  // Update PK variables / configurations
  const updateSettings = async (newSettings: Partial<UserSettings>) => {
    const updatedSettings = {
      ...settings,
      ...newSettings
    };

    if (user && db) {
      const settingsPath = 'settings';
      try {
        await setDoc(doc(db, settingsPath, user.uid), updatedSettings);
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `${settingsPath}/${user.uid}`);
      }
    } else {
      setSettings(updatedSettings);
      localStorage.setItem('fviii_settings', JSON.stringify(updatedSettings));
    }
  };

  return {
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
  };
}
