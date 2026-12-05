/**
 * A short confirmation (the design's toast) through the app's one toaster
 * (sonner, mounted by components/deferred-toaster.tsx). Loaded on first use
 * so a public page does not download it before it is needed.
 */
export function showToast(message: string, kind: "success" | "error" = "success"): void {
  void import("sonner")
    .then(({ toast }) => (kind === "error" ? toast.error(message) : toast.success(message)))
    .catch(() => {
      // A toast is a courtesy; the page has already changed.
    });
}
