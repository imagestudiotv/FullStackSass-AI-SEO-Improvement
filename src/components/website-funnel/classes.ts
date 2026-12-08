/**
 * The website funnels are the client's mockups ported 1:1, so their markup
 * keeps the mockups' class names ("hero-cta idea-composer"). Each page's CSS
 * module holds those names as local classes (website-creation.module.css,
 * website-improvements.module.css, generated from the mockups' CSS); this
 * turns a list of mockup names into the module's hashed ones. A name the
 * module does not define is dropped rather than written as a global class,
 * so nothing collides with the site's own utilities.
 */
export type ModuleClasses = Readonly<Record<string, string>>;

export type Cx = (...names: (string | false | null | undefined)[]) => string;

export function classesFor(styles: ModuleClasses): Cx {
  return (...names) =>
    names
      .filter((name): name is string => typeof name === "string" && name.length > 0)
      .flatMap((name) => name.split(/\s+/))
      .map((name) => styles[name])
      .filter(Boolean)
      .join(" ");
}
