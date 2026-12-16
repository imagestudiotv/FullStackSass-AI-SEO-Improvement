import type { Locale } from "@/lib/i18n/config";

/**
 * Partners paid in money (16 Dec 2026): the words for the days around the
 * switch from RepGet credits to bank and PayPal payouts.
 *
 *  - `page`    the public pages (/partners, /partner/apply). `pending`: cash is
 *              chosen but no payout can run yet, so nothing promises money now,
 *              or a date. `bankOnly`: payouts run, PayPal's do not.
 *  - `portal`  the partner's own pages.
 *  - `email`   the one email telling a partner that they are now paid in money
 *              (sent by an administrator's button, use-cases/cash-notice.ts).
 *
 * Which one applies is decided by presentation/payout-terms.ts and
 * application/queries/payout-status.ts, never here. Formal address like the
 * rest of the partner pages. Placeholders: {maturity}, {amount}, {countries}, {name}.
 */
export type PartnerCashCopy = {
  page: {
    pending: { metaDescription: string; faq: string; countryHint: string; creditBody: string };
    bankOnly: { faq: string; countryHint: string };
  };
  portal: {
    /** In place of "payouts have not started yet" once money is the form. */
    startSoon: string;
    /** For a partner already paid at least once, in either form. */
    pausedAgain: string;
    /** Where payouts reach, for a partner no method covers. */
    coveredBank: string;
    coveredPayPal: string;
    nothingLost: string;
    /** The overview's "Paid" figure when part of it was paid as credits. */
    paidBoth: string;
    /** Settings, after the switch: what was received as credits. */
    history: { title: string; intro: string; workspace: string; workspaceGone: string; rounding: string };
    /** The PayPal box while no method is set up. */
    noMethodYet: string;
  };
  email: {
    subject: string;
    greeting: string;
    intro: string;
    setup: Record<"ready" | "stripe" | "paypal" | "stripe_or_paypal" | "unavailable", string>;
    kept: string;
    button: string;
    /** When there is nothing to set up. */
    buttonView: string;
    fallback: string;
  };
};

export const PARTNER_CASH_COPY: Record<Locale, PartnerCashCopy> = {
  en: {
    page: {
      pending: {
        metaDescription: "Join the RepGet Affiliate Program: share your link and earn a recurring commission on what your referrals pay for twelve months.",
        faq: "Payouts start soon. Until then every commission is recorded and your balance is kept for you. Once payouts run, a commission can be paid when it is at least {maturity} days old and your available balance reaches {amount}; smaller balances carry over.",
        countryHint: "Payouts start soon, and availability varies by country. Until then your balance is kept for you.",
        creditBody: "Already a RepGet customer? You can also refer businesses for RepGet credit.",
      },
      bankOnly: {
        faq: "Payouts run on the first of each month once commissions are at least {maturity} days old and your available balance reaches {amount}. Smaller balances carry over to the next payout cycle. Payouts are sent to your bank account through Stripe Connect.",
        countryHint: "Payout availability varies by country. Payouts are sent to your bank account.",
      },
    },
    portal: {
      startSoon: "Payouts start soon. Your commissions are recorded and your balance is kept for you; completing your setup now means nothing holds up your first payout.",
      pausedAgain: "Payouts are paused at the moment. Your commissions are still recorded and your balance is kept for you.",
      coveredBank: "Bank payouts are available in: {countries}.",
      coveredPayPal: "PayPal payouts are available in: {countries}.",
      nothingLost: "Nothing is lost: your balance is kept and is paid once a payout method covers your country.",
      paidBoth: "Sent to you. Your earlier commissions were paid as RepGet credits.",
      history: {
        title: "Credits you received",
        intro: "Before payouts in money, your commissions were paid as RepGet credits. They stay in your workspace.",
        workspace: "Workspace",
        workspaceGone: "No longer available",
        rounding: "Final rounding",
      },
      noMethodYet: "You have not finished setting up a payout method yet.",
    },
    email: {
      subject: "Your RepGet commissions are now paid in money",
      greeting: "Hi {name},",
      intro: "RepGet partners are now paid in money instead of RepGet credits. Credits you already received stay in your workspace.",
      setup: {
        ready: "Your payout details are already in place, so there is nothing for you to do.",
        stripe: "To be paid, please add your bank details with Stripe in the Settings of your partner portal.",
        paypal: "To be paid, please confirm your PayPal address in the Settings of your partner portal.",
        stripe_or_paypal: "To be paid, please add your bank details with Stripe, or your PayPal address, in the Settings of your partner portal.",
        unavailable: "Payouts are not available in your country yet. You can see the countries we pay in the Settings of your partner portal. If the country shown there is wrong, please write to us from our contact page.",
      },
      kept: "Commissions not paid yet are kept for you, and nothing is lost.",
      button: "Set up my payouts",
      buttonView: "Open the partner portal",
      fallback: "Or paste this link into your browser:",
    },
  },
  es: {
    page: {
      pending: {
        metaDescription: "Únase al programa de afiliados de RepGet: comparta su enlace y gane una comisión recurrente sobre los pagos de sus referidos durante doce meses.",
        faq: "Los pagos empezarán pronto. Hasta entonces, cada comisión se registra y su saldo se conserva. Cuando los pagos estén en marcha, una comisión se podrá pagar cuando tenga al menos {maturity} días y su saldo disponible llegue a {amount}; los saldos menores se acumulan.",
        countryHint: "Los pagos empezarán pronto y su disponibilidad varía según el país. Hasta entonces, su saldo se conserva.",
        creditBody: "¿Ya es cliente de RepGet? También puede recomendar empresas a cambio de crédito de RepGet.",
      },
      bankOnly: {
        faq: "Los pagos se hacen el día 1 de cada mes, cuando las comisiones tienen al menos {maturity} días y su saldo disponible llega a {amount}. Los saldos menores pasan al siguiente ciclo de pago. Los pagos se envían a su cuenta bancaria a través de Stripe Connect.",
        countryHint: "La disponibilidad de los pagos varía según el país. Los pagos se envían a su cuenta bancaria.",
      },
    },
    portal: {
      startSoon: "Los pagos empezarán pronto. Sus comisiones se registran y su saldo se conserva; si completa ahora la configuración, nada retrasará su primer pago.",
      pausedAgain: "Los pagos están en pausa en este momento. Sus comisiones se siguen registrando y su saldo se conserva.",
      coveredBank: "Los pagos bancarios están disponibles en: {countries}.",
      coveredPayPal: "Los pagos por PayPal están disponibles en: {countries}.",
      nothingLost: "No se pierde nada: su saldo se conserva y se paga en cuanto un método de pago cubra su país.",
      paidBoth: "Enviado a usted. Sus comisiones anteriores se pagaron en créditos de RepGet.",
      history: {
        title: "Créditos que ha recibido",
        intro: "Antes de los pagos en dinero, sus comisiones se pagaron en créditos de RepGet. Permanecen en su espacio de trabajo.",
        workspace: "Espacio de trabajo",
        workspaceGone: "Ya no disponible",
        rounding: "Redondeo final",
      },
      noMethodYet: "Aún no ha terminado de configurar un método de cobro.",
    },
    email: {
      subject: "Sus comisiones de RepGet ahora se pagan en dinero",
      greeting: "Hola, {name}:",
      intro: "Los socios de RepGet ahora cobran en dinero en lugar de créditos de RepGet. Los créditos que ya recibió permanecen en su espacio de trabajo.",
      setup: {
        ready: "Sus datos de cobro ya están configurados, así que no tiene que hacer nada.",
        stripe: "Para cobrar, añada sus datos bancarios con Stripe en los Ajustes de su portal de socio.",
        paypal: "Para cobrar, confirme su dirección de PayPal en los Ajustes de su portal de socio.",
        stripe_or_paypal: "Para cobrar, añada sus datos bancarios con Stripe, o su dirección de PayPal, en los Ajustes de su portal de socio.",
        unavailable: "Los pagos aún no están disponibles en su país. Puede ver los países en los que pagamos en los Ajustes de su portal de socio. Si el país que aparece allí no es correcto, escríbanos desde nuestra página de contacto.",
      },
      kept: "Las comisiones que aún no se han pagado se conservan y no se pierde nada.",
      button: "Configurar mis pagos",
      buttonView: "Abrir el portal de socio",
      fallback: "O pegue este enlace en su navegador:",
    },
  },
  fr: {
    page: {
      pending: {
        metaDescription: "Rejoignez le programme d'affiliation RepGet : partagez votre lien et touchez une commission récurrente pendant douze mois.",
        faq: "Les versements commenceront bientôt. D'ici là, chaque commission est enregistrée et votre solde est conservé. Une fois les versements en place, une commission pourra être versée dès qu'elle aura au moins {maturity} jours et que votre solde disponible atteindra {amount} ; les soldes inférieurs sont reportés.",
        countryHint: "Les versements commenceront bientôt et leur disponibilité varie selon le pays. D'ici là, votre solde est conservé.",
        creditBody: "Déjà client RepGet ? Vous pouvez aussi recommander des entreprises contre des crédits RepGet.",
      },
      bankOnly: {
        faq: "Les versements ont lieu le 1er de chaque mois, dès que les commissions ont au moins {maturity} jours et que votre solde disponible atteint {amount}. Les soldes inférieurs sont reportés au cycle suivant. Les versements sont envoyés sur votre compte bancaire via Stripe Connect.",
        countryHint: "La disponibilité des versements varie selon le pays. Les versements sont envoyés sur votre compte bancaire.",
      },
    },
    portal: {
      startSoon: "Les versements commenceront bientôt. Vos commissions sont enregistrées et votre solde est conservé ; en terminant la configuration maintenant, rien ne retardera votre premier versement.",
      pausedAgain: "Les versements sont suspendus pour le moment. Vos commissions continuent d'être enregistrées et votre solde est conservé.",
      coveredBank: "Les virements bancaires sont disponibles dans ces pays : {countries}.",
      coveredPayPal: "Les versements PayPal sont disponibles dans ces pays : {countries}.",
      nothingLost: "Rien n'est perdu : votre solde est conservé et sera versé dès qu'un mode de versement couvrira votre pays.",
      paidBoth: "Envoyé à vous. Vos commissions précédentes ont été payées en crédits RepGet.",
      history: {
        title: "Crédits que vous avez reçus",
        intro: "Avant les versements en argent, vos commissions étaient payées en crédits RepGet. Ils restent dans votre espace de travail.",
        workspace: "Espace de travail",
        workspaceGone: "N'est plus disponible",
        rounding: "Arrondi final",
      },
      noMethodYet: "Vous n'avez pas encore terminé la configuration d'un mode de versement.",
    },
    email: {
      subject: "Vos commissions RepGet sont désormais versées en argent",
      greeting: "Bonjour {name},",
      intro: "Les partenaires RepGet sont désormais payés en argent et non plus en crédits RepGet. Les crédits déjà reçus restent dans votre espace de travail.",
      setup: {
        ready: "Vos coordonnées de versement sont déjà en place : vous n'avez rien à faire.",
        stripe: "Pour être payé, veuillez ajouter vos coordonnées bancaires avec Stripe dans les paramètres de votre espace partenaire.",
        paypal: "Pour être payé, veuillez confirmer votre adresse PayPal dans les paramètres de votre espace partenaire.",
        stripe_or_paypal: "Pour être payé, veuillez ajouter vos coordonnées bancaires avec Stripe, ou votre adresse PayPal, dans les paramètres de votre espace partenaire.",
        unavailable: "Les versements ne sont pas encore disponibles dans votre pays. Les pays où nous payons sont indiqués dans les paramètres de votre espace partenaire. Si le pays affiché est inexact, écrivez-nous depuis notre page de contact.",
      },
      kept: "Les commissions qui n'ont pas encore été versées sont conservées ; rien n'est perdu.",
      button: "Configurer mes versements",
      buttonView: "Ouvrir l'espace partenaire",
      fallback: "Ou collez ce lien dans votre navigateur :",
    },
  },
  it: {
    page: {
      pending: {
        metaDescription: "Entri nel programma di affiliazione di RepGet: condivida il suo link e guadagni una commissione ricorrente per dodici mesi.",
        faq: "I pagamenti inizieranno presto. Fino ad allora ogni commissione viene registrata e il suo saldo è conservato. Quando i pagamenti saranno attivi, una commissione potrà essere pagata quando avrà almeno {maturity} giorni e il suo saldo disponibile raggiungerà {amount}; i saldi inferiori vengono riportati.",
        countryHint: "I pagamenti inizieranno presto e la loro disponibilità varia da paese a paese. Fino ad allora il suo saldo è conservato.",
        creditBody: "È già cliente RepGet? Può anche segnalare aziende in cambio di crediti RepGet.",
      },
      bankOnly: {
        faq: "I pagamenti avvengono il primo di ogni mese, quando le commissioni hanno almeno {maturity} giorni e il suo saldo disponibile raggiunge {amount}. I saldi inferiori passano al ciclo successivo. I pagamenti vengono inviati sul suo conto bancario tramite Stripe Connect.",
        countryHint: "La disponibilità dei pagamenti varia da paese a paese. I pagamenti vengono inviati sul suo conto bancario.",
      },
    },
    portal: {
      startSoon: "I pagamenti inizieranno presto. Le sue commissioni sono registrate e il suo saldo è conservato; se completa ora la configurazione, nulla ritarderà il primo pagamento.",
      pausedAgain: "I pagamenti sono sospesi al momento. Le sue commissioni continuano a essere registrate e il suo saldo è conservato.",
      coveredBank: "I pagamenti in banca sono disponibili in: {countries}.",
      coveredPayPal: "I pagamenti PayPal sono disponibili in: {countries}.",
      nothingLost: "Nulla va perso: il suo saldo è conservato e verrà pagato non appena un metodo di pagamento coprirà il suo paese.",
      paidBoth: "Inviato a lei. Le commissioni precedenti sono state pagate in crediti RepGet.",
      history: {
        title: "Crediti che ha ricevuto",
        intro: "Prima dei pagamenti in denaro, le sue commissioni sono state pagate in crediti RepGet. Restano nella sua area di lavoro.",
        workspace: "Area di lavoro",
        workspaceGone: "Non più disponibile",
        rounding: "Arrotondamento finale",
      },
      noMethodYet: "Non ha ancora completato la configurazione di un metodo di pagamento.",
    },
    email: {
      subject: "Le sue commissioni RepGet ora sono pagate in denaro",
      greeting: "Buongiorno {name},",
      intro: "I partner di RepGet ora sono pagati in denaro invece che in crediti RepGet. I crediti già ricevuti restano nella sua area di lavoro.",
      setup: {
        ready: "I suoi dati per i pagamenti sono già configurati, quindi non deve fare nulla.",
        stripe: "Per essere pagato, aggiunga i suoi dati bancari con Stripe nelle impostazioni della sua area partner.",
        paypal: "Per essere pagato, confermi il suo indirizzo PayPal nelle impostazioni della sua area partner.",
        stripe_or_paypal: "Per essere pagato, aggiunga i suoi dati bancari con Stripe, oppure il suo indirizzo PayPal, nelle impostazioni della sua area partner.",
        unavailable: "I pagamenti non sono ancora disponibili nel suo paese. Trova i paesi in cui paghiamo nelle impostazioni della sua area partner. Se il paese indicato non è corretto, ci scriva dalla nostra pagina dei contatti.",
      },
      kept: "Le commissioni non ancora pagate sono conservate e nulla va perso.",
      button: "Configura i miei pagamenti",
      buttonView: "Apri l'area partner",
      fallback: "Oppure incolli questo link nel suo browser:",
    },
  },
  de: {
    page: {
      pending: {
        metaDescription: "Werden Sie RepGet-Partner: Teilen Sie Ihren Link und erhalten Sie zwölf Monate lang eine wiederkehrende Provision auf Zahlungen.",
        faq: "Die Auszahlungen beginnen bald. Bis dahin wird jede Provision erfasst und Ihr Guthaben für Sie aufbewahrt. Sobald Auszahlungen laufen, kann eine Provision ausgezahlt werden, wenn sie mindestens {maturity} Tage alt ist und Ihr verfügbares Guthaben {amount} erreicht; kleinere Guthaben werden übertragen.",
        countryHint: "Die Auszahlungen beginnen bald; ihre Verfügbarkeit hängt vom Land ab. Bis dahin wird Ihr Guthaben für Sie aufbewahrt.",
        creditBody: "Schon RepGet-Kunde? Sie können Unternehmen auch gegen RepGet-Guthaben empfehlen.",
      },
      bankOnly: {
        faq: "Auszahlungen erfolgen am Ersten jedes Monats, sobald Provisionen mindestens {maturity} Tage alt sind und Ihr verfügbares Guthaben {amount} erreicht. Kleinere Guthaben werden in den nächsten Auszahlungszyklus übertragen. Auszahlungen gehen über Stripe Connect auf Ihr Bankkonto.",
        countryHint: "Die Verfügbarkeit von Auszahlungen hängt vom Land ab. Auszahlungen gehen auf Ihr Bankkonto.",
      },
    },
    portal: {
      startSoon: "Die Auszahlungen beginnen bald. Ihre Provisionen werden erfasst und Ihr Guthaben wird für Sie aufbewahrt; wenn Sie die Einrichtung jetzt abschließen, verzögert nichts Ihre erste Auszahlung.",
      pausedAgain: "Die Auszahlungen sind derzeit angehalten. Ihre Provisionen werden weiterhin erfasst und Ihr Guthaben wird für Sie aufbewahrt.",
      coveredBank: "Auszahlungen auf das Bankkonto sind verfügbar in: {countries}.",
      coveredPayPal: "PayPal-Auszahlungen sind verfügbar in: {countries}.",
      nothingLost: "Nichts geht verloren: Ihr Guthaben bleibt erhalten und wird ausgezahlt, sobald eine Auszahlungsart Ihr Land abdeckt.",
      paidBoth: "An Sie gesendet. Ihre früheren Provisionen wurden in RepGet-Credits bezahlt.",
      history: {
        title: "Erhaltene Credits",
        intro: "Vor den Auszahlungen in Geld wurden Ihre Provisionen in RepGet-Credits bezahlt. Sie bleiben in Ihrem Arbeitsbereich.",
        workspace: "Arbeitsbereich",
        workspaceGone: "Nicht mehr verfügbar",
        rounding: "Abschließende Rundung",
      },
      noMethodYet: "Sie haben noch keine Auszahlungsart fertig eingerichtet.",
    },
    email: {
      subject: "Ihre RepGet-Provisionen werden jetzt in Geld ausgezahlt",
      greeting: "Guten Tag {name},",
      intro: "RepGet-Partner werden jetzt in Geld statt in RepGet-Credits bezahlt. Bereits erhaltene Credits bleiben in Ihrem Arbeitsbereich.",
      setup: {
        ready: "Ihre Auszahlungsdaten sind bereits hinterlegt. Sie müssen nichts tun.",
        stripe: "Um bezahlt zu werden, hinterlegen Sie bitte Ihre Bankverbindung bei Stripe in den Einstellungen Ihres Partnerbereichs.",
        paypal: "Um bezahlt zu werden, bestätigen Sie bitte Ihre PayPal-Adresse in den Einstellungen Ihres Partnerbereichs.",
        stripe_or_paypal: "Um bezahlt zu werden, hinterlegen Sie bitte Ihre Bankverbindung bei Stripe oder Ihre PayPal-Adresse in den Einstellungen Ihres Partnerbereichs.",
        unavailable: "Auszahlungen sind in Ihrem Land noch nicht verfügbar. Die Länder, in die wir auszahlen, sehen Sie in den Einstellungen Ihres Partnerbereichs. Wenn das dort angegebene Land nicht stimmt, schreiben Sie uns über unsere Kontaktseite.",
      },
      kept: "Noch nicht ausgezahlte Provisionen bleiben für Sie erhalten; nichts geht verloren.",
      button: "Auszahlungen einrichten",
      buttonView: "Partnerbereich öffnen",
      fallback: "Oder fügen Sie diesen Link in Ihren Browser ein:",
    },
  },
  ro: {
    page: {
      pending: {
        metaDescription: "Intrați în programul de afiliere RepGet: distribuiți linkul și primiți un comision recurent din plățile recomandărilor, timp de douăsprezece luni.",
        faq: "Plățile vor începe în curând. Până atunci, fiecare comision este înregistrat, iar soldul dumneavoastră este păstrat. După pornirea plăților, un comision poate fi plătit când are o vechime de cel puțin {maturity} de zile și soldul disponibil ajunge la {amount}; soldurile mai mici se reportează.",
        countryHint: "Plățile vor începe în curând, iar disponibilitatea lor diferă în funcție de țară. Până atunci, soldul dumneavoastră este păstrat.",
        creditBody: "Sunteți deja client RepGet? Puteți recomanda afaceri și pentru credite RepGet.",
      },
      bankOnly: {
        faq: "Plățile se fac în prima zi a fiecărei luni, pentru comisioanele mai vechi de {maturity} de zile, după ce soldul disponibil ajunge la {amount}. Soldurile mai mici se reportează la ciclul de plată următor. Plățile sunt trimise în contul dumneavoastră bancar prin Stripe Connect.",
        countryHint: "Disponibilitatea plăților diferă în funcție de țară. Plățile sunt trimise în contul dumneavoastră bancar.",
      },
    },
    portal: {
      startSoon: "Plățile vor începe în curând. Comisioanele sunt înregistrate, iar soldul dumneavoastră este păstrat; dacă finalizați configurarea acum, nimic nu va întârzia prima plată.",
      pausedAgain: "Plățile sunt suspendate momentan. Comisioanele sunt în continuare înregistrate, iar soldul dumneavoastră este păstrat.",
      coveredBank: "Plățile în contul bancar sunt disponibile în: {countries}.",
      coveredPayPal: "Plățile prin PayPal sunt disponibile în: {countries}.",
      nothingLost: "Nu se pierde nimic: soldul dumneavoastră este păstrat și va fi plătit imediat ce o metodă de plată acoperă țara dumneavoastră.",
      paidBoth: "Trimis către dumneavoastră. Comisioanele anterioare au fost plătite în credite RepGet.",
      history: {
        title: "Credite primite",
        intro: "Înainte de plățile în bani, comisioanele dumneavoastră au fost plătite în credite RepGet. Acestea rămân în spațiul dumneavoastră de lucru.",
        workspace: "Spațiu de lucru",
        workspaceGone: "Nu mai este disponibil",
        rounding: "Rotunjire finală",
      },
      noMethodYet: "Nu ați finalizat încă nicio metodă de plată.",
    },
    email: {
      subject: "Comisioanele RepGet se plătesc acum în bani",
      greeting: "Bună ziua, {name},",
      intro: "Partenerii RepGet sunt plătiți acum în bani, nu în credite RepGet. Creditele primite deja rămân în spațiul dumneavoastră de lucru.",
      setup: {
        ready: "Datele dumneavoastră de plată sunt deja configurate, așa că nu trebuie să faceți nimic.",
        stripe: "Pentru a primi plățile, vă rugăm să adăugați datele bancare prin Stripe, în Setările portalului de partener.",
        paypal: "Pentru a primi plățile, vă rugăm să confirmați adresa PayPal în Setările portalului de partener.",
        stripe_or_paypal: "Pentru a primi plățile, vă rugăm să adăugați datele bancare prin Stripe sau adresa PayPal, în Setările portalului de partener.",
        unavailable: "Plățile nu sunt încă disponibile în țara dumneavoastră. Țările în care plătim sunt afișate în Setările portalului de partener. Dacă țara afișată acolo nu este corectă, scrieți-ne din pagina de contact.",
      },
      kept: "Comisioanele neplătite încă sunt păstrate și nu se pierde nimic.",
      button: "Configurați plățile",
      buttonView: "Deschideți portalul de partener",
      fallback: "Sau copiați acest link în browser:",
    },
  },
};
