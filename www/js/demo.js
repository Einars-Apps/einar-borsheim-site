export const DEMO_BANNER = "Dette er et eksempelprosjekt – kunden, adressen og bildene er oppdiktet. Slik ser portalen ut for deg som kunde.";

export const DEMO_GUIDE_TITLE = "Slik leser du denne siden";

export const DEMO_GUIDE = "Øverst ser du prosjektet. Deretter kommer kostnad, betalinger, bilder og dokumentasjon. Vurderinger, meldinger og grunnlag er låst i eksempelet, så ingenting sendes inn.";

export const DEMO_FDV_NOTE = "I et ekte prosjekt blir FDV-rapporten tilgjengelig her når jobben er ferdig og sluttoppgjøret er på plass. I eksempelet er den åpnet, så du kan laste ned en eksempelrapport.";

export const DEMO_SECTION_NOTES = {
  kostnad: "Hver post er en del av jobben. Estimert betyr at summen kan endre seg til posten er ferdig. Ferdig betyr at endelig mengde og pris er satt. Rund sum (RS): 1 er hele omfanget, 0,8 er 80 %.",
  tillegg: "Ekstra arbeid utenom tilbudet: antall × enhetspris, pluss eventuelle varer.",
  tilbud: "Til informasjon. Du trenger ikke godkjenne noe i portalen.",
  betalinger: "Delfakturaer og sluttfaktura, og hva som er betalt.",
  bilder: "Dokumentasjon underveis.",
  hms: "Slik sikrer vi jobben trygt.",
  vurdering: "Når jobben er ferdig kan du legge igjen stjerner og en kommentar. Vurderinger vises bare med fornavn, postnr og kommune.",
  meldinger: "Låst i eksempelprosjektet.",
  grunnlag: "Låst i eksempelprosjektet.",
  foresporsler: "Låst i eksempelprosjektet.",
};

export function reviewByline(item) {
  const person = item?.reviewer;
  if (!person || typeof person !== "object") return "";
  const firstName = String(person.firstName || "").trim();
  const postnr = String(person.postnr || "").trim();
  const kommune = String(person.kommune || "").trim();
  const place = [postnr, kommune].filter(Boolean).join(" ");
  return [firstName, place].filter(Boolean).join(", ");
}
