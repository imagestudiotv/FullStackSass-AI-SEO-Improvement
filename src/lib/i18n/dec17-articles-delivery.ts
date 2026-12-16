import type { Locale } from "@/lib/i18n/config";

/**
 * Publishing an article by hand, for a website RepGet cannot send to: the
 * steps in the article page's publishing panel (manual-publish.tsx), in the
 * six languages, in the formal address the app uses. {box} is the heading of
 * the form that takes the published address (lib/i18n/live-link.ts).
 */
export type ManualPublishCopy = {
  /** Instead of "not on your website yet", for an article that is there while the connection is gone. */
  liveNotConnected: string;
  title: string;
  stepCopy: string;
  stepPaste: string;
  stepLink: string;
  copy: string;
  copied: string;
  copyFailed: string;
  /** The button waits: it copies the saved article, not what is on screen. */
  saveFirst: string;
};

export const MANUAL_PUBLISH_COPY: Record<Locale, ManualPublishCopy> = {
  en: {
    liveNotConnected: "This article is on your website, but your website is not connected now. Connect it to send changes from here.",
    title: "Or publish it yourself",
    stepCopy: "Copy the article, or download it as a file.",
    stepPaste: "Paste it into a new post on your website and publish it. The first line is the title.",
    stepLink: "Paste its address under “{box}” on this page, so RepGet can check that it is live.",
    copy: "Copy the article",
    copied: "Copied",
    copyFailed: "The article could not be copied. Please download it instead.",
    saveFirst: "Save your changes first. The saved version is copied, not what is on screen.",
  },
  es: {
    liveNotConnected: "Este artículo está en su sitio web, pero ahora su sitio web no está conectado. Conéctelo para enviar cambios desde aquí.",
    title: "O publíquelo usted mismo",
    stepCopy: "Copie el artículo o descárguelo como archivo.",
    stepPaste: "Péguelo en una entrada nueva de su sitio web y publíquela. La primera línea es el título.",
    stepLink: "Pegue su dirección en «{box}», en esta página, para que RepGet compruebe que está publicado.",
    copy: "Copiar el artículo",
    copied: "Copiado",
    copyFailed: "No se ha podido copiar el artículo. Descárguelo en su lugar.",
    saveFirst: "Guarde primero sus cambios. Se copia la versión guardada, no lo que ve en pantalla.",
  },
  fr: {
    liveNotConnected: "Cet article est sur votre site, mais votre site n’est pas connecté actuellement. Connectez-le pour envoyer des modifications depuis cette page.",
    title: "Ou publiez-le vous-même",
    stepCopy: "Copiez l’article ou téléchargez-le sous forme de fichier.",
    stepPaste: "Collez-le dans un nouvel article de votre site et publiez-le. La première ligne est le titre.",
    stepLink: "Collez son adresse sous « {box} », sur cette page, pour que RepGet vérifie qu’il est en ligne.",
    copy: "Copier l’article",
    copied: "Copié",
    copyFailed: "L’article n’a pas pu être copié. Veuillez plutôt le télécharger.",
    saveFirst: "Enregistrez d’abord vos modifications. C’est la version enregistrée qui est copiée, pas ce qui est à l’écran.",
  },
  it: {
    liveNotConnected: "Questo articolo è sul suo sito, ma al momento il sito non è collegato. Lo colleghi per inviare le modifiche da qui.",
    title: "Oppure lo pubblichi lei stesso",
    stepCopy: "Copi l’articolo o lo scarichi come file.",
    stepPaste: "Lo incolli in un nuovo articolo del suo sito e lo pubblichi. La prima riga è il titolo.",
    stepLink: "Incolli il suo indirizzo in «{box}», in questa pagina, così RepGet può verificare che sia online.",
    copy: "Copia l’articolo",
    copied: "Copiato",
    copyFailed: "Non è stato possibile copiare l’articolo. Può scaricarlo.",
    saveFirst: "Salvi prima le modifiche. Viene copiata la versione salvata, non ciò che vede sullo schermo.",
  },
  de: {
    liveNotConnected: "Dieser Artikel steht auf Ihrer Website, aber Ihre Website ist derzeit nicht verbunden. Verbinden Sie sie, um Änderungen von hier aus zu senden.",
    title: "Oder veröffentlichen Sie ihn selbst",
    stepCopy: "Kopieren Sie den Artikel oder laden Sie ihn als Datei herunter.",
    stepPaste: "Fügen Sie ihn in einen neuen Beitrag auf Ihrer Website ein und veröffentlichen Sie diesen. Die erste Zeile ist der Titel.",
    stepLink: "Fügen Sie die Adresse auf dieser Seite unter „{box}“ ein, damit RepGet prüfen kann, ob der Artikel online ist.",
    copy: "Artikel kopieren",
    copied: "Kopiert",
    copyFailed: "Der Artikel konnte nicht kopiert werden. Bitte laden Sie ihn stattdessen herunter.",
    saveFirst: "Speichern Sie zuerst Ihre Änderungen. Kopiert wird die gespeicherte Version, nicht das, was auf dem Bildschirm steht.",
  },
  ro: {
    liveNotConnected: "Acest articol este pe site-ul dumneavoastră, dar site-ul nu este conectat acum. Conectați-l pentru a trimite modificări de aici.",
    title: "Sau publicați-l dumneavoastră",
    stepCopy: "Copiați articolul sau descărcați-l ca fișier.",
    stepPaste: "Lipiți-l într-o postare nouă pe site-ul dumneavoastră și publicați-o. Primul rând este titlul.",
    stepLink: "Lipiți adresa lui la „{box}”, pe această pagină, ca RepGet să poată verifica dacă este publicat.",
    copy: "Copiați articolul",
    copied: "Copiat",
    copyFailed: "Articolul nu a putut fi copiat. Vă rugăm să îl descărcați.",
    saveFirst: "Salvați mai întâi modificările. Se copiază versiunea salvată, nu ce vedeți pe ecran.",
  },
};
