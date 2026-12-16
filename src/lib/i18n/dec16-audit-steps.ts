import type { Locale } from "@/lib/i18n/config";

/**
 * How to fix each thing the interactive audit finds, step by step, and how to
 * see that it worked (16 Dec ticket). Written text, the same for everybody:
 * nothing here is generated. Each step holds for any website system, so it
 * names the setting and not a product's menu; a step that needs the person
 * who built the site says so.
 *
 * Server only in practice: report-model.ts picks the texts of the findings a
 * viewer may see. Never pass this object to the browser - it names every
 * check, locked ones included.
 *
 * Keyed by finding type (lib/audit/interactive/plan.ts FINDING_TYPES).
 */

export type FixSteps = { steps: string[]; check: string };

const EN: Record<string, FixSteps> = {
  noindex: {
    steps: ["Open the page's settings and find the search engine option, often called “noindex” or “hide from search engines”.", "Switch it off, save and publish the page.", "Keep it on only for pages that should stay out of Google, such as a thank-you page."],
    check: "The URL inspection in Google Search Console says the page can be indexed. Google may need some days to show it.",
  },
  broken_page: {
    steps: ["Open the address in your browser to see the error.", "If the page should exist, restore it or correct the link that points to it.", "If it is gone for good, send its address to the closest page with a permanent (301) redirect."],
    check: "The address opens a working page, without an error.",
  },
  unreachable_page: {
    steps: ["Open the address in a private browser window.", "If it does not open, ask your hosting company to check the server.", "If it opens, ask them whether a firewall blocks automated visitors such as Googlebot."],
    check: "The page opens for you, and a new check can read it.",
  },
  missing_canonical: {
    steps: ["Open the SEO settings of your website system or its SEO extension.", "Switch on canonical addresses, so each page names its own main address.", "No such setting? Ask whoever built the site to add a canonical link to every page."],
    check: "The page source contains rel=\"canonical\" with the right address.",
  },
  missing_lang: {
    steps: ["Set the site's language in the general settings of your website system.", "If that changes nothing, ask whoever built the site to add it to the html tag, for example lang=\"en\"."],
    check: "The html tag at the top of the page source carries your language.",
  },
  no_https: {
    steps: ["Ask your hosting company to switch on a certificate (SSL). Many include it for free.", "Send every http:// address to https:// with a permanent redirect.", "Change old http:// links and pictures inside your pages to https://."],
    check: "Your site opens with https:// and the browser shows no “Not secure” warning.",
  },
  no_robots_txt: {
    steps: ["Look in your website system first: many create this file once search engines are allowed.", "Otherwise make a plain text file named robots.txt with “User-agent: *” on one line and “Disallow:” on the next.", "Put it in the main folder of the site and add a line with your sitemap's address."],
    check: "Your address followed by /robots.txt shows those lines in the browser.",
  },
  no_sitemap_declared: {
    steps: ["Find your sitemap. It is often at /sitemap.xml.", "Open robots.txt, or the setting that controls it, and add “Sitemap:” followed by the sitemap's full address.", "Submit the same address in Google Search Console."],
    check: "The line shows in robots.txt, and Search Console reports the sitemap as read.",
  },
  no_viewport: {
    steps: ["Ask whoever built the site, or the maker of your theme, to add the mobile viewport tag to every page.", "If the theme is old, plan a move to one that is made for phones.", "Open your main pages on a phone and correct what does not fit."],
    check: "The text is readable on a phone without zooming.",
  },
  missing_title: {
    steps: ["Open the page's SEO settings.", "Write a title of up to about 60 characters: what the page offers, then your name.", "Use a different title for each page."],
    check: "The browser tab shows the new title. Google shows it after its next visit.",
  },
  title_too_long: {
    steps: ["Open the page's SEO settings.", "Shorten the title to about 60 characters, with the most important words first.", "Leave out repeated words and long lists."],
    check: "A new check no longer lists the page.",
  },
  title_too_short: {
    steps: ["Open the page's SEO settings.", "Add what you offer, and for whom or where, in up to about 60 characters."],
    check: "The browser tab shows the longer title, and a new check no longer lists the page.",
  },
  missing_meta_description: {
    steps: ["Open the page's SEO settings.", "Write one or two sentences, about 70 to 155 characters: what people find here and why to open it.", "Write a different one for each page."],
    check: "The page source contains your text as the description. Google may still choose another sentence.",
  },
  meta_description_too_long: {
    steps: ["Open the page's SEO settings.", "Shorten the description to about 155 characters and say the most important thing first."],
    check: "A new check no longer lists the page.",
  },
  meta_description_too_short: {
    steps: ["Open the page's SEO settings.", "Add a reason to open the page: what is included, for whom, what makes it different. Aim for 70 to 155 characters."],
    check: "A new check no longer lists the page.",
  },
  missing_h1: {
    steps: ["Open the page in your editor.", "Write one line at the top that says what the page is about.", "Give it the style “Heading 1”, not only large bold text."],
    check: "The page has one Heading 1, and a new check no longer lists it.",
  },
  multiple_h1: {
    steps: ["Choose the heading that describes the whole page and keep it as “Heading 1”.", "Change the others to “Heading 2”.", "If the logo or the theme adds one, ask whoever built the site to change it."],
    check: "The page has only one Heading 1.",
  },
  duplicate_title: {
    steps: ["Look at the pages that share the title.", "Give each one a title for what only that page offers.", "If two pages say the same thing, join them and redirect one to the other."],
    check: "Each page shows its own title in the browser tab.",
  },
  duplicate_meta_description: {
    steps: ["Start with your most important pages.", "Write a description of its own for each: what people find only there."],
    check: "A new check no longer finds the same description twice.",
  },
  thin_content: {
    steps: ["Write down the questions customers ask about this subject.", "Answer each one on the page, with a short heading above it.", "If there is little to say, join the page with a related one and redirect its address."],
    check: "The page answers those questions by itself. Search results can take weeks to change.",
  },
  images_missing_alt: {
    steps: ["Open the picture in your editor or media library and find the “alternative text” field.", "Say in a few words what the picture shows.", "For pure decoration, mark the picture as decorative so its text is left empty on purpose."],
    check: "A new check counts fewer pictures without a description.",
  },
  no_internal_links: {
    steps: ["Open the page and choose two or three related pages.", "Link to them from words that say what people will find there.", "Link back from those pages as well."],
    check: "From this page, people reach other pages of your site in one click.",
  },
  large_page: {
    steps: ["Look for what fills the page: very long lists, or code added by extensions.", "Remove what you do not use and split long lists over several pages.", "Ask whoever built the site to keep large code and pictures in separate files."],
    check: "A new check no longer lists the page as heavy.",
  },
  slow_lcp: {
    steps: ["Find the largest picture at the top of the page.", "Resize it to the size it is shown at and save it as WebP.", "Replace a moving slider at the top with one picture.", "If the page is slow to start, ask your hosting company about caching."],
    check: "A new speed test shows the main content in 2.5 seconds or less.",
  },
  layout_shift: {
    steps: ["Give pictures, videos and ads a fixed width and height.", "Keep space free for banners that load later.", "Load the page on a phone and watch what moves."],
    check: "The page stays still while it loads, and the layout shift is 0.1 or less.",
  },
  blocking_time: {
    steps: ["List the extensions and outside scripts on the page: chat, tracking, pop-ups.", "Remove those you do not use.", "Let the others load after the page has appeared."],
    check: "A new speed test shows a blocking time of 200 ms or less.",
  },
  ai_crawlers_blocked: {
    steps: ["Open robots.txt, or the setting of your website system that controls AI crawlers.", "Remove the “Disallow: /” rule for the assistants you want to allow.", "Check that a firewall or security extension does not block them too."],
    check: "A new check shows these crawlers as allowed.",
  },
  no_structured_data: {
    steps: ["Look for “schema” or “structured data” in your website system or its SEO extension.", "Switch on the type for your organisation and fill in name, logo and address.", "Add the Article type to articles and the Product type to products."],
    check: "The free tool at validator.schema.org finds the data on your page.",
  },
  no_llms_txt: {
    steps: ["List your most important pages, with one plain sentence about each.", "Save the list as a text file named llms.txt.", "Put it in the main folder of your site."],
    check: "Your address followed by /llms.txt opens in the browser. Not every assistant reads this file yet.",
  },
  few_answer_headings: {
    steps: ["Collect the questions your customers ask most.", "Use each one as a heading on the page where it belongs.", "Answer it in the first sentence below, then add detail."],
    check: "Your main pages have headings that are questions, each with its answer right below.",
  },
  entity_unclear: {
    steps: ["Set your site's name in the general settings of your website system.", "Switch on organisation data and fill in name, logo and website.", "Write the name exactly the same everywhere."],
    check: "The free tool at validator.schema.org shows your business name.",
  },
  entity_no_sameas: {
    steps: ["Collect the addresses of your own profiles: Google Business and social networks.", "Add them to your organisation data, in the field “sameAs” or “social profiles”.", "Link back to your website from each profile."],
    check: "The free tool at validator.schema.org lists your profiles under sameAs.",
  },
  local_no_business_schema: {
    steps: ["If you do not serve a local area, set this finding aside.", "Otherwise choose LocalBusiness, or your own trade, in the structured data settings.", "Fill in name, address, phone, opening hours and map link."],
    check: "The free tool at validator.schema.org shows your business with its address and hours.",
  },
  local_no_phone: {
    steps: ["Put your phone number in the header or footer of every page.", "Make it a link that starts with tel: and uses the full international number."],
    check: "Tapping the number on a phone offers to call it.",
  },
  local_no_address: {
    steps: ["Write your full address in the footer and on the contact page.", "Write it exactly as on your Google Business profile.", "Add the same address to your LocalBusiness data."],
    check: "The free tool at validator.schema.org shows the address.",
  },
  local_no_maps_link: {
    steps: ["Open your business in Google Maps and choose Share.", "Put the link, or the map itself, on your contact page.", "No profile yet? Create one for free at google.com/business."],
    check: "The link on your contact page opens your business in Google Maps.",
  },
  local_nap_mismatch: {
    steps: ["Decide which number customers should call.", "Correct it on the page, in the structured data and on your Google Business profile."],
    check: "The same number appears in all three places.",
  },
};

const ES: Record<string, FixSteps> = {
  noindex: {
    steps: ["Abra los ajustes de la página y busque la opción de buscadores, a menudo llamada «noindex» u «ocultar a los buscadores».", "Desactívela, guarde y publique la página.", "Déjela activa solo en páginas que no deban salir en Google, como una página de agradecimiento."],
    check: "La inspección de URL de Google Search Console dice que la página se puede indexar. Google puede tardar unos días en mostrarla.",
  },
  broken_page: {
    steps: ["Abra la dirección en su navegador para ver el error.", "Si la página debe existir, recupérela o corrija el enlace que lleva a ella.", "Si ya no existe, envíe su dirección a la página más parecida con una redirección permanente (301)."],
    check: "La dirección abre una página que funciona, sin error.",
  },
  unreachable_page: {
    steps: ["Abra la dirección en una ventana privada del navegador.", "Si no se abre, pida a su empresa de alojamiento que revise el servidor.", "Si se abre, pregúnteles si un cortafuegos bloquea a visitantes automáticos como Googlebot."],
    check: "La página se abre y una nueva revisión puede leerla.",
  },
  missing_canonical: {
    steps: ["Abra los ajustes SEO de su sistema web o de su extensión SEO.", "Active las direcciones canónicas, para que cada página indique su dirección principal.", "¿No existe ese ajuste? Pida a quien creó la web que añada un enlace canónico a cada página."],
    check: "El código de la página contiene rel=\"canonical\" con la dirección correcta.",
  },
  missing_lang: {
    steps: ["Defina el idioma de la web en los ajustes generales de su sistema web.", "Si no cambia nada, pida a quien creó la web que lo añada a la etiqueta html, por ejemplo lang=\"es\"."],
    check: "La etiqueta html, al principio del código de la página, lleva su idioma.",
  },
  no_https: {
    steps: ["Pida a su empresa de alojamiento que active un certificado (SSL). Muchas lo incluyen gratis.", "Envíe cada dirección http:// a https:// con una redirección permanente.", "Cambie a https:// los enlaces e imágenes antiguos con http:// dentro de sus páginas."],
    check: "Su web se abre con https:// y el navegador no muestra el aviso «No es seguro».",
  },
  no_robots_txt: {
    steps: ["Mire primero en su sistema web: muchos crean este archivo al permitir los buscadores.", "Si no, cree un archivo de texto llamado robots.txt con «User-agent: *» en una línea y «Disallow:» en la siguiente.", "Póngalo en la carpeta principal de la web y añada una línea con la dirección de su mapa del sitio."],
    check: "Su dirección seguida de /robots.txt muestra esas líneas en el navegador.",
  },
  no_sitemap_declared: {
    steps: ["Localice su mapa del sitio. Suele estar en /sitemap.xml.", "Abra robots.txt, o el ajuste que lo controla, y añada «Sitemap:» seguido de la dirección completa.", "Envíe la misma dirección en Google Search Console."],
    check: "La línea aparece en robots.txt y Search Console indica que leyó el mapa del sitio.",
  },
  no_viewport: {
    steps: ["Pida a quien creó la web, o al autor del tema, que añada la etiqueta viewport para móviles en todas las páginas.", "Si el tema es antiguo, planifique el cambio a uno pensado para móviles.", "Abra sus páginas principales en un móvil y corrija lo que no encaje."],
    check: "El texto se lee en un móvil sin ampliar.",
  },
  missing_title: {
    steps: ["Abra los ajustes SEO de la página.", "Escriba un título de hasta unos 60 caracteres: qué ofrece la página y después su nombre.", "Use un título distinto en cada página."],
    check: "La pestaña del navegador muestra el título nuevo. Google lo muestra tras su próxima visita.",
  },
  title_too_long: {
    steps: ["Abra los ajustes SEO de la página.", "Acorte el título a unos 60 caracteres, con las palabras más importantes al principio.", "Quite palabras repetidas y listas largas."],
    check: "Una nueva revisión ya no incluye la página.",
  },
  title_too_short: {
    steps: ["Abra los ajustes SEO de la página.", "Añada qué ofrece y para quién o dónde, en hasta unos 60 caracteres."],
    check: "La pestaña del navegador muestra el título más largo y una nueva revisión ya no incluye la página.",
  },
  missing_meta_description: {
    steps: ["Abra los ajustes SEO de la página.", "Escriba una o dos frases, de unos 70 a 155 caracteres: qué se encuentra aquí y por qué abrirla.", "Escriba una distinta para cada página."],
    check: "El código de la página contiene su texto como descripción. Aun así, Google puede elegir otra frase.",
  },
  meta_description_too_long: {
    steps: ["Abra los ajustes SEO de la página.", "Acorte la descripción a unos 155 caracteres y diga primero lo más importante."],
    check: "Una nueva revisión ya no incluye la página.",
  },
  meta_description_too_short: {
    steps: ["Abra los ajustes SEO de la página.", "Añada un motivo para abrirla: qué incluye, para quién, qué la distingue. Lo ideal son de 70 a 155 caracteres."],
    check: "Una nueva revisión ya no incluye la página.",
  },
  missing_h1: {
    steps: ["Abra la página en su editor.", "Escriba arriba una línea que diga de qué trata la página.", "Dele el estilo «Encabezado 1», no solo texto grande en negrita."],
    check: "La página tiene un Encabezado 1 y una nueva revisión ya no la incluye.",
  },
  multiple_h1: {
    steps: ["Elija el encabezado que describe toda la página y déjelo como «Encabezado 1».", "Cambie los demás a «Encabezado 2».", "Si el logotipo o el tema añaden uno, pida a quien creó la web que lo cambie."],
    check: "La página tiene un solo Encabezado 1.",
  },
  duplicate_title: {
    steps: ["Mire las páginas que comparten el título.", "Dé a cada una un título sobre lo que solo ofrece esa página.", "Si dos páginas dicen lo mismo, únalas y redirija una a la otra."],
    check: "Cada página muestra su propio título en la pestaña del navegador.",
  },
  duplicate_meta_description: {
    steps: ["Empiece por sus páginas más importantes.", "Escriba una descripción propia para cada una: lo que solo se encuentra allí."],
    check: "Una nueva revisión ya no encuentra la misma descripción dos veces.",
  },
  thin_content: {
    steps: ["Anote las preguntas que hacen los clientes sobre este tema.", "Responda a cada una en la página, con un encabezado corto encima.", "Si hay poco que decir, una la página con otra relacionada y redirija su dirección."],
    check: "La página responde por sí sola a esas preguntas. Los resultados de búsqueda pueden tardar semanas en cambiar.",
  },
  images_missing_alt: {
    steps: ["Abra la imagen en su editor o biblioteca de medios y busque el campo «texto alternativo».", "Diga en pocas palabras qué muestra la imagen.", "Si es solo decoración, márquela como decorativa para dejar el texto vacío a propósito."],
    check: "Una nueva revisión cuenta menos imágenes sin descripción.",
  },
  no_internal_links: {
    steps: ["Abra la página y elija dos o tres páginas relacionadas.", "Enlácelas con palabras que digan qué se encontrará allí.", "Enlace también de vuelta desde esas páginas."],
    check: "Desde esta página se llega a otras páginas de su web con un clic.",
  },
  large_page: {
    steps: ["Busque qué llena la página: listas muy largas o código añadido por extensiones.", "Quite lo que no use y reparta las listas largas en varias páginas.", "Pida a quien creó la web que guarde el código y las imágenes grandes en archivos aparte."],
    check: "Una nueva revisión ya no marca la página como pesada.",
  },
  slow_lcp: {
    steps: ["Localice la imagen más grande en la parte superior de la página.", "Ajústela al tamaño en que se muestra y guárdela como WebP.", "Cambie un carrusel en movimiento por una sola imagen.", "Si la página tarda en empezar, pregunte a su alojamiento por la caché."],
    check: "Una nueva prueba de velocidad muestra el contenido principal en 2,5 segundos o menos.",
  },
  layout_shift: {
    steps: ["Dé a imágenes, vídeos y anuncios un ancho y un alto fijos.", "Reserve espacio para los avisos que cargan más tarde.", "Cargue la página en un móvil y observe qué se mueve."],
    check: "La página no se mueve al cargar y el salto de diseño es de 0,1 o menos.",
  },
  blocking_time: {
    steps: ["Anote las extensiones y los scripts externos de la página: chat, seguimiento, ventanas emergentes.", "Quite los que no use.", "Haga que los demás carguen cuando la página ya se vea."],
    check: "Una nueva prueba de velocidad muestra un tiempo de bloqueo de 200 ms o menos.",
  },
  ai_crawlers_blocked: {
    steps: ["Abra robots.txt, o el ajuste de su sistema web que controla los rastreadores de IA.", "Quite la regla «Disallow: /» de los asistentes que quiera permitir.", "Compruebe que un cortafuegos o una extensión de seguridad no los bloquee también."],
    check: "Una nueva revisión muestra estos rastreadores como permitidos.",
  },
  no_structured_data: {
    steps: ["Busque «schema» o «datos estructurados» en su sistema web o en su extensión SEO.", "Active el tipo de su organización y rellene nombre, logotipo y dirección.", "Añada el tipo Article a los artículos y el tipo Product a los productos."],
    check: "La herramienta gratuita validator.schema.org encuentra los datos en su página.",
  },
  no_llms_txt: {
    steps: ["Haga una lista de sus páginas más importantes, con una frase sencilla sobre cada una.", "Guarde la lista como archivo de texto con el nombre llms.txt.", "Póngalo en la carpeta principal de su web."],
    check: "Su dirección seguida de /llms.txt se abre en el navegador. No todos los asistentes leen aún este archivo.",
  },
  few_answer_headings: {
    steps: ["Reúna las preguntas que más hacen sus clientes.", "Use cada una como encabezado en la página que le corresponda.", "Respóndala en la primera frase de debajo y después dé detalles."],
    check: "Sus páginas principales tienen encabezados que son preguntas, con la respuesta justo debajo.",
  },
  entity_unclear: {
    steps: ["Defina el nombre de su web en los ajustes generales de su sistema web.", "Active los datos de organización y rellene nombre, logotipo y web.", "Escriba el nombre exactamente igual en todas partes."],
    check: "La herramienta gratuita validator.schema.org muestra el nombre de su empresa.",
  },
  entity_no_sameas: {
    steps: ["Reúna las direcciones de sus propios perfiles: empresa en Google y redes sociales.", "Añádalas a los datos de su organización, en el campo «sameAs» o «perfiles sociales».", "Enlace también a su web desde cada perfil."],
    check: "La herramienta gratuita validator.schema.org muestra sus perfiles en sameAs.",
  },
  local_no_business_schema: {
    steps: ["Si no atiende una zona concreta, aparte este hallazgo.", "Si la atiende, elija LocalBusiness, o su propio oficio, en los ajustes de datos estructurados.", "Rellene nombre, dirección, teléfono, horario y enlace del mapa."],
    check: "La herramienta gratuita validator.schema.org muestra su empresa con dirección y horario.",
  },
  local_no_phone: {
    steps: ["Ponga su teléfono en la cabecera o el pie de todas las páginas.", "Haga que sea un enlace que empiece por tel: con el número internacional completo."],
    check: "Al tocar el número en un móvil, este ofrece llamar.",
  },
  local_no_address: {
    steps: ["Escriba su dirección completa en el pie y en la página de contacto.", "Escríbala exactamente como en su perfil de empresa de Google.", "Añada la misma dirección a sus datos LocalBusiness."],
    check: "La herramienta gratuita validator.schema.org muestra la dirección.",
  },
  local_no_maps_link: {
    steps: ["Abra su empresa en Google Maps y elija Compartir.", "Ponga el enlace, o el propio mapa, en su página de contacto.", "¿Aún no tiene perfil? Créelo gratis en google.com/business."],
    check: "El enlace de su página de contacto abre su empresa en Google Maps.",
  },
  local_nap_mismatch: {
    steps: ["Decida a qué número deben llamar los clientes.", "Corríjalo en la página, en los datos estructurados y en su perfil de empresa de Google."],
    check: "El mismo número aparece en los tres sitios.",
  },
};

const FR: Record<string, FixSteps> = {
  noindex: {
    steps: ["Ouvrez les réglages de la page et cherchez l'option des moteurs de recherche, souvent appelée « noindex » ou « masquer aux moteurs de recherche ».", "Désactivez-la, enregistrez et publiez la page.", "Gardez-la uniquement pour les pages qui ne doivent pas être dans Google, comme une page de remerciement."],
    check: "L'inspection d'URL de Google Search Console indique que la page peut être indexée. Google peut mettre quelques jours à l'afficher.",
  },
  broken_page: {
    steps: ["Ouvrez l'adresse dans votre navigateur pour voir l'erreur.", "Si la page doit exister, rétablissez-la ou corrigez le lien qui y mène.", "Si elle a disparu pour de bon, envoyez son adresse vers la page la plus proche avec une redirection permanente (301)."],
    check: "L'adresse ouvre une page qui fonctionne, sans erreur.",
  },
  unreachable_page: {
    steps: ["Ouvrez l'adresse dans une fenêtre de navigation privée.", "Si elle ne s'ouvre pas, demandez à votre hébergeur de vérifier le serveur.", "Si elle s'ouvre, demandez-lui si un pare-feu bloque les visiteurs automatiques comme Googlebot."],
    check: "La page s'ouvre chez vous et une nouvelle analyse peut la lire.",
  },
  missing_canonical: {
    steps: ["Ouvrez les réglages SEO de votre système de site ou de son extension SEO.", "Activez les adresses canoniques, pour que chaque page indique son adresse principale.", "Ce réglage n'existe pas ? Demandez à la personne qui a créé le site d'ajouter un lien canonique à chaque page."],
    check: "Le code source de la page contient rel=\"canonical\" avec la bonne adresse.",
  },
  missing_lang: {
    steps: ["Définissez la langue du site dans les réglages généraux de votre système de site.", "Si rien ne change, demandez à la personne qui a créé le site de l'ajouter à la balise html, par exemple lang=\"fr\"."],
    check: "La balise html, au début du code source, indique votre langue.",
  },
  no_https: {
    steps: ["Demandez à votre hébergeur d'activer un certificat (SSL). Beaucoup l'incluent gratuitement.", "Envoyez chaque adresse http:// vers https:// avec une redirection permanente.", "Remplacez par https:// les anciens liens et images en http:// dans vos pages."],
    check: "Votre site s'ouvre en https:// et le navigateur n'affiche pas « Non sécurisé ».",
  },
  no_robots_txt: {
    steps: ["Regardez d'abord dans votre système de site : beaucoup créent ce fichier dès que les moteurs sont autorisés.", "Sinon, créez un fichier texte nommé robots.txt avec « User-agent: * » sur une ligne et « Disallow: » sur la suivante.", "Placez-le dans le dossier principal du site et ajoutez une ligne avec l'adresse de votre sitemap."],
    check: "Votre adresse suivie de /robots.txt affiche ces lignes dans le navigateur.",
  },
  no_sitemap_declared: {
    steps: ["Trouvez votre sitemap. Il est souvent à l'adresse /sitemap.xml.", "Ouvrez robots.txt, ou le réglage qui le gère, et ajoutez « Sitemap: » suivi de l'adresse complète.", "Envoyez la même adresse dans Google Search Console."],
    check: "La ligne figure dans robots.txt et Search Console indique que le sitemap a été lu.",
  },
  no_viewport: {
    steps: ["Demandez à la personne qui a créé le site, ou à l'auteur du thème, d'ajouter la balise viewport mobile sur toutes les pages.", "Si le thème est ancien, prévoyez d'en changer pour un thème conçu pour les téléphones.", "Ouvrez vos pages principales sur un téléphone et corrigez ce qui dépasse."],
    check: "Le texte se lit sur un téléphone sans zoomer.",
  },
  missing_title: {
    steps: ["Ouvrez les réglages SEO de la page.", "Écrivez un titre d'environ 60 caractères au plus : ce que propose la page, puis votre nom.", "Utilisez un titre différent pour chaque page."],
    check: "L'onglet du navigateur affiche le nouveau titre. Google l'affiche après sa prochaine visite.",
  },
  title_too_long: {
    steps: ["Ouvrez les réglages SEO de la page.", "Raccourcissez le titre à environ 60 caractères, les mots importants au début.", "Retirez les mots répétés et les longues listes."],
    check: "Une nouvelle analyse ne signale plus la page.",
  },
  title_too_short: {
    steps: ["Ouvrez les réglages SEO de la page.", "Ajoutez ce que vous proposez, et pour qui ou où, en 60 caractères environ au plus."],
    check: "L'onglet du navigateur affiche le titre plus long et une nouvelle analyse ne signale plus la page.",
  },
  missing_meta_description: {
    steps: ["Ouvrez les réglages SEO de la page.", "Écrivez une ou deux phrases, d'environ 70 à 155 caractères : ce qu'on y trouve et pourquoi l'ouvrir.", "Écrivez-en une différente pour chaque page."],
    check: "Le code source contient votre texte comme description. Google peut tout de même choisir une autre phrase.",
  },
  meta_description_too_long: {
    steps: ["Ouvrez les réglages SEO de la page.", "Raccourcissez la description à environ 155 caractères et dites l'essentiel d'abord."],
    check: "Une nouvelle analyse ne signale plus la page.",
  },
  meta_description_too_short: {
    steps: ["Ouvrez les réglages SEO de la page.", "Ajoutez une raison d'ouvrir la page : ce qui est inclus, pour qui, ce qui la distingue. Visez 70 à 155 caractères."],
    check: "Une nouvelle analyse ne signale plus la page.",
  },
  missing_h1: {
    steps: ["Ouvrez la page dans votre éditeur.", "Écrivez en haut une ligne qui dit de quoi parle la page.", "Donnez-lui le style « Titre 1 », pas seulement un grand texte en gras."],
    check: "La page a un Titre 1 et une nouvelle analyse ne la signale plus.",
  },
  multiple_h1: {
    steps: ["Choisissez le titre qui décrit toute la page et gardez-le en « Titre 1 ».", "Passez les autres en « Titre 2 ».", "Si le logo ou le thème en ajoute un, demandez à la personne qui a créé le site de le changer."],
    check: "La page n'a qu'un seul Titre 1.",
  },
  duplicate_title: {
    steps: ["Regardez les pages qui partagent ce titre.", "Donnez à chacune un titre sur ce qu'elle seule propose.", "Si deux pages disent la même chose, réunissez-les et redirigez l'une vers l'autre."],
    check: "Chaque page affiche son propre titre dans l'onglet du navigateur.",
  },
  duplicate_meta_description: {
    steps: ["Commencez par vos pages les plus importantes.", "Écrivez pour chacune sa propre description : ce qu'on ne trouve que là."],
    check: "Une nouvelle analyse ne trouve plus deux fois la même description.",
  },
  thin_content: {
    steps: ["Notez les questions que les clients posent sur ce sujet.", "Répondez à chacune sur la page, avec un court titre au-dessus.", "S'il y a peu à dire, réunissez la page avec une page proche et redirigez son adresse."],
    check: "La page répond seule à ces questions. Les résultats de recherche peuvent mettre des semaines à changer.",
  },
  images_missing_alt: {
    steps: ["Ouvrez l'image dans votre éditeur ou votre médiathèque et cherchez le champ « texte alternatif ».", "Dites en quelques mots ce que montre l'image.", "Pour une simple décoration, marquez l'image comme décorative afin que le texte reste vide exprès."],
    check: "Une nouvelle analyse compte moins d'images sans description.",
  },
  no_internal_links: {
    steps: ["Ouvrez la page et choisissez deux ou trois pages proches.", "Faites des liens vers elles avec des mots qui disent ce qu'on y trouvera.", "Faites aussi un lien en retour depuis ces pages."],
    check: "Depuis cette page, on atteint d'autres pages de votre site en un clic.",
  },
  large_page: {
    steps: ["Cherchez ce qui remplit la page : de très longues listes ou du code ajouté par des extensions.", "Retirez ce que vous n'utilisez pas et répartissez les longues listes sur plusieurs pages.", "Demandez à la personne qui a créé le site de garder le code et les images lourds dans des fichiers séparés."],
    check: "Une nouvelle analyse ne signale plus la page comme lourde.",
  },
  slow_lcp: {
    steps: ["Trouvez la plus grande image en haut de la page.", "Réduisez-la à la taille affichée et enregistrez-la en WebP.", "Remplacez un carrousel animé par une seule image.", "Si la page est lente à démarrer, parlez de mise en cache à votre hébergeur."],
    check: "Un nouveau test de vitesse affiche le contenu principal en 2,5 secondes ou moins.",
  },
  layout_shift: {
    steps: ["Donnez aux images, vidéos et publicités une largeur et une hauteur fixes.", "Réservez de la place pour les bandeaux qui se chargent plus tard.", "Chargez la page sur un téléphone et observez ce qui bouge."],
    check: "La page reste stable pendant le chargement et le décalage est de 0,1 ou moins.",
  },
  blocking_time: {
    steps: ["Listez les extensions et les scripts externes de la page : chat, suivi, fenêtres surgissantes.", "Retirez ceux que vous n'utilisez pas.", "Faites charger les autres une fois la page affichée."],
    check: "Un nouveau test de vitesse affiche un temps de blocage de 200 ms ou moins.",
  },
  ai_crawlers_blocked: {
    steps: ["Ouvrez robots.txt, ou le réglage de votre système de site qui gère les robots d'IA.", "Retirez la règle « Disallow: / » pour les assistants que vous voulez autoriser.", "Vérifiez qu'un pare-feu ou une extension de sécurité ne les bloque pas aussi."],
    check: "Une nouvelle analyse indique que ces robots sont autorisés.",
  },
  no_structured_data: {
    steps: ["Cherchez « schema » ou « données structurées » dans votre système de site ou son extension SEO.", "Activez le type de votre organisation et remplissez le nom, le logo et l'adresse.", "Ajoutez le type Article aux articles et le type Product aux produits."],
    check: "L'outil gratuit validator.schema.org trouve les données sur votre page.",
  },
  no_llms_txt: {
    steps: ["Listez vos pages les plus importantes, avec une phrase simple sur chacune.", "Enregistrez la liste dans un fichier texte nommé llms.txt.", "Placez-le dans le dossier principal de votre site."],
    check: "Votre adresse suivie de /llms.txt s'ouvre dans le navigateur. Tous les assistants ne lisent pas encore ce fichier.",
  },
  few_answer_headings: {
    steps: ["Réunissez les questions que vos clients posent le plus.", "Utilisez chacune comme titre sur la page qui convient.", "Répondez dans la première phrase en dessous, puis donnez des détails."],
    check: "Vos pages principales ont des titres en forme de question, avec la réponse juste en dessous.",
  },
  entity_unclear: {
    steps: ["Définissez le nom du site dans les réglages généraux de votre système de site.", "Activez les données d'organisation et remplissez le nom, le logo et le site.", "Écrivez le nom exactement de la même façon partout."],
    check: "L'outil gratuit validator.schema.org affiche le nom de votre entreprise.",
  },
  entity_no_sameas: {
    steps: ["Réunissez les adresses de vos propres profils : fiche Google et réseaux sociaux.", "Ajoutez-les à vos données d'organisation, dans le champ « sameAs » ou « profils sociaux ».", "Faites aussi un lien vers votre site depuis chaque profil."],
    check: "L'outil gratuit validator.schema.org liste vos profils sous sameAs.",
  },
  local_no_business_schema: {
    steps: ["Si vous ne servez pas une zone locale, mettez ce constat de côté.", "Sinon, choisissez LocalBusiness, ou votre métier, dans les réglages des données structurées.", "Remplissez le nom, l'adresse, le téléphone, les horaires et le lien de la carte."],
    check: "L'outil gratuit validator.schema.org affiche votre entreprise avec son adresse et ses horaires.",
  },
  local_no_phone: {
    steps: ["Placez votre numéro de téléphone dans l'en-tête ou le pied de toutes les pages.", "Faites-en un lien qui commence par tel: avec le numéro international complet."],
    check: "Toucher le numéro sur un téléphone propose d'appeler.",
  },
  local_no_address: {
    steps: ["Écrivez votre adresse complète dans le pied de page et sur la page de contact.", "Écrivez-la exactement comme sur votre fiche d'établissement Google.", "Ajoutez la même adresse à vos données LocalBusiness."],
    check: "L'outil gratuit validator.schema.org affiche l'adresse.",
  },
  local_no_maps_link: {
    steps: ["Ouvrez votre entreprise dans Google Maps et choisissez Partager.", "Placez le lien, ou la carte elle-même, sur votre page de contact.", "Pas encore de fiche ? Créez-la gratuitement sur google.com/business."],
    check: "Le lien de votre page de contact ouvre votre entreprise dans Google Maps.",
  },
  local_nap_mismatch: {
    steps: ["Décidez quel numéro les clients doivent appeler.", "Corrigez-le sur la page, dans les données structurées et sur votre fiche d'établissement Google."],
    check: "Le même numéro figure aux trois endroits.",
  },
};

const IT: Record<string, FixSteps> = {
  noindex: {
    steps: ["Apra le impostazioni della pagina e cerchi l'opzione per i motori di ricerca, spesso chiamata «noindex» o «nascondi ai motori di ricerca».", "La disattivi, salvi e pubblichi la pagina.", "La lasci attiva solo per le pagine che non devono apparire su Google, come una pagina di ringraziamento."],
    check: "Il controllo URL di Google Search Console dice che la pagina può essere indicizzata. Google può impiegare alcuni giorni per mostrarla.",
  },
  broken_page: {
    steps: ["Apra l'indirizzo nel browser per vedere l'errore.", "Se la pagina deve esistere, la ripristini o corregga il link che porta lì.", "Se non esiste più, invii il suo indirizzo alla pagina più simile con un reindirizzamento permanente (301)."],
    check: "L'indirizzo apre una pagina che funziona, senza errori.",
  },
  unreachable_page: {
    steps: ["Apra l'indirizzo in una finestra privata del browser.", "Se non si apre, chieda al suo servizio di hosting di controllare il server.", "Se si apre, chieda se un firewall blocca i visitatori automatici come Googlebot."],
    check: "La pagina si apre e un nuovo controllo riesce a leggerla.",
  },
  missing_canonical: {
    steps: ["Apra le impostazioni SEO del sistema del suo sito o della sua estensione SEO.", "Attivi gli indirizzi canonici, così ogni pagina indica il proprio indirizzo principale.", "Non trova l'impostazione? Chieda a chi ha creato il sito di aggiungere un link canonico a ogni pagina."],
    check: "Il codice della pagina contiene rel=\"canonical\" con l'indirizzo giusto.",
  },
  missing_lang: {
    steps: ["Imposti la lingua del sito nelle impostazioni generali del sistema.", "Se non cambia nulla, chieda a chi ha creato il sito di aggiungerla al tag html, per esempio lang=\"it\"."],
    check: "Il tag html, all'inizio del codice della pagina, riporta la sua lingua.",
  },
  no_https: {
    steps: ["Chieda al suo servizio di hosting di attivare un certificato (SSL). Molti lo includono gratis.", "Invii ogni indirizzo http:// a https:// con un reindirizzamento permanente.", "Cambi in https:// i vecchi link e le immagini http:// dentro le sue pagine."],
    check: "Il sito si apre con https:// e il browser non mostra l'avviso «Non sicuro».",
  },
  no_robots_txt: {
    steps: ["Guardi prima nel sistema del sito: molti creano questo file quando i motori di ricerca sono ammessi.", "Altrimenti crei un file di testo chiamato robots.txt con «User-agent: *» su una riga e «Disallow:» sulla successiva.", "Lo metta nella cartella principale del sito e aggiunga una riga con l'indirizzo della sitemap."],
    check: "Il suo indirizzo seguito da /robots.txt mostra quelle righe nel browser.",
  },
  no_sitemap_declared: {
    steps: ["Trovi la sua sitemap. Spesso è a /sitemap.xml.", "Apra robots.txt, o l'impostazione che lo gestisce, e aggiunga «Sitemap:» seguito dall'indirizzo completo.", "Invii lo stesso indirizzo in Google Search Console."],
    check: "La riga compare in robots.txt e Search Console segnala la sitemap come letta.",
  },
  no_viewport: {
    steps: ["Chieda a chi ha creato il sito, o all'autore del tema, di aggiungere il tag viewport per i telefoni a ogni pagina.", "Se il tema è vecchio, pianifichi il passaggio a uno pensato per i telefoni.", "Apra le pagine principali su un telefono e corregga ciò che non ci sta."],
    check: "Il testo si legge su un telefono senza ingrandire.",
  },
  missing_title: {
    steps: ["Apra le impostazioni SEO della pagina.", "Scriva un titolo di circa 60 caratteri al massimo: cosa offre la pagina, poi il suo nome.", "Usi un titolo diverso per ogni pagina."],
    check: "La scheda del browser mostra il nuovo titolo. Google lo mostra dopo la prossima visita.",
  },
  title_too_long: {
    steps: ["Apra le impostazioni SEO della pagina.", "Accorci il titolo a circa 60 caratteri, con le parole più importanti all'inizio.", "Tolga le parole ripetute e gli elenchi lunghi."],
    check: "Un nuovo controllo non elenca più la pagina.",
  },
  title_too_short: {
    steps: ["Apra le impostazioni SEO della pagina.", "Aggiunga cosa offre, e per chi o dove, in circa 60 caratteri al massimo."],
    check: "La scheda del browser mostra il titolo più lungo e un nuovo controllo non elenca più la pagina.",
  },
  missing_meta_description: {
    steps: ["Apra le impostazioni SEO della pagina.", "Scriva una o due frasi, circa 70-155 caratteri: cosa si trova qui e perché aprirla.", "Ne scriva una diversa per ogni pagina."],
    check: "Il codice della pagina contiene il suo testo come descrizione. Google può comunque scegliere un'altra frase.",
  },
  meta_description_too_long: {
    steps: ["Apra le impostazioni SEO della pagina.", "Accorci la descrizione a circa 155 caratteri e dica prima la cosa più importante."],
    check: "Un nuovo controllo non elenca più la pagina.",
  },
  meta_description_too_short: {
    steps: ["Apra le impostazioni SEO della pagina.", "Aggiunga un motivo per aprirla: cosa include, per chi è, cosa la distingue. Punti a 70-155 caratteri."],
    check: "Un nuovo controllo non elenca più la pagina.",
  },
  missing_h1: {
    steps: ["Apra la pagina nell'editor.", "Scriva in alto una riga che dica di cosa parla la pagina.", "Le dia lo stile «Titolo 1», non solo un testo grande in grassetto."],
    check: "La pagina ha un Titolo 1 e un nuovo controllo non la elenca più.",
  },
  multiple_h1: {
    steps: ["Scelga il titolo che descrive tutta la pagina e lo lasci come «Titolo 1».", "Cambi gli altri in «Titolo 2».", "Se il logo o il tema ne aggiunge uno, chieda a chi ha creato il sito di cambiarlo."],
    check: "La pagina ha un solo Titolo 1.",
  },
  duplicate_title: {
    steps: ["Guardi le pagine che condividono il titolo.", "Dia a ciascuna un titolo su ciò che offre solo quella pagina.", "Se due pagine dicono la stessa cosa, le unisca e reindirizzi una all'altra."],
    check: "Ogni pagina mostra il proprio titolo nella scheda del browser.",
  },
  duplicate_meta_description: {
    steps: ["Cominci dalle pagine più importanti.", "Scriva per ciascuna una descrizione propria: ciò che si trova solo lì."],
    check: "Un nuovo controllo non trova più due volte la stessa descrizione.",
  },
  thin_content: {
    steps: ["Annoti le domande che i clienti fanno su questo argomento.", "Risponda a ognuna nella pagina, con un titolo breve sopra.", "Se c'è poco da dire, unisca la pagina a una simile e reindirizzi il suo indirizzo."],
    check: "La pagina risponde da sola a quelle domande. I risultati di ricerca possono impiegare settimane per cambiare.",
  },
  images_missing_alt: {
    steps: ["Apra l'immagine nell'editor o nella libreria multimediale e cerchi il campo «testo alternativo».", "Dica in poche parole cosa mostra l'immagine.", "Se è solo decorazione, la segni come decorativa, così il testo resta vuoto di proposito."],
    check: "Un nuovo controllo conta meno immagini senza descrizione.",
  },
  no_internal_links: {
    steps: ["Apra la pagina e scelga due o tre pagine collegate per argomento.", "Le colleghi con parole che dicano cosa si troverà lì.", "Aggiunga un link di ritorno anche da quelle pagine."],
    check: "Da questa pagina si raggiungono altre pagine del sito con un clic.",
  },
  large_page: {
    steps: ["Cerchi cosa riempie la pagina: elenchi molto lunghi o codice aggiunto dalle estensioni.", "Tolga ciò che non usa e divida gli elenchi lunghi su più pagine.", "Chieda a chi ha creato il sito di tenere codice e immagini pesanti in file separati."],
    check: "Un nuovo controllo non segnala più la pagina come pesante.",
  },
  slow_lcp: {
    steps: ["Trovi l'immagine più grande nella parte alta della pagina.", "La ridimensioni alla misura con cui viene mostrata e la salvi come WebP.", "Sostituisca un carosello in movimento con una sola immagine.", "Se la pagina è lenta a partire, chieda al suo hosting informazioni sulla cache."],
    check: "Un nuovo test di velocità mostra il contenuto principale in 2,5 secondi o meno.",
  },
  layout_shift: {
    steps: ["Dia a immagini, video e annunci larghezza e altezza fisse.", "Riservi spazio ai banner che si caricano più tardi.", "Carichi la pagina su un telefono e osservi cosa si muove."],
    check: "La pagina resta ferma durante il caricamento e lo spostamento è 0,1 o meno.",
  },
  blocking_time: {
    steps: ["Elenchi le estensioni e gli script esterni della pagina: chat, tracciamento, finestre a comparsa.", "Tolga quelli che non usa.", "Faccia caricare gli altri quando la pagina è già visibile."],
    check: "Un nuovo test di velocità mostra un tempo di blocco di 200 ms o meno.",
  },
  ai_crawlers_blocked: {
    steps: ["Apra robots.txt, o l'impostazione del sistema che gestisce i crawler IA.", "Tolga la regola «Disallow: /» per gli assistenti che vuole ammettere.", "Controlli che un firewall o un'estensione di sicurezza non li blocchi a sua volta."],
    check: "Un nuovo controllo mostra questi crawler come ammessi.",
  },
  no_structured_data: {
    steps: ["Cerchi «schema» o «dati strutturati» nel sistema del sito o nella sua estensione SEO.", "Attivi il tipo della sua organizzazione e compili nome, logo e indirizzo.", "Aggiunga il tipo Article agli articoli e il tipo Product ai prodotti."],
    check: "Lo strumento gratuito validator.schema.org trova i dati nella sua pagina.",
  },
  no_llms_txt: {
    steps: ["Elenchi le pagine più importanti, con una frase semplice su ciascuna.", "Salvi l'elenco come file di testo chiamato llms.txt.", "Lo metta nella cartella principale del sito."],
    check: "Il suo indirizzo seguito da /llms.txt si apre nel browser. Non tutti gli assistenti leggono già questo file.",
  },
  few_answer_headings: {
    steps: ["Raccolga le domande che i clienti fanno più spesso.", "Usi ciascuna come titolo nella pagina adatta.", "Risponda nella prima frase sotto, poi aggiunga i dettagli."],
    check: "Le pagine principali hanno titoli in forma di domanda, con la risposta subito sotto.",
  },
  entity_unclear: {
    steps: ["Imposti il nome del sito nelle impostazioni generali del sistema.", "Attivi i dati dell'organizzazione e compili nome, logo e sito.", "Scriva il nome esattamente allo stesso modo ovunque."],
    check: "Lo strumento gratuito validator.schema.org mostra il nome della sua attività.",
  },
  entity_no_sameas: {
    steps: ["Raccolga gli indirizzi dei suoi profili: attività su Google e social.", "Li aggiunga ai dati dell'organizzazione, nel campo «sameAs» o «profili social».", "Da ogni profilo metta un link al suo sito."],
    check: "Lo strumento gratuito validator.schema.org elenca i suoi profili sotto sameAs.",
  },
  local_no_business_schema: {
    steps: ["Se non serve una zona locale, metta da parte questo problema.", "Altrimenti scelga LocalBusiness, o il suo mestiere, nelle impostazioni dei dati strutturati.", "Compili nome, indirizzo, telefono, orari e link alla mappa."],
    check: "Lo strumento gratuito validator.schema.org mostra la sua attività con indirizzo e orari.",
  },
  local_no_phone: {
    steps: ["Metta il numero di telefono nell'intestazione o nel piè di pagina di ogni pagina.", "Lo renda un link che inizia con tel: e usa il numero internazionale completo."],
    check: "Toccando il numero su un telefono, viene proposto di chiamare.",
  },
  local_no_address: {
    steps: ["Scriva l'indirizzo completo nel piè di pagina e nella pagina dei contatti.", "Lo scriva esattamente come nel profilo dell'attività su Google.", "Aggiunga lo stesso indirizzo ai dati LocalBusiness."],
    check: "Lo strumento gratuito validator.schema.org mostra l'indirizzo.",
  },
  local_no_maps_link: {
    steps: ["Apra la sua attività in Google Maps e scelga Condividi.", "Metta il link, o la mappa stessa, nella pagina dei contatti.", "Non ha ancora un profilo? Lo crei gratis su google.com/business."],
    check: "Il link nella pagina dei contatti apre la sua attività in Google Maps.",
  },
  local_nap_mismatch: {
    steps: ["Decida quale numero devono chiamare i clienti.", "Lo corregga nella pagina, nei dati strutturati e nel profilo dell'attività su Google."],
    check: "Lo stesso numero compare in tutti e tre i posti.",
  },
};

const DE: Record<string, FixSteps> = {
  noindex: {
    steps: ["Öffnen Sie die Einstellungen der Seite und suchen Sie die Option für Suchmaschinen, oft „noindex“ oder „vor Suchmaschinen verbergen“ genannt.", "Schalten Sie sie aus, speichern und veröffentlichen Sie die Seite.", "Lassen Sie sie nur bei Seiten an, die nicht bei Google stehen sollen, etwa einer Dankesseite."],
    check: "Die URL-Prüfung in der Google Search Console sagt, dass die Seite indexiert werden kann. Bis Google sie zeigt, können einige Tage vergehen.",
  },
  broken_page: {
    steps: ["Öffnen Sie die Adresse im Browser, um den Fehler zu sehen.", "Soll es die Seite geben, stellen Sie sie wieder her oder korrigieren Sie den Link, der zu ihr führt.", "Gibt es sie nicht mehr, leiten Sie ihre Adresse dauerhaft (301) auf die ähnlichste Seite weiter."],
    check: "Die Adresse öffnet eine funktionierende Seite, ohne Fehler.",
  },
  unreachable_page: {
    steps: ["Öffnen Sie die Adresse in einem privaten Browserfenster.", "Öffnet sie sich nicht, bitten Sie Ihren Hosting-Anbieter, den Server zu prüfen.", "Öffnet sie sich, fragen Sie ihn, ob eine Firewall automatische Besucher wie Googlebot blockiert."],
    check: "Die Seite öffnet sich bei Ihnen, und eine neue Prüfung kann sie lesen.",
  },
  missing_canonical: {
    steps: ["Öffnen Sie die SEO-Einstellungen Ihres Website-Systems oder seiner SEO-Erweiterung.", "Schalten Sie kanonische Adressen ein, damit jede Seite ihre Hauptadresse nennt.", "Es gibt keine solche Einstellung? Bitten Sie die Person, die die Website gebaut hat, jeder Seite einen Canonical-Link zu geben."],
    check: "Der Quelltext der Seite enthält rel=\"canonical\" mit der richtigen Adresse.",
  },
  missing_lang: {
    steps: ["Legen Sie die Sprache der Website in den allgemeinen Einstellungen Ihres Systems fest.", "Ändert das nichts, bitten Sie die Person, die die Website gebaut hat, sie im html-Tag zu ergänzen, zum Beispiel lang=\"de\"."],
    check: "Der html-Tag am Anfang des Quelltexts nennt Ihre Sprache.",
  },
  no_https: {
    steps: ["Bitten Sie Ihren Hosting-Anbieter, ein Zertifikat (SSL) einzuschalten. Bei vielen ist es kostenlos dabei.", "Leiten Sie jede http://-Adresse dauerhaft auf https:// weiter.", "Ändern Sie alte http://-Links und -Bilder in Ihren Seiten auf https://."],
    check: "Ihre Website öffnet sich mit https://, und der Browser zeigt keine Warnung „Nicht sicher“.",
  },
  no_robots_txt: {
    steps: ["Sehen Sie zuerst in Ihrem Website-System nach: Viele legen diese Datei an, sobald Suchmaschinen erlaubt sind.", "Sonst erstellen Sie eine Textdatei namens robots.txt mit „User-agent: *“ in einer Zeile und „Disallow:“ in der nächsten.", "Legen Sie sie in den Hauptordner der Website und ergänzen Sie eine Zeile mit der Adresse Ihrer Sitemap."],
    check: "Ihre Adresse mit /robots.txt am Ende zeigt diese Zeilen im Browser.",
  },
  no_sitemap_declared: {
    steps: ["Suchen Sie Ihre Sitemap. Oft liegt sie unter /sitemap.xml.", "Öffnen Sie robots.txt oder die Einstellung dafür und ergänzen Sie „Sitemap:“ mit der vollständigen Adresse.", "Reichen Sie dieselbe Adresse in der Google Search Console ein."],
    check: "Die Zeile steht in robots.txt, und die Search Console meldet die Sitemap als gelesen.",
  },
  no_viewport: {
    steps: ["Bitten Sie die Person, die die Website gebaut hat, oder den Anbieter des Designs, den Viewport-Tag für Smartphones auf jeder Seite zu ergänzen.", "Ist das Design alt, planen Sie den Wechsel zu einem, das für Smartphones gemacht ist.", "Öffnen Sie Ihre wichtigsten Seiten auf einem Smartphone und korrigieren Sie, was nicht passt."],
    check: "Der Text ist auf einem Smartphone ohne Vergrößern lesbar.",
  },
  missing_title: {
    steps: ["Öffnen Sie die SEO-Einstellungen der Seite.", "Schreiben Sie einen Titel mit höchstens etwa 60 Zeichen: was die Seite bietet, dann Ihren Namen.", "Verwenden Sie für jede Seite einen anderen Titel."],
    check: "Der Browser-Tab zeigt den neuen Titel. Google zeigt ihn nach dem nächsten Besuch.",
  },
  title_too_long: {
    steps: ["Öffnen Sie die SEO-Einstellungen der Seite.", "Kürzen Sie den Titel auf etwa 60 Zeichen, die wichtigsten Wörter zuerst.", "Lassen Sie Wiederholungen und lange Aufzählungen weg."],
    check: "Eine neue Prüfung nennt die Seite nicht mehr.",
  },
  title_too_short: {
    steps: ["Öffnen Sie die SEO-Einstellungen der Seite.", "Ergänzen Sie, was Sie bieten und für wen oder wo, mit höchstens etwa 60 Zeichen."],
    check: "Der Browser-Tab zeigt den längeren Titel, und eine neue Prüfung nennt die Seite nicht mehr.",
  },
  missing_meta_description: {
    steps: ["Öffnen Sie die SEO-Einstellungen der Seite.", "Schreiben Sie ein oder zwei Sätze mit etwa 70 bis 155 Zeichen: was man hier findet und warum sich das Öffnen lohnt.", "Schreiben Sie für jede Seite eine eigene."],
    check: "Der Quelltext enthält Ihren Text als Beschreibung. Google kann trotzdem einen anderen Satz wählen.",
  },
  meta_description_too_long: {
    steps: ["Öffnen Sie die SEO-Einstellungen der Seite.", "Kürzen Sie die Beschreibung auf etwa 155 Zeichen und sagen Sie das Wichtigste zuerst."],
    check: "Eine neue Prüfung nennt die Seite nicht mehr.",
  },
  meta_description_too_short: {
    steps: ["Öffnen Sie die SEO-Einstellungen der Seite.", "Ergänzen Sie einen Grund, die Seite zu öffnen: was dabei ist, für wen, was sie unterscheidet. Ideal sind 70 bis 155 Zeichen."],
    check: "Eine neue Prüfung nennt die Seite nicht mehr.",
  },
  missing_h1: {
    steps: ["Öffnen Sie die Seite in Ihrem Editor.", "Schreiben Sie oben eine Zeile, die sagt, worum es auf der Seite geht.", "Geben Sie ihr das Format „Überschrift 1“, nicht nur große fette Schrift."],
    check: "Die Seite hat eine Überschrift 1, und eine neue Prüfung nennt sie nicht mehr.",
  },
  multiple_h1: {
    steps: ["Wählen Sie die Überschrift, die die ganze Seite beschreibt, und lassen Sie sie als „Überschrift 1“.", "Ändern Sie die anderen in „Überschrift 2“.", "Fügt das Logo oder das Design eine hinzu, bitten Sie die Person, die die Website gebaut hat, das zu ändern."],
    check: "Die Seite hat nur eine Überschrift 1.",
  },
  duplicate_title: {
    steps: ["Sehen Sie sich die Seiten mit demselben Titel an.", "Geben Sie jeder einen Titel für das, was nur diese Seite bietet.", "Sagen zwei Seiten dasselbe, fassen Sie sie zusammen und leiten Sie eine auf die andere weiter."],
    check: "Jede Seite zeigt ihren eigenen Titel im Browser-Tab.",
  },
  duplicate_meta_description: {
    steps: ["Beginnen Sie mit Ihren wichtigsten Seiten.", "Schreiben Sie für jede eine eigene Beschreibung: was man nur dort findet."],
    check: "Eine neue Prüfung findet dieselbe Beschreibung nicht mehr doppelt.",
  },
  thin_content: {
    steps: ["Schreiben Sie die Fragen auf, die Kunden zu diesem Thema stellen.", "Beantworten Sie jede auf der Seite, mit einer kurzen Überschrift darüber.", "Gibt es wenig zu sagen, fassen Sie die Seite mit einer verwandten zusammen und leiten Sie ihre Adresse weiter."],
    check: "Die Seite beantwortet diese Fragen allein. Bis sich Suchergebnisse ändern, können Wochen vergehen.",
  },
  images_missing_alt: {
    steps: ["Öffnen Sie das Bild im Editor oder in der Mediathek und suchen Sie das Feld „Alternativtext“.", "Sagen Sie in wenigen Worten, was das Bild zeigt.", "Reine Dekoration kennzeichnen Sie als dekorativ, damit der Text absichtlich leer bleibt."],
    check: "Eine neue Prüfung zählt weniger Bilder ohne Beschreibung.",
  },
  no_internal_links: {
    steps: ["Öffnen Sie die Seite und wählen Sie zwei oder drei verwandte Seiten.", "Verlinken Sie sie mit Worten, die sagen, was man dort findet.", "Verlinken Sie auch von diesen Seiten zurück."],
    check: "Von dieser Seite aus erreicht man andere Seiten Ihrer Website mit einem Klick.",
  },
  large_page: {
    steps: ["Suchen Sie, was die Seite füllt: sehr lange Listen oder Code von Erweiterungen.", "Entfernen Sie, was Sie nicht nutzen, und verteilen Sie lange Listen auf mehrere Seiten.", "Bitten Sie die Person, die die Website gebaut hat, großen Code und Bilder in eigene Dateien auszulagern."],
    check: "Eine neue Prüfung nennt die Seite nicht mehr als schwer.",
  },
  slow_lcp: {
    steps: ["Suchen Sie das größte Bild oben auf der Seite.", "Verkleinern Sie es auf die angezeigte Größe und speichern Sie es als WebP.", "Ersetzen Sie eine bewegte Bilderschau durch ein einzelnes Bild.", "Startet die Seite langsam, fragen Sie Ihren Hosting-Anbieter nach Caching."],
    check: "Ein neuer Geschwindigkeitstest zeigt den Hauptinhalt in höchstens 2,5 Sekunden.",
  },
  layout_shift: {
    steps: ["Geben Sie Bildern, Videos und Anzeigen eine feste Breite und Höhe.", "Halten Sie Platz für Banner frei, die später laden.", "Laden Sie die Seite auf einem Smartphone und achten Sie darauf, was sich bewegt."],
    check: "Die Seite bleibt beim Laden ruhig, und die Layoutverschiebung beträgt höchstens 0,1.",
  },
  blocking_time: {
    steps: ["Listen Sie die Erweiterungen und fremden Skripte der Seite auf: Chat, Tracking, Pop-ups.", "Entfernen Sie, was Sie nicht nutzen.", "Lassen Sie die übrigen erst laden, wenn die Seite sichtbar ist."],
    check: "Ein neuer Geschwindigkeitstest zeigt eine Blockierzeit von höchstens 200 ms.",
  },
  ai_crawlers_blocked: {
    steps: ["Öffnen Sie robots.txt oder die Einstellung Ihres Systems, die KI-Crawler steuert.", "Entfernen Sie die Regel „Disallow: /“ für die Assistenten, die Sie zulassen möchten.", "Prüfen Sie, ob eine Firewall oder Sicherheitserweiterung sie ebenfalls blockiert."],
    check: "Eine neue Prüfung zeigt diese Crawler als erlaubt.",
  },
  no_structured_data: {
    steps: ["Suchen Sie in Ihrem Website-System oder seiner SEO-Erweiterung nach „Schema“ oder „strukturierte Daten“.", "Schalten Sie den Typ für Ihr Unternehmen ein und tragen Sie Name, Logo und Adresse ein.", "Geben Sie Artikeln den Typ Article und Produkten den Typ Product."],
    check: "Das kostenlose Werkzeug validator.schema.org findet die Daten auf Ihrer Seite.",
  },
  no_llms_txt: {
    steps: ["Listen Sie Ihre wichtigsten Seiten auf, mit einem einfachen Satz zu jeder.", "Speichern Sie die Liste als Textdatei mit dem Namen llms.txt.", "Legen Sie sie in den Hauptordner Ihrer Website."],
    check: "Ihre Adresse mit /llms.txt am Ende öffnet sich im Browser. Noch nicht jeder Assistent liest diese Datei.",
  },
  few_answer_headings: {
    steps: ["Sammeln Sie die häufigsten Fragen Ihrer Kunden.", "Verwenden Sie jede als Überschrift auf der passenden Seite.", "Beantworten Sie sie im ersten Satz darunter und ergänzen Sie dann Einzelheiten."],
    check: "Ihre wichtigsten Seiten haben Fragen als Überschriften, mit der Antwort direkt darunter.",
  },
  entity_unclear: {
    steps: ["Legen Sie den Namen der Website in den allgemeinen Einstellungen Ihres Systems fest.", "Schalten Sie die Unternehmensdaten ein und tragen Sie Name, Logo und Website ein.", "Schreiben Sie den Namen überall genau gleich."],
    check: "Das kostenlose Werkzeug validator.schema.org zeigt Ihren Unternehmensnamen.",
  },
  entity_no_sameas: {
    steps: ["Sammeln Sie die Adressen Ihrer eigenen Profile: Google-Unternehmensprofil und soziale Netzwerke.", "Tragen Sie sie in Ihren Unternehmensdaten ein, im Feld „sameAs“ oder „Social-Profile“.", "Verlinken Sie von jedem Profil zurück auf Ihre Website."],
    check: "Das kostenlose Werkzeug validator.schema.org führt Ihre Profile unter sameAs auf.",
  },
  local_no_business_schema: {
    steps: ["Bedienen Sie kein lokales Gebiet, stellen Sie dieses Ergebnis zurück.", "Sonst wählen Sie in den Einstellungen für strukturierte Daten LocalBusiness oder Ihre eigene Branche.", "Tragen Sie Name, Adresse, Telefon, Öffnungszeiten und Kartenlink ein."],
    check: "Das kostenlose Werkzeug validator.schema.org zeigt Ihr Unternehmen mit Adresse und Öffnungszeiten.",
  },
  local_no_phone: {
    steps: ["Setzen Sie Ihre Telefonnummer in den Kopf- oder Fußbereich jeder Seite.", "Machen Sie daraus einen Link, der mit tel: beginnt und die vollständige internationale Nummer nutzt."],
    check: "Beim Antippen der Nummer bietet das Smartphone den Anruf an.",
  },
  local_no_address: {
    steps: ["Schreiben Sie Ihre vollständige Adresse in den Fußbereich und auf die Kontaktseite.", "Schreiben Sie sie genau wie in Ihrem Google-Unternehmensprofil.", "Tragen Sie dieselbe Adresse in Ihre LocalBusiness-Daten ein."],
    check: "Das kostenlose Werkzeug validator.schema.org zeigt die Adresse.",
  },
  local_no_maps_link: {
    steps: ["Öffnen Sie Ihr Unternehmen in Google Maps und wählen Sie „Teilen“.", "Setzen Sie den Link oder die Karte selbst auf Ihre Kontaktseite.", "Noch kein Profil? Erstellen Sie es kostenlos unter google.com/business."],
    check: "Der Link auf Ihrer Kontaktseite öffnet Ihr Unternehmen in Google Maps.",
  },
  local_nap_mismatch: {
    steps: ["Entscheiden Sie, welche Nummer Kunden anrufen sollen.", "Korrigieren Sie sie auf der Seite, in den strukturierten Daten und in Ihrem Google-Unternehmensprofil."],
    check: "An allen drei Stellen steht dieselbe Nummer.",
  },
};

const RO: Record<string, FixSteps> = {
  noindex: {
    steps: ["Deschideți setările paginii și căutați opțiunea pentru motoarele de căutare, numită adesea „noindex” sau „ascunde de motoarele de căutare”.", "Dezactivați-o, salvați și publicați pagina.", "Lăsați-o activă doar la paginile care nu trebuie să apară în Google, cum ar fi o pagină de mulțumire."],
    check: "Inspectarea adresei URL din Google Search Console spune că pagina poate fi indexată. Google o poate afișa abia după câteva zile.",
  },
  broken_page: {
    steps: ["Deschideți adresa în browser ca să vedeți eroarea.", "Dacă pagina trebuie să existe, refaceți-o sau corectați linkul care duce la ea.", "Dacă nu mai există, trimiteți adresa ei către cea mai apropiată pagină printr-o redirecționare permanentă (301)."],
    check: "Adresa deschide o pagină care funcționează, fără eroare.",
  },
  unreachable_page: {
    steps: ["Deschideți adresa într-o fereastră privată a browserului.", "Dacă nu se deschide, cereți firmei de găzduire să verifice serverul.", "Dacă se deschide, întrebați-i dacă un firewall blochează vizitatorii automați, precum Googlebot."],
    check: "Pagina se deschide la dumneavoastră și o nouă verificare o poate citi.",
  },
  missing_canonical: {
    steps: ["Deschideți setările SEO ale sistemului site-ului sau ale extensiei SEO.", "Activați adresele canonice, pentru ca fiecare pagină să își indice adresa principală.", "Nu există setarea? Cereți persoanei care a construit site-ul să adauge un link canonic pe fiecare pagină."],
    check: "Codul sursă al paginii conține rel=\"canonical\" cu adresa corectă.",
  },
  missing_lang: {
    steps: ["Setați limba site-ului în setările generale ale sistemului.", "Dacă nu se schimbă nimic, cereți persoanei care a construit site-ul să o adauge în eticheta html, de exemplu lang=\"ro\"."],
    check: "Eticheta html de la începutul codului sursă conține limba dumneavoastră.",
  },
  no_https: {
    steps: ["Cereți firmei de găzduire să activeze un certificat (SSL). Multe îl includ gratuit.", "Trimiteți fiecare adresă http:// către https:// printr-o redirecționare permanentă.", "Schimbați în https:// linkurile și imaginile vechi cu http:// din paginile dumneavoastră."],
    check: "Site-ul se deschide cu https://, iar browserul nu afișează avertismentul „Nesecurizat”.",
  },
  no_robots_txt: {
    steps: ["Verificați întâi în sistemul site-ului: multe creează acest fișier când motoarele de căutare sunt permise.", "Altfel, creați un fișier text numit robots.txt cu „User-agent: *” pe un rând și „Disallow:” pe următorul.", "Puneți-l în folderul principal al site-ului și adăugați un rând cu adresa sitemapului."],
    check: "Adresa dumneavoastră urmată de /robots.txt arată aceste rânduri în browser.",
  },
  no_sitemap_declared: {
    steps: ["Găsiți sitemapul. Adesea se află la /sitemap.xml.", "Deschideți robots.txt sau setarea care îl controlează și adăugați „Sitemap:” urmat de adresa completă.", "Trimiteți aceeași adresă în Google Search Console."],
    check: "Rândul apare în robots.txt, iar Search Console arată că sitemapul a fost citit.",
  },
  no_viewport: {
    steps: ["Cereți persoanei care a construit site-ul sau autorului temei să adauge eticheta viewport pentru telefoane pe fiecare pagină.", "Dacă tema este veche, planificați trecerea la una făcută pentru telefoane.", "Deschideți paginile principale pe un telefon și corectați ce nu încape."],
    check: "Textul se citește pe telefon fără mărire.",
  },
  missing_title: {
    steps: ["Deschideți setările SEO ale paginii.", "Scrieți un titlu de cel mult 60 de caractere: ce oferă pagina, apoi numele dumneavoastră.", "Folosiți un titlu diferit pentru fiecare pagină."],
    check: "Fila browserului arată titlul nou. Google îl afișează după următoarea vizită.",
  },
  title_too_long: {
    steps: ["Deschideți setările SEO ale paginii.", "Scurtați titlul la aproximativ 60 de caractere, cu cele mai importante cuvinte la început.", "Renunțați la repetări și la enumerări lungi."],
    check: "O nouă verificare nu mai listează pagina.",
  },
  title_too_short: {
    steps: ["Deschideți setările SEO ale paginii.", "Adăugați ce oferiți și pentru cine sau unde, în cel mult 60 de caractere."],
    check: "Fila browserului arată titlul mai lung, iar o nouă verificare nu mai listează pagina.",
  },
  missing_meta_description: {
    steps: ["Deschideți setările SEO ale paginii.", "Scrieți una sau două fraze, de aproximativ 70-155 de caractere: ce găsesc oamenii aici și de ce să o deschidă.", "Scrieți una diferită pentru fiecare pagină."],
    check: "Codul sursă conține textul dumneavoastră ca descriere. Google poate alege totuși altă frază.",
  },
  meta_description_too_long: {
    steps: ["Deschideți setările SEO ale paginii.", "Scurtați descrierea la aproximativ 155 de caractere și spuneți întâi lucrul cel mai important."],
    check: "O nouă verificare nu mai listează pagina.",
  },
  meta_description_too_short: {
    steps: ["Deschideți setările SEO ale paginii.", "Adăugați un motiv pentru a deschide pagina: ce include, pentru cine, ce o deosebește. Ideal sunt 70-155 de caractere."],
    check: "O nouă verificare nu mai listează pagina.",
  },
  missing_h1: {
    steps: ["Deschideți pagina în editor.", "Scrieți sus un rând care spune despre ce este pagina.", "Dați-i stilul „Titlu 1”, nu doar text mare îngroșat."],
    check: "Pagina are un Titlu 1, iar o nouă verificare nu o mai listează.",
  },
  multiple_h1: {
    steps: ["Alegeți titlul care descrie toată pagina și păstrați-l ca „Titlu 1”.", "Schimbați celelalte în „Titlu 2”.", "Dacă logoul sau tema adaugă unul, cereți persoanei care a construit site-ul să îl schimbe."],
    check: "Pagina are un singur Titlu 1.",
  },
  duplicate_title: {
    steps: ["Uitați-vă la paginile care au același titlu.", "Dați fiecăreia un titlu despre ce oferă numai ea.", "Dacă două pagini spun același lucru, uniți-le și redirecționați una către cealaltă."],
    check: "Fiecare pagină își arată propriul titlu în fila browserului.",
  },
  duplicate_meta_description: {
    steps: ["Începeți cu paginile cele mai importante.", "Scrieți pentru fiecare propria descriere: ce se găsește numai acolo."],
    check: "O nouă verificare nu mai găsește aceeași descriere de două ori.",
  },
  thin_content: {
    steps: ["Notați întrebările pe care le pun clienții despre acest subiect.", "Răspundeți la fiecare pe pagină, cu un titlu scurt deasupra.", "Dacă este puțin de spus, uniți pagina cu una înrudită și redirecționați adresa ei."],
    check: "Pagina răspunde singură la aceste întrebări. Rezultatele căutării se pot schimba abia după câteva săptămâni.",
  },
  images_missing_alt: {
    steps: ["Deschideți imaginea în editor sau în biblioteca media și găsiți câmpul „text alternativ”.", "Spuneți în câteva cuvinte ce arată imaginea.", "Dacă este doar decor, marcați-o ca decorativă, pentru ca textul să rămână gol intenționat."],
    check: "O nouă verificare numără mai puține imagini fără descriere.",
  },
  no_internal_links: {
    steps: ["Deschideți pagina și alegeți două sau trei pagini înrudite.", "Puneți linkuri către ele, cu cuvinte care spun ce se găsește acolo.", "Puneți linkuri înapoi și din acele pagini."],
    check: "De pe această pagină se ajunge la alte pagini ale site-ului cu un clic.",
  },
  large_page: {
    steps: ["Căutați ce umple pagina: liste foarte lungi sau cod adăugat de extensii.", "Scoateți ce nu folosiți și împărțiți listele lungi pe mai multe pagini.", "Cereți persoanei care a construit site-ul să țină codul și imaginile mari în fișiere separate."],
    check: "O nouă verificare nu mai listează pagina ca fiind grea.",
  },
  slow_lcp: {
    steps: ["Găsiți cea mai mare imagine din partea de sus a paginii.", "Micșorați-o la dimensiunea la care este afișată și salvați-o ca WebP.", "Înlocuiți un carusel în mișcare cu o singură imagine.", "Dacă pagina pornește greu, întrebați firma de găzduire despre cache."],
    check: "Un nou test de viteză arată conținutul principal în cel mult 2,5 secunde.",
  },
  layout_shift: {
    steps: ["Dați imaginilor, videoclipurilor și reclamelor o lățime și o înălțime fixe.", "Păstrați loc liber pentru bannerele care se încarcă mai târziu.", "Încărcați pagina pe un telefon și observați ce se mișcă."],
    check: "Pagina stă pe loc în timp ce se încarcă, iar deplasarea este de cel mult 0,1.",
  },
  blocking_time: {
    steps: ["Notați extensiile și scripturile externe din pagină: chat, urmărire, ferestre pop-up.", "Scoateți-le pe cele pe care nu le folosiți.", "Lăsați-le pe celelalte să se încarce după ce pagina a apărut."],
    check: "Un nou test de viteză arată un timp de blocare de cel mult 200 ms.",
  },
  ai_crawlers_blocked: {
    steps: ["Deschideți robots.txt sau setarea sistemului care controlează crawlerele AI.", "Scoateți regula „Disallow: /” pentru asistenții pe care vreți să îi permiteți.", "Verificați ca un firewall sau o extensie de securitate să nu îi blocheze și ea."],
    check: "O nouă verificare arată aceste crawlere ca permise.",
  },
  no_structured_data: {
    steps: ["Căutați „schema” sau „date structurate” în sistemul site-ului sau în extensia SEO.", "Activați tipul pentru organizația dumneavoastră și completați numele, logoul și adresa.", "Adăugați tipul Article la articole și tipul Product la produse."],
    check: "Instrumentul gratuit validator.schema.org găsește datele pe pagină.",
  },
  no_llms_txt: {
    steps: ["Faceți o listă cu cele mai importante pagini și câte o frază simplă despre fiecare.", "Salvați lista ca fișier text cu numele llms.txt.", "Puneți-l în folderul principal al site-ului."],
    check: "Adresa dumneavoastră urmată de /llms.txt se deschide în browser. Nu toți asistenții citesc încă acest fișier.",
  },
  few_answer_headings: {
    steps: ["Adunați întrebările pe care clienții le pun cel mai des.", "Folosiți-o pe fiecare ca titlu pe pagina potrivită.", "Răspundeți în prima frază de dedesubt, apoi adăugați detalii."],
    check: "Paginile principale au titluri sub formă de întrebare, cu răspunsul imediat dedesubt.",
  },
  entity_unclear: {
    steps: ["Setați numele site-ului în setările generale ale sistemului.", "Activați datele despre organizație și completați numele, logoul și site-ul.", "Scrieți numele exact la fel peste tot."],
    check: "Instrumentul gratuit validator.schema.org arată numele companiei dumneavoastră.",
  },
  entity_no_sameas: {
    steps: ["Adunați adresele propriilor profiluri: compania pe Google și rețelele sociale.", "Adăugați-le în datele organizației, în câmpul „sameAs” sau „profiluri sociale”.", "Puneți din fiecare profil un link către site."],
    check: "Instrumentul gratuit validator.schema.org listează profilurile la sameAs.",
  },
  local_no_business_schema: {
    steps: ["Dacă nu deserviți o zonă locală, puneți deoparte această problemă.", "Altfel, alegeți LocalBusiness sau propria meserie în setările pentru date structurate.", "Completați numele, adresa, telefonul, programul și linkul hărții."],
    check: "Instrumentul gratuit validator.schema.org arată compania cu adresa și programul ei.",
  },
  local_no_phone: {
    steps: ["Puneți numărul de telefon în antetul sau în subsolul fiecărei pagini.", "Faceți din el un link care începe cu tel: și folosește numărul internațional complet."],
    check: "La atingerea numărului pe un telefon, acesta propune apelarea.",
  },
  local_no_address: {
    steps: ["Scrieți adresa completă în subsol și pe pagina de contact.", "Scrieți-o exact ca în profilul companiei de pe Google.", "Adăugați aceeași adresă în datele LocalBusiness."],
    check: "Instrumentul gratuit validator.schema.org arată adresa.",
  },
  local_no_maps_link: {
    steps: ["Deschideți compania în Google Maps și alegeți Distribuiți.", "Puneți linkul sau harta însăși pe pagina de contact.", "Nu aveți încă un profil? Creați-l gratuit la google.com/business."],
    check: "Linkul de pe pagina de contact deschide compania în Google Maps.",
  },
  local_nap_mismatch: {
    steps: ["Hotărâți ce număr trebuie să sune clienții.", "Corectați-l pe pagină, în datele structurate și în profilul companiei de pe Google."],
    check: "Același număr apare în toate cele trei locuri.",
  },
};

const STEPS: Record<Locale, Record<string, FixSteps>> = { en: EN, es: ES, fr: FR, it: IT, de: DE, ro: RO };

/** The steps for one finding, or null for a check this file does not know yet. */
export function fixSteps(type: string, locale: Locale): FixSteps | null {
  return STEPS[locale]?.[type] ?? null;
}
