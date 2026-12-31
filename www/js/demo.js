export const DEMO_BANNER = "Dette er et eksempelprosjekt – kunden, adressen og bildene er oppdiktet. Slik ser portalen ut for deg som kunde.";

export const DEMO_GUIDE_TITLE = "Slik leser du denne siden";

export const DEMO_GUIDE = "Øverst ser du prosjektet. Deretter kommer kostnad, betalinger, bilder og dokumentasjon. Der du kan sende inn noe, står det at det er låst i eksempelprosjektet.";

export const DEMO_LOCKED = "Låst i eksempelprosjektet.";

export const DEMO_FDV_NOTE = "Her kan du laste ned FDV-rapporten som eksempel. I et ekte prosjekt er den låst til jobben er meldt ferdig og sluttoppgjøret er på plass.";

export const DEMO_WORK_TEXT = "Det ble drenert langs grunnmuren med singel, fiberduk, 10 cm XPS og grunnmursplast. Takvannet ble lagt i tette rør i egen grøft.";

export function portalReportText(project) {
  if (project?.isDemo === true) return DEMO_WORK_TEXT;
  return String(project?.reportText || "");
}

function locked(text) {
  return `${text} ${DEMO_LOCKED}`;
}

export const DEMO_SECTION_NOTES = {
  prosjekt: "Her ser du jobben slik den ligger hos meg. I eksempelprosjektet er kunden, adressen og bildene oppdiktet.",
  kostnad: "Hver post er en del av jobben. Estimert betyr at summen kan endre seg til posten er ferdig. Ferdig betyr at endelig mengde og pris er satt. Rund sum (RS): 1 er hele omfanget, 0,8 er 80 %.",
  tillegg: "Ekstra arbeid utenom tilbudet: antall × enhetspris, pluss eventuelle varer.",
  tilbud: "Til informasjon. Du trenger ikke godkjenne noe i portalen.",
  tilbudNotat: "Her ligger notater fra tilbudet, så du ser hva vi snakket om.",
  endringer: "Her skriver jeg hva som er endret underveis.",
  avvik: "Her står avvik fra det vi avtalte, så du ser hva som ble annerledes.",
  betalinger: "Her ser du delfakturaer og sluttfaktura, og hva som er betalt.",
  prisoppsummering: "Her samler jeg ferdigstilt pris, det som gjenstår, totalen og det som er påløpt. Beløpene i eksempelprosjektet er oppdiktet.",
  fordeling: "Hvis flere deler på regningen, ser du her din del.",
  bilder: "Her ser du bildene jeg tar underveis, steg for steg. Under hvert bilde står steget det hører til.",
  bildesteg: "Slik så det ut på dette steget.",
  hms: "Slik sikrer jeg jobben, så den kan gjøres trygt.",
  dokumentasjon: "Du får to dokumenter fra jobben: en arbeidsrapport som viser hva som ble gjort, og en FDV med råd om vedlikehold fremover.",
  arbeid: "Her skriver jeg med egne ord hva som ble gjort.",
  dokumenter: locked("Her samler jeg tegninger og dokumenter. I et ekte prosjekt kan du også laste opp selv."),
  grunnlag: locked("I et ekte prosjekt kan du laste opp tegninger og dokumenter her."),
  meldinger: locked("I et ekte prosjekt kan du sende meldinger direkte til meg her."),
  foresporsler: locked("I et ekte prosjekt kan du be om endringer eller tillegg her."),
  kommentar: locked("I et ekte prosjekt kan du skrive en kommentar under bildet eller notatet."),
  vurdering: "Når jobben er ferdig kan du legge igjen stjerner og en kommentar. Jeg viser vurderinger bare med fornavn, postnummer og kommune. Låst i eksempelprosjektet.",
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
