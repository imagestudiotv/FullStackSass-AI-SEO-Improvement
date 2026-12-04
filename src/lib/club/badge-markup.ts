/**
 * The design's badge snippet (badgeMarkup): "FIND US ON RepGet Network",
 * light or dark, linking to the member's /@handle on RepGet. The weekly
 * badge check (badge-rules.ts) accepts it: any link to repget.com. Pure.
 */
export function badgeMarkup(origin: string, handle: string, theme: "light" | "dark"): string {
  const dark = theme === "dark";
  const href = `${origin.replace(/\/+$/, "")}/@${encodeURIComponent(handle)}`;
  return `<a href="${href}" rel="nofollow" style="display:inline-flex;align-items:center;gap:14px;padding:12px 16px;border:1px solid ${dark ? "#4b4c53" : "#dddfe6"};border-radius:13px;background:${dark ? "#17191d" : "#fff"};color:${dark ? "#fff" : "#20212a"};font:700 14px system-ui,sans-serif;text-decoration:none"><span style="display:block"><span style="display:block;font:600 10px system-ui,sans-serif;letter-spacing:1px;color:${dark ? "#b8bcc5" : "#687281"}">FIND US ON</span><span style="font:800 21px system-ui,sans-serif;color:${dark ? "#fff" : "#20212a"}"><span style="color:#ff783d">R</span>epGet</span> <span style="font:600 12px system-ui,sans-serif">Network</span></span><span style="background:${dark ? "#30251f" : "#fff0e5"};color:#e15f23;padding:8px 11px;border-radius:10px;font-size:18px">&#8599;</span></a>`;
}
