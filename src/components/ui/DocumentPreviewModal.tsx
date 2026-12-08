import { Download, ExternalLink, FileText } from 'lucide-react';
import { Modal } from './Modal';

export interface PreviewDocState {
  title: string;
  url: string;
  mimeType?: string;
  fileName?: string;
}

export function DocumentPreviewModal({
  doc,
  onClose,
}: {
  doc: PreviewDocState | null;
  onClose: () => void;
}) {
  if (!doc) {
    return (
      <Modal open={false} onClose={onClose} title="">
        <div />
      </Modal>
    );
  }

  const isImage =
    Boolean(doc.mimeType?.startsWith('image/')) ||
    /\.(png|jpe?g|webp|gif)(\?|$)/i.test(doc.fileName || doc.url);

  const isPdf =
    doc.mimeType === 'application/pdf' ||
    /\.pdf(\?|$)/i.test(doc.fileName || doc.url);

  return (
    <Modal
      open={Boolean(doc)}
      onClose={onClose}
      title={doc.title || 'Pratinjau Dokumen'}
      subtitle={doc.fileName || 'Berkas tersimpan'}
      maxWidthClass="max-w-4xl"
      footer={
        <>
          <a
            href={doc.url}
            download={doc.fileName || 'dokumen'}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#0F4C81] px-4 py-2 text-sm font-semibold text-white hover:bg-[#0B3860] transition"
          >
            <Download className="h-4 w-4" />
            Unduh Berkas
          </a>
          <a
            href={doc.url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 transition"
          >
            <ExternalLink className="h-4 w-4" />
            Buka di Tab Baru
          </a>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
          >
            Tutup
          </button>
        </>
      }
    >
      <div className="flex flex-col items-center justify-center rounded-xl border border-slate-200 bg-slate-50 p-3 min-h-[340px]">
        {isImage ? (
          <img
            src={doc.url}
            alt={doc.fileName || doc.title}
            className="max-h-[68vh] w-auto rounded-lg object-contain shadow-sm"
          />
        ) : isPdf ? (
          <iframe
            src={doc.url}
            title={doc.fileName || doc.title}
            className="h-[68vh] w-full rounded-lg border border-slate-200 bg-white"
          />
        ) : (
          <div className="flex flex-col items-center gap-3 py-10 text-center">
            <div className="grid h-14 w-14 place-items-center rounded-2xl bg-sky-50 text-[#0F4C81]">
              <FileText className="h-7 w-7" />
            </div>
            <p className="text-sm font-semibold text-slate-800">
              {doc.fileName || 'Dokumen siap diunduh'}
            </p>
            <p className="text-xs text-slate-500 max-w-md">
              Pratinjau langsung tidak tersedia untuk format file ini. Silakan klik tombol Unduh Berkas atau Buka di Tab Baru di bawah.
            </p>
          </div>
        )}
      </div>
    </Modal>
  );
}
