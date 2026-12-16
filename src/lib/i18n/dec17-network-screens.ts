import type { NetworkScreen } from "@/lib/club/network-screens";
import type { Locale } from "@/lib/i18n/config";

/**
 * The head of each new Network screen (16 Dec 2026 ticket): its search title
 * and description, and the heading and line the page opens with. A screen's
 * other words are in its own file (dec17-network-meet.ts, -opps.ts,
 * -rankings.ts, -search.ts, -discovery.ts).
 */
export type ScreenHead = { metaTitle: string; metaDescription: string; title: string; subtitle: string };

export const NETWORK_SCREEN_COPY: Record<Locale, Record<NetworkScreen, ScreenHead>> = {
  en: {
    meet: {
      metaTitle: "Meet Businesses | RepGet Network",
      metaDescription: "Meet businesses from around the world, one at a time: see what they do, visit their website, follow them or send a message.",
      title: "Meet businesses",
      subtitle: "Discover businesses, websites, creators and professionals from around the world.",
    },
    opportunities: {
      metaTitle: "Business Opportunities | RepGet Network",
      metaDescription: "Partnerships, services, affiliates, hiring and more: requests and offers published by businesses in the RepGet Network.",
      title: "Business Opportunities",
      subtitle: "Find clients, partners and businesses ready to work together.",
    },
    search: {
      metaTitle: "Search | RepGet Network",
      metaDescription: "Search businesses, posts and opportunities in the RepGet Network.",
      title: "Search Network",
      subtitle: "Find businesses, posts and opportunities in one place.",
    },
    rankings: {
      metaTitle: "Business Rankings | RepGet Network",
      metaDescription: "The businesses with the most reputation in the RepGet Network, this month and all time.",
      title: "Business Rankings",
      subtitle: "The businesses that earn the most reputation by taking part in the Network.",
    },
    discovery: {
      metaTitle: "Business Discovery | RepGet Network",
      metaDescription: "The business of the week, collections made by members and new businesses to connect with in the RepGet Network.",
      title: "Business Discovery",
      subtitle: "Find businesses worth knowing and make your next connection.",
    },
  },
  es: {
    meet: {
      metaTitle: "Conozca empresas | Red RepGet",
      metaDescription: "Conozca empresas de todo el mundo, una a una: vea lo que hacen, visite su sitio web, sígalas o envíeles un mensaje.",
      title: "Conozca empresas",
      subtitle: "Descubra empresas, sitios web, creadores y profesionales de todo el mundo.",
    },
    opportunities: {
      metaTitle: "Oportunidades de negocio | Red RepGet",
      metaDescription: "Colaboraciones, servicios, afiliados, contratación y más: solicitudes y ofertas publicadas por empresas de la Red RepGet.",
      title: "Oportunidades de negocio",
      subtitle: "Encuentre clientes, socios y empresas dispuestas a trabajar juntas.",
    },
    search: {
      metaTitle: "Buscar | Red RepGet",
      metaDescription: "Busque empresas, publicaciones y oportunidades en la Red RepGet.",
      title: "Buscar en la Red",
      subtitle: "Encuentre empresas, publicaciones y oportunidades en un solo lugar.",
    },
    rankings: {
      metaTitle: "Clasificación de empresas | Red RepGet",
      metaDescription: "Las empresas con más reputación de la Red RepGet, este mes y de todos los tiempos.",
      title: "Clasificación de empresas",
      subtitle: "Las empresas que más reputación ganan participando en la Red.",
    },
    discovery: {
      metaTitle: "Descubrir empresas | Red RepGet",
      metaDescription: "La empresa de la semana, colecciones creadas por miembros y nuevas empresas con las que conectar en la Red RepGet.",
      title: "Descubrir empresas",
      subtitle: "Encuentre empresas que vale la pena conocer y haga su próxima conexión.",
    },
  },
  fr: {
    meet: {
      metaTitle: "Rencontrez des entreprises | Réseau RepGet",
      metaDescription: "Rencontrez des entreprises du monde entier, une à une : voyez ce qu'elles font, visitez leur site, suivez-les ou envoyez-leur un message.",
      title: "Rencontrez des entreprises",
      subtitle: "Découvrez des entreprises, des sites web, des créateurs et des professionnels du monde entier.",
    },
    opportunities: {
      metaTitle: "Opportunités d'affaires | Réseau RepGet",
      metaDescription: "Partenariats, services, affiliation, recrutement et plus : demandes et offres publiées par des entreprises du Réseau RepGet.",
      title: "Opportunités d'affaires",
      subtitle: "Trouvez des clients, des partenaires et des entreprises prêtes à travailler ensemble.",
    },
    search: {
      metaTitle: "Recherche | Réseau RepGet",
      metaDescription: "Recherchez des entreprises, des publications et des opportunités dans le Réseau RepGet.",
      title: "Rechercher dans le Réseau",
      subtitle: "Trouvez des entreprises, des publications et des opportunités au même endroit.",
    },
    rankings: {
      metaTitle: "Classement des entreprises | Réseau RepGet",
      metaDescription: "Les entreprises qui ont le plus de réputation dans le Réseau RepGet, ce mois-ci et depuis le début.",
      title: "Classement des entreprises",
      subtitle: "Les entreprises qui gagnent le plus de réputation en participant au Réseau.",
    },
    discovery: {
      metaTitle: "Découverte d'entreprises | Réseau RepGet",
      metaDescription: "L'entreprise de la semaine, des collections créées par les membres et de nouvelles entreprises à rencontrer dans le Réseau RepGet.",
      title: "Découverte d'entreprises",
      subtitle: "Trouvez des entreprises à connaître et faites votre prochaine rencontre.",
    },
  },
  it: {
    meet: {
      metaTitle: "Incontri le aziende | RepGet Network",
      metaDescription: "Incontri aziende di tutto il mondo, una alla volta: veda che cosa fanno, visiti il loro sito, le segua o invii un messaggio.",
      title: "Incontri le aziende",
      subtitle: "Scopra aziende, siti web, creatori e professionisti da tutto il mondo.",
    },
    opportunities: {
      metaTitle: "Opportunità di business | RepGet Network",
      metaDescription: "Partnership, servizi, affiliazioni, assunzioni e altro: richieste e offerte pubblicate dalle aziende del RepGet Network.",
      title: "Opportunità di business",
      subtitle: "Trovi clienti, partner e aziende pronte a lavorare insieme.",
    },
    search: {
      metaTitle: "Cerca | RepGet Network",
      metaDescription: "Cerchi aziende, post e opportunità nel RepGet Network.",
      title: "Cerca nel Network",
      subtitle: "Trovi aziende, post e opportunità in un unico posto.",
    },
    rankings: {
      metaTitle: "Classifica delle aziende | RepGet Network",
      metaDescription: "Le aziende con più reputazione nel RepGet Network, questo mese e di sempre.",
      title: "Classifica delle aziende",
      subtitle: "Le aziende che guadagnano più reputazione partecipando al Network.",
    },
    discovery: {
      metaTitle: "Scoperta aziende | RepGet Network",
      metaDescription: "L'azienda della settimana, le raccolte create dai membri e nuove aziende con cui connettersi nel RepGet Network.",
      title: "Scoperta aziende",
      subtitle: "Trovi aziende che vale la pena conoscere e crei la Sua prossima connessione.",
    },
  },
  de: {
    meet: {
      metaTitle: "Unternehmen kennenlernen | RepGet Netzwerk",
      metaDescription: "Lernen Sie Unternehmen aus aller Welt kennen, eines nach dem anderen: was sie tun, ihre Website, folgen oder eine Nachricht senden.",
      title: "Unternehmen kennenlernen",
      subtitle: "Entdecken Sie Unternehmen, Websites, Kreative und Fachleute aus aller Welt.",
    },
    opportunities: {
      metaTitle: "Geschäftschancen | RepGet Netzwerk",
      metaDescription: "Partnerschaften, Dienstleistungen, Affiliates, Jobs und mehr: Anfragen und Angebote von Unternehmen im RepGet Netzwerk.",
      title: "Geschäftschancen",
      subtitle: "Finden Sie Kunden, Partner und Unternehmen, die zusammenarbeiten möchten.",
    },
    search: {
      metaTitle: "Suche | RepGet Netzwerk",
      metaDescription: "Suchen Sie Unternehmen, Beiträge und Geschäftschancen im RepGet Netzwerk.",
      title: "Netzwerk durchsuchen",
      subtitle: "Finden Sie Unternehmen, Beiträge und Geschäftschancen an einem Ort.",
    },
    rankings: {
      metaTitle: "Unternehmensrangliste | RepGet Netzwerk",
      metaDescription: "Die Unternehmen mit der höchsten Reputation im RepGet Netzwerk, in diesem Monat und insgesamt.",
      title: "Unternehmensrangliste",
      subtitle: "Die Unternehmen, die durch ihre Teilnahme am Netzwerk die meiste Reputation sammeln.",
    },
    discovery: {
      metaTitle: "Unternehmen entdecken | RepGet Netzwerk",
      metaDescription: "Das Unternehmen der Woche, Sammlungen von Mitgliedern und neue Unternehmen zum Vernetzen im RepGet Netzwerk.",
      title: "Unternehmen entdecken",
      subtitle: "Finden Sie Unternehmen, die sich kennenzulernen lohnen, und knüpfen Sie Ihren nächsten Kontakt.",
    },
  },
  ro: {
    meet: {
      metaTitle: "Cunoașteți afaceri | Rețeaua RepGet",
      metaDescription: "Cunoașteți afaceri din toată lumea, una câte una: vedeți ce fac, vizitați-le site-ul, urmăriți-le sau trimiteți un mesaj.",
      title: "Cunoașteți afaceri",
      subtitle: "Descoperiți afaceri, site-uri, creatori și profesioniști din toată lumea.",
    },
    opportunities: {
      metaTitle: "Oportunități de afaceri | Rețeaua RepGet",
      metaDescription: "Parteneriate, servicii, afiliere, angajări și altele: cereri și oferte publicate de afacerile din Rețeaua RepGet.",
      title: "Oportunități de afaceri",
      subtitle: "Găsiți clienți, parteneri și afaceri gata să lucreze împreună.",
    },
    search: {
      metaTitle: "Căutare | Rețeaua RepGet",
      metaDescription: "Căutați afaceri, postări și oportunități în Rețeaua RepGet.",
      title: "Căutați în Rețea",
      subtitle: "Găsiți afaceri, postări și oportunități într-un singur loc.",
    },
    rankings: {
      metaTitle: "Clasamentul afacerilor | Rețeaua RepGet",
      metaDescription: "Afacerile cu cea mai mare reputație din Rețeaua RepGet, luna aceasta și din toate timpurile.",
      title: "Clasamentul afacerilor",
      subtitle: "Afacerile care câștigă cea mai multă reputație participând în Rețea.",
    },
    discovery: {
      metaTitle: "Descoperiți afaceri | Rețeaua RepGet",
      metaDescription: "Afacerea săptămânii, colecții create de membri și afaceri noi cu care să vă conectați în Rețeaua RepGet.",
      title: "Descoperiți afaceri",
      subtitle: "Găsiți afaceri care merită cunoscute și faceți următoarea conexiune.",
    },
  },
};
