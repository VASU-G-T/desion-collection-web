import {
  AdminUser,
  DeliveryMethodType,
  DeliveryQuoteOption,
  DeliveryZone,
  PincodeQuoteResult,
  ServiceablePincode,
  ShippingPriceSnapshot,
  ShippingRateConfig,
} from '../types';

export const DEFAULT_TSHIRT_UNIT_PRICE = 499;

export const DELIVERY_ZONES: DeliveryZone[] = [
  'Local',
  'Regional',
  'Metro',
  'National',
  'Remote',
];

export const DELIVERY_METHOD_LABELS: Record<DeliveryMethodType, string> = {
  normal_courier: 'Normal Courier',
  bus_parcel: 'Bus Parcel',
  direct_delivery: 'Direct Company Delivery',
};

export const DEFAULT_SHIPPING_CONFIG: ShippingRateConfig = {
  unitWeightKg: 0.3,
  defaultBusRate: 40,
  zoneRates: {
    Local: { baseCharge: 40, perKgCharge: 20, estimatedDays: '1-2 Business Days' },
    Regional: { baseCharge: 60, perKgCharge: 30, estimatedDays: '2-4 Business Days' },
    Metro: { baseCharge: 75, perKgCharge: 35, estimatedDays: '3-5 Business Days' },
    National: { baseCharge: 95, perKgCharge: 45, estimatedDays: '4-7 Business Days' },
    Remote: { baseCharge: 130, perKgCharge: 60, estimatedDays: '6-9 Business Days' },
  },
};

export function isValidIndianPincode(pincode: string): boolean {
  return /^[1-9][0-9]{5}$/.test((pincode || '').trim());
}

export function computePackageWeightKg(
  quantity: number,
  unitWeightKg = DEFAULT_SHIPPING_CONFIG.unitWeightKg
): number {
  const safeQty = Math.max(1, Math.floor(Number(quantity) || 1));
  const safeUnit = unitWeightKg > 0 ? unitWeightKg : DEFAULT_SHIPPING_CONFIG.unitWeightKg;
  return Math.round(safeQty * safeUnit * 100) / 100;
}

export function calculateNormalCourierCharge(
  weightKg: number,
  zone: DeliveryZone,
  config: ShippingRateConfig,
  pinOverride?: { baseRate?: number; perKgRate?: number }
): number {
  const zoneSpec = config.zoneRates[zone] || config.zoneRates.National;
  const baseRate =
    pinOverride?.baseRate !== undefined && Number.isFinite(pinOverride.baseRate)
      ? Math.max(0, pinOverride.baseRate)
      : zoneSpec.baseCharge;
  const perKgRate =
    pinOverride?.perKgRate !== undefined && Number.isFinite(pinOverride.perKgRate)
      ? Math.max(0, pinOverride.perKgRate)
      : zoneSpec.perKgCharge;

  const billableSlabs = Math.max(1, Math.ceil(Math.max(0.01, weightKg)));
  const extraSlabs = Math.max(0, billableSlabs - 1);
  return Math.round(baseRate + extraSlabs * perKgRate);
}

export function computeEstimatedDeliveryDate(estimatedText: string, fromDate = new Date()): string {
  const lower = (estimatedText || '').toLowerCase();
  let addDays = 4;

  if (lower.includes('same day')) {
    addDays = 0;
  } else if (lower.includes('next day') || lower.includes('overnight') || lower.includes('next morning')) {
    addDays = 1;
  } else {
    const nums = (estimatedText || '').match(/\d+/g)?.map(Number).filter((n) => !Number.isNaN(n));
    if (nums && nums.length > 0) {
      addDays = Math.min(30, Math.max(...nums));
    }
  }

  const target = new Date(fromDate);
  target.setDate(target.getDate() + addDays);
  return target.toISOString().slice(0, 10);
}

export function evaluatePincodeDeliveryOptions(
  rawPincode: string,
  quantity: number,
  record: ServiceablePincode | null,
  config: ShippingRateConfig = DEFAULT_SHIPPING_CONFIG,
  fallbackLocation?: { city?: string; district?: string; state?: string } | null
): PincodeQuoteResult {
  const pincode = (rawPincode || '').trim();
  const productWeightKg = computePackageWeightKg(quantity, config.unitWeightKg);

  if (!isValidIndianPincode(pincode)) {
    return {
      pincode,
      validFormat: false,
      serviceable: false,
      city: '',
      district: '',
      state: '',
      productWeightKg,
      options: [],
      error: 'Please enter a valid 6-digit Indian PIN code (first digit 1-9).',
    };
  }

  const resolvedCity = record?.city || fallbackLocation?.city || '';
  const resolvedDistrict = record?.district || fallbackLocation?.district || '';
  const resolvedState = record?.state || fallbackLocation?.state || '';

  // Never assume an unconfigured or disabled PIN code is serviceable
  if (!record || !record.isServiceable) {
    return {
      pincode,
      validFormat: true,
      serviceable: false,
      city: resolvedCity,
      district: resolvedDistrict,
      state: resolvedState,
      deliveryZone: record?.deliveryZone,
      productWeightKg,
      options: [],
      error: `Delivery is currently not serviceable for PIN code ${pincode}.`,
    };
  }

  const options: DeliveryQuoteOption[] = [];
  const zone = record.deliveryZone || 'National';
  const zoneSpec = config.zoneRates[zone] || config.zoneRates.National;

  // OPTION A: NORMAL COURIER
  if (record.normalCourier?.enabled) {
    const charge = calculateNormalCourierCharge(productWeightKg, zone, config, {
      baseRate: record.normalCourier.baseRate,
      perKgRate: record.normalCourier.perKgRate,
    });
    const etaText = record.normalCourier.estimatedDays?.trim() || zoneSpec.estimatedDays;
    options.push({
      method: 'normal_courier',
      label: DELIVERY_METHOD_LABELS.normal_courier,
      charge,
      estimatedTime: etaText,
      estimatedDate: computeEstimatedDeliveryDate(etaText),
      courierCompany: record.normalCourier.courierCompany?.trim() || 'India Post / DTDC',
      zone,
      description: `Standard ${zone} zone courier (${productWeightKg} kg package)`,
    });
  }

  // OPTION B: BUS PARCEL (only when destination/route enabled)
  if (record.busParcel?.enabled) {
    const charge =
      record.busParcel.rate !== undefined && Number.isFinite(record.busParcel.rate)
        ? Math.max(0, Math.round(record.busParcel.rate))
        : config.defaultBusRate;
    const etaText = record.busParcel.estimatedArrival?.trim() || '1-2 Days (Bus Terminal)';
    options.push({
      method: 'bus_parcel',
      label: DELIVERY_METHOD_LABELS.bus_parcel,
      charge,
      estimatedTime: etaText,
      estimatedDate: computeEstimatedDeliveryDate(etaText),
      courierCompany: 'Bus Parcel Service',
      busOperator: record.busParcel.busOperator?.trim() || 'Authorized Bus Parcel',
      busRoute: record.busParcel.routeName?.trim() || `${resolvedCity || pincode} Express Route`,
      zone,
      description: record.busParcel.routeName
        ? `Route: ${record.busParcel.routeName}${record.busParcel.busOperator ? ` (${record.busParcel.busOperator})` : ''}`
        : 'Low-cost destination bus parcel service',
    });
  }

  // OPTION C: DIRECT COMPANY DELIVERY (only when configured serviceable; always ₹0)
  if (record.directDelivery?.enabled) {
    const etaText = record.directDelivery.estimatedDays?.trim() || 'Same / Next Day';
    options.push({
      method: 'direct_delivery',
      label: DELIVERY_METHOD_LABELS.direct_delivery,
      charge: 0,
      estimatedTime: etaText,
      estimatedDate: computeEstimatedDeliveryDate(etaText),
      courierCompany: 'NextPrinters Direct',
      zone,
      description: 'Direct company dispatch from NextPrinters hub (Always Free ₹0)',
    });
  }

  if (options.length === 0) {
    return {
      pincode,
      validFormat: true,
      serviceable: false,
      city: resolvedCity,
      district: resolvedDistrict,
      state: resolvedState,
      deliveryZone: zone,
      productWeightKg,
      options: [],
      error: `No active delivery methods are enabled for PIN code ${pincode}.`,
    };
  }

  return {
    pincode,
    validFormat: true,
    serviceable: true,
    city: resolvedCity,
    district: resolvedDistrict,
    state: resolvedState,
    deliveryZone: zone,
    productWeightKg,
    options,
  };
}

export function buildAuthoritativeOrderFinancials(params: {
  pincode: string;
  quantity: number;
  authoritativeUnitPrice: number;
  selectedMethod: DeliveryMethodType;
  record: ServiceablePincode | null;
  config: ShippingRateConfig;
}): {
  quote: PincodeQuoteResult;
  selectedOption: DeliveryQuoteOption;
  unitPrice: number;
  productAmount: number;
  shippingCharge: number;
  finalAmount: number;
  snapshot: ShippingPriceSnapshot;
} {
  const { pincode, quantity, authoritativeUnitPrice, selectedMethod, record, config } = params;
  const quote = evaluatePincodeDeliveryOptions(pincode, quantity, record, config);

  if (!quote.validFormat) {
    throw new Error(quote.error || 'Invalid 6-digit Indian PIN code.');
  }
  if (!quote.serviceable || !record) {
    throw new Error(`Order blocked: PIN code ${quote.pincode} is not serviceable.`);
  }

  const selectedOption = quote.options.find((opt) => opt.method === selectedMethod);
  if (!selectedOption) {
    throw new Error(
      `Selected delivery method "${DELIVERY_METHOD_LABELS[selectedMethod] || selectedMethod}" is not available for PIN code ${quote.pincode}.`
    );
  }

  // Enforce ₹0 shipping for Direct Company Delivery and never trust client shipping prices
  const shippingCharge = selectedOption.method === 'direct_delivery' ? 0 : selectedOption.charge;
  const safeUnitPrice = Math.max(1, Number(authoritativeUnitPrice) || DEFAULT_TSHIRT_UNIT_PRICE);
  const safeQty = Math.max(1, Math.floor(Number(quantity) || 1));
  const productAmount = Math.round(safeUnitPrice * safeQty * 100) / 100;
  const finalAmount = Math.round((productAmount + shippingCharge) * 100) / 100;

  const snapshot: ShippingPriceSnapshot = {
    pincode: quote.pincode,
    deliveryZone: selectedOption.zone,
    deliveryMethod: selectedOption.method,
    deliveryMethodLabel: selectedOption.label,
    productWeightKg: quote.productWeightKg,
    unitPrice: safeUnitPrice,
    productAmount,
    shippingCharge,
    finalAmount,
    estimatedTime: selectedOption.estimatedTime,
    estimatedDate: selectedOption.estimatedDate,
    capturedAt: new Date().toISOString(),
  };

  return {
    quote,
    selectedOption,
    unitPrice: safeUnitPrice,
    productAmount,
    shippingCharge,
    finalAmount,
    snapshot,
  };
}

function parseBooleanCell(raw: string | undefined, defaultVal: boolean): boolean {
  if (!raw || !raw.trim()) return defaultVal;
  const v = raw.trim().toLowerCase();
  return v === 'true' || v === '1' || v === 'yes' || v === 'y';
}

function parseZoneCell(raw: string | undefined): DeliveryZone {
  const cleaned = (raw || '').trim().toLowerCase();
  const matched = DELIVERY_ZONES.find((z) => z.toLowerCase() === cleaned);
  return matched || 'Regional';
}

function splitCsvLine(line: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

export const SAMPLE_PINCODE_CSV_TEMPLATE = [
  'pincode,city,district,state,deliveryZone,isServiceable,normalEnabled,normalBaseRate,normalPerKgRate,normalDays,busEnabled,busRate,busOperator,busRoute,busEta,directEnabled,directDays',
  '600001,Chennai,Chennai,Tamil Nadu,Local,true,true,40,20,1-2 Business Days,true,35,SETC Express,Hub to Koyambedu,Next Morning,true,Same Day',
  '641001,Coimbatore,Coimbatore,Tamil Nadu,Regional,true,true,60,30,2-3 Business Days,true,50,KPN Parcel,Chennai - Coimbatore,Next Day,false,',
  '560001,Bengaluru,Bengaluru Urban,Karnataka,Metro,true,true,75,35,3-4 Business Days,true,65,SRS Parcel,Chennai - Majestic,2 Days,false,',
  '400001,Mumbai,Mumbai,Maharashtra,Metro,true,true,80,40,3-5 Business Days,false,,,,false,',
  '795001,Imphal,Imphal West,Manipur,Remote,true,true,130,60,6-9 Business Days,false,,,,false,',
].join('\n');

export function parsePincodesCsv(
  csvText: string,
  adminUser?: AdminUser | null
): { records: ServiceablePincode[]; errors: string[] } {
  const lines = (csvText || '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  if (lines.length === 0) {
    return { records: [], errors: ['CSV content is empty.'] };
  }

  const firstCells = splitCsvLine(lines[0]).map((c) => c.toLowerCase());
  const hasHeader = firstCells[0] === 'pincode' || firstCells.includes('city');
  const dataLines = hasHeader ? lines.slice(1) : lines;

  const records: ServiceablePincode[] = [];
  const errors: string[] = [];
  const nowIso = new Date().toISOString();
  const actor = adminUser?.displayName || adminUser?.email || 'Admin';

  dataLines.forEach((line, idx) => {
    const rowNum = hasHeader ? idx + 2 : idx + 1;
    const cols = splitCsvLine(line);
    const pincode = (cols[0] || '').trim();

    if (!isValidIndianPincode(pincode)) {
      errors.push(`Row ${rowNum}: Invalid 6-digit PIN code "${pincode}".`);
      return;
    }

    const city = cols[1] || '';
    const district = cols[2] || city;
    const state = cols[3] || '';
    if (!city || !state) {
      errors.push(`Row ${rowNum} (${pincode}): City and State are required.`);
      return;
    }

    const numOrUndef = (val?: string) => {
      if (!val || !val.trim()) return undefined;
      const n = Number(val);
      return Number.isFinite(n) && n >= 0 ? n : undefined;
    };

    const record: ServiceablePincode = {
      pincode,
      city,
      district,
      state,
      deliveryZone: parseZoneCell(cols[4]),
      isServiceable: parseBooleanCell(cols[5], true),
      normalCourier: {
        enabled: parseBooleanCell(cols[6], true),
        baseRate: numOrUndef(cols[7]),
        perKgRate: numOrUndef(cols[8]),
        estimatedDays: cols[9] || '3-5 Business Days',
        courierCompany: 'India Post / DTDC',
      },
      busParcel: {
        enabled: parseBooleanCell(cols[10], false),
        rate: numOrUndef(cols[11]),
        busOperator: cols[12] || '',
        routeName: cols[13] || '',
        estimatedArrival: cols[14] || '1-2 Days',
      },
      directDelivery: {
        enabled: parseBooleanCell(cols[15], false),
        estimatedDays: cols[16] || 'Same / Next Day',
      },
      updatedAt: nowIso,
      updatedBy: actor,
    };

    records.push(record);
  });

  return { records, errors };
}
