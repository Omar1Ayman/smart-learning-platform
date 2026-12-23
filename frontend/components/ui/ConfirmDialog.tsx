"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Button } from "@/components/ui/Button";
import { useDialogFocus } from "@/lib/hooks/useDialogFocus";

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: "danger" | "default";
  onConfirm: () => void | Promise<void>;
  onCancel: () => void;
  isPending?: boolean;
}

export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel = "تأكيد",
  cancelLabel = "إلغاء",
  variant = "danger",
  onConfirm,
  onCancel,
  isPending,
}: ConfirmDialogProps) {
  const titleId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);
  useDialogFocus(open, dialogRef);
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => e.key === "Escape" && onCancel();
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [open, onCancel]);

  if (!open || typeof document === "undefined") return null;

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/40 p-4">
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="card w-full max-w-sm p-6 shadow-xl"
      >
        <h2 id={titleId} className="font-display text-lg font-bold text-ink">
          {title}
        </h2>
        {description && <p className="mt-2 text-sm text-ink-400">{description}</p>}
        <div className="mt-6 flex justify-end gap-2">
          <Button variant="ghost" onClick={onCancel} disabled={isPending}>
            {cancelLabel}
          </Button>
          <Button
            variant={variant === "danger" ? "danger" : "primary"}
            onClick={onConfirm}
            disabled={isPending}
          >
            {isPending ? "..." : confirmLabel}
          </Button>
        </div>
      </div>
    </div>,
    document.body
  );
}
export interface ConfirmRequest {
  title: string;
  description?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: "danger" | "default";
  onConfirm: () => void;
}

/**
 * In-app replacement for window.confirm: call requestConfirm({...}) from a
 * click handler and render {confirmDialog} once in the page. Native
 * confirm/alert dialogs are inconsistent with the Arabic UI and are
 * auto-cancelled by browser automation, so they must not be used.
 */
export function useConfirmDialog() {
  const [pending, setPending] = useState<ConfirmRequest | null>(null);
  const requestConfirm = useCallback((request: ConfirmRequest) => {
    setPending(request);
  }, []);
  const confirmDialog = (
    <ConfirmDialog
      open={pending !== null}
      title={pending?.title ?? ""}
      description={pending?.description}
      confirmLabel={pending?.confirmLabel}
      cancelLabel={pending?.cancelLabel}
      variant={pending?.variant}
      onCancel={() => setPending(null)}
      onConfirm={() => {
        const request = pending;
        setPending(null);
        request?.onConfirm();
      }}
    />
  );
  return { requestConfirm, confirmDialog };
}
