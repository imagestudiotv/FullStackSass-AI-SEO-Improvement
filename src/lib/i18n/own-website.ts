import type { Locale } from "@/lib/i18n/config";

/**
 * What somebody reads when the address they give as their website is a
 * social page or a share link (client, 2026-12-19: a vm.tiktok.com link was
 * taken as a business). The signed-in forms - the onboarding website step,
 * Websites -> Add website, the growth plan's billing step - in the six
 * languages; the homepage field has its own sentence (lib/i18n/home/hero.ts).
 */
export const OWN_WEBSITE_ONLY: Record<Locale, string> = {
  en: "This is a page on another platform or a short link, not your own website. Please enter the address of your own website, for example yourwebsite.com.",
  es: "Es una página de otra plataforma o un enlace corto, no su propio sitio web. Escriba la dirección de su propio sitio web, por ejemplo susitioweb.com.",
  fr: "C’est une page d’une autre plateforme ou un lien court, pas votre propre site. Saisissez l’adresse de votre propre site, par exemple votresite.com.",
  it: "È una pagina di un’altra piattaforma o un link breve, non il Suo sito. Inserisca l’indirizzo del Suo sito, ad esempio ilsuosito.com.",
  de: "Das ist eine Seite auf einer anderen Plattform oder ein Kurzlink, nicht Ihre eigene Website. Bitte geben Sie die Adresse Ihrer eigenen Website ein, zum Beispiel ihrewebsite.de.",
  ro: "Aceasta este o pagină de pe altă platformă sau un link scurt, nu propriul dumneavoastră site. Introduceți adresa propriului site, de exemplu siteuldumneavoastra.ro.",
};
