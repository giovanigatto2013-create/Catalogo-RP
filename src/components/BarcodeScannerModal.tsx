import React, { useEffect, useRef, useState } from 'react';
import {
  X,
  ScanBarcode,
  Camera,
  CameraOff,
  Flashlight,
  RefreshCw,
  CheckCircle2,
  AlertCircle,
  Keyboard,
} from 'lucide-react';
import { playScanBeep } from '../utils/beep';

interface BarcodeScannerModalProps {
  isOpen: boolean;
  onClose: () => void;
  onScan: (barcode: string) => void;
  initialValue?: string;
}

export const BarcodeScannerModal: React.FC<BarcodeScannerModalProps> = ({
  isOpen,
  onClose,
  onScan,
  initialValue = '',
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const animationFrameRef = useRef<number | null>(null);

  const [hasCamera, setHasCamera] = useState<boolean>(true);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [isTorchOn, setIsTorchOn] = useState<boolean>(false);
  const [hasTorch, setHasTorch] = useState<boolean>(false);
  const [manualCode, setManualCode] = useState<string>(initialValue);
  const [scannedSuccess, setScannedSuccess] = useState<string | null>(null);
  const [isDetecting, setIsDetecting] = useState<boolean>(false);
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');

  // Handle hardware barcode reader typing inside modal
  const manualInputRef = useRef<HTMLInputElement | null>(null);

  // Stop camera tracks helper
  const stopCamera = () => {
    if (animationFrameRef.current) {
      cancelAnimationFrame(animationFrameRef.current);
      animationFrameRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => {
        track.stop();
      });
      streamRef.current = null;
    }
  };

  // Start camera stream
  const startCamera = async () => {
    stopCamera();
    setCameraError(null);
    setScannedSuccess(null);

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setHasCamera(false);
      setCameraError('Câmera não suportada neste navegador.');
      return;
    }

    try {
      const constraints: MediaStreamConstraints = {
        video: {
          facingMode: { ideal: facingMode },
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
        audio: false,
      };

      const stream = await navigator.mediaDevices.getUserMedia(constraints);
      streamRef.current = stream;

      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play().catch(() => {});
      }

      setHasCamera(true);

      // Check for torch capability
      const track = stream.getVideoTracks()[0];
      if (track) {
        const capabilities = (track.getCapabilities?.() || {}) as any;
        setHasTorch(Boolean(capabilities.torch));
      }

      // Start detection loop
      startDetection();
    } catch (err: any) {
      console.warn('Erro ao inicializar câmera:', err);
      setHasCamera(false);
      if (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError') {
        setCameraError('Permissão para acessar a câmera foi recusada.');
      } else if (err.name === 'NotFoundError' || err.name === 'DevicesNotFoundError') {
        setCameraError('Nenhuma câmera encontrada neste dispositivo.');
      } else {
        setCameraError('Não foi possível iniciar a câmera. Use o campo para digitar ou bipar.');
      }
    }
  };

  // Barcode detection routine
  const startDetection = () => {
    const BarcodeDetectorClass = (window as any).BarcodeDetector;
    if (!BarcodeDetectorClass) {
      // BarcodeDetector not natively available in this browser
      setIsDetecting(false);
      return;
    }

    let detector: any = null;
    try {
      detector = new BarcodeDetectorClass({
        formats: [
          'ean_13',
          'ean_8',
          'code_128',
          'code_39',
          'upc_a',
          'upc_e',
          'itf',
          'qr_code',
        ],
      });
      setIsDetecting(true);
    } catch (err) {
      console.warn('Falha ao instanciar BarcodeDetector:', err);
      setIsDetecting(false);
      return;
    }

    const checkFrame = async () => {
      if (!videoRef.current || videoRef.current.readyState < 2 || !streamRef.current) {
        animationFrameRef.current = requestAnimationFrame(checkFrame);
        return;
      }

      try {
        const barcodes = await detector.detect(videoRef.current);
        if (barcodes && barcodes.length > 0) {
          const detectedVal = barcodes[0].rawValue?.trim();
          if (detectedVal) {
            handleSuccessfulScan(detectedVal);
            return;
          }
        }
      } catch {
        // Frame detection error, continue loop
      }

      animationFrameRef.current = requestAnimationFrame(checkFrame);
    };

    animationFrameRef.current = requestAnimationFrame(checkFrame);
  };

  const handleSuccessfulScan = (code: string) => {
    stopCamera();
    playScanBeep();
    if (typeof navigator.vibrate === 'function') {
      navigator.vibrate(100);
    }
    setScannedSuccess(code);

    setTimeout(() => {
      onScan(code);
      onClose();
    }, 400);
  };

  const toggleTorch = async () => {
    if (!streamRef.current) return;
    const track = streamRef.current.getVideoTracks()[0];
    if (!track) return;

    try {
      const nextTorch = !isTorchOn;
      await (track as any).applyConstraints({
        advanced: [{ torch: nextTorch }],
      });
      setIsTorchOn(nextTorch);
    } catch (err) {
      console.warn('Erro ao alternar lanterna:', err);
    }
  };

  const toggleCamera = () => {
    setFacingMode((prev) => (prev === 'environment' ? 'user' : 'environment'));
  };

  useEffect(() => {
    if (isOpen) {
      setManualCode(initialValue || '');
      setScannedSuccess(null);
      startCamera();

      // Auto-focus manual input for hardware scanners
      setTimeout(() => {
        manualInputRef.current?.focus();
      }, 300);
    } else {
      stopCamera();
    }

    return () => {
      stopCamera();
    };
  }, [isOpen, facingMode]);

  if (!isOpen) return null;

  return (
    <div
      id="modal-barcode-scanner-backdrop"
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/75 backdrop-blur-sm animate-fade-in"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        id="modal-barcode-scanner"
        className="relative w-full max-w-md bg-white dark:bg-slate-900 rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-800 overflow-hidden flex flex-col"
      >
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-850">
          <div className="flex items-center gap-2">
            <div className="p-2 bg-blue-100 dark:bg-blue-900/40 text-blue-600 dark:text-blue-400 rounded-xl">
              <ScanBarcode className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-800 dark:text-slate-100 leading-none">
                Bipar Código de Barras
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Câmera ou leitor USB / Bluetooth
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
            title="Fechar"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Viewport / Camera Body */}
        <div className="relative bg-black aspect-4/3 w-full flex items-center justify-center overflow-hidden">
          {hasCamera && !cameraError ? (
            <>
              <video
                ref={videoRef}
                playsInline
                muted
                autoPlay
                className="w-full h-full object-cover"
              />

              {/* Viewfinder Overlay with Scanner Laser Animation */}
              <div className="absolute inset-0 pointer-events-none flex flex-col items-center justify-center p-6">
                <div className="relative w-64 h-36 border-2 border-blue-500/80 rounded-xl bg-transparent shadow-[0_0_0_9999px_rgba(0,0,0,0.45)]">
                  {/* Target Corners */}
                  <div className="absolute -top-1 -left-1 w-4 h-4 border-t-2 border-l-2 border-blue-400 rounded-tl-sm" />
                  <div className="absolute -top-1 -right-1 w-4 h-4 border-t-2 border-r-2 border-blue-400 rounded-tr-sm" />
                  <div className="absolute -bottom-1 -left-1 w-4 h-4 border-b-2 border-l-2 border-blue-400 rounded-bl-sm" />
                  <div className="absolute -bottom-1 -right-1 w-4 h-4 border-b-2 border-r-2 border-blue-400 rounded-br-sm" />

                  {/* Animated Red Laser Scan Line */}
                  {!scannedSuccess && (
                    <div className="absolute inset-x-0 h-0.5 bg-red-500 shadow-[0_0_10px_2px_rgba(239,68,68,0.8)] animate-pulse top-1/2 -translate-y-1/2" />
                  )}

                  {/* Scanned Badge */}
                  {scannedSuccess && (
                    <div className="absolute inset-0 bg-emerald-600/30 backdrop-blur-xs flex flex-col items-center justify-center rounded-xl animate-fade-in text-white font-bold gap-1">
                      <CheckCircle2 className="w-8 h-8 text-emerald-400" />
                      <span className="font-mono text-sm tracking-wider">{scannedSuccess}</span>
                    </div>
                  )}
                </div>

                <div className="mt-4 text-center z-10">
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-black/60 text-white backdrop-blur-sm border border-white/20">
                    <ScanBarcode className="w-3.5 h-3.5 text-blue-400 animate-pulse" />
                    Posicione o código de barras na área central
                  </span>
                </div>
              </div>

              {/* Floating Camera Controls */}
              <div className="absolute top-3 right-3 flex items-center gap-2 z-20">
                {hasTorch && (
                  <button
                    type="button"
                    onClick={toggleTorch}
                    className={`p-2 rounded-full backdrop-blur-md transition-all cursor-pointer ${
                      isTorchOn ? 'bg-amber-500 text-white' : 'bg-black/50 text-white hover:bg-black/70'
                    }`}
                    title={isTorchOn ? 'Desligar flash' : 'Ligar flash'}
                  >
                    <Flashlight className="w-4 h-4" />
                  </button>
                )}

                <button
                  type="button"
                  onClick={toggleCamera}
                  className="p-2 rounded-full bg-black/50 hover:bg-black/70 text-white backdrop-blur-md transition-all cursor-pointer"
                  title="Inverter câmera"
                >
                  <RefreshCw className="w-4 h-4" />
                </button>
              </div>
            </>
          ) : (
            <div className="flex flex-col items-center justify-center p-6 text-center text-slate-300 gap-3">
              <div className="p-3 bg-slate-800 rounded-full text-slate-400">
                <CameraOff className="w-8 h-8" />
              </div>
              <div>
                <p className="text-sm font-semibold text-white">Modo leitor físico / manual ativo</p>
                <p className="text-xs text-slate-400 max-w-xs mt-1">
                  {cameraError || 'Use o campo abaixo para bipar com leitor de código de barras ou digitar os números do EAN.'}
                </p>
              </div>
              <button
                type="button"
                onClick={startCamera}
                className="mt-1 inline-flex items-center gap-1.5 px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded-lg transition-colors cursor-pointer"
              >
                <Camera className="w-3.5 h-3.5" />
                Tentar ligar câmera
              </button>
            </div>
          )}
        </div>

        {/* Footer: Hardware Scanner & Manual Input */}
        <div className="p-4 bg-slate-50 dark:bg-slate-850 border-t border-slate-200 dark:border-slate-800 flex flex-col gap-3">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
              <Keyboard className="w-3.5 h-3.5 text-slate-500" />
              Bipagem rápida ou Digitação do EAN:
            </span>
            <span className="text-[11px] text-slate-400 font-mono">Pressione Enter</span>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (manualCode.trim()) {
                handleSuccessfulScan(manualCode.trim());
              }
            }}
            className="flex items-center gap-2"
          >
            <div className="relative flex-1">
              <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
                <ScanBarcode className="w-4 h-4 text-blue-600 dark:text-blue-400" />
              </div>
              <input
                ref={manualInputRef}
                type="text"
                value={manualCode}
                onChange={(e) => setManualCode(e.target.value)}
                placeholder="Aponte o leitor de código de barras..."
                className="w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl pl-9 pr-8 py-2 text-sm font-mono text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
              {manualCode && (
                <button
                  type="button"
                  onClick={() => setManualCode('')}
                  className="absolute inset-y-0 right-0 pr-2.5 flex items-center text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                  title="Limpar"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <button
              type="submit"
              disabled={!manualCode.trim()}
              className="px-4 py-2 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed text-white text-sm font-semibold rounded-xl transition-all cursor-pointer flex items-center gap-1.5 shrink-0"
            >
              <ScanBarcode className="w-4 h-4" />
              Bipar
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};
