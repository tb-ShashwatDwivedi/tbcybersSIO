import React from "react";
import { Loader2 } from "lucide-react";
import { Modal } from "@tb/cybersio-platform-shared";
import FormApiNotice from "./FormApiNotice";

/** Confirm delete (etc.) with inline neutral API errors — avoids page-level notice hidden under overlay. */
export default function RbacConfirmDialog({
  open,
  title,
  message,
  notice,
  onConfirm,
  onCancel,
  buttonText = "Delete",
  loading,
  loadingText = "Deleting...",
}) {
  if (!open) return null;
  return (
    <Modal isOpen={open} onClose={onCancel} title={title} size="sm" closeOnBackdropClick={false}>
      <div className="flex flex-col gap-3">
        <p className="mt-2 text-center text-gray-700 dark:text-gray-300">{message}</p>
        <FormApiNotice message={notice} className="text-center" />
      </div>
      <div className="m-2 mt-6 flex justify-end gap-2">
        <button type="button" className="btn btn-secondary" onClick={onCancel} disabled={loading}>
          Cancel
        </button>
        <button
          type="button"
          className="btn btn-danger flex items-center justify-center gap-2"
          onClick={onConfirm}
          disabled={loading}
        >
          {loading ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>{loadingText}</span>
            </>
          ) : (
            buttonText
          )}
        </button>
      </div>
    </Modal>
  );
}