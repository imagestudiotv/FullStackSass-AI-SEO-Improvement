/**
 * The words a website uses for its reviews, its questions and answers and its
 * booking, in the six languages. Text is folded first (lower case, no
 * accents): "\b" knows only a-z, so /\bîntrebări\b/ never matched a Romanian
 * page (15 Dec 2026), and many pages are written without the accents anyway.
 */
export const fold = (text: string): string =>
  text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();

const REVIEWS =
  /\b(what (our|my) (clients|customers|patients|guests|couples|students) say|what people say|testimonials?|(client|customer|google|guest|patient) (reviews|stories)|happy (clients|customers)|dicono di noi|cosa dicono|recensioni|opiniones|lo que dicen|testimonios|resenas|ce que (disent|pensent)|temoignages|avis (clients|google)|kundenstimmen|bewertungen|das sagen unsere|was unsere kunden|recenzii|testimoniale|pareri|parerea|ce spun (clientii|pacientii|oamenii)|experiente(le)? (ale )?(clientilor|pacientilor))\b/;
/** In a heading these say "reviews" too; in a sentence they say something else ("we review your deck"). */
const REVIEWS_IN_HEADING = /\b(reviews?|erfahrungen)\b/;
const REVIEWS_LABEL = /\breviews\b/;

const QUESTIONS =
  /\b(faqs?|frequently asked|common questions|domande frequenti|preguntas frecuentes|questions frequentes|foire aux questions|haufige fragen|haufig gestellte|intrebari frecvente)\b/;

const BOOKING =
  /\b(book (now|online|an appointment|a table|your)|make a reservation|reserve (now|a table)|schedule (a|an) (call|appointment|consultation)|prenota|prenotazione|reservar|reserva (ahora|online)|pedir cita|reserver|prendre rendez-vous|jetzt buchen|termin buchen|online buchen|reservieren|programare|programeaza|rezerva|rezervare)\b/;

/** `labels` are short texts that are no heading: many sites write the section's name in a small line above it. */
export function namesReviews(text: { headings: string; labels: string }): boolean {
  const headings = fold(text.headings);
  const labels = fold(text.labels);
  return REVIEWS.test(headings) || REVIEWS_IN_HEADING.test(headings) || REVIEWS.test(labels) || REVIEWS_LABEL.test(labels);
}

/** The same, for a page's whole text. */
export const mentionsReviews = (text: string): boolean => REVIEWS.test(fold(text));
export const mentionsQuestions = (text: string): boolean => QUESTIONS.test(fold(text));
export const mentionsBooking = (text: string): boolean => BOOKING.test(fold(text));
