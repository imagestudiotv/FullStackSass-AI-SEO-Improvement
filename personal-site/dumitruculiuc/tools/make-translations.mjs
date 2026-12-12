// Builds the theme's interface translations from tools/i18n/<locale>.json:
//   theme/dumitru/languages/<locale>.l10n.php  (what WordPress 6.5+ loads)
//   theme/dumitru/languages/<locale>.po        (editable, e.g. with Loco Translate or Poedit)
// Only the theme's own words (buttons, labels); Daniel's texts are edited in
// Elementor on each language's page.
//
//   node tools/make-translations.mjs
import { readFileSync, readdirSync, writeFileSync, mkdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const out = path.join(here, "..", "theme", "dumitru", "languages");
mkdirSync(out, { recursive: true });

const BS = String.fromCharCode(92); // backslash
const NUL = String.fromCharCode(0);
/** A PHP single-quoted string; NUL (plural separator) as "\0". */
const php = (s) => s.split(NUL).map((p) => "'" + p.split(BS).join(BS + BS).split("'").join(BS + "'") + "'").join(' . "' + BS + '0" . ');
/** A .po string. */
const po = (s) => '"' + s.split(BS).join(BS + BS).split('"').join(BS + '"') + '"';

for (const file of readdirSync(path.join(here, "i18n")).filter((f) => f.endsWith(".json"))) {
  const t = JSON.parse(readFileSync(path.join(here, "i18n", file), "utf8"));
  const entries = Object.entries(t.messages);
  for (const [key, forms] of Object.entries(t.plurals)) entries.push([key.replace("|", NUL), forms.join(NUL)]);
  const body = entries.map(([k, v]) => `\t\t${php(k)} => ${php(v)},`).join("\n");
  writeFileSync(
    path.join(out, `${t.language}.l10n.php`),
    `<?php\n// Built by tools/make-translations.mjs from tools/i18n/${file}. Edit that file, not this one.\nreturn array(\n\t'domain' => 'dumitru',\n\t'language' => '${t.language}',\n\t'plural-forms' => '${t["plural-forms"]}',\n\t'messages' => array(\n${body}\n\t),\n);\n`
  );
  const nl = BS + "n";
  let p = `msgid ""\nmsgstr ""\n"Project-Id-Version: Dumitru theme${nl}"\n"Language: ${t.language}${nl}"\n"MIME-Version: 1.0${nl}"\n"Content-Type: text/plain; charset=UTF-8${nl}"\n"Content-Transfer-Encoding: 8bit${nl}"\n"Plural-Forms: ${t["plural-forms"]}${nl}"\n"X-Domain: dumitru${nl}"\n\n`;
  for (const [k, v] of Object.entries(t.messages)) p += `msgid ${po(k)}\nmsgstr ${po(v)}\n\n`;
  for (const [key, forms] of Object.entries(t.plurals)) {
    const [one, many] = key.split("|");
    p += `msgid ${po(one)}\nmsgid_plural ${po(many)}\n` + forms.map((f, i) => `msgstr[${i}] ${po(f)}`).join("\n") + "\n\n";
  }
  writeFileSync(path.join(out, `${t.language}.po`), p);
  console.log(t.language, entries.length, "strings");
}
