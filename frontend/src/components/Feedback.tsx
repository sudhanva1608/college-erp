import { useEffect, useRef, useState, type ReactNode } from 'react';

export function LoadingState() {
  return <div role="status" className="grid min-h-40 place-items-center text-slate-700">Loading…</div>;
}

export function ErrorState({ message, retry }: { message: string; retry: () => void }) {
  return <div role="alert" className="p-4 text-red-800">{message} <button className="underline" onClick={retry}>Retry</button></div>;
}

export function ModalDialog({ children, close, title }: { children: ReactNode; close: () => void; title: string }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return (
    <dialog ref={ref} aria-label={title} onCancel={close} className="m-auto max-w-[90vw] rounded-xl p-6 shadow-xl backdrop:bg-black/50">
      <h2 className="mb-3 text-lg font-semibold">{title}</h2>
      {children}
    </dialog>
  );
}

interface Confirmation {
  message: string;
  resolve: (confirmed: boolean) => void;
}

export function Feedback() {
  const [notice, setNotice] = useState<{ message: string; tone: string }>();
  const [confirmation, setConfirmation] = useState<Confirmation>();
  useEffect(() => {
    const show = (event: Event) => setNotice((event as CustomEvent).detail);
    const ask = (event: Event) => setConfirmation((event as CustomEvent).detail);
    window.addEventListener('erp-notice', show);
    window.addEventListener('erp-confirm', ask);
    return () => {
      window.removeEventListener('erp-notice', show);
      window.removeEventListener('erp-confirm', ask);
    };
  }, []);
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(undefined), 7000);
    return () => clearTimeout(timer);
  }, [notice]);
  function finish(value: boolean) {
    confirmation?.resolve(value);
    setConfirmation(undefined);
  }
  return (
    <>
      {notice && <div role={notice.tone === 'error' ? 'alert' : 'status'} className="fixed bottom-5 left-1/2 z-[100] flex w-max max-w-[90vw] -translate-x-1/2 items-center gap-4 rounded-xl bg-slate-900 p-4 text-white shadow-xl">
        <span>{notice.message}</span>
        <button aria-label="Dismiss notification" onClick={() => setNotice(undefined)}>×</button>
      </div>}
      {confirmation && <ModalDialog title="Confirm action" close={() => finish(false)}>
        <p className="max-w-md whitespace-pre-line">{confirmation.message}</p>
        <div className="mt-5 flex justify-end gap-3">
          <button className="px-4 py-2" onClick={() => finish(false)}>Cancel</button>
          <button className="rounded-lg bg-red-700 px-4 py-2 text-white" onClick={() => finish(true)}>Confirm</button>
        </div>
      </ModalDialog>}
    </>
  );
}
