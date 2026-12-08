import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { AlertTriangle, CheckCircle2, Info, ShieldAlert, X } from 'lucide-react';

type DialogMode = 'alert' | 'confirm' | 'prompt' | 'typedConfirm';

interface DialogRequest {
  mode: DialogMode;
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  danger?: boolean;
  defaultValue?: string;
  placeholder?: string;
  expectedValue?: string;
  resolve: (val: unknown) => void;
}

interface DialogContextValue {
  showAlert: (message: string, title?: string) => Promise<void>;
  confirmAction: (opts: {
    title: string;
    message: string;
    confirmLabel?: string;
    cancelLabel?: string;
    danger?: boolean;
  }) => Promise<boolean>;
  promptInput: (opts: {
    title: string;
    message: string;
    defaultValue?: string;
    placeholder?: string;
    confirmLabel?: string;
    cancelLabel?: string;
  }) => Promise<string | null>;
  typedConfirm: (opts: {
    title: string;
    message: string;
    expectedValue: string;
    confirmLabel?: string;
  }) => Promise<boolean>;
}

const DialogContext = createContext<DialogContextValue | null>(null);

export function DialogProvider({ children }: { children: React.ReactNode }) {
  const [req, setReq] = useState<DialogRequest | null>(null);
  const [inputVal, setInputVal] = useState('');
  const [mismatchError, setMismatchError] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  const openReq = useCallback((next: DialogRequest) => {
    setInputVal(next.defaultValue || '');
    setMismatchError('');
    setReq(next);
  }, []);

  useEffect(() => {
    if (req && (req.mode === 'prompt' || req.mode === 'typedConfirm')) {
      setTimeout(() => inputRef.current?.focus(), 60);
    }
  }, [req]);

  useEffect(() => {
    if (!req) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        req.resolve(req.mode === 'alert' ? undefined : req.mode === 'prompt' ? null : false);
        setReq(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [req]);

  const showAlert = useCallback(
    (message: string, title = 'Informasi') =>
      new Promise<void>((resolve) => {
        openReq({
          mode: 'alert',
          title,
          message,
          confirmLabel: 'Mengerti',
          resolve: () => resolve(),
        });
      }),
    [openReq]
  );

  const confirmAction = useCallback(
    (opts: {
      title: string;
      message: string;
      confirmLabel?: string;
      cancelLabel?: string;
      danger?: boolean;
    }) =>
      new Promise<boolean>((resolve) => {
        openReq({
          mode: 'confirm',
          ...opts,
          resolve: (v) => resolve(Boolean(v)),
        });
      }),
    [openReq]
  );

  const promptInput = useCallback(
    (opts: {
      title: string;
      message: string;
      defaultValue?: string;
      placeholder?: string;
      confirmLabel?: string;
      cancelLabel?: string;
    }) =>
      new Promise<string | null>((resolve) => {
        openReq({
          mode: 'prompt',
          ...opts,
          resolve: (v) => resolve(v === null ? null : String(v)),
        });
      }),
    [openReq]
  );

  const typedConfirm = useCallback(
    (opts: {
      title: string;
      message: string;
      expectedValue: string;
      confirmLabel?: string;
    }) =>
      new Promise<boolean>((resolve) => {
        openReq({
          mode: 'typedConfirm',
          danger: true,
          ...opts,
          resolve: (v) => resolve(Boolean(v)),
        });
      }),
    [openReq]
  );

  const handleClose = (accepted: boolean) => {
    if (!req) return;
    if (accepted && req.mode === 'typedConfirm') {
      if (inputVal.trim() !== String(req.expectedValue).trim()) {
        setMismatchError(`Kode yang diketik tidak cocok. Harus sama persis: ${req.expectedValue}`);
        return;
      }
      req.resolve(true);
      setReq(null);
      return;
    }
    if (accepted && req.mode === 'prompt') {
      req.resolve(inputVal);
      setReq(null);
      return;
    }
    if (req.mode === 'alert') {
      req.resolve(undefined);
      setReq(null);
      return;
    }
    req.resolve(accepted ? true : req.mode === 'prompt' ? null : false);
    setReq(null);
  };

  return (
    <DialogContext.Provider value={{ showAlert, confirmAction, promptInput, typedConfirm }}>
      {children}
      <AnimatePresence>
        {req && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.15 }}
            className="fixed inset-0 z-[9998] flex items-center justify-center bg-slate-900/50 backdrop-blur-[2px] p-4"
            onClick={(e) => {
              if (e.target === e.currentTarget) handleClose(false);
            }}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 6 }}
              transition={{ duration: 0.16, ease: 'easeOut' }}
              className="w-full max-w-md rounded-2xl border border-slate-200 bg-white shadow-2xl overflow-hidden"
            >
              <div className="flex items-start justify-between gap-3 border-b border-slate-100 px-5 py-4">
                <div className="flex items-center gap-3">
                  <div
                    className={`grid h-9 w-9 place-items-center rounded-xl shrink-0 ${
                      req.danger
                        ? 'bg-rose-50 text-rose-600'
                        : req.mode === 'alert'
                          ? 'bg-sky-50 text-sky-600'
                          : 'bg-amber-50 text-amber-600'
                    }`}
                  >
                    {req.danger ? (
                      <ShieldAlert className="h-5 w-5" />
                    ) : req.mode === 'alert' ? (
                      <Info className="h-5 w-5" />
                    ) : (
                      <AlertTriangle className="h-5 w-5" />
                    )}
                  </div>
                  <h3 className="text-base font-bold text-slate-900">{req.title}</h3>
                </div>
                <button
                  type="button"
                  onClick={() => handleClose(false)}
                  className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  handleClose(true);
                }}
              >
                <div className="px-5 py-4 space-y-3">
                  <p className="text-sm text-slate-600 whitespace-pre-line leading-relaxed">
                    {req.message}
                  </p>

                  {req.mode === 'typedConfirm' && (
                    <div className="rounded-xl border border-rose-200 bg-rose-50/70 p-3 space-y-2">
                      <p className="text-xs font-semibold text-rose-800">
                        Ketik tepat kode berikut untuk melanjutkan:{' '}
                        <span className="font-mono bg-white px-1.5 py-0.5 rounded border border-rose-200 select-all">
                          {req.expectedValue}
                        </span>
                      </p>
                      <input
                        ref={inputRef}
                        type="text"
                        value={inputVal}
                        onChange={(e) => {
                          setInputVal(e.target.value);
                          setMismatchError('');
                        }}
                        placeholder={req.expectedValue}
                        className="w-full rounded-lg border border-rose-300 bg-white px-3 py-2 text-sm font-mono focus:border-rose-500 focus:outline-none focus:ring-2 focus:ring-rose-200"
                      />
                      {mismatchError && (
                        <p className="text-xs font-medium text-rose-700">{mismatchError}</p>
                      )}
                    </div>
                  )}

                  {req.mode === 'prompt' && (
                    <input
                      ref={inputRef}
                      type="text"
                      value={inputVal}
                      onChange={(e) => setInputVal(e.target.value)}
                      placeholder={req.placeholder || 'Ketik di sini...'}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#0F4C81] focus:outline-none focus:ring-2 focus:ring-[#0F4C81]/20"
                    />
                  )}
                </div>

                <div className="flex items-center justify-end gap-2 border-t border-slate-100 bg-slate-50/70 px-5 py-3">
                  {req.mode !== 'alert' && (
                    <button
                      type="button"
                      onClick={() => handleClose(false)}
                      className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      {req.cancelLabel || 'Batal'}
                    </button>
                  )}
                  <button
                    type="submit"
                    className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-sm font-semibold text-white shadow-sm transition ${
                      req.danger
                        ? 'bg-rose-600 hover:bg-rose-700'
                        : 'bg-[#0F4C81] hover:bg-[#0B3860]'
                    }`}
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    {req.confirmLabel || (req.mode === 'alert' ? 'Tutup' : 'Lanjutkan')}
                  </button>
                </div>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </DialogContext.Provider>
  );
}

export function useDialog() {
  const ctx = useContext(DialogContext);
  if (!ctx) throw new Error('useDialog must be used within DialogProvider');
  return ctx;
}
