/**
 * The composer's icons (design composerIcon): photo, video, background,
 * poll, more, close, check. Static markup from the design, never user input.
 */

const PATHS = {
  photo: '<rect x="3" y="3.5" width="18" height="17" rx="2"/><circle cx="8" cy="8" r="1.7"/><path d="m3 17 5.5-5.5 4 4 3.2-3.2L21 18"/>',
  video: '<rect x="3" y="6" width="13" height="12" rx="2"/><path d="m16 10 5-3v10l-5-3"/>',
  background:
    '<rect x="2.5" y="2.5" width="19" height="19" rx="4.8" fill="currentColor" stroke="none"/><path d="M13.5 2.5h3.2a4.8 4.8 0 0 1 4.8 4.8v5.5c-4.8-.5-8-4.5-8-10.3Z" fill="#ffffff" fill-opacity=".19" stroke="none"/><path d="M7 8.5h10M7 12h10M9.5 15.5h5" stroke="#ffffff" stroke-width="1.7"/>',
  poll: '<path d="M3 20h18M6 16v-5m6 5V4m6 12V8"/>',
  more: '<path d="M12 5v14M5 12h14"/>',
  close: '<path d="m6 6 12 12M18 6 6 18"/>',
  check: '<path d="m5 12 4 4L19 6"/>',
} as const;

export type ComposerIconName = keyof typeof PATHS;

export function ComposerIcon({ name }: { name: ComposerIconName }) {
  return (
    <svg
      className={`composer-symbol symbol-${name}`}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.85"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      dangerouslySetInnerHTML={{ __html: PATHS[name] }}
    />
  );
}
