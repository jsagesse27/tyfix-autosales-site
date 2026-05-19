'use client';

import React, { useRef, useState, useEffect } from 'react';
import SignatureCanvas from 'react-signature-canvas';
import { RotateCcw } from 'lucide-react';

interface SignaturePadProps {
  onSignatureChange: (base64: string | null) => void;
  initialSignature?: string | null;
}

export default function SignaturePad({ onSignatureChange, initialSignature }: SignaturePadProps) {
  const sigCanvas = useRef<SignatureCanvas>(null);
  const wrapperRef = useRef<HTMLDivElement>(null);
  const [hasSignature, setHasSignature] = useState(!!initialSignature);

  // Resize canvas correctly to prevent blurry and massive signatures
  useEffect(() => {
    const handleResize = () => {
      if (wrapperRef.current && sigCanvas.current) {
        const canvas = sigCanvas.current.getCanvas();
        // Save current data
        const data = sigCanvas.current.toData();
        
        // Match internal resolution to actual CSS layout size
        canvas.width = wrapperRef.current.offsetWidth;
        canvas.height = wrapperRef.current.offsetHeight;
        
        sigCanvas.current.clear();
        if (data && data.length > 0) {
          sigCanvas.current.fromData(data);
        }
      }
    };

    // Run once to set initial resolution properly
    handleResize();

    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  useEffect(() => {
    if (initialSignature && sigCanvas.current) {
      sigCanvas.current.fromDataURL(initialSignature);
      setHasSignature(true);
    }
  }, [initialSignature]);

  const handleEnd = () => {
    if (sigCanvas.current && !sigCanvas.current.isEmpty()) {
      setHasSignature(true);
      onSignatureChange(sigCanvas.current.getTrimmedCanvas().toDataURL('image/png'));
    }
  };

  const clear = () => {
    if (sigCanvas.current) {
      sigCanvas.current.clear();
      setHasSignature(false);
      onSignatureChange(null);
    }
  };

  return (
    <div ref={wrapperRef} className="relative border-2 border-gray-200 border-dashed rounded-xl overflow-hidden bg-white group hover:border-gray-300 transition-colors w-full h-40 md:h-48">
      <SignatureCanvas
        ref={sigCanvas}
        onEnd={handleEnd}
        penColor="black"
        velocityFilterWeight={0.7}
        minWidth={1}
        maxWidth={2.5}
        canvasProps={{
          style: { width: '100%', height: '100%' },
          className: 'cursor-crosshair touch-none',
        }}
      />
      
      {!hasSignature && (
        <div className="absolute inset-0 pointer-events-none flex items-center justify-center opacity-40">
          <span className="text-gray-400 font-medium">Sign here</span>
        </div>
      )}

      {hasSignature && (
        <button
          type="button"
          onClick={clear}
          className="absolute bottom-2 right-2 p-2 bg-white border border-gray-200 rounded-lg shadow-sm text-gray-500 hover:text-red-500 hover:border-red-200 transition-colors z-10"
          title="Clear Signature"
        >
          <RotateCcw size={16} />
        </button>
      )}
    </div>
  );
}
