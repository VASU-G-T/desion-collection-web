import React, { useEffect, useMemo, useState } from 'react';
import { AdminUser, DeliveryZone, ServiceablePincode, ShippingRateConfig } from '../types';
import {
  bulkImportPincodesFromCsv,
  deleteServiceablePincode,
  lookupIndiaPostPincode,
  seedStarterPincodes,
  subscribeToServiceablePincodes,
  subscribeToShippingRateConfig,
  updateShippingRateConfig,
  upsertServiceablePincode,
} from '../services/shippingService';
import {
  DEFAULT_SHIPPING_CONFIG,
  DELIVERY_ZONES,
  SAMPLE_PINCODE_CSV_TEMPLATE,
  isValidIndianPincode,
} from '../utils/shippingEngine';
import {
  MapPin,
  Plus,
  Search,
  Trash2,
  Edit3,
  Save,
  Upload,
  Download,
  Truck,
  Bus,
  Building2,
  CheckCircle2,
  AlertTriangle,
  Loader2,
  Sparkles,
  Scale,
  X,
} from 'lucide-react';

interface AdminPincodeTabProps {
  adminUser: AdminUser | null;
}

const emptyPincodeForm = (): ServiceablePincode => ({
  pincode: '',
  city: '',
  district: '',
  state: '',
  deliveryZone: 'Regional',
  isServiceable: true,
  normalCourier: {
    enabled: true,
    baseRate: undefined,
    perKgRate: undefined,
    estimatedDays: '3-5 Business Days',
    courierCompany: 'India Post / DTDC',
  },
  busParcel: {
    enabled: false,
    rate: 40,
    routeName: '',
    busOperator: '',
    estimatedArrival: 'Next Day',
  },
  directDelivery: {
    enabled: false,
    estimatedDays: 'Same / Next Day',
  },
});

export const AdminPincodeTab: React.FC<AdminPincodeTabProps> = ({ adminUser }) => {
  const [pincodes, setPincodes] = useState<ServiceablePincode[]>([]);
  const [rateConfig, setRateConfig] = useState<ShippingRateConfig>(DEFAULT_SHIPPING_CONFIG);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');

  // Form State
  const [form, setForm] = useState<ServiceablePincode>(emptyPincodeForm);
  const [isEditing, setIsEditing] = useState(false);
  const [lookingUp, setLookingUp] = useState(false);
  const [savingPin, setSavingPin] = useState(false);
  const [savingRates, setSavingRates] = useState(false);

  // Bulk CSV State
  const [showBulkModal, setShowBulkModal] = useState(false);
  const [csvText, setCsvText] = useState('');
  const [importingCsv, setImportingCsv] = useState(false);

  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    const unsubPins = subscribeToServiceablePincodes(
      (list) => {
        setPincodes(list);
        setLoading(false);
      },
      () => setLoading(false)
    );
    const unsubCfg = subscribeToShippingRateConfig((cfg) => {
      setRateConfig(cfg);
    });
    return () => {
      unsubPins();
      unsubCfg();
    };
  }, []);

  const filteredPincodes = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return pincodes;
    return pincodes.filter(
      (p) =>
        p.pincode.includes(q) ||
        p.city.toLowerCase().includes(q) ||
        p.district.toLowerCase().includes(q) ||
        p.state.toLowerCase().includes(q)
    );
  }, [pincodes, searchTerm]);

  const handleLookupPin = async () => {
    if (!isValidIndianPincode(form.pincode)) {
      setFeedback({ type: 'error', text: 'Enter a valid 6-digit Indian PIN code first.' });
      return;
    }
    setLookingUp(true);
    setFeedback(null);
    const loc = await lookupIndiaPostPincode(form.pincode);
    setLookingUp(false);
    if (loc) {
      setForm((prev) => ({
        ...prev,
        city: loc.city || prev.city,
        district: loc.district || prev.district,
        state: loc.state || prev.state,
      }));
    } else {
      setFeedback({
        type: 'error',
        text: 'Could not auto-fetch from India Post API. You can enter City, District, and State manually.',
      });
    }
  };

  const handleSavePincode = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    try {
      setSavingPin(true);
      await upsertServiceablePincode(form, adminUser);
      setFeedback({
        type: 'success',
        text: `PIN code ${form.pincode} (${form.city}) saved successfully.`,
      });
      setForm(emptyPincodeForm());
      setIsEditing(false);
    } catch (err: any) {
      setFeedback({ type: 'error', text: err.message || 'Failed to save PIN code.' });
    } finally {
      setSavingPin(false);
    }
  };

  const handleDeletePin = async (pincode: string) => {
    if (!window.confirm(`Remove serviceable PIN code ${pincode}?`)) return;
    try {
      await deleteServiceablePincode(pincode, adminUser);
      setFeedback({ type: 'success', text: `Removed PIN code ${pincode}.` });
      if (form.pincode === pincode) {
        setForm(emptyPincodeForm());
        setIsEditing(false);
      }
    } catch (err: any) {
      setFeedback({ type: 'error', text: err.message || 'Failed to remove PIN code.' });
    }
  };

  const handleSaveGlobalRates = async () => {
    try {
      setSavingRates(true);
      setFeedback(null);
      await updateShippingRateConfig(rateConfig, adminUser);
      setFeedback({
        type: 'success',
        text: 'Global courier zone rates & T-shirt unit weight saved.',
      });
    } catch (err: any) {
      setFeedback({ type: 'error', text: err.message || 'Failed to save global rates.' });
    } finally {
      setSavingRates(false);
    }
  };

  const handleBulkImport = async () => {
    try {
      setImportingCsv(true);
      setFeedback(null);
      const res = await bulkImportPincodesFromCsv(csvText, adminUser);
      setFeedback({
        type: 'success',
        text: `Imported ${res.imported} PIN code(s).${res.errors.length > 0 ? ` (${res.errors.length} row warnings)` : ''}`,
      });
      setCsvText('');
      setShowBulkModal(false);
    } catch (err: any) {
      setFeedback({ type: 'error', text: err.message || 'Bulk CSV import failed.' });
    } finally {
      setImportingCsv(false);
    }
  };

  const handleDownloadCsvTemplate = () => {
    const blob = new Blob([SAMPLE_PINCODE_CSV_TEMPLATE], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'nextprinters-pincode-template.csv';
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
            <MapPin className="w-4 h-4 text-sky-600" />
            <span>PIN Code & Smart Shipping Management</span>
          </h3>
          <p className="text-[11px] text-slate-500">
            Manage serviceable Indian PIN codes, Normal Courier zone/weight rates, Bus Parcel routes, and Direct Company Delivery (₹0).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={async () => {
              try {
                const count = await seedStarterPincodes(adminUser);
                setFeedback({ type: 'success', text: `Loaded ${count} starter serviceable PIN codes.` });
              } catch (err: any) {
                setFeedback({ type: 'error', text: err.message });
              }
            }}
            className="px-3 py-2 rounded-xl bg-white hover:bg-amber-50 border border-amber-300 text-amber-800 text-xs font-bold flex items-center gap-1.5 shadow-sm"
          >
            <Sparkles className="w-3.5 h-3.5 text-amber-500" />
            <span>Seed Starter PINs</span>
          </button>

          <button
            type="button"
            onClick={() => setShowBulkModal(true)}
            className="px-3 py-2 rounded-xl bg-sky-500 hover:bg-sky-600 text-white text-xs font-bold flex items-center gap-1.5 shadow-sm"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>Bulk CSV Import</span>
          </button>
        </div>
      </div>

      {feedback && (
        <div
          className={`p-3 rounded-xl border text-xs flex items-center justify-between gap-2 ${
            feedback.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-red-50 border-red-200 text-red-700'
          }`}
        >
          <span className="flex items-center gap-2 font-medium">
            {feedback.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 shrink-0" />
            )}
            {feedback.text}
          </span>
          <button type="button" onClick={() => setFeedback(null)}>
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Global Zone Rates & Package Weight Config */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h4 className="text-xs font-extrabold uppercase tracking-wider text-sky-700 flex items-center gap-1.5">
              <Scale className="w-4 h-4 text-amber-500" /> Global Courier Zone Rates & Product Weight
            </h4>
            <p className="text-[11px] text-slate-500">
              Used when a PIN code uses standard zone pricing (`baseCharge + extraKg * perKgCharge`).
            </p>
          </div>

          <button
            type="button"
            disabled={savingRates}
            onClick={handleSaveGlobalRates}
            className="px-4 py-2 rounded-xl bg-sky-500 hover:bg-sky-600 disabled:opacity-50 text-white text-xs font-bold flex items-center gap-1.5 shadow-sm"
          >
            {savingRates ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
            <span>Save Zone Rates</span>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-slate-50 border border-slate-200 rounded-xl p-3 text-xs">
          <div>
            <label className="text-[11px] font-bold text-slate-700 block mb-1">
              Weight Per T-Shirt (kg)
            </label>
            <input
              type="number"
              min="0.05"
              step="0.05"
              value={rateConfig.unitWeightKg}
              onChange={(e) =>
                setRateConfig((prev) => ({
                  ...prev,
                  unitWeightKg: Math.max(0.05, Number(e.target.value) || 0.3),
                }))
              }
              className="w-full bg-white border border-slate-300 rounded-lg px-3 py-1.5 text-xs font-bold text-slate-900"
            />
          </div>
          <div>
            <label className="text-[11px] font-bold text-slate-700 block mb-1">
              Default Bus Parcel Rate (₹)
            </label>
            <input
              type="number"
              min="0"
              value={rateConfig.defaultBusRate}
              onChange={(e) =>
                setRateConfig((prev) => ({
                  ...prev,
                  defaultBusRate: Math.max(0, Number(e.target.value) || 0),
                }))
              }
              className="w-full bg-white border border-slate-300 rounded-lg px-3 py-1.5 text-xs font-bold text-slate-900"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5 text-xs">
          {DELIVERY_ZONES.map((zone) => {
            const spec = rateConfig.zoneRates[zone];
            return (
              <div key={zone} className="bg-slate-50 border border-slate-200 rounded-xl p-3 space-y-2">
                <p className="text-xs font-extrabold text-slate-900">{zone} Zone</p>
                <div>
                  <label className="text-[10px] font-semibold text-slate-500 block">Base Rate (₹)</label>
                  <input
                    type="number"
                    min="0"
                    value={spec.baseCharge}
                    onChange={(e) =>
                      setRateConfig((prev) => ({
                        ...prev,
                        zoneRates: {
                          ...prev.zoneRates,
                          [zone]: { ...spec, baseCharge: Math.max(0, Number(e.target.value) || 0) },
                        },
                      }))
                    }
                    className="w-full bg-white border border-slate-300 rounded-lg px-2 py-1 text-xs font-bold text-slate-900"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-semibold text-slate-500 block">Extra /kg (₹)</label>
                  <input
                    type="number"
                    min="0"
                    value={spec.perKgCharge}
                    onChange={(e) =>
                      setRateConfig((prev) => ({
                        ...prev,
                        zoneRates: {
                          ...prev.zoneRates,
                          [zone]: { ...spec, perKgCharge: Math.max(0, Number(e.target.value) || 0) },
                        },
                      }))
                    }
                    className="w-full bg-white border border-slate-300 rounded-lg px-2 py-1 text-xs font-bold text-slate-900"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-semibold text-slate-500 block">Est. Delivery Time</label>
                  <input
                    type="text"
                    value={spec.estimatedDays}
                    onChange={(e) =>
                      setRateConfig((prev) => ({
                        ...prev,
                        zoneRates: {
                          ...prev.zoneRates,
                          [zone]: { ...spec, estimatedDays: e.target.value },
                        },
                      }))
                    }
                    className="w-full bg-white border border-slate-300 rounded-lg px-2 py-1 text-[11px] text-slate-900"
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Add / Edit Single PIN Code Form */}
      <form
        onSubmit={handleSavePincode}
        className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 shadow-sm space-y-4 text-xs"
      >
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <h4 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
            {isEditing ? <Edit3 className="w-4 h-4 text-amber-500" /> : <Plus className="w-4 h-4 text-sky-500" />}
            <span>{isEditing ? `Edit PIN Code ${form.pincode}` : 'Add Serviceable PIN Code'}</span>
          </h4>
          {isEditing && (
            <button
              type="button"
              onClick={() => {
                setForm(emptyPincodeForm());
                setIsEditing(false);
              }}
              className="text-xs font-bold text-slate-500 hover:text-slate-900"
            >
              Cancel Edit
            </button>
          )}
        </div>

        {/* Location & Master Toggle */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 items-end">
          <div className="lg:col-span-2">
            <label className="text-[11px] font-bold text-slate-700 block mb-1">6-Digit Indian PIN Code *</label>
            <div className="flex gap-1.5">
              <input
                type="text"
                maxLength={6}
                required
                disabled={isEditing}
                value={form.pincode}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, pincode: e.target.value.replace(/\D/g, '') }))
                }
                placeholder="e.g. 600001"
                className="flex-1 bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-xs font-mono font-bold text-slate-900 disabled:opacity-60"
              />
              <button
                type="button"
                disabled={lookingUp || form.pincode.length !== 6}
                onClick={handleLookupPin}
                className="px-3 py-2 rounded-xl bg-sky-50 hover:bg-sky-100 border border-sky-200 text-sky-700 font-bold text-[11px] shrink-0 disabled:opacity-50"
              >
                {lookingUp ? 'Looking up...' : 'Auto-Fill'}
              </button>
            </div>
          </div>

          <div>
            <label className="text-[11px] font-bold text-slate-700 block mb-1">City *</label>
            <input
              type="text"
              required
              value={form.city}
              onChange={(e) => setForm((prev) => ({ ...prev, city: e.target.value }))}
              placeholder="Chennai"
              className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-900"
            />
          </div>

          <div>
            <label className="text-[11px] font-bold text-slate-700 block mb-1">District *</label>
            <input
              type="text"
              required
              value={form.district}
              onChange={(e) => setForm((prev) => ({ ...prev, district: e.target.value }))}
              placeholder="Chennai"
              className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-900"
            />
          </div>

          <div>
            <label className="text-[11px] font-bold text-slate-700 block mb-1">State *</label>
            <input
              type="text"
              required
              value={form.state}
              onChange={(e) => setForm((prev) => ({ ...prev, state: e.target.value }))}
              placeholder="Tamil Nadu"
              className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-900"
            />
          </div>

          <div>
            <label className="text-[11px] font-bold text-slate-700 block mb-1">Zone & Status</label>
            <div className="flex items-center gap-2">
              <select
                value={form.deliveryZone}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, deliveryZone: e.target.value as DeliveryZone }))
                }
                className="flex-1 bg-slate-50 border border-slate-300 rounded-xl px-2 py-2 text-xs font-semibold text-slate-900"
              >
                {DELIVERY_ZONES.map((z) => (
                  <option key={z} value={z}>
                    {z}
                  </option>
                ))}
              </select>
              <label className="flex items-center gap-1 text-[11px] font-bold text-slate-700 cursor-pointer shrink-0">
                <input
                  type="checkbox"
                  checked={form.isServiceable}
                  onChange={(e) => setForm((prev) => ({ ...prev, isServiceable: e.target.checked }))}
                  className="accent-sky-500 w-4 h-4"
                />
                <span>Active</span>
              </label>
            </div>
          </div>
        </div>

        {/* 3 Delivery Channel Configuration Cards */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          {/* Option A: Normal Courier */}
          <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="font-extrabold text-slate-900 flex items-center gap-1.5">
                <Truck className="w-4 h-4 text-sky-600" /> Option A: Normal Courier
              </span>
              <input
                type="checkbox"
                checked={form.normalCourier.enabled}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    normalCourier: { ...prev.normalCourier, enabled: e.target.checked },
                  }))
                }
                className="accent-sky-500 w-4 h-4 cursor-pointer"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="text-[10px] text-slate-500 font-semibold block">Base Rate Override (₹)</label>
                <input
                  type="number"
                  min="0"
                  placeholder="Zone default"
                  value={form.normalCourier.baseRate ?? ''}
                  onChange={(e) =>
                    setForm((prev) => ({
                      ...prev,
                      normalCourier: {
                        ...prev.normalCourier,
                        baseRate: e.target.value === '' ? undefined : Math.max(0, Number(e.target.value)),
                      },
                    }))
                  }
                  className="w-full bg-white border border-slate-300 rounded-lg px-2 py-1.5 text-xs text-slate-900"
                />
              </div>
              <div>
                <label className="text-[10px] text-slate-500 font-semibold block">Extra /kg Override (₹)</label>
                <input
                  type="number"
                  min="0"
                  placeholder="Zone default"
                  value={form.normalCourier.perKgRate ?? ''}
                  onChange={(e) =>
                    setForm((prev) => ({
                      ...prev,
                      normalCourier: {
                        ...prev.normalCourier,
                        perKgRate: e.target.value === '' ? undefined : Math.max(0, Number(e.target.value)),
                      },
                    }))
                  }
                  className="w-full bg-white border border-slate-300 rounded-lg px-2 py-1.5 text-xs text-slate-900"
                />
              </div>
              <div>
                <label className="text-[10px] text-slate-500 font-semibold block">Est. Delivery Time</label>
                <input
                  type="text"
                  value={form.normalCourier.estimatedDays}
                  onChange={(e) =>
                    setForm((prev) => ({
                      ...prev,
                      normalCourier: { ...prev.normalCourier, estimatedDays: e.target.value },
                    }))
                  }
                  placeholder="3-5 Business Days"
                  className="w-full bg-white border border-slate-300 rounded-lg px-2 py-1.5 text-xs text-slate-900"
                />
              </div>
              <div>
                <label className="text-[10px] text-slate-500 font-semibold block">Courier Company</label>
                <input
                  type="text"
                  value={form.normalCourier.courierCompany || ''}
                  onChange={(e) =>
                    setForm((prev) => ({
                      ...prev,
                      normalCourier: { ...prev.normalCourier, courierCompany: e.target.value },
                    }))
                  }
                  placeholder="DTDC / India Post"
                  className="w-full bg-white border border-slate-300 rounded-lg px-2 py-1.5 text-xs text-slate-900"
                />
              </div>
            </div>
          </div>

          {/* Option B: Bus Parcel */}
          <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="font-extrabold text-slate-900 flex items-center gap-1.5">
                <Bus className="w-4 h-4 text-amber-500" /> Option B: Bus Parcel
              </span>
              <input
                type="checkbox"
                checked={form.busParcel.enabled}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    busParcel: { ...prev.busParcel, enabled: e.target.checked },
                  }))
                }
                className="accent-amber-500 w-4 h-4 cursor-pointer"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="text-[10px] text-slate-500 font-semibold block">Bus Parcel Rate (₹)</label>
                <input
                  type="number"
                  min="0"
                  value={form.busParcel.rate ?? ''}
                  onChange={(e) =>
                    setForm((prev) => ({
                      ...prev,
                      busParcel: {
                        ...prev.busParcel,
                        rate: e.target.value === '' ? undefined : Math.max(0, Number(e.target.value)),
                      },
                    }))
                  }
                  placeholder="40"
                  className="w-full bg-white border border-slate-300 rounded-lg px-2 py-1.5 text-xs text-slate-900"
                />
              </div>
              <div>
                <label className="text-[10px] text-slate-500 font-semibold block">Est. Arrival Time</label>
                <input
                  type="text"
                  value={form.busParcel.estimatedArrival}
                  onChange={(e) =>
                    setForm((prev) => ({
                      ...prev,
                      busParcel: { ...prev.busParcel, estimatedArrival: e.target.value },
                    }))
                  }
                  placeholder="Next Morning"
                  className="w-full bg-white border border-slate-300 rounded-lg px-2 py-1.5 text-xs text-slate-900"
                />
              </div>
              <div>
                <label className="text-[10px] text-slate-500 font-semibold block">Bus Operator</label>
                <input
                  type="text"
                  value={form.busParcel.busOperator || ''}
                  onChange={(e) =>
                    setForm((prev) => ({
                      ...prev,
                      busParcel: { ...prev.busParcel, busOperator: e.target.value },
                    }))
                  }
                  placeholder="SETC / KPN Travels"
                  className="w-full bg-white border border-slate-300 rounded-lg px-2 py-1.5 text-xs text-slate-900"
                />
              </div>
              <div>
                <label className="text-[10px] text-slate-500 font-semibold block">Destination / Route</label>
                <input
                  type="text"
                  value={form.busParcel.routeName || ''}
                  onChange={(e) =>
                    setForm((prev) => ({
                      ...prev,
                      busParcel: { ...prev.busParcel, routeName: e.target.value },
                    }))
                  }
                  placeholder="Chennai - Madurai"
                  className="w-full bg-white border border-slate-300 rounded-lg px-2 py-1.5 text-xs text-slate-900"
                />
              </div>
            </div>
          </div>

          {/* Option C: Direct Company Delivery */}
          <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="font-extrabold text-slate-900 flex items-center gap-1.5">
                <Building2 className="w-4 h-4 text-emerald-600" /> Option C: Direct Delivery
              </span>
              <input
                type="checkbox"
                checked={form.directDelivery.enabled}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    directDelivery: { ...prev.directDelivery, enabled: e.target.checked },
                  }))
                }
                className="accent-emerald-600 w-4 h-4 cursor-pointer"
              />
            </div>

            <div className="bg-emerald-50 border border-emerald-200 rounded-lg p-2 text-[11px] font-bold text-emerald-800">
              Shipping Charge: ₹0 (Locked Always Free for eligible PINs)
            </div>

            <div>
              <label className="text-[10px] text-slate-500 font-semibold block">Est. Direct Delivery Time</label>
              <input
                type="text"
                value={form.directDelivery.estimatedDays}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    directDelivery: { ...prev.directDelivery, estimatedDays: e.target.value },
                  }))
                }
                placeholder="Same / Next Day"
                className="w-full bg-white border border-slate-300 rounded-lg px-2 py-1.5 text-xs text-slate-900"
              />
            </div>
          </div>
        </div>

        <button
          type="submit"
          disabled={savingPin}
          className="w-full bg-sky-500 hover:bg-sky-600 disabled:opacity-50 text-white font-bold py-2.5 px-6 rounded-xl text-xs flex items-center justify-center gap-2 shadow-sm"
        >
          {savingPin ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
          <span>{isEditing ? `Update PIN Code ${form.pincode}` : 'Save Serviceable PIN Code'}</span>
        </button>
      </form>

      {/* Configured PIN Codes List */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 shadow-sm space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-700">
            Serviceable PIN Codes Directory ({pincodes.length})
          </h4>
          <div className="relative">
            <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Filter PIN, City, District..."
              className="bg-slate-50 border border-slate-300 rounded-xl pl-8 pr-3 py-1.5 text-xs text-slate-900 w-56"
            />
          </div>
        </div>

        {loading ? (
          <div className="py-8 text-center text-xs text-slate-500">Loading PIN codes...</div>
        ) : filteredPincodes.length === 0 ? (
          <div className="py-8 text-center text-xs text-slate-500 bg-slate-50 border border-slate-200 rounded-xl">
            No serviceable PIN codes configured yet. Add one above or click <strong>Seed Starter PINs</strong> / <strong>Bulk CSV Import</strong>.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[10px] uppercase font-extrabold text-slate-600">
                  <th className="py-2.5 px-3">PIN Code</th>
                  <th className="py-2.5 px-3">Location</th>
                  <th className="py-2.5 px-3">Zone</th>
                  <th className="py-2.5 px-3">Normal Courier</th>
                  <th className="py-2.5 px-3">Bus Parcel</th>
                  <th className="py-2.5 px-3">Direct Delivery</th>
                  <th className="py-2.5 px-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredPincodes.map((pin) => (
                  <tr key={pin.pincode} className={`hover:bg-slate-50 ${!pin.isServiceable ? 'opacity-60' : ''}`}>
                    <td className="py-2.5 px-3 font-mono font-bold text-sky-700">
                      {pin.pincode}
                      {!pin.isServiceable && (
                        <span className="ml-1.5 px-1.5 py-0.2 rounded bg-red-50 border border-red-200 text-[9px] text-red-700 font-sans">
                          Paused
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 px-3">
                      <p className="font-bold text-slate-900">{pin.city}</p>
                      <p className="text-[10px] text-slate-500">
                        {pin.district}, {pin.state}
                      </p>
                    </td>
                    <td className="py-2.5 px-3 font-semibold text-slate-700">{pin.deliveryZone}</td>
                    <td className="py-2.5 px-3">
                      {pin.normalCourier?.enabled ? (
                        <span className="px-2 py-0.5 rounded bg-sky-50 border border-sky-200 text-sky-700 font-bold text-[10px]">
                          On ({pin.normalCourier.baseRate !== undefined ? `₹${pin.normalCourier.baseRate}` : 'Zone'})
                        </span>
                      ) : (
                        <span className="text-slate-400 text-[10px]">Off</span>
                      )}
                    </td>
                    <td className="py-2.5 px-3">
                      {pin.busParcel?.enabled ? (
                        <span className="px-2 py-0.5 rounded bg-amber-50 border border-amber-200 text-amber-800 font-bold text-[10px]">
                          ₹{pin.busParcel.rate ?? rateConfig.defaultBusRate}
                        </span>
                      ) : (
                        <span className="text-slate-400 text-[10px]">Off</span>
                      )}
                    </td>
                    <td className="py-2.5 px-3">
                      {pin.directDelivery?.enabled ? (
                        <span className="px-2 py-0.5 rounded bg-emerald-50 border border-emerald-200 text-emerald-700 font-bold text-[10px]">
                          ₹0 Free
                        </span>
                      ) : (
                        <span className="text-slate-400 text-[10px]">Off</span>
                      )}
                    </td>
                    <td className="py-2.5 px-3 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => {
                          setForm({ ...emptyPincodeForm(), ...pin });
                          setIsEditing(true);
                        }}
                        className="p-1.5 rounded-lg bg-sky-50 hover:bg-sky-100 text-sky-700 mr-1.5"
                        title="Edit PIN Code"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeletePin(pin.pincode)}
                        className="p-1.5 rounded-lg bg-red-50 hover:bg-red-100 text-red-600"
                        title="Remove PIN Code"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Bulk CSV Import Modal */}
      {showBulkModal && (
        <div
          className="fixed inset-0 z-[70] bg-slate-900/70 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setShowBulkModal(false)}
        >
          <div
            className="bg-white border border-slate-200 rounded-2xl max-w-2xl w-full p-5 shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h4 className="text-sm font-extrabold text-slate-900">Bulk Import Serviceable PIN Codes (CSV)</h4>
              <button type="button" onClick={() => setShowBulkModal(false)}>
                <X className="w-4 h-4 text-slate-500" />
              </button>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-50 border border-slate-200 rounded-xl p-3 text-xs">
              <label className="cursor-pointer inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-sky-500 hover:bg-sky-600 text-white font-bold">
                <Upload className="w-3.5 h-3.5" />
                <span>Choose .CSV File</span>
                <input
                  type="file"
                  accept=".csv,text/csv"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (!f) return;
                    const reader = new FileReader();
                    reader.onload = () => setCsvText(String(reader.result || ''));
                    reader.readAsText(f);
                  }}
                />
              </label>

              <button
                type="button"
                onClick={handleDownloadCsvTemplate}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-slate-300 text-slate-700 hover:bg-slate-100 font-bold"
              >
                <Download className="w-3.5 h-3.5 text-sky-600" />
                <span>Download CSV Template</span>
              </button>
            </div>

            <textarea
              rows={7}
              value={csvText}
              onChange={(e) => setCsvText(e.target.value)}
              placeholder={SAMPLE_PINCODE_CSV_TEMPLATE}
              className="w-full bg-slate-50 border border-slate-300 rounded-xl p-3 text-[11px] font-mono text-slate-900 focus:outline-none focus:border-sky-500"
            />

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowBulkModal(false)}
                className="px-4 py-2 rounded-xl bg-slate-100 text-slate-700 text-xs font-bold"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={importingCsv || !csvText.trim()}
                onClick={handleBulkImport}
                className="px-4 py-2 rounded-xl bg-sky-500 hover:bg-sky-600 disabled:opacity-50 text-white text-xs font-bold"
              >
                {importingCsv ? 'Importing...' : 'Import PIN Codes'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
