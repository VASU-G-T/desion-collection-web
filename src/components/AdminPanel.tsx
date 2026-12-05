import React, { useState, useRef, useEffect } from 'react';
import { Category, PrintSpec, ImageItem, AdminUser, MockupBackground } from '../types';
import {
  uploadImageFile,
  validateImageFile,
  deleteImage,
  updateImageMetadata,
  subscribeToOrders,
  getEffectivePaymentStatus,
  uploadAdditionalDesignImage,
  removeAdditionalDesignImage,
} from '../services/firebaseGalleryService';
import {
  X,
  UploadCloud,
  Layers,
  CheckCircle2,
  AlertTriangle,
  Trash2,
  FileImage,
  ShieldCheck,
  Lock,
  Tag,
  Settings,
  ShoppingBag,
  CreditCard,
  Truck,
  MapPin,
  Save,
  MessageSquare,
  Images,
  Plus,
} from 'lucide-react';
import { AdminOffersTab } from './AdminOffersTab';
import { AdminSettingsTab } from './AdminSettingsTab';
import { AdminOrdersTab } from './AdminOrdersTab';
import { AdminPaymentsTab } from './AdminPaymentsTab';
import { AdminCourierTab } from './AdminCourierTab';
import { AdminPincodeTab } from './AdminPincodeTab';
import { AdminReviewsTab } from './AdminReviewsTab';

interface AdminPanelProps {
  isOpen: boolean;
  onClose: () => void;
  images: ImageItem[];
  customBackgrounds?: MockupBackground[];
  adminUser: AdminUser | null;
  onOpenLogin: () => void;
  initialCategory?: Category;
}

type AdminTab = 'orders' | 'payments' | 'courier' | 'pincodes' | 'artwork' | 'reviews' | 'offers' | 'settings';

export const AdminPanel: React.FC<AdminPanelProps> = ({
  isOpen,
  onClose,
  images,
  customBackgrounds = [],
  adminUser,
  onOpenLogin,
  initialCategory = 'T-Shirt',
}) => {
  const [file, setFile] = useState<File | null>(null);
  const [dragActive, setDragActive] = useState(false);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<Category>(initialCategory);
  const [activeTab, setActiveTab] = useState<AdminTab>('orders');
  const [focusedOrderId, setFocusedOrderId] = useState<string | null>(null);
  const [pendingOrderBadge, setPendingOrderBadge] = useState(0);
  const [pendingPaymentBadge, setPendingPaymentBadge] = useState(0);

  // Update category if initialCategory changes
  useEffect(() => {
    if (initialCategory) {
      setCategory(initialCategory);
    }
  }, [initialCategory, isOpen]);

  // Live sidebar notification badges for orders & payment verification
  useEffect(() => {
    if (!isOpen || !adminUser) return;
    const unsub = subscribeToOrders((orders) => {
      setPendingOrderBadge(
        orders.filter((o) => o.status === 'Pending' || o.status === 'Payment Verification').length
      );
      setPendingPaymentBadge(
        orders.filter((o) => {
          const ps = getEffectivePaymentStatus(o);
          return ps === 'Screenshot Uploaded' || ps === 'Under Verification';
        }).length
      );
    });
    return () => unsub();
  }, [isOpen, adminUser]);

  const [description, setDescription] = useState('');
  const [author, setAuthor] = useState('NextPrinters Studio');
  const [tagsInput, setTagsInput] = useState('ScreenPrint, Apparel, Vintage');
  const [tshirtPrice, setTshirtPrice] = useState('');
  const [priceDrafts, setPriceDrafts] = useState<Record<string, string>>({});
  const [savingPriceId, setSavingPriceId] = useState<string | null>(null);
  const [expandedGalleryId, setExpandedGalleryId] = useState<string | null>(null);
  const [galleryLabel, setGalleryLabel] = useState<string>('Front View Mockup');
  const [uploadingGalleryForId, setUploadingGalleryForId] = useState<string | null>(null);

  // Print Spec State
  const [printMethod, setPrintMethod] = useState<PrintSpec['method']>('Screen Printing');
  const [colorWay, setColorWay] = useState('CMYK / 4-Color Process');
  const [material, setMaterial] = useState('100% Combed Ringspun Cotton');
  const [printLocation, setPrintLocation] = useState<PrintSpec['printLocation']>('Front Chest');
  const [dpi, setDpi] = useState<number>(300);

  // Status & Progress
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  if (!isOpen) return null;

  if (!adminUser) {
    return (
      <div className="fixed inset-0 z-50 bg-slate-50/90 backdrop-blur-md flex items-center justify-center p-4">
        <div className="relative w-full max-w-md bg-white border border-slate-200 rounded-2xl shadow-2xl p-6 text-center space-y-4">
          <button
            onClick={onClose}
            className="absolute top-4 right-4 p-1.5 text-slate-400 hover:text-slate-900 bg-slate-100 rounded-lg transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
          <div className="w-12 h-12 bg-sky-50 text-sky-600 rounded-xl border border-sky-200 flex items-center justify-center mx-auto">
            <Lock className="w-6 h-6" />
          </div>
          <h2 className="text-lg font-bold text-slate-900">Admin Authentication Required</h2>
          <p className="text-xs text-slate-500">
            Only authenticated administrators can access Order Management, Payment Verification, Courier Dispatch, and Artwork Vault controls.
          </p>
          <button
            onClick={() => {
              onClose();
              onOpenLogin();
            }}
            className="w-full bg-sky-500 hover:bg-sky-600 text-white font-bold py-2.5 rounded-xl text-xs transition-colors shadow-lg shadow-sky-500/20"
          >
            Sign In as Admin
          </button>
        </div>
      </div>
    );
  }

  const handleFileSelect = (selectedFile: File) => {
    setErrorMessage(null);
    setSuccessMessage(null);
    const validation = validateImageFile(selectedFile);
    if (!validation.valid) {
      setErrorMessage(validation.error || 'Invalid file');
      setFile(null);
      return;
    }
    setFile(selectedFile);
    if (!title) {
      const nameWithoutExt = selectedFile.name.replace(/\.[^/.]+$/, '').replace(/[-_]/g, ' ');
      setTitle(nameWithoutExt.charAt(0).toUpperCase() + nameWithoutExt.slice(1));
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragActive(false);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      handleFileSelect(e.dataTransfer.files[0]);
    }
  };

  const handleUploadSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!file) {
      setErrorMessage('Please select an artwork file to upload.');
      return;
    }

    try {
      setUploading(true);
      setErrorMessage(null);
      setSuccessMessage(null);
      setProgress(10);

      const tags = tagsInput
        .split(',')
        .map((t) => t.trim().replace(/^#/, ''))
        .filter(Boolean);

      const printSpec: PrintSpec = {
        method: printMethod,
        colorWay,
        material,
        printLocation,
        dpi: Number(dpi) || 300,
      };

      const parsedPrice = tshirtPrice.trim() ? Number(tshirtPrice) : undefined;
      const validPrice =
        parsedPrice !== undefined && Number.isFinite(parsedPrice) && parsedPrice > 0
          ? Math.round(parsedPrice * 100) / 100
          : undefined;

      await uploadImageFile(
        file,
        {
          title: title.trim() || 'Untitled Artwork',
          category,
          description: description.trim(),
          author: author.trim() || 'NextPrinters Studio',
          tags,
          printSpec,
          ...(validPrice !== undefined ? { price: validPrice } : {}),
        },
        (p) => setProgress(p)
      );

      setSuccessMessage(`"${title || file.name}" uploaded successfully to Firebase Storage & Firestore!`);
      setFile(null);
      setTitle('');
      setDescription('');
      setTshirtPrice('');
      setProgress(0);
      if (fileInputRef.current) fileInputRef.current.value = '';
    } catch (err: any) {
      console.error('Upload Error:', err);
      setErrorMessage(err.message || 'Failed to upload artwork to Firebase.');
    } finally {
      setUploading(false);
    }
  };

  const handleDeleteArtwork = async (item: ImageItem) => {
    if (confirm(`Permanently remove "${item.title}" from Firebase Storage and Firestore?`)) {
      try {
        await deleteImage(item.id, item.storagePath);
        setSuccessMessage(`Removed "${item.title}".`);
      } catch (err: any) {
        setErrorMessage(`Delete failed: ${err.message}`);
      }
    }
  };

  const handleSaveArtworkPrice = async (item: ImageItem) => {
    const raw = (priceDrafts[item.id] ?? (item.price !== undefined ? String(item.price) : '')).trim();
    const parsed = raw === '' ? undefined : Number(raw);
    if (raw !== '' && (!Number.isFinite(parsed) || (parsed as number) <= 0)) {
      setErrorMessage('Please enter a valid positive ₹ price or leave blank to use default.');
      return;
    }
    try {
      setSavingPriceId(item.id);
      setErrorMessage(null);
      await updateImageMetadata(item.id, {
        price: parsed !== undefined ? Math.round(parsed * 100) / 100 : undefined,
      });
      setSuccessMessage(
        parsed !== undefined
          ? `Updated T-shirt price for "${item.title}" to ₹${Math.round(parsed * 100) / 100}.`
          : `Cleared custom price override for "${item.title}" (uses default/garment rate).`
      );
    } catch (err: any) {
      setErrorMessage(`Price update failed: ${err.message}`);
    } finally {
      setSavingPriceId(null);
    }
  };

  const sidebarItems: Array<{
    id: AdminTab;
    label: string;
    icon: React.FC<{ className?: string }>;
    badge?: number;
  }> = [
    { id: 'orders', label: 'Order Management', icon: ShoppingBag, badge: pendingOrderBadge },
    { id: 'payments', label: 'Payment Verification', icon: CreditCard, badge: pendingPaymentBadge },
    { id: 'courier', label: 'Courier & Delivery', icon: Truck },
    { id: 'pincodes', label: 'PIN Code & Shipping', icon: MapPin },
    { id: 'artwork', label: 'Artwork Vault', icon: UploadCloud },
    { id: 'reviews', label: 'Customer Reviews', icon: MessageSquare },
    { id: 'offers', label: 'Manage Offers', icon: Tag },
    { id: 'settings', label: 'Site Branding & QR', icon: Settings },
  ];

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4 lg:p-6 overflow-y-auto">
      <div
        className="relative w-full max-w-7xl bg-white border border-slate-200 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[94vh] my-auto"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="bg-slate-50 px-5 sm:px-6 py-4 border-b border-slate-200 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-sky-50 text-sky-600 rounded-xl border border-sky-200">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-extrabold text-slate-900">
                NextPrinters Admin Control Portal
              </h2>
              <p className="text-xs text-slate-500">
                Order Management, Payment Verification, Courier Dispatch & Vault Content
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 text-slate-500 hover:text-slate-900 bg-white hover:bg-slate-100 border border-slate-200 rounded-xl transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Mobile / Tablet Horizontal Sidebar Tabs */}
        <div className="flex lg:hidden items-center gap-1.5 px-4 py-2.5 border-b border-slate-200 bg-white overflow-x-auto shrink-0">
          {sidebarItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => {
                  setActiveTab(item.id);
                  if (item.id !== 'payments' && item.id !== 'courier') setFocusedOrderId(null);
                }}
                className={`px-3 py-2 text-xs font-bold rounded-xl transition-colors flex items-center gap-1.5 whitespace-nowrap ${
                  active
                    ? 'bg-sky-500 text-white shadow-sm'
                    : 'bg-slate-50 text-slate-600 hover:bg-slate-100 border border-slate-200'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{item.label}</span>
                {item.badge !== undefined && item.badge > 0 && (
                  <span
                    className={`px-1.5 py-0.2 rounded-full text-[10px] font-extrabold ${
                      active ? 'bg-white text-sky-600' : 'bg-teal-600 text-white'
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Main Workspace: Desktop Left Sidebar + Content Area */}
        <div className="flex flex-1 min-h-0 overflow-hidden">
          {/* Desktop Admin Sidebar */}
          <aside className="hidden lg:flex flex-col w-60 bg-slate-50 border-r border-slate-200 p-3.5 space-y-1.5 shrink-0 overflow-y-auto">
            <p className="px-3 pt-1 pb-2 text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
              Admin Navigation
            </p>
            {sidebarItems.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => {
                    setActiveTab(item.id);
                    if (item.id !== 'payments' && item.id !== 'courier') setFocusedOrderId(null);
                  }}
                  className={`w-full px-3.5 py-2.5 rounded-xl text-xs font-bold transition-all flex items-center justify-between gap-2 ${
                    active
                      ? 'bg-sky-500 text-white shadow-md shadow-sky-500/20'
                      : 'text-slate-700 hover:bg-white hover:text-sky-600 border border-transparent hover:border-slate-200'
                  }`}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-white' : 'text-teal-600'}`} />
                    <span className="truncate">{item.label}</span>
                  </span>
                  {item.badge !== undefined && item.badge > 0 && (
                    <span
                      className={`px-1.5 py-0.5 rounded-full text-[10px] font-extrabold shrink-0 ${
                        active ? 'bg-white text-sky-600' : 'bg-teal-600 text-white'
                      }`}
                    >
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </aside>

          {/* Content Scroll Area */}
          <div className="flex-1 p-4 sm:p-6 overflow-y-auto space-y-6 bg-white">
            {activeTab === 'orders' && (
              <AdminOrdersTab
                adminUser={adminUser}
                onNavigateToPayment={(orderId) => {
                  setFocusedOrderId(orderId);
                  setActiveTab('payments');
                }}
                onNavigateToCourier={(orderId) => {
                  setFocusedOrderId(orderId);
                  setActiveTab('courier');
                }}
              />
            )}
            {activeTab === 'payments' && (
              <AdminPaymentsTab
                adminUser={adminUser}
                focusedOrderId={focusedOrderId}
                onClearFocus={() => setFocusedOrderId(null)}
              />
            )}
            {activeTab === 'courier' && (
              <AdminCourierTab
                adminUser={adminUser}
                focusedOrderId={focusedOrderId}
                onClearFocus={() => setFocusedOrderId(null)}
              />
            )}
            {activeTab === 'pincodes' && <AdminPincodeTab adminUser={adminUser} />}
            {activeTab === 'reviews' && <AdminReviewsTab adminUser={adminUser} />}
            {activeTab === 'offers' && <AdminOffersTab />}
            {activeTab === 'settings' && <AdminSettingsTab />}

            {activeTab === 'artwork' && (
              <>
                {/* Notification Messages */}
          {errorMessage && (
            <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs flex items-center gap-2.5">
              <AlertTriangle className="w-4 h-4 text-red-500 shrink-0" />
              <span>{errorMessage}</span>
            </div>
          )}

          {successMessage && (
            <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex items-center gap-2.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>{successMessage}</span>
            </div>
          )}

          {/* Upload Form */}
          <form onSubmit={handleUploadSubmit} className="space-y-6">
            
            {/* File Dropzone */}
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragActive(true);
              }}
              onDragLeave={() => setDragActive(false)}
              onDrop={handleDrop}
              onClick={() => fileInputRef.current?.click()}
              className={`border-2 border-dashed rounded-2xl p-6 text-center cursor-pointer transition-all ${
                dragActive
                  ? 'border-sky-400 bg-sky-500/10'
                  : file
                  ? 'border-emerald-500/60 bg-emerald-950/20'
                  : 'border-slate-300/80 hover:border-sky-500/50 bg-slate-50/60'
              }`}
            >
              <input
                ref={fileInputRef}
                type="file"
                accept="image/png, image/jpeg, image/jpg, image/webp"
                className="hidden"
                onChange={(e) => {
                  if (e.target.files && e.target.files[0]) {
                    handleFileSelect(e.target.files[0]);
                  }
                }}
              />

              {file ? (
                <div className="flex items-center justify-center gap-3">
                  <FileImage className="w-8 h-8 text-emerald-400 shrink-0" />
                  <div className="text-left">
                    <p className="text-sm font-bold text-emerald-300">{file.name}</p>
                    <p className="text-xs text-slate-400">
                      {(file.size / (1024 * 1024)).toFixed(2)} MB • {file.type}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setFile(null);
                    }}
                    className="ml-auto text-xs text-slate-400 hover:text-red-400 p-1"
                  >
                    Remove
                  </button>
                </div>
              ) : (
                <div className="space-y-2">
                  <UploadCloud className="w-10 h-10 text-sky-400 mx-auto" />
                  <p className="text-sm font-bold text-slate-800">
                    Drag and drop your print artwork here, or <span className="text-sky-400 underline">browse</span>
                  </p>
                  <p className="text-xs text-slate-400">
                    Supported formats: PNG, JPG, JPEG, WEBP • Max file size: <strong className="text-slate-800">500 MB</strong>
                  </p>
                </div>
              )}
            </div>

            {/* Metadata Fields */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="text-xs font-semibold text-slate-700 block mb-1">Artwork Title *</label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Cyberpunk Neon Skull"
                  required
                  className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-xs text-slate-800 focus:outline-none focus:border-sky-500"
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-700 block mb-1">Collection Category</label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as Category)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-xs text-slate-800 focus:outline-none focus:border-sky-500 cursor-pointer"
                >
                  <option value="T-Shirt">T-Shirt</option>
                  <option value="Design">Design</option>
                </select>
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-700 block mb-1">Designer / Studio</label>
                <input
                  type="text"
                  value={author}
                  onChange={(e) => setAuthor(e.target.value)}
                  placeholder="NextPrinters Studio"
                  className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-xs text-slate-800 focus:outline-none focus:border-sky-500"
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-700 block mb-1">Search Tags (Comma separated)</label>
                <input
                  type="text"
                  value={tagsInput}
                  onChange={(e) => setTagsInput(e.target.value)}
                  placeholder="Vintage, Streetwear, Vector"
                  className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-xs text-slate-800 focus:outline-none focus:border-sky-500"
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-700 block mb-1">
                  T-Shirt Price (₹ INR) <span className="text-slate-400 font-normal">(Optional override)</span>
                </label>
                <input
                  type="number"
                  min={1}
                  step="1"
                  value={tshirtPrice}
                  onChange={(e) => setTshirtPrice(e.target.value)}
                  placeholder="Leave blank for default ₹499"
                  className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-xs text-slate-800 focus:outline-none focus:border-sky-500"
                />
              </div>
            </div>

            {/* Print Specification Fields */}
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-3">
              <h3 className="text-xs font-bold text-sky-400 uppercase tracking-wider flex items-center gap-1.5">
                <Layers className="w-4 h-4" /> Print Production Specifications
              </h3>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                <div>
                  <label className="text-[11px] font-medium text-slate-400 block mb-1">Print Method</label>
                  <select
                    value={printMethod}
                    onChange={(e) => setPrintMethod(e.target.value as PrintSpec['method'])}
                    className="w-full bg-white border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs text-slate-800 focus:outline-none focus:border-sky-500"
                  >
                    <option value="Screen Printing">Screen Printing</option>
                    <option value="DTG Direct-to-Garment">DTG Direct-to-Garment</option>
                    <option value="Sublimation">Sublimation</option>
                    <option value="Heat Transfer">Heat Transfer</option>
                    <option value="Embroidery">Embroidery</option>
                  </select>
                </div>

                <div>
                  <label className="text-[11px] font-medium text-slate-400 block mb-1">Print Location</label>
                  <select
                    value={printLocation}
                    onChange={(e) => setPrintLocation(e.target.value as PrintSpec['printLocation'])}
                    className="w-full bg-white border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs text-slate-800 focus:outline-none focus:border-sky-500"
                  >
                    <option value="Front Chest">Front Chest</option>
                    <option value="Full Back">Full Back</option>
                    <option value="Left Sleeve">Left Sleeve</option>
                    <option value="Over-Sized Front">Over-Sized Front</option>
                    <option value="All Over">All Over</option>
                  </select>
                </div>

                <div>
                  <label className="text-[11px] font-medium text-slate-400 block mb-1">Target DPI</label>
                  <input
                    type="number"
                    value={dpi}
                    onChange={(e) => setDpi(Number(e.target.value))}
                    className="w-full bg-white border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs text-slate-800 focus:outline-none focus:border-sky-500"
                  />
                </div>

                <div>
                  <label className="text-[11px] font-medium text-slate-400 block mb-1">Colorway Process</label>
                  <input
                    type="text"
                    value={colorWay}
                    onChange={(e) => setColorWay(e.target.value)}
                    placeholder="CMYK / 4-Color Process"
                    className="w-full bg-white border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs text-slate-800 focus:outline-none focus:border-sky-500"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="text-[11px] font-medium text-slate-400 block mb-1">Garment Material Spec</label>
                  <input
                    type="text"
                    value={material}
                    onChange={(e) => setMaterial(e.target.value)}
                    placeholder="100% Combed Ringspun Cotton / Heavyweight"
                    className="w-full bg-white border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs text-slate-800 focus:outline-none focus:border-sky-500"
                  />
                </div>
              </div>
            </div>

            {/* Description */}
            <div>
              <label className="text-xs font-semibold text-slate-700 block mb-1">Description / Print Notes</label>
              <textarea
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                rows={2}
                placeholder="Recommended mesh count, flash curing settings, or design notes..."
                className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-xs text-slate-800 focus:outline-none focus:border-sky-500"
              />
            </div>

            {/* Progress Indicator */}
            {uploading && (
              <div className="space-y-1.5">
                <div className="flex justify-between text-xs text-slate-700">
                  <span>Uploading to Firebase Storage...</span>
                  <span className="font-mono text-sky-400 font-bold">{progress}%</span>
                </div>
                <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-sky-500 to-sky-500 transition-all duration-300"
                    style={{ width: `${progress}%` }}
                  />
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={uploading || !file}
              className="w-full bg-sky-600 hover:bg-sky-700 disabled:opacity-50 text-white font-bold py-3 px-4 rounded-xl text-xs flex items-center justify-center gap-2 transition-colors shadow-lg shadow-sky-600/20"
            >
              <UploadCloud className="w-4 h-4" />
              <span>{uploading ? 'Uploading Artwork to Firebase...' : 'Publish to Firebase Collections Vault'}</span>
            </button>
          </form>

          {/* Existing Vault Items Management List */}
          <div className="pt-6 border-t border-slate-200 space-y-3">
            <h3 className="text-xs font-bold text-slate-700 uppercase tracking-wider flex items-center justify-between">
              <span>Managed Vault Collection ({images.length} items)</span>
              <span className="text-[10px] text-emerald-400 font-medium">Live Firestore & Storage Documents</span>
            </h3>

            {images.length === 0 ? (
              <p className="text-xs text-slate-400 italic">No artwork items stored in Firebase yet.</p>
            ) : (
              <div className="divide-y divide-slate-200 bg-slate-50/60 rounded-xl border border-slate-200 overflow-hidden max-h-80 overflow-y-auto">
                {images.map((img) => {
                  const draftVal =
                    priceDrafts[img.id] !== undefined
                      ? priceDrafts[img.id]
                      : img.price !== undefined
                      ? String(img.price)
                      : '';
                  const extraCount = img.additionalImages?.length || 0;
                  const isGalleryExpanded = expandedGalleryId === img.id;
                  return (
                    <div key={img.id} className="hover:bg-white/70 transition-colors">
                      <div className="p-3 flex flex-wrap sm:flex-nowrap items-center justify-between gap-3 text-xs">
                        <div className="flex items-center gap-3 min-w-0 flex-1">
                          <img
                            src={img.url}
                            alt={img.title}
                            referrerPolicy="no-referrer"
                            className="w-10 h-10 object-cover rounded-lg border border-slate-200 shrink-0 bg-white"
                          />
                          <div className="min-w-0 flex-1">
                            <p className="font-semibold text-slate-800 truncate">{img.title}</p>
                            <p className="text-[10px] text-slate-500 truncate">
                              {img.category} • {img.fileSize || 'Image'} • {img.downloadCount || 0} downloads •{' '}
                              <span className="font-semibold text-sky-600">
                                {img.price !== undefined ? `₹${img.price}` : 'Default ₹'}
                              </span>
                            </p>
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0 flex-wrap">
                          <button
                            type="button"
                            onClick={() => setExpandedGalleryId(isGalleryExpanded ? null : img.id)}
                            className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-bold flex items-center gap-1 transition-colors ${
                              isGalleryExpanded
                                ? 'bg-teal-600 text-white border-teal-600'
                                : 'bg-white hover:bg-teal-50 border-slate-200 text-teal-700'
                            }`}
                            title="Manage More Images of This Design"
                          >
                            <Images className="w-3 h-3" />
                            <span>Gallery ({1 + extraCount})</span>
                          </button>
                          <div className="flex items-center bg-white border border-slate-200 rounded-lg px-2 py-1 focus-within:border-sky-500">
                            <span className="text-[11px] font-bold text-slate-500 mr-1">₹</span>
                            <input
                              type="number"
                              min={1}
                              step="1"
                              value={draftVal}
                              onChange={(e) =>
                                setPriceDrafts((prev) => ({ ...prev, [img.id]: e.target.value }))
                              }
                              placeholder="Default"
                              className="w-16 text-[11px] font-semibold text-slate-800 bg-transparent focus:outline-none"
                              title="Custom T-shirt price in INR"
                            />
                          </div>
                          <button
                            type="button"
                            disabled={savingPriceId === img.id}
                            onClick={() => handleSaveArtworkPrice(img)}
                            className="px-2.5 py-1.5 bg-sky-500 hover:bg-sky-600 disabled:opacity-50 text-white rounded-lg text-[11px] font-bold flex items-center gap-1 transition-colors"
                            title="Save T-shirt price"
                          >
                            <Save className="w-3 h-3" />
                            <span>{savingPriceId === img.id ? '...' : 'Save'}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteArtwork(img)}
                            className="p-2 text-slate-500 hover:text-red-600 hover:bg-red-50 border border-slate-200 hover:border-red-200 rounded-lg transition-colors shrink-0 flex items-center gap-1"
                            title="Delete artwork from Firebase"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      {/* Expandable Additional Design Gallery Manager */}
                      {isGalleryExpanded && (
                        <div className="px-3 pb-3 pt-1 bg-white/90 border-t border-slate-100 space-y-2.5 text-xs">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-[11px] font-bold text-slate-700">
                              Additional Views for "{img.title}"
                            </span>
                            <div className="flex items-center gap-2 flex-wrap">
                              <select
                                value={galleryLabel}
                                onChange={(e) => setGalleryLabel(e.target.value)}
                                className="px-2 py-1 bg-slate-50 border border-slate-300 rounded-lg text-[11px] text-slate-800 font-semibold"
                              >
                                <option value="Front View Mockup">Front View Mockup</option>
                                <option value="Back View Mockup">Back View Mockup</option>
                                <option value="Close-Up Print">Close-Up Print</option>
                                <option value="Color Variation">Color Variation</option>
                                <option value="Apparel Mockup">Apparel Mockup</option>
                                <option value="Additional View">Additional View</option>
                              </select>
                              <label className="cursor-pointer px-2.5 py-1 bg-teal-600 hover:bg-teal-700 text-white rounded-lg text-[11px] font-bold inline-flex items-center gap-1">
                                <Plus className="w-3 h-3" />
                                <span>
                                  {uploadingGalleryForId === img.id ? 'Uploading...' : 'Add Image'}
                                </span>
                                <input
                                  type="file"
                                  accept="image/png, image/jpeg, image/jpg, image/webp"
                                  disabled={uploadingGalleryForId === img.id}
                                  className="hidden"
                                  onChange={async (e) => {
                                    const f = e.target.files?.[0];
                                    e.target.value = '';
                                    if (!f) return;
                                    try {
                                      setUploadingGalleryForId(img.id);
                                      setErrorMessage(null);
                                      await uploadAdditionalDesignImage(img.id, f, galleryLabel);
                                      setSuccessMessage(`Added "${galleryLabel}" to "${img.title}".`);
                                    } catch (err: any) {
                                      setErrorMessage(`Gallery upload failed: ${err.message}`);
                                    } finally {
                                      setUploadingGalleryForId(null);
                                    }
                                  }}
                                />
                              </label>
                            </div>
                          </div>

                          {extraCount > 0 ? (
                            <div className="flex flex-wrap gap-2">
                              {img.additionalImages?.map((addImg) => (
                                <div
                                  key={addImg.id}
                                  className="flex items-center gap-2 bg-slate-50 border border-slate-200 rounded-xl p-1.5 pr-2"
                                >
                                  <img
                                    src={addImg.url}
                                    alt={addImg.label}
                                    className="w-9 h-9 rounded-lg object-cover bg-white border border-slate-200"
                                  />
                                  <span className="text-[10px] font-semibold text-slate-700 max-w-[100px] truncate">
                                    {addImg.label}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={async () => {
                                      try {
                                        await removeAdditionalDesignImage(
                                          img.id,
                                          addImg.id,
                                          addImg.storagePath
                                        );
                                        setSuccessMessage(`Removed gallery image from "${img.title}".`);
                                      } catch (err: any) {
                                        setErrorMessage(err.message);
                                      }
                                    }}
                                    className="text-slate-400 hover:text-red-600 p-0.5"
                                    title="Remove gallery image"
                                  >
                                    <X className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              ))}
                            </div>
                          ) : (
                            <p className="text-[11px] text-slate-400 italic">
                              No extra views added yet. Add Front/Back mockups or Close-Up prints above.
                            </p>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
          </>
          )}

          </div>
        </div>
      </div>
    </div>
  );
};

