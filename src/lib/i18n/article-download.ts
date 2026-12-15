import type { Locale } from "@/lib/i18n/config";

/**
 * The article page's "Download" button (ticket 2026-11-19, item 4: "the
 * client is having the article ready to publish or download";
 * lib/articles/download.ts). Its own file so the five languages travel
 * together.
 */
export type ArticleDownloadCopy = {
  download: string;
  /** What the HTML file is. */
  hint: string;
  /** The menu's two files (15 Dec 2026). */
  html: string;
  markdown: string;
  markdownHint: string;
};

export const ARTICLE_DOWNLOAD_COPY: Record<Locale, ArticleDownloadCopy> = {
  en: { download: "Download", hint: "Download the article as an HTML file, ready to paste into any website or open in Word or Google Docs.", html: "HTML file", markdown: "Markdown file (.md)", markdownHint: "For blogs and editors that use Markdown." },
  es: { download: "Descargar", hint: "Descargue el artículo como archivo HTML, listo para pegarlo en cualquier sitio web o abrirlo en Word o Google Docs.", html: "Archivo HTML", markdown: "Archivo Markdown (.md)", markdownHint: "Para blogs y editores que usan Markdown." },
  fr: { download: "Télécharger", hint: "Téléchargez l'article en fichier HTML, prêt à coller dans n'importe quel site ou à ouvrir dans Word ou Google Docs.", html: "Fichier HTML", markdown: "Fichier Markdown (.md)", markdownHint: "Pour les blogs et les éditeurs qui utilisent Markdown." },
  it: { download: "Scarica", hint: "Scarichi l'articolo come file HTML, pronto da incollare in qualsiasi sito o da aprire in Word o Google Docs.", html: "File HTML", markdown: "File Markdown (.md)", markdownHint: "Per i blog e gli editor che usano Markdown." },
  de: { download: "Herunterladen", hint: "Laden Sie den Artikel als HTML-Datei herunter, bereit zum Einfügen in jede Website oder zum Öffnen in Word oder Google Docs.", html: "HTML-Datei", markdown: "Markdown-Datei (.md)", markdownHint: "Für Blogs und Editoren, die Markdown verwenden." },
  ro: { download: "Descărcați", hint: "Descărcați articolul ca fișier HTML, gata de lipit în orice site sau de deschis în Word ori Google Docs.", html: "Fișier HTML", markdown: "Fișier Markdown (.md)", markdownHint: "Pentru bloguri și editoare care folosesc Markdown." },
};
