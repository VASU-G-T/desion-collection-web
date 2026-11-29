import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  setDoc,
  Unsubscribe,
} from 'firebase/firestore';
import { db } from '../config/firebase';
import {
  AdminUser,
  PincodeQuoteResult,
  ServiceablePincode,
  ShippingRateConfig,
} from '../types';
import {
  DEFAULT_SHIPPING_CONFIG,
  SAMPLE_PINCODE_CSV_TEMPLATE,
  evaluatePincodeDeliveryOptions,
  isValidIndianPincode,
  parsePincodesCsv,
} from '../utils/shippingEngine';

const PINCODES_COLLECTION = 'serviceable_pincodes';
const SETTINGS_COLLECTION = 'site_settings';
const SHIPPING_CONFIG_DOC = 'shipping_config';

function cleanUndefined<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => cleanUndefined(item)) as unknown as T;
  }
  if (value && typeof value === 'object' && !(value instanceof Date)) {
    const cleaned: Record<string, unknown> = {};
    Object.entries(value as Record<string, unknown>).forEach(([k, v]) => {
      if (v !== undefined) {
        cleaned[k] = cleanUndefined(v);
      }
    });
    return cleaned as T;
  }
  return value;
}

export async function lookupIndiaPostPincode(
  pincode: string
): Promise<{ city: string; district: string; state: string } | null> {
  const cleanPin = (pincode || '').trim();
  if (!isValidIndianPincode(cleanPin)) return null;

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    const res = await fetch(`https://api.postalpincode.in/pincode/${cleanPin}`, {
      signal: controller.signal,
    });
    clearTimeout(timer);

    if (!res.ok) return null;
    const data = await res.json();
    if (Array.isArray(data) && data[0]?.Status === 'Success' && Array.isArray(data[0]?.PostOffice) && data[0].PostOffice.length > 0) {
      const po = data[0].PostOffice[0];
      const city = (po.Block && po.Block !== 'NA' ? po.Block : po.Name) || po.Division || '';
      return {
        city: String(city).trim(),
        district: String(po.District || '').trim(),
        state: String(po.State || '').trim(),
      };
    }
    return null;
  } catch {
    return null;
  }
}

export async function getShippingRateConfig(): Promise<ShippingRateConfig> {
  try {
    const snap = await getDoc(doc(db, SETTINGS_COLLECTION, SHIPPING_CONFIG_DOC));
    if (snap.exists()) {
      const data = snap.data() as Partial<ShippingRateConfig>;
      return {
        unitWeightKg: data.unitWeightKg ?? DEFAULT_SHIPPING_CONFIG.unitWeightKg,
        defaultBusRate: data.defaultBusRate ?? DEFAULT_SHIPPING_CONFIG.defaultBusRate,
        zoneRates: {
          ...DEFAULT_SHIPPING_CONFIG.zoneRates,
          ...(data.zoneRates || {}),
        },
        updatedAt: data.updatedAt,
        updatedBy: data.updatedBy,
      };
    }
  } catch (err) {
    console.warn('Using default shipping rate config:', err);
  }
  return DEFAULT_SHIPPING_CONFIG;
}

export function subscribeToShippingRateConfig(
  onData: (config: ShippingRateConfig) => void
): Unsubscribe {
  return onSnapshot(
    doc(db, SETTINGS_COLLECTION, SHIPPING_CONFIG_DOC),
    (snap) => {
      if (snap.exists()) {
        const data = snap.data() as Partial<ShippingRateConfig>;
        onData({
          unitWeightKg: data.unitWeightKg ?? DEFAULT_SHIPPING_CONFIG.unitWeightKg,
          defaultBusRate: data.defaultBusRate ?? DEFAULT_SHIPPING_CONFIG.defaultBusRate,
          zoneRates: {
            ...DEFAULT_SHIPPING_CONFIG.zoneRates,
            ...(data.zoneRates || {}),
          },
          updatedAt: data.updatedAt,
          updatedBy: data.updatedBy,
        });
      } else {
        onData(DEFAULT_SHIPPING_CONFIG);
      }
    },
    () => onData(DEFAULT_SHIPPING_CONFIG)
  );
}

export async function updateShippingRateConfig(
  config: ShippingRateConfig,
  adminUser: AdminUser | null
): Promise<void> {
  if (!adminUser?.isAdmin) {
    throw new Error('Unauthorized: Admin login required to update shipping rates.');
  }
  const payload: ShippingRateConfig = cleanUndefined({
    ...config,
    updatedAt: new Date().toISOString(),
    updatedBy: adminUser.displayName || adminUser.email || adminUser.uid,
  });
  await setDoc(doc(db, SETTINGS_COLLECTION, SHIPPING_CONFIG_DOC), payload, { merge: true });
}

export async function getServiceablePincode(pincode: string): Promise<ServiceablePincode | null> {
  const cleanPin = (pincode || '').trim();
  if (!isValidIndianPincode(cleanPin)) return null;
  const snap = await getDoc(doc(db, PINCODES_COLLECTION, cleanPin));
  if (!snap.exists()) return null;
  return { pincode: snap.id, ...snap.data() } as ServiceablePincode;
}

export function subscribeToServiceablePincodes(
  onData: (records: ServiceablePincode[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  return onSnapshot(
    collection(db, PINCODES_COLLECTION),
    (snapshot) => {
      const list: ServiceablePincode[] = [];
      snapshot.forEach((docSnap) => {
        list.push({
          pincode: docSnap.id,
          ...docSnap.data(),
        } as ServiceablePincode);
      });
      list.sort((a, b) => a.pincode.localeCompare(b.pincode));
      onData(list);
    },
    (err) => {
      console.error('PIN codes subscription error:', err);
      if (onError) onError(err);
    }
  );
}

export async function upsertServiceablePincode(
  record: ServiceablePincode,
  adminUser: AdminUser | null
): Promise<void> {
  if (!adminUser?.isAdmin) {
    throw new Error('Unauthorized: Admin login required to manage PIN codes.');
  }
  const cleanPin = (record.pincode || '').trim();
  if (!isValidIndianPincode(cleanPin)) {
    throw new Error('PIN code must be a valid 6-digit Indian PIN code.');
  }
  if (!record.city?.trim() || !record.state?.trim()) {
    throw new Error('City and State are required for a serviceable PIN code.');
  }

  const payload: ServiceablePincode = cleanUndefined({
    ...record,
    pincode: cleanPin,
    city: record.city.trim(),
    district: (record.district || record.city).trim(),
    state: record.state.trim(),
    updatedAt: new Date().toISOString(),
    updatedBy: adminUser.displayName || adminUser.email || adminUser.uid,
  });

  await setDoc(doc(db, PINCODES_COLLECTION, cleanPin), payload);
}

export async function deleteServiceablePincode(
  pincode: string,
  adminUser: AdminUser | null
): Promise<void> {
  if (!adminUser?.isAdmin) {
    throw new Error('Unauthorized: Admin login required to remove PIN codes.');
  }
  await deleteDoc(doc(db, PINCODES_COLLECTION, pincode.trim()));
}

export async function bulkImportPincodesFromCsv(
  csvText: string,
  adminUser: AdminUser | null
): Promise<{ imported: number; errors: string[] }> {
  if (!adminUser?.isAdmin) {
    throw new Error('Unauthorized: Admin login required for bulk PIN import.');
  }
  const { records, errors } = parsePincodesCsv(csvText, adminUser);
  if (records.length === 0 && errors.length > 0) {
    throw new Error(errors.join('\n'));
  }

  await Promise.all(
    records.map((rec) =>
      setDoc(doc(db, PINCODES_COLLECTION, rec.pincode), cleanUndefined(rec))
    )
  );

  return { imported: records.length, errors };
}

export async function seedStarterPincodes(adminUser: AdminUser | null): Promise<number> {
  const result = await bulkImportPincodesFromCsv(SAMPLE_PINCODE_CSV_TEMPLATE, adminUser);
  return result.imported;
}

export async function quoteCustomerPincode(
  rawPincode: string,
  quantity: number
): Promise<PincodeQuoteResult> {
  const pincode = (rawPincode || '').trim();
  if (!isValidIndianPincode(pincode)) {
    const config = await getShippingRateConfig();
    return evaluatePincodeDeliveryOptions(pincode, quantity, null, config);
  }

  const [record, config, indiaPostLoc] = await Promise.all([
    getServiceablePincode(pincode),
    getShippingRateConfig(),
    lookupIndiaPostPincode(pincode),
  ]);

  return evaluatePincodeDeliveryOptions(pincode, quantity, record, config, indiaPostLoc);
}
