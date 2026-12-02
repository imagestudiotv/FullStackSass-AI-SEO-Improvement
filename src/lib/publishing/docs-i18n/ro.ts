import type { DocsTranslation } from "../docs";

/**
 * The setup guides in Romanian. Same steps and claims as the English guides
 * in ../docs.ts: change one, change all five (six).
 *
 * RepGet's own buttons and menus are named as the Romanian app shows them;
 * the WordPress plugin's screen is English-only, so its buttons keep their
 * English names, in quotes (as the app's own Romanian text does). WordPress
 * menus are named as the English WordPress interface shows them, in quotes,
 * as the app's Romanian text names them. Ghost, Shopify, Webflow and Wix are
 * named as their English interfaces show them, which the guide says.
 */
export const ro: DocsTranslation = {
  ui: {
    metaTitle: "Ghiduri de integrare pentru publicare",
    metaDescription: "Cum conectați WordPress, Ghost, Shopify sau propriul endpoint, ca articolele să fie publicate automat pe site-ul dumneavoastră.",
    home: "Acasă",
    breadcrumb: "Ghiduri de integrare",
    title: "Conectați-vă site-ul",
    intro:
      "Conectați-l o singură dată și fiecare articol pe care îl scriem se publică singur pe site-ul dumneavoastră. Alegeți platforma mai jos pentru pașii exacți, inclusiv locul în care găsiți fiecare valoare în panoul de administrare al acelei platforme.",
    otherBefore: "Folosiți altă platformă?",
    otherLink: "Integrarea prin webhook",
    otherAfter: "trimite articolele finalizate către orice endpoint pe care îl controlați.",
    connectTitle: "Ghid de conectare: {name}",
    notFound: "Ghidul nu a fost găsit",
    before: "Înainte de a începe",
    setup: "Configurare",
    wrong: "Dacă ceva nu merge",
    official: "Documentația oficială {name}:",
    readHere: "citiți-o aici",
    ready: "Sunteți gata de conectare?",
    readyBody:
      "Deschideți site-ul în aplicație, mergeți la Setări → Integrări și alegeți {name}. Apoi apăsați {button}: creăm o ciornă reală pe site-ul dumneavoastră, ca să confirmați că totul funcționează înainte să fie programat ceva.",
    publishTest: "Publicați un articol de test",
    goToWebsites: "Mergeți la site-urile mele",
    englishUi: "Meniurile și butoanele {name} sunt numite așa cum apar în interfața în limba engleză.",
  },
  docs: {
    "wordpress-plugin": {
      name: "Plugin WordPress",
      summary:
        "Publicați pe WordPress cu pluginul nostru. Funcționează și când REST API este blocat, iar noi nu păstrăm niciodată o parolă a site-ului dumneavoastră.",
      requirements: [
        "Un site WordPress pe care puteți instala pluginuri: găzduit de dumneavoastră (wordpress.org) sau un plan WordPress.com care permite pluginuri (Business sau superior)",
        "WordPress 5.6 sau mai nou și PHP 7.4 sau mai nou",
        "Un cont de administrator pe site-ul WordPress - editorii și autorii nu pot instala pluginuri și nu văd ecranul RepGet",
        "Un plan activ pentru acest site în RepGet",
        "Adresa site-ului în RepGet (Setări → Afacere) trebuie să fie aceeași cu adresa WordPress, ca butoanele de mai jos să deschidă site-ul corect",
      ],
      steps: [
        {
          title: "Descărcați pluginul din RepGet",
          body: "În RepGet, alegeți site-ul din selectorul din partea de sus, apoi deschideți Setări → Integrări și găsiți panoul Plugin WordPress. Apăsați Descărcați pluginul. Se salvează fișierul repget-connector.zip, de aproximativ 35 KB. LĂSAȚI-L ARHIVAT - nu îl dezarhivați și nu îl deschideți înainte. Unele browsere (de exemplu Safari pe Mac) dezarhivează automat fișierele zip, iar acesta este cel mai des motivul pentru care instalarea eșuează apoi.",
        },
        {
          title: "Instalați-l în WordPress",
          body: "Apăsați Deschideți WordPress-ul meu în același panou. Se deschide „Plugins” → „Add New Plugin” → „Upload Plugin” pe propriul site (puteți merge și singur acolo). Apăsați butonul de alegere a fișierului, selectați repget-connector.zip exact așa cum a fost descărcat, apăsați „Install Now”, apoi „Activate Plugin”.",
        },
        {
          title: "WordPress deschide ecranul RepGet",
          body: "Activarea pluginului vă duce direct pe ecranul acestuia. Ulterior îl găsiți ca RepGet în meniul din stânga al panoului de administrare WordPress, între „Comments” și „Appearance”, precum și prin linkul „Settings” de sub plugin, pe pagina „Plugins”. Doar administratorii îl pot vedea, deoarece cheia controlează ce se publică pe site-ul dumneavoastră.",
        },
        {
          title: "Conectare - Opțiunea A: începeți în RepGet (recomandat)",
          body: "Reveniți la fila RepGet (Setări → Integrări → Plugin WordPress). Cardul arată ce spațiu de lucru RepGet conectați - verificați că este cel corect. Apăsați Conectați WordPress: se deschide ecranul RepGet în WordPress, cu butonul „Finish connecting to RepGet”. Apăsați-l. Browserul vizitează RepGet pentru o clipă și revine imediat: WordPress primește cheia direct de la RepGet, iar aceasta nu apare niciodată pe ecran - nu trebuie copiat nimic. Dacă WordPress vă cere mai întâi să vă autentificați, autentificați-vă, apoi apăsați Deschideți din nou WordPress în RepGet. Cu pluginul 1.6, se completează în schimb câmpul „Integration Key” - apăsați „Save and connect”. Dacă browserul a blocat fila nouă, RepGet afișează cheia cu butonul Copiați cheia: lipiți-o la „Advanced: use an Integration Key” (pluginul 1.7) sau în câmpul „Integration Key” (1.6), apoi apăsați „Save and connect”.",
        },
        {
          title: "Conectare - Opțiunea B: începeți în WordPress",
          body: "În locul Opțiunii A, cu pluginul 1.7 sau mai nou: pe ecranul RepGet din WordPress, apăsați „Connect to RepGet”. Conectați-vă la RepGet dacă vi se cere - cu contul care trebuie să publice pe acest site. Pagina Conectați domeniuldumneavoastră la RepGet? listează site-urile dumneavoastră cu acest domeniu și spațiul de lucru al fiecăruia; apăsați Conectați domeniuldumneavoastră la cel corect. Reveniți direct în WordPress. Dacă domeniul nu apare în niciunul dintre site-urile dumneavoastră, RepGet vă spune acest lucru: adăugați mai întâi site-ul sau apăsați Folosiți alt cont.",
        },
        {
          title: "Dacă site-ul era conectat la alt cont",
          body: "Ambele opțiuni vă întreabă mai întâi atunci când acest site WordPress este conectat la alt cont sau alt site RepGet: butonul devine Mutați domeniuldumneavoastră în spațiul de lucru ales. Cheia vechiului cont nu mai funcționează doar după ce noua conexiune funcționează, iar acel cont este anunțat. Reconectarea aceluiași site nu cere confirmare.",
        },
        {
          title: "Verificați că apare „Connected” - și contul corect",
          body: "Ecranul afișează „Connected to”, urmat de spațiul de lucru RepGet și de domeniul dumneavoastră. În RepGet nu trebuie să reîncărcați pagina: în câteva secunde cardul devine verde, iar pasul de conectare a site-ului este bifat. Dacă apare ALT cont sau alt site, apăsați „Connect to a different RepGet account” în WordPress (pluginul 1.7) - sau Conectați WordPress în contul dorit - și finalizați din nou; conexiunea păstrată de WordPress decide ce cont publică acolo.",
        },
        {
          title: "Cum ajung articolele",
          body: "Primul articol este publicat online imediat ce este scris. După aceea, RepGet trimite articolele conform opțiunii Setări → Setări articole → Când un articol este finalizat: păstrat în RepGet ca să îl verificați, trimis ca ciornă în ziua planificată sau publicat online în ziua planificată. Dacă apăsați Publicați la un articol în RepGet, acesta este publicat imediat - RepGet îi cere pluginului să verifice pe loc (pluginul 1.4 sau mai nou). Pluginul verifică și singur, în fiecare oră, iar „Check for articles now” de pe ecranul RepGet din WordPress preia imediat tot ce este programat.",
        },
        {
          title: "Găsiți articolele publicate",
          body: "În RepGet, deschideți articolul: unul publicat are butonul Vedeți pe site sub titlu, iar istoricul lui conține linkul. În WordPress, mergeți la „Posts” → „All Posts” - articolele RepGet sunt articole obișnuite, pe care le puteți edita, retrage sau șterge. Pe site-ul live apar la propria adresă (de exemplu site-uldumneavoastra.ro/titlul-articolului/, în funcție de „Settings” → „Permalinks”) și în lista blogului, adică pagina aleasă la „Settings” → „Reading” → „Posts page”.",
        },
      ],
      troubleshooting: [
        {
          problem: "„The package could not be installed”",
          fix: "Arhiva zip a fost dezarhivată și rearhivată pe parcurs, lucru pe care unele browsere îl fac automat la descărcare. Descărcați-o din nou și încărcați fișierul exact așa cum ajunge, fără să-l deschideți înainte.",
        },
        {
          problem: "Nu există butonul „Upload Plugin”",
          fix: "Contul dumneavoastră nu este de administrator sau site-ul are un plan WordPress.com care nu permite pluginuri.",
        },
        {
          problem: "„The key was rejected. Check it was copied in full.”",
          fix: "Un singur mesaj acoperă intenționat toate cauzele, ca cineva care încearcă să ghicească chei să nu afle nimic din răspuns. Verificați trei lucruri, în ordine: a fost cheia copiată ÎN ÎNTREGIME (o copie parțială este de departe cea mai frecventă cauză); este încă ACTIVĂ sau a fost revocată în RepGet; și este cheia pentru ACEST site, nu pentru alt site din spațiul de lucru. Cea mai rapidă soluție: apăsați Conectați WordPress în RepGet, apoi finalizați în fila WordPress care se deschide.",
        },
        {
          problem: "Deschideți WordPress-ul meu deschide site-ul greșit",
          fix: "Adresa site-ului salvată în RepGet nu este adresa WordPress. Corectați-o la Setări → Afacere, apoi apăsați din nou butonul.",
        },
        {
          problem: "Nu văd RepGet în meniul WordPress",
          fix: "Aveți nevoie de un cont de administrator. Editorii și autorii nu îl pot vedea, deoarece cheia controlează ce se publică.",
        },
        {
          problem: "Este conectat, dar nu apare niciun articol",
          fix: "Nu se trimite nimic până nu vine momentul unui articol. Verificați, în ordine: este publicarea automată activată în RepGet; a sosit data planificată a articolului; este articolul chiar scris (Planificat sau Se scrie înseamnă că încă nu). Ca să trimiteți unul acum oricum, deschideți articolul în RepGet și apăsați Publicați, apoi apăsați „Check for articles now” în WordPress.",
        },
        {
          problem: "Articolul este tăiat sau arată ca o pagină de portofoliu ori de proiect",
          fix: "Tema dumneavoastră afișează articolele WordPress obișnuite („Posts”) cu alt aspect decât blogul - adesea o pagină de portofoliu sau de proiect cu un panou scurt de text - așa că un articol întreg nu încape. Pe ecranul RepGet din WordPress, setați „Publish articles as” la tipul de conținut folosit de articolele existente ale blogului (de exemplu Editorial), apoi apăsați „Save” („Save and connect” înainte de pluginul 1.7). Articolele create deja de RepGet sunt mutate și ele acolo, iar RepGet primește noile lor adrese. Necesită pluginul 1.5 sau mai nou.",
        },
        {
          problem: "Articolele ajung ca ciorne în loc de articole publicate",
          fix: "Setări → Setări articole → Când un articol este finalizat este setat la Trimiteți-l pe site-ul meu ca ciornă, deci funcționează exact cum trebuie. Alegeți Publicați-l online în ziua planificată pentru articolele viitoare; ciornele create deja pot fi publicate din ecranul „Posts” din WordPress.",
        },
        {
          problem: "Când apăs Publicați în RepGet, articolul apare ca fiind în așteptare",
          fix: "Site-ul nu a răspuns când RepGet i-a cerut pluginului să verifice, așa că articolul așteaptă verificarea orară a pluginului. Cel mai adesea pluginul este mai vechi de 1.4.0 - descărcați-l din nou din RepGet și încărcați-l în același mod (WordPress oferă „Replace current with uploaded”; cheia este păstrată). Începând cu pluginul 1.7, WordPress oferă singur versiunile noi în „Plugins”, ca pentru orice alt plugin. Altfel, un plugin de securitate sau un firewall poate bloca cererile din exterior către wp-admin/admin-ajax.php; permiteți cererile cu action=repget_sync.",
        },
        {
          problem: "Articolele ajung la mai mult de o oră după momentul programat",
          fix: "Pluginul verifică singur în fiecare oră, dar planificatorul WordPress rulează doar când cineva vizitează site-ul - așa că pe un site cu puțini vizitatori verificarea are loc mai târziu. Așa funcționează WordPress, nu este o defecțiune. Apăsați „Check for articles now” pentru a prelua imediat sau cereți firmei de găzduire să configureze un cron job real dacă momentul publicării contează pentru dumneavoastră.",
        },
        {
          problem: "WordPress afișează „Connected”, dar RepGet încă așteaptă",
          fix: "WordPress este conectat cu altă cheie - adesea de la alt cont RepGet pentru același site sau de la un test anterior. În contul RepGet pe care vreți să îl folosiți, apăsați Conectați WordPress, apoi finalizați în fila WordPress care se deschide. Conexiunea păstrată de WordPress decide ce cont publică pe site. Nu trebuie să găsiți sau să copiați nicio cheie veche.",
        },
        {
          problem: "RepGet spune că site-ul meu nu este încă în acest cont",
          fix: "Sunteți conectat la un cont RepGet care nu are niciun site cu această adresă WordPress. Apăsați Folosiți alt cont și conectați-vă la contul care îl are sau adăugați mai întâi site-ul și apăsați din nou „Connect to RepGet” în WordPress. Adresa site-ului în RepGet trebuie să fie adresa WordPress (cu sau fără www., nu contează). Dacă WordPress rulează intenționat la altă adresă (de exemplu blog.example.com pentru example.com), conectați-l în schimb cu o cheie: în RepGet deschideți Chei (avansat) și apăsați Cheie nouă, apoi în WordPress lipiți-o la „Advanced: use an Integration Key” și apăsați „Save and connect”.",
        },
        {
          problem: "„Această conexiune a fost deschisă în altă parte”",
          fix: "O conexiune poate fi finalizată doar în browserul care a deschis-o primul, așa că un link copiat în alt browser sau trimis altei persoane nu aprobă nimic. Reveniți în WordPress și apăsați din nou „Connect to RepGet”, în browserul în care sunteți conectat la RepGet.",
        },
        {
          problem: "Mi-am pierdut cheia",
          fix: "Nu mai aveți nevoie niciodată de o cheie veche: apăsați Conectați WordPress în RepGet și finalizați în WordPress. Cheile nefolosite sunt eliminate automat după ce WordPress se conectează. Ca să opriți publicarea pe un site, apăsați „Disconnect” în WordPress (pluginul 1.7) sau deschideți Chei (avansat) în RepGet și apăsați Revocați - site-ul este anunțat imediat.",
        },
      ],
    },
    wordpress: {
      name: "WordPress",
      summary:
        "Publicați direct pe un site WordPress propriu, cu o parolă de aplicație. Fără plugin de instalat - vedeți ghidul pluginului dacă gazda blochează REST API.",
      requirements: [
        "Un site WordPress găzduit de dumneavoastră (wordpress.org, nu un plan gratuit wordpress.com)",
        "Un cont pe acel site cu rolul Editor sau Administrator",
        "WordPress 5.6 sau mai nou, versiunea în care au apărut parolele de aplicație",
      ],
      steps: [
        {
          title: "Deschideți profilul WordPress",
          body: "Conectați-vă la WordPress și mergeți la „Users” → „Profile”. Dacă administrați mai multe conturi, folosiți-l pe cel sub care vreți să fie publicate articolele - autorul afișat la fiecare articol este acest cont.",
        },
        {
          title: "Creați o parolă de aplicație",
          body: "Derulați până la finalul paginii, la „Application Passwords”. Introduceți un nume pe care îl veți recunoaște ulterior, de exemplu RepGet, și apăsați „Add New Application Password”.",
        },
        {
          title: "Copiați parola exact",
          body: "WordPress o afișează o singură dată, în grupuri separate prin spații. Copiați-o în întregime, inclusiv spațiile - nu este parola de autentificare, iar parola de autentificare nu funcționează aici.",
        },
        {
          title: "Conectați-o aici",
          body: "În RepGet, deschideți Setări → Integrări și alegeți WordPress. Introduceți adresa site-ului, numele de utilizator WordPress și parola de aplicație pe care tocmai ați copiat-o.",
        },
        {
          title: "Publicați un articol de test",
          body: "Apăsați Publicați un articol de test. Creăm o ciornă reală pe site-ul dumneavoastră și vă trimitem linkul către ea. Dacă funcționează, vor funcționa și articolele programate - iar ciorna poate fi ștearsă fără grijă.",
        },
      ],
      troubleshooting: [
        {
          problem: "„Application Passwords” lipsește din pagina de profil",
          fix: "Secțiunea este ascunsă când WordPress nu este servit prin HTTPS, precum și la unele găzduiri administrate care o dezactivează. Verificați mai întâi că site-ul se încarcă pe https://, apoi întrebați firma de găzduire dacă REST API este activat.",
        },
        {
          problem: "„Sorry, you are not allowed to create posts”",
          fix: "Contul se autentifică, dar nu poate publica. Dați-i rolul Editor sau Administrator - rolul Author nu este suficient pentru tot ce facem.",
        },
        {
          problem: "Un plugin de securitate blochează conexiunea",
          fix: "Wordfence, iThemes și pluginuri similare pot bloca cererile REST API. Permiteți /wp-json/wp/v2/ pentru cererile autentificate sau permiteți în mod specific cererile noastre.",
        },
      ],
    },
    ghost: {
      name: "Ghost",
      summary: "Publicați pe un blog Ghost, găzduit de dumneavoastră sau Ghost(Pro), cu o cheie Admin API dintr-o integrare personalizată adăugată în Ghost admin.",
      requirements: [
        "Un site Ghost pe care îl administrați, găzduit de dumneavoastră sau Ghost(Pro)",
        "Ghost 4.0 sau mai nou",
      ],
      steps: [
        {
          title: "Deschideți setările integrărilor",
          body: "În Ghost admin, mergeți la „Settings” → „Advanced” → „Integrations”.",
        },
        {
          title: "Adăugați o integrare personalizată",
          body: "Alegeți „Add custom integration” și numiți-o RepGet. Ghost afișează apoi o cheie Content API și o cheie Admin API.",
        },
        {
          title: "Copiați cheia ADMIN API",
          body: "Luați cheia Admin API, nu cheia Content API. Arată ca două valori unite prin două puncte - copiați tot șirul, inclusiv cele două puncte. Cheia Content poate doar să citească, așa că eșuează la prima publicare.",
        },
        {
          title: "Conectați-o aici",
          body: "În RepGet, deschideți Setări → Integrări, alegeți Ghost și introduceți adresa site-ului Ghost împreună cu cheia Admin API.",
        },
        {
          title: "Publicați un articol de test",
          body: "Apăsați Publicați un articol de test. Creăm o ciornă în Ghost și vă trimitem linkul către ea.",
        },
      ],
      troubleshooting: [
        {
          problem: "„Invalid token” sau eroarea 401 la conectare",
          fix: "Aproape întotdeauna este cheia Content API în loc de cea Admin. Cheia Admin conține două puncte; cheia Content nu.",
        },
        {
          problem: "Adresa site-ului este respinsă",
          fix: "Folosiți adresa Ghost admin, fără o cale la final - https://example.com, nu https://example.com/ghost.",
        },
      ],
    },
    shopify: {
      name: "Shopify",
      summary: "Publicați articole pe un blog din magazinul Shopify printr-o aplicație personalizată și tokenul ei de acces Admin API.",
      requirements: [
        "Un magazin Shopify pe care îl dețineți sau îl administrați ca membru al echipei",
        "Permisiunea de a crea o aplicație personalizată în acel magazin",
        "Cel puțin un blog creat la „Online Store” → „Blog posts”",
      ],
      steps: [
        {
          title: "Permiteți dezvoltarea de aplicații personalizate",
          body: "În Shopify admin, mergeți la „Settings” → „Apps and sales channels” → „Develop apps”. Dacă este prima dată, apăsați „Allow custom app development” și confirmați.",
        },
        {
          title: "Creați aplicația",
          body: "Apăsați „Create an app”, numiți-o RepGet, apoi deschideți „Configuration” → „Admin API integration”.",
        },
        {
          title: "Acordați permisiunile pentru blog",
          body: "Activați write_content și read_content. Acestea două acoperă crearea și actualizarea articolelor de blog; nu este nevoie de nimic altceva și merită să evitați acordarea mai multor permisiuni decât este necesar.",
        },
        {
          title: "Instalați și copiați tokenul",
          body: "Apăsați „Install app”, apoi afișați „Admin API access token”. Shopify îl arată o singură dată. Începe cu shpat_.",
        },
        {
          title: "Conectați-l aici",
          body: "În RepGet, deschideți Setări → Integrări, alegeți Shopify și introduceți adresa magazinului (example.myshopify.com), tokenul de acces și alegeți blogul pe care să publicăm.",
        },
      ],
      troubleshooting: [
        {
          problem: "Nu apare niciun blog în listă",
          fix: "Magazinele Shopify pornesc fără niciun blog. Creați un blog la „Online Store” → „Blog posts” → „Manage blogs”, apoi reconectați.",
        },
        {
          problem: "„Access denied” la publicare",
          fix: "Tokenului îi lipsește write_content. Redeschideți configurația aplicației, adăugați-l și reinstalați aplicația - schimbarea permisiunilor generează un token nou.",
        },
      ],
    },
    webflow: {
      name: "Webflow",
      summary: "Publicați într-o colecție CMS de pe site-ul Webflow folosind un Site API token.",
      requirements: [
        "Un site Webflow cu plan plătit - API-ul CMS nu este disponibil în varianta gratuită",
        "O colecție CMS pentru blog, cu un câmp rich text pentru conținut",
        "Permisiunea de a crea tokenuri API pe acel site",
      ],
      steps: [
        {
          title: "Creați un Site API token",
          body: "În Webflow, deschideți „Site settings” → „Apps & integrations” → „API access”, apoi „Generate API token”. Acordați-i citire și scriere în CMS - un token doar de citire se conectează fără probleme, apoi eșuează la prima publicare.",
        },
        {
          title: "Copiați tokenul",
          body: "Webflow îl arată o singură dată. Copiați toată valoarea înainte să închideți fereastra.",
        },
        {
          title: "Găsiți ID-ul colecției blogului",
          body: "Deschideți colecția în Designer. ID-ul este ultima parte a URL-ului, un șir lung de litere și cifre.",
        },
        {
          title: "Conectați-l aici",
          body: "În RepGet, deschideți Setări → Integrări, alegeți Webflow și introduceți tokenul și ID-ul colecției. Verificăm că, în colecție, există un loc pentru conținutul articolului înainte să o acceptăm.",
        },
        {
          title: "Publicați un articol de test",
          body: "Apăsați Publicați un articol de test. Creăm un element real în colecție, ca să confirmați că ajunge unde vă așteptați.",
        },
      ],
      troubleshooting: [
        {
          problem: "„That collection has no rich text field”",
          fix: "Colecțiile Webflow sunt așa cum le-a construit designerul, iar un articol are nevoie de un loc pentru conținut. Adăugați un câmp „Rich Text” în colecție sau indicați-ne colecția blogului, nu alta.",
        },
        {
          problem: "Articolul nu apare pe site-ul live",
          fix: "Elementele Webflow create prin API apar online doar după ce site-ul este publicat. Apăsați „Publish” în Designer sau activați publicarea automată pentru colecție.",
        },
        {
          problem: "„That token cannot write to the CMS”",
          fix: "Tokenul a fost creat fără cms:write. Tokenurile nu pot fi modificate după creare - generați unul nou cu ambele permisiuni CMS.",
        },
      ],
    },
    wix: {
      name: "Wix",
      summary: "Publicați pe blogul site-ului Wix folosind o cheie API cu permisiuni pentru blog și Site ID-ul site-ului dumneavoastră.",
      requirements: [
        "Un site Wix cu aplicația Blog instalată",
        "Acces de proprietar sau administrator, ca să puteți crea chei API",
      ],
      steps: [
        {
          title: "Deschideți pagina cheilor API",
          body: "În panoul Wix, mergeți la „Settings” → „API keys”, apoi „Generate API key”.",
        },
        {
          title: "Acordați-i permisiuni pentru blog",
          body: "Atribuiți un rol care include „Blog” - fără el, cheia se autentifică, dar nu poate crea articole.",
        },
        {
          title: "Copiați cheia și Site ID-ul",
          body: "Cheia este afișată o singură dată. Site ID-ul apare lângă site, pe același ecran. Sunt necesare amândouă: un cont Wix poate deține mai multe site-uri, așa că doar cheia nu spune despre care este vorba.",
        },
        {
          title: "Conectați-o aici",
          body: "În RepGet, deschideți Setări → Integrări, alegeți Wix și introduceți ambele valori. Listăm articolele existente pentru a confirma că cheia are acces la blog.",
        },
      ],
      troubleshooting: [
        {
          problem: "„Wix could not find that site, or the site has no blog”",
          fix: "Fie Site ID-ul aparține altui site, fie aplicația Blog nu este instalată. Adăugați Blog din „Wix App Market” și încercați din nou.",
        },
        {
          problem: "Conținutul articolului apare ca un singur bloc în editor",
          fix: "Este normal. Wix stochează conținutul formatat în propriul format; noi trimitem articolul ca un singur bloc HTML, care se afișează corect pe pagina publicată, dar apare ca un singur element încorporat în timpul editării.",
        },
      ],
    },
    webhook: {
      name: "Personalizat (webhook)",
      summary: "Trimiteți articolele finalizate către orice endpoint pe care îl controlați, pentru platformele pe care nu le acceptăm direct.",
      requirements: [
        "Un endpoint HTTPS care acceptă un POST cu un corp JSON",
        "Un loc în care să păstrați secretul de semnare, ca să puteți verifica cererile",
      ],
      steps: [
        {
          title: "Construiți un endpoint",
          body: "Acceptați POST cu un corp JSON care conține titlul, corpul HTML, slug-ul, rezumatul și starea. Răspundeți cu 2xx după ce l-ați salvat; orice altceva este tratat ca eșec și se reîncearcă.",
        },
        {
          title: "Conectați-l aici",
          body: "În RepGet, deschideți Setări → Integrări, alegeți Personalizat (webhook) și introduceți URL-ul endpointului și un secret de semnare generat de dumneavoastră.",
        },
        {
          title: "Verificați semnătura",
          body: "Fiecare cerere conține un HMAC-SHA256 al corpului brut, calculat cu secretul de semnare. Comparați-l înainte să aveți încredere în conținut - un endpoint care omite acest pas va accepta orice trimite oricine către el.",
        },
        {
          title: "Publicați un articol de test",
          body: "Apăsați Publicați un articol de test pentru a trimite un payload real, ca să confirmați că handlerul îl procesează înainte să sosească vreun articol programat.",
        },
      ],
      troubleshooting: [
        {
          problem: "Cererile sunt reîncercate",
          fix: "Tratăm orice răspuns care nu este 2xx ca eșec. Returnați 200 imediat ce payloadul este salvat și faceți operațiile mai lente după aceea.",
        },
        {
          problem: "Semnătura nu se potrivește niciodată",
          fix: "Calculați HMAC-ul pe corpul BRUT al cererii, înainte de orice parsare JSON. Reserializarea obiectului schimbă octeții, iar semnătura nu se va potrivi niciodată.",
        },
      ],
    },
  },
};
