import React, { useState, useEffect } from 'react';
import { MockupBackground, SiteSettings } from '../types';
import {
  getSiteSettings,
  updateSiteSettings,
  uploadSiteLogo,
  uploadPaymentQrCode,
  subscribeToBackgrounds,
} from '../services/firebaseGalleryService';
import { DEFAULT_TSHIRT_UNIT_PRICE } from '../utils/shippingEngine';
import { Image as ImageIcon, QrCode, Save, Loader2, IndianRupee } from 'lucide-react';

const DEFAULT_GARMENT_BLANKS: Array<{ id: string; name: string }> = [
  { id: 'blank-black-tee', name: 'Jet Black Blank Tee' },
  { id: 'blank-white-tee', name: 'Optic White Blank Tee' },
  { id: 'blank-charcoal-tee', name: 'Charcoal Heather Tee' },
  { id: 'blank-navy-tee', name: 'Midnight Navy Tee' },
  { id: 'blank-red-tee', name: 'Crimson Studio Tee' },
];

export const AdminSettingsTab: React.FC = () => {
  const [settings, setSettings] = useState<SiteSettings>({});
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [logoFile, setLogoFile] = useState<File | null>(null);
  const [qrFile, setQrFile] = useState<File | null>(null);

  const [siteName, setSiteName] = useState('');
  const [defaultTShirtPrice, setDefaultTShirtPrice] = useState<string>(
    String(DEFAULT_TSHIRT_UNIT_PRICE)
  );
  const [garmentPrices, setGarmentPrices] = useState<Record<string, string>>({});
  const [customBackgrounds, setCustomBackgrounds] = useState<MockupBackground[]>([]);

  useEffect(() => {
    const fetchSettings = async () => {
      const data = await getSiteSettings();
      if (data) {
        setSettings(data);
        setSiteName(data.siteName || '');
        setDefaultTShirtPrice(
          String(
            typeof data.defaultTShirtPrice === 'number' && data.defaultTShirtPrice > 0
              ? data.defaultTShirtPrice
              : DEFAULT_TSHIRT_UNIT_PRICE
          )
        );
        const mappedPrices: Record<string, string> = {};
        if (data.garmentPrices) {
          Object.entries(data.garmentPrices).forEach(([k, v]) => {
            if (typeof v === 'number' && v > 0) mappedPrices[k] = String(v);
          });
        }
        setGarmentPrices(mappedPrices);
      }
      setIsLoading(false);
    };
    fetchSettings();

    const unsubBgs = subscribeToBackgrounds((bgs) => {
      setCustomBackgrounds(bgs);
    });
    return () => unsubBgs();
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    try {
      let finalLogoUrl = settings.logoUrl;
      let finalLogoPath = settings.logoStoragePath;
      let finalQrUrl = settings.qrCodeUrl;
      let finalQrPath = settings.qrCodeStoragePath;

      if (logoFile) {
        const res = await uploadSiteLogo(logoFile);
        finalLogoUrl = res.url;
        finalLogoPath = res.storagePath;
      }

      if (qrFile) {
        const res = await uploadPaymentQrCode(qrFile);
        finalQrUrl = res.url;
        finalQrPath = res.storagePath;
      }

      const parsedDefault = Number(defaultTShirtPrice);
      const validDefaultPrice =
        Number.isFinite(parsedDefault) && parsedDefault > 0
          ? Math.round(parsedDefault * 100) / 100
          : DEFAULT_TSHIRT_UNIT_PRICE;

      const cleanGarmentPrices: Record<string, number> = {};
      Object.entries(garmentPrices).forEach(([k, v]) => {
        const num = Number(v);
        if (Number.isFinite(num) && num > 0) {
          cleanGarmentPrices[k] = Math.round(num * 100) / 100;
        }
      });

      const newSettings: SiteSettings = {
        siteName,
        logoUrl: finalLogoUrl,
        logoStoragePath: finalLogoPath,
        qrCodeUrl: finalQrUrl,
        qrCodeStoragePath: finalQrPath,
        defaultTShirtPrice: validDefaultPrice,
        garmentPrices: cleanGarmentPrices,
      };

      await updateSiteSettings(newSettings);
      setSettings(newSettings);
      setLogoFile(null);
      setQrFile(null);
      alert('Settings, T-Shirt Pricing & Payment QR Code saved successfully!');
    } catch (err) {
      console.error(err);
      alert('Failed to save settings.');
    } finally {
      setIsSaving(false);
    }
  };

  if (isLoading) {
    return <div className="p-8 text-center text-slate-500">Loading settings...</div>;
  }

  return (
    <div className="max-w-2xl animate-in fade-in zoom-in duration-200">
      <div className="bg-slate-50 border border-slate-200 rounded-2xl p-6 shadow-sm space-y-6">
        <h3 className="text-lg font-bold text-slate-900">Site Branding & Payment QR Settings</h3>
        
        <form onSubmit={handleSave} className="space-y-6">
          
          {/* Logo Upload */}
          <div>
            <label className="block text-sm font-semibold text-slate-700 mb-2">Main Application Logo</label>
            <div className="flex items-center gap-4">
              <div className="w-20 h-20 rounded-xl bg-slate-200 flex items-center justify-center overflow-hidden border border-slate-300">
                {logoFile ? (
                  <img src={URL.createObjectURL(logoFile)} alt="Preview" className="w-full h-full object-contain" />
                ) : settings.logoUrl ? (
                  <img src={settings.logoUrl} alt="Current Logo" className="w-full h-full object-contain p-1" />
                ) : (
                  <ImageIcon className="w-8 h-8 text-slate-400" />
                )}
              </div>
              <div className="flex-1">
                <label className="inline-flex cursor-pointer items-center gap-2 bg-white border border-slate-300 rounded-lg px-4 py-2 hover:bg-sky-50 transition-colors text-sm font-semibold text-slate-700">
                  <ImageIcon className="w-4 h-4 text-sky-500" />
                  <span>Choose New Logo</span>
                  <input type="file" className="hidden" accept="image/png, image/jpeg, image/svg+xml" onChange={(e) => e.target.files?.[0] && setLogoFile(e.target.files[0])} />
                </label>
                <p className="text-xs text-slate-500 mt-2">Recommended: Transparent PNG, square aspect ratio.</p>
              </div>
            </div>
          </div>

          {/* Payment QR Code Upload */}
          <div className="border-t border-slate-200 pt-6">
            <label className="block text-sm font-semibold text-slate-700 mb-2">Payment UPI / Bank QR Code</label>
            <div className="flex items-center gap-4">
              <div className="w-24 h-24 rounded-xl bg-white flex items-center justify-center overflow-hidden border border-slate-300 p-1.5 shadow-sm">
                {qrFile ? (
                  <img src={URL.createObjectURL(qrFile)} alt="QR Preview" className="w-full h-full object-contain" />
                ) : settings.qrCodeUrl ? (
                  <img src={settings.qrCodeUrl} alt="Current QR Code" className="w-full h-full object-contain" />
                ) : (
                  <QrCode className="w-10 h-10 text-slate-400" />
                )}
              </div>
              <div className="flex-1">
                <label className="inline-flex cursor-pointer items-center gap-2 bg-white border border-slate-300 rounded-lg px-4 py-2 hover:bg-sky-50 transition-colors text-sm font-semibold text-slate-700">
                  <QrCode className="w-4 h-4 text-sky-500" />
                  <span>Upload Admin Payment QR</span>
                  <input type="file" className="hidden" accept="image/png, image/jpeg, image/jpg" onChange={(e) => e.target.files?.[0] && setQrFile(e.target.files[0])} />
                </label>
                <p className="text-xs text-slate-500 mt-2">Customers scan this QR code during checkout to complete payments.</p>
              </div>
            </div>
          </div>

          {/* Site Name */}
          <div className="border-t border-slate-200 pt-6">
            <label className="block text-sm font-semibold text-slate-700 mb-2">Application Title</label>
            <input 
              type="text" 
              value={siteName} 
              onChange={e => setSiteName(e.target.value)}
              className="w-full bg-white border border-slate-300 rounded-lg px-4 py-2.5 text-slate-900 focus:border-sky-500 outline-none"
              placeholder="e.g., NextPrinters VAULT"
            />
          </div>

          {/* T-Shirt Pricing Configuration */}
          <div className="border-t border-slate-200 pt-6 space-y-4">
            <div className="flex items-center gap-2">
              <div className="p-2 rounded-lg bg-amber-50 border border-amber-200 text-amber-600">
                <IndianRupee className="w-4 h-4" />
              </div>
              <div>
                <h4 className="text-sm font-bold text-slate-900">T-Shirt Pricing Management (₹ INR)</h4>
                <p className="text-xs text-slate-500">
                  Set the site-wide default T-shirt price and optional per-garment-blank overrides. Artwork-specific prices can also be set inside the Artwork Vault tab.
                </p>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Default Custom T-Shirt Unit Price (₹)
              </label>
              <input
                type="number"
                min={1}
                step="1"
                value={defaultTShirtPrice}
                onChange={(e) => setDefaultTShirtPrice(e.target.value)}
                className="w-full sm:w-56 bg-white border border-slate-300 rounded-lg px-3.5 py-2 text-sm font-bold text-slate-900 focus:border-sky-500 outline-none"
                placeholder="499"
              />
            </div>

            <div className="space-y-2">
              <p className="text-xs font-semibold text-slate-700">Per-Garment Blank Price Overrides (Optional)</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {[
                  ...DEFAULT_GARMENT_BLANKS,
                  ...customBackgrounds.map((bg) => ({ id: bg.id, name: bg.name })),
                ].map((garment) => (
                  <div
                    key={garment.id}
                    className="flex items-center justify-between gap-2 bg-white border border-slate-200 rounded-xl px-3 py-2"
                  >
                    <span className="text-xs font-semibold text-slate-700 truncate">{garment.name}</span>
                    <div className="flex items-center border border-slate-200 rounded-lg px-2 py-1 bg-slate-50 focus-within:border-sky-500 shrink-0">
                      <span className="text-xs font-bold text-slate-500 mr-1">₹</span>
                      <input
                        type="number"
                        min={1}
                        step="1"
                        value={garmentPrices[garment.id] ?? ''}
                        onChange={(e) =>
                          setGarmentPrices((prev) => ({
                            ...prev,
                            [garment.id]: e.target.value,
                          }))
                        }
                        placeholder={defaultTShirtPrice || '499'}
                        className="w-16 text-xs font-bold text-slate-900 bg-transparent focus:outline-none"
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Submit */}
          <button 
            type="submit" 
            disabled={isSaving}
            className="w-full bg-sky-500 hover:bg-sky-600 disabled:opacity-50 text-white font-bold py-3 px-6 rounded-lg transition-colors flex items-center justify-center gap-2"
          >
            {isSaving ? <Loader2 className="w-5 h-5 animate-spin" /> : <Save className="w-5 h-5" />}
            <span>{isSaving ? 'Saving...' : 'Save Settings & Payment QR'}</span>
          </button>
        </form>
      </div>
    </div>
  );
};
