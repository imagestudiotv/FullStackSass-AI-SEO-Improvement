import { EngageIcon, type EngageIconName } from "./engage-icon";

/**
 * The design's icons the profile adds (repget-network-rewards-edition.html
 * ICONS): phone, image, box, briefcase, video. Static markup from the
 * design, never user input. Any base or engagement icon name works too.
 */

const EXTRA = {
  phone: "<path d=\"m3 10 5 0 11-5v14l-11-5H3v-4Zm5 4 2 6h3l-2-5M21 10v4\"/>",
  image: "<rect x=\"3\" y=\"3\" width=\"18\" height=\"18\" rx=\"2\"/><circle cx=\"8\" cy=\"8\" r=\"2\"/><path d=\"m3 17 6-6 4 4 3-3 5 5\"/>",
  box: "<path d=\"m12 3 9 5v8l-9 5-9-5V8l9-5ZM3 8l9 5 9-5m-9 5v8M7.5 5.5l9 5\"/>",
  briefcase: "<rect x=\"3\" y=\"7\" width=\"18\" height=\"14\" rx=\"2\"/><path d=\"M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M3 13h18M10 13v2h4v-2\"/>",
  video: "<rect x=\"3\" y=\"6\" width=\"14\" height=\"12\" rx=\"2\"/><path d=\"m17 10 4-3v10l-4-3z\"/>",
} as const;

export type ProfileIconName = EngageIconName | keyof typeof EXTRA;

export function ProfileIcon({ name, className = "" }: { name: ProfileIconName; className?: string }) {
  if (name in EXTRA) {
    return <svg className={`icon ${className}`.trim()} viewBox="0 0 24 24" aria-hidden="true" dangerouslySetInnerHTML={{ __html: EXTRA[name as keyof typeof EXTRA] }} />;
  }
  return <EngageIcon name={name} className={className} />;
}
