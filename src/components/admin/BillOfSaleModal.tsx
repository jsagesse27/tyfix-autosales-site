'use client';

import { useState, useEffect, useRef } from 'react';
import { X, FileText, Download, CheckCircle2, Camera, Upload, Trash2, IdCard, Mail } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import SignaturePad from './SignaturePad';
import AddressAutocomplete from './AddressAutocomplete';
import { generateBillOfSalePDF } from '@/lib/bill-of-sale-pdf';
import type { Vehicle, SiteSettings } from '@/lib/types';
import { formatPrice, formatMileage } from '@/lib/utils';
import { generateVehicleSlug } from '@/lib/slug';
import { BILL_URL_TTL_SECONDS } from '@/lib/bill-of-sale-urls';
import imageCompression from 'browser-image-compression';

interface BillOfSaleModalProps {
  vehicle: Vehicle;
  onClose: () => void;
  onSuccess: () => void;
}

export default function BillOfSaleModal({ vehicle, onClose, onSuccess }: BillOfSaleModalProps) {
  const supabase = createClient();
  const [step, setStep] = useState(1);
  const [loading, setLoading] = useState(false);
  const [settings, setSettings] = useState<SiteSettings | null>(null);

  // Form State
  const [salePrice, setSalePrice] = useState(vehicle.price.toString());
  const [buyerName, setBuyerName] = useState('');
  const [buyerEmail, setBuyerEmail] = useState('');
  const [buyerPhone, setBuyerPhone] = useState('');
  const [buyerAddress, setBuyerAddress] = useState('');
  const [buyerSignature, setBuyerSignature] = useState<string | null>(null);

  // ID Photo State
  const [buyerIdPhoto, setBuyerIdPhoto] = useState<File | null>(null);
  const [buyerIdPreview, setBuyerIdPreview] = useState<string | null>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Final confirmation step features
  const [markAsSold, setMarkAsSold] = useState(true);
  /** What happened on the intake sheet. Shown on the last step, never swallowed. */
  const [sheetStatus, setSheetStatus] = useState('');
  const [generatedPdfUrl, setGeneratedPdfUrl] = useState<string | null>(null);
  const [generatedBillId, setGeneratedBillId] = useState<string | null>(null);
  const [emailSending, setEmailSending] = useState(false);
  const [emailSent, setEmailSent] = useState(false);

  useEffect(() => {
    async function loadSettings() {
      const { data } = await supabase.from('site_settings').select('*').limit(1).single();
      if (data) setSettings(data as SiteSettings);
    }
    loadSettings();
  }, []);

  const handleIdPhotoSelected = async (file: File) => {
    setBuyerIdPhoto(file);
    const preview = URL.createObjectURL(file);
    setBuyerIdPreview(preview);
  };

  const handleIdPhotoRemove = () => {
    setBuyerIdPhoto(null);
    if (buyerIdPreview) URL.revokeObjectURL(buyerIdPreview);
    setBuyerIdPreview(null);
    if (cameraInputRef.current) cameraInputRef.current.value = '';
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleGenerate = async () => {
    if (!settings) return;
    setLoading(true);

    try {
      const saleDate = new Date().toLocaleDateString('en-US', { timeZone: 'UTC' });

      // 1. Generate PDF
      const pdfBlob = generateBillOfSalePDF({
        vehicle: {
          year: vehicle.year,
          make: vehicle.make,
          model: vehicle.model,
          vin: vehicle.vin || 'N/A',
          mileage: vehicle.mileage,
          color: vehicle.exterior_color || 'N/A'
        },
        buyer: {
          name: buyerName,
          phone: buyerPhone,
          address: buyerAddress
        },
        seller: {
          printedName: settings.dealer_printed_name || 'Dealer',
          signatureBase64: settings.dealer_signature_data
        },
        buyerSignature: buyerSignature!,
        salePrice: parseInt(salePrice) || 0,
        saleDate
      });

      // 2. Upload PDF to storage
      const fileName = `${vehicle.id}/${Date.now()}-bill-of-sale.pdf`;
      const { error: uploadError } = await supabase.storage
        .from('bill-of-sales')
        .upload(fileName, pdfBlob, { contentType: 'application/pdf' });

      if (uploadError) throw uploadError;

      // The bucket is private, so this URL won't resolve on its own. It's kept
      // for the DB's NOT NULL column and because the storage path can be
      // recovered from it; actual downloads go through a signed URL below.
      const { data: urlData } = supabase.storage.from('bill-of-sales').getPublicUrl(fileName);
      const publicUrl = urlData.publicUrl;

      // 3. Upload compressed ID photo (if provided)
      let buyerIdPhotoUrl: string | null = null;
      if (buyerIdPhoto) {
        const compressed = await imageCompression(buyerIdPhoto, {
          maxSizeMB: 0.2,
          maxWidthOrHeight: 1200,
          fileType: 'image/jpeg',
          useWebWorker: true,
        });
        const idFileName = `${vehicle.id}/${Date.now()}-buyer-id.jpg`;
        const { error: idUploadError } = await supabase.storage
          .from('bill-of-sales')
          .upload(idFileName, compressed, { contentType: 'image/jpeg' });
        if (!idUploadError) {
          const { data: idUrlData } = supabase.storage.from('bill-of-sales').getPublicUrl(idFileName);
          buyerIdPhotoUrl = idUrlData.publicUrl;
        }
      }

      // 4. Save to database
      const { data: insertedBill, error: dbError } = await supabase.from('bill_of_sales').insert({
        vehicle_id: vehicle.id,
        vehicle_year: vehicle.year,
        vehicle_make: vehicle.make,
        vehicle_model: vehicle.model,
        vehicle_vin: vehicle.vin,
        vehicle_stock_number: vehicle.stock_number,
        vehicle_mileage: vehicle.mileage,
        vehicle_color: vehicle.exterior_color,
        vehicle_price: vehicle.price,
        buyer_name: buyerName,
        buyer_email: buyerEmail,
        buyer_phone: buyerPhone,
        buyer_address: buyerAddress,
        sale_price: parseInt(salePrice) || 0,
        pdf_storage_path: fileName,
        pdf_public_url: publicUrl,
        buyer_signature_data: buyerSignature,
        buyer_id_photo_url: buyerIdPhotoUrl,
      }).select('id').single();

      if (dbError) throw dbError;

      // 5. Mark sold and record the sale on the vehicle — FILL-ONLY. A price
      // or buyer already typed on the edit page is never overwritten by the
      // PDF flow. The intake route then re-reads the row and writes the
      // sheet's Sold columns, so Ty's profit formula computes by itself.
      if (markAsSold) {
        const { data: current } = await supabase
          .from('vehicles')
          .select('sold_price, sold_date, sold_to')
          .eq('id', vehicle.id)
          .single();
        await supabase.from('vehicles').update({
          listing_status: 'sold',
          sold_price: current?.sold_price ?? (parseInt(salePrice) || null),
          sold_date: current?.sold_date ?? new Date().toISOString().slice(0, 10),
          sold_to: current?.sold_to ?? ([buyerName, buyerPhone].filter(Boolean).join(' ') || null),
        }).eq('id', vehicle.id);

        try {
          const res = await fetch('/api/sheet/intake', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ vehicleIds: [vehicle.id] }),
          });
          const data = await res.json();
          if (!res.ok) throw new Error(data.error || 'Could not write to the intake sheet.');
          // A saved car is already on the sheet, so the answer is an update or a skip.
          const up = (data.updated ?? [])[0];
          setSheetStatus(
            up ? `✅ Intake sheet updated: ${up.stockNumber} → row ${up.row} (${up.cells ? `${up.cells} cells` : 'already matched'})`
              : `⚠️ Intake sheet: ${(data.skipped ?? [])[0]?.reason ?? 'nothing written'}`,
          );
        } catch (err) {
          const reason = err instanceof Error ? err.message : 'Could not write to the intake sheet.';
          setSheetStatus(`❌ Sale recorded, but the intake sheet was not updated: ${reason}`);
        }
      }

      // Sign the PDF for the download button — the bucket is private.
      const { data: signed } = await supabase.storage
        .from('bill-of-sales')
        .createSignedUrl(fileName, BILL_URL_TTL_SECONDS);

      setGeneratedBillId(insertedBill?.id ?? null);
      setGeneratedPdfUrl(signed?.signedUrl ?? null);
      setStep(4);
    } catch (err) {
      console.error('Failed to generate Bill of Sale:', err);
      alert('Failed to generate Bill of Sale. Check console for details.');
    } finally {
      setLoading(false);
    }
  };

  const handleDownload = () => {
    if (generatedPdfUrl) {
      window.open(generatedPdfUrl, '_blank');
    }
  };

  const handleSendEmail = async () => {
    if (!buyerEmail || !generatedBillId) return;

    setEmailSending(true);
    try {
      // The route reads recipient, vehicle, and link from the row itself.
      const res = await fetch('/api/send-bill-of-sale', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ billId: generatedBillId }),
      });

      if (!res.ok) throw new Error('Failed to send email');
      setEmailSent(true);
    } catch (err) {
      console.error(err);
      alert('Failed to send email. Please try downloading and sending manually.');
    } finally {
      setEmailSending(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
      <div className="bg-white w-full max-w-2xl rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="px-6 py-4 border-b border-gray-100 flex items-center justify-between shrink-0">
          <div>
            <h2 className="text-xl font-bold flex items-center gap-2">
              <FileText className="text-primary" /> Generate Bill of Sale
            </h2>
            <p className="text-sm text-gray-500">
              {step < 4 ? `Step ${step} of 3` : 'Complete'}
            </p>
          </div>
          {step < 4 && (
            <button onClick={onClose} className="text-gray-400 hover:text-gray-900 p-2">
              <X size={20} />
            </button>
          )}
        </div>

        {/* Content */}
        <div className="p-6 flex-1 overflow-y-auto">
          {step === 1 && (
            <div className="space-y-6">
              <div className="bg-gray-50 p-4 rounded-xl border border-gray-100">
                <h3 className="font-bold mb-4 border-b border-gray-200 pb-2">Vehicle Snapshot</h3>
                <div className="grid grid-cols-2 gap-4 text-sm">
                  <div><span className="text-gray-500">Vehicle:</span> <span className="font-medium">{vehicle.year} {vehicle.make} {vehicle.model}</span></div>
                  <div><span className="text-gray-500">VIN:</span> <span className="font-medium">{vehicle.vin || 'N/A'}</span></div>
                  <div><span className="text-gray-500">Stock #:</span> <span className="font-medium">{vehicle.stock_number || 'N/A'}</span></div>
                  <div><span className="text-gray-500">Mileage:</span> <span className="font-medium">{formatMileage(vehicle.mileage)} mi</span></div>
                  <div><span className="text-gray-500">Color:</span> <span className="font-medium">{vehicle.exterior_color || 'N/A'}</span></div>
                  <div><span className="text-gray-500">Listed Price:</span> <span className="font-medium">{formatPrice(vehicle.price)}</span></div>
                </div>
              </div>

              <div>
                <label className="block text-sm font-bold text-gray-700 mb-1">Final Sale Price (USD) *</label>
                <div className="relative">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400">$</span>
                  <input
                    type="number"
                    className="input-field pl-8"
                    value={salePrice}
                    onChange={(e) => setSalePrice(e.target.value)}
                    required
                  />
                </div>
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-bold text-gray-700 mb-1">Buyer Full Name *</label>
                <input
                  type="text"
                  className="input-field"
                  value={buyerName}
                  onChange={(e) => setBuyerName(e.target.value)}
                  placeholder="John Doe"
                  required
                />
              </div>
              <div>
                <label className="block text-sm font-bold text-gray-700 mb-1">Buyer Email</label>
                <input
                  type="email"
                  className="input-field"
                  value={buyerEmail}
                  onChange={(e) => setBuyerEmail(e.target.value)}
                  placeholder="john@example.com"
                />
              </div>
              <div>
                <label className="block text-sm font-bold text-gray-700 mb-1">Buyer Phone</label>
                <input
                  type="tel"
                  className="input-field"
                  value={buyerPhone}
                  onChange={(e) => setBuyerPhone(e.target.value)}
                  placeholder="(555) 123-4567"
                />
              </div>
              <div>
                <label className="block text-sm font-bold text-gray-700 mb-1">Buyer Address</label>
                <AddressAutocomplete
                  value={buyerAddress}
                  onChange={setBuyerAddress}
                  placeholder="123 Main St, City, State..."
                />
              </div>

              {/* ID Photo Capture */}
              <div className="pt-2">
                <label className="block text-sm font-bold text-gray-700 mb-2 flex items-center gap-2">
                  <IdCard size={16} className="text-gray-500" />
                  Customer ID Photo * <span className="text-gray-400 font-normal text-xs">(required for compliance)</span>
                </label>

                {buyerIdPreview ? (
                  <div className="relative inline-block">
                    <img
                      src={buyerIdPreview}
                      alt="Customer ID"
                      className="w-full max-w-xs h-36 object-cover rounded-xl border border-gray-200"
                    />
                    <button
                      type="button"
                      onClick={handleIdPhotoRemove}
                      className="absolute top-2 right-2 w-7 h-7 bg-red-500 text-white rounded-full flex items-center justify-center hover:bg-red-600 transition-colors shadow"
                    >
                      <X size={14} />
                    </button>
                    <div className="mt-1.5 text-xs text-green-600 font-medium flex items-center gap-1">
                      <CheckCircle2 size={12} /> ID photo captured — will be compressed &amp; saved
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    {/* Camera capture (shows camera UI on mobile) */}
                    <label className="flex items-center gap-2 px-4 py-2.5 border border-gray-200 rounded-xl cursor-pointer hover:border-primary hover:bg-primary/5 transition-colors text-sm font-medium text-gray-700">
                      <Camera size={16} className="text-primary" />
                      Take Photo
                      <input
                        ref={cameraInputRef}
                        type="file"
                        accept="image/*"
                        capture="environment"
                        className="hidden"
                        onChange={(e) => e.target.files?.[0] && handleIdPhotoSelected(e.target.files[0])}
                      />
                    </label>
                    {/* File upload fallback */}
                    <label className="flex items-center gap-2 px-4 py-2.5 border border-gray-200 rounded-xl cursor-pointer hover:border-primary hover:bg-primary/5 transition-colors text-sm font-medium text-gray-700">
                      <Upload size={16} className="text-gray-500" />
                      Upload from Gallery
                      <input
                        ref={fileInputRef}
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => e.target.files?.[0] && handleIdPhotoSelected(e.target.files[0])}
                      />
                    </label>
                  </div>
                )}
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-4">
              <div className="bg-amber-50 text-amber-800 p-4 rounded-lg text-sm border border-amber-200">
                Please have the buyer review the terms and sign below. They are agreeing to purchase the vehicle AS IS with no warranties.
              </div>
              <div>
                <label className="block text-sm font-bold text-gray-700 mb-2">Buyer Signature *</label>
                <SignaturePad onSignatureChange={setBuyerSignature} initialSignature={buyerSignature} />
              </div>
              {!settings?.dealer_signature_data && (
                <div className="text-sm text-red-500 mt-2">
                  Warning: You have not set a dealer signature in Settings. The seller signature line will be blank.
                </div>
              )}
            </div>
          )}

          {step === 4 && (
            <div className="py-8 flex flex-col items-center justify-center space-y-6 text-center">
              <div className="w-16 h-16 bg-green-100 text-green-600 rounded-full flex items-center justify-center">
                <CheckCircle2 size={32} />
              </div>
              <div>
                <h3 className="text-2xl font-bold text-gray-900 mb-2">Bill of Sale Generated!</h3>
                <p className="text-gray-500">The PDF has been saved to your File Cabinet.{buyerIdPhoto ? ' ID photo archived.' : ''}</p>
                {sheetStatus && <p className="mt-2 text-sm">{sheetStatus}</p>}
              </div>
              
              <div className="bg-gray-50 p-4 rounded-xl border border-gray-200 w-full max-w-sm text-left space-y-4">
                <label className="flex items-center gap-3 cursor-pointer">
                  <input
                    type="checkbox"
                    className="w-5 h-5 text-primary border-gray-300 rounded focus:ring-primary"
                    checked={markAsSold}
                    onChange={(e) => setMarkAsSold(e.target.checked)}
                  />
                  <span className="font-medium">Mark vehicle as &quot;Sold&quot;</span>
                </label>
              </div>

              <div className="flex gap-3 w-full max-w-sm">
                <button onClick={handleDownload} className="btn-secondary flex-1 flex items-center justify-center gap-2 py-3 bg-white border border-gray-200 hover:bg-gray-50 text-gray-700 font-medium rounded-xl transition-colors">
                  <Download size={20} /> Download PDF
                </button>
                {buyerEmail && (
                  <button 
                    onClick={handleSendEmail} 
                    disabled={emailSending || emailSent}
                    className={`flex-1 flex items-center justify-center gap-2 py-3 rounded-xl font-medium transition-colors text-white ${emailSent ? 'bg-green-500' : 'btn-primary'}`}
                  >
                    {emailSending ? (
                      <span className="flex items-center gap-2"><div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"/> Sending...</span>
                    ) : emailSent ? (
                      <span className="flex items-center gap-2"><CheckCircle2 size={20} /> Sent!</span>
                    ) : (
                      <span className="flex items-center gap-2"><Mail size={20} /> Email PDF</span>
                    )}
                  </button>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        {step < 4 && (
          <div className="px-6 py-4 border-t border-gray-100 bg-gray-50 flex items-center justify-between shrink-0">
            <button
              onClick={step === 1 ? onClose : () => setStep(step - 1)}
              className="text-gray-500 font-medium hover:text-gray-900 px-4 py-2"
              disabled={loading}
            >
              {step === 1 ? 'Cancel' : 'Back'}
            </button>
            
            {step < 3 ? (
              <button
                onClick={() => setStep(step + 1)}
                className="btn-primary"
                disabled={(step === 1 && !salePrice) || (step === 2 && (!buyerName || !buyerIdPhoto))}
              >
                Next Step
              </button>
            ) : (
              <button
                onClick={handleGenerate}
                disabled={!buyerSignature || loading}
                className="btn-primary"
              >
                {loading ? 'Generating...' : 'Generate Bill of Sale'}
              </button>
            )}
          </div>
        )}

        {step === 4 && (
          <div className="px-6 py-4 border-t border-gray-100 bg-gray-50 flex justify-center shrink-0">
             <button
                onClick={() => {
                  onSuccess();
                  onClose();
                }}
                className="text-gray-500 font-medium hover:text-gray-900 px-4 py-2"
              >
                Close &amp; Return to Inventory
              </button>
          </div>
        )}
      </div>
    </div>
  );
}
