import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_SHIPPING_CONFIG,
  DEFAULT_TSHIRT_UNIT_PRICE,
  DELIVERY_ZONES,
  buildAuthoritativeOrderFinancials,
  calculateNormalCourierCharge,
  computePackageWeightKg,
  evaluatePincodeDeliveryOptions,
  isValidIndianPincode,
  parsePincodesCsv,
  SAMPLE_PINCODE_CSV_TEMPLATE,
} from '../src/utils/shippingEngine';
import { ServiceablePincode } from '../src/types';

function makeServiceableRecord(overrides: Partial<ServiceablePincode> = {}): ServiceablePincode {
  return {
    pincode: '600001',
    city: 'Chennai',
    district: 'Chennai',
    state: 'Tamil Nadu',
    deliveryZone: 'Local',
    isServiceable: true,
    normalCourier: {
      enabled: true,
      estimatedDays: '2-3 days',
      courierCompany: 'DTDC',
    },
    busParcel: {
      enabled: true,
      rate: 45,
      busOperator: 'SETC / SRS Parcel',
      routeName: 'Main Depot - Koyambedu',
      estimatedArrival: 'Next morning',
    },
    directDelivery: {
      enabled: true,
      estimatedDays: 'Same Day / Next Day',
    },
    ...overrides,
  };
}

test('validates 6-digit Indian PIN codes strictly', () => {
  assert.equal(isValidIndianPincode('600001'), true);
  assert.equal(isValidIndianPincode('110001'), true);
  assert.equal(isValidIndianPincode('012345'), false);
  assert.equal(isValidIndianPincode('60001'), false);
  assert.equal(isValidIndianPincode('6000012'), false);
  assert.equal(isValidIndianPincode('60A001'), false);
  assert.equal(isValidIndianPincode(''), false);
});

test('serviceable PIN evaluates all 3 delivery methods with Direct Company Delivery always ₹0', () => {
  const record = makeServiceableRecord();
  const quote = evaluatePincodeDeliveryOptions('600001', 2, record, DEFAULT_SHIPPING_CONFIG);

  assert.equal(quote.validFormat, true);
  assert.equal(quote.serviceable, true);
  assert.equal(quote.city, 'Chennai');
  assert.equal(quote.district, 'Chennai');
  assert.equal(quote.state, 'Tamil Nadu');
  assert.equal(quote.options.length, 3);

  const normal = quote.options.find((o) => o.method === 'normal_courier');
  const bus = quote.options.find((o) => o.method === 'bus_parcel');
  const direct = quote.options.find((o) => o.method === 'direct_delivery');

  assert.ok(normal);
  assert.ok((normal?.charge ?? 0) > 0);
  assert.ok(bus);
  assert.equal(bus?.charge, 45);
  assert.equal(bus?.busOperator, 'SETC / SRS Parcel');
  assert.ok(direct);
  assert.equal(direct?.charge, 0);
});

test('non-serviceable or inactive PIN is rejected and NEVER shows Direct Delivery as free', () => {
  const missingQuote = evaluatePincodeDeliveryOptions(
    '560099',
    1,
    null,
    DEFAULT_SHIPPING_CONFIG,
    { city: 'Bengaluru', district: 'Bengaluru Urban', state: 'Karnataka' }
  );
  assert.equal(missingQuote.validFormat, true);
  assert.equal(missingQuote.serviceable, false);
  assert.equal(missingQuote.options.length, 0);

  const inactiveRecord = makeServiceableRecord({
    isServiceable: false,
    directDelivery: { enabled: true, estimatedDays: 'Same Day' },
  });
  const inactiveQuote = evaluatePincodeDeliveryOptions(
    '600001',
    1,
    inactiveRecord,
    DEFAULT_SHIPPING_CONFIG
  );
  assert.equal(inactiveQuote.serviceable, false);
  assert.equal(inactiveQuote.options.some((o) => o.method === 'direct_delivery'), false);
});

test('scales package weight and Normal Courier charges accurately across weights & all 5 zones', () => {
  const weights = [
    { qty: 1, expectedMinKg: 0.25 },
    { qty: 4, expectedMinKg: 1.0 },
    { qty: 10, expectedMinKg: 2.5 },
  ];

  for (const w of weights) {
    const kg = computePackageWeightKg(w.qty, DEFAULT_SHIPPING_CONFIG.unitWeightKg);
    assert.ok(kg >= w.expectedMinKg);
  }

  const lightKg = computePackageWeightKg(1, 0.3);
  const heavyKg = computePackageWeightKg(10, 0.3);

  let prevCharge = -1;
  for (const zone of DELIVERY_ZONES) {
    const lightCharge = calculateNormalCourierCharge(lightKg, zone, DEFAULT_SHIPPING_CONFIG);
    const heavyCharge = calculateNormalCourierCharge(heavyKg, zone, DEFAULT_SHIPPING_CONFIG);
    assert.ok(heavyCharge > lightCharge, `Heavy charge must exceed light charge for zone ${zone}`);
    assert.ok(lightCharge >= prevCharge, `Zone ${zone} rate should be non-decreasing across Local -> Remote`);
    prevCharge = lightCharge;
  }
});

test('buildAuthoritativeOrderFinancials ignores untrusted client totals and enforces backend rules', () => {
  const record = makeServiceableRecord({
    busParcel: { enabled: false, rate: 45, estimatedArrival: 'Next morning' },
    directDelivery: { enabled: true, estimatedDays: 'Same Day' },
  });

  // 1. Reject unavailable delivery method (bus_parcel is disabled on this PIN)
  assert.throws(() => {
    buildAuthoritativeOrderFinancials({
      pincode: '600001',
      quantity: 2,
      authoritativeUnitPrice: DEFAULT_TSHIRT_UNIT_PRICE,
      selectedMethod: 'bus_parcel',
      record,
      config: DEFAULT_SHIPPING_CONFIG,
    });
  });

  // 2. Compute authoritative INR productAmount + shippingCharge + snapshot on direct_delivery
  const directFinancials = buildAuthoritativeOrderFinancials({
    pincode: '600001',
    quantity: 3,
    authoritativeUnitPrice: 549,
    selectedMethod: 'direct_delivery',
    record,
    config: DEFAULT_SHIPPING_CONFIG,
  });
  assert.equal(directFinancials.productAmount, 1647);
  assert.equal(directFinancials.shippingCharge, 0);
  assert.equal(directFinancials.finalAmount, 1647);
  assert.equal(directFinancials.snapshot.deliveryMethod, 'direct_delivery');

  // 3. Normal courier adds backend shipping charge
  const normalFinancials = buildAuthoritativeOrderFinancials({
    pincode: '600001',
    quantity: 2,
    authoritativeUnitPrice: 500,
    selectedMethod: 'normal_courier',
    record,
    config: DEFAULT_SHIPPING_CONFIG,
  });
  assert.equal(normalFinancials.productAmount, 1000);
  assert.ok(normalFinancials.shippingCharge > 0);
  assert.equal(normalFinancials.finalAmount, 1000 + normalFinancials.shippingCharge);
});

test('CSV parser handles sample PIN template accurately', () => {
  const parsed = parsePincodesCsv(SAMPLE_PINCODE_CSV_TEMPLATE);
  assert.ok(parsed.records.length >= 1);
  assert.equal(parsed.errors.length, 0);
  assert.equal(isValidIndianPincode(parsed.records[0].pincode), true);
});
