# Bildesynk

Kopierer bilder og dokumenter fra Internkontroll til en mappe på denne Windows-PCen. Verktøyet leser bare. Det skriver ikke til Firestore eller Storage, og det sletter ikke filer på PCen.

## Hva du trenger

- Node.js 20 eller nyere
- En tjenestekontonøkkel med bare leseroller: Storage Object Viewer og Cloud Datastore Viewer
- Nøkkelen ligger som standard her: `C:\Users\ebors\.internkontroll\bildesync-key.json`
- Filene lagres som standard her: `C:\Users\ebors\Pictures\Internkontroll`

Annen mappe eller nøkkel settes med `BILDESYNC_DIR` og `BILDESYNC_KEY`.

## Installer

Åpne PowerShell i denne mappen (`tools\bildesync`) og kjør:

```powershell
npm install
```

## Kjør én gang

```powershell
npm run sync
```

Hver kjøring skriver én linje i `bildesync.log` i rotmappen, pluss en linje per fil som feilet. Allerede kopierte bilder hoppes over. Et dokument lastes ned på nytt når filen i Storage er byttet ut. Den forrige versjonen blir liggende som `navn (gammel YYYY-MM-DD).ext`. Statusen ligger i `.bildesync-state.json` i samme mappe.

## Automatisk hvert 10. minutt

Kjør dette én gang i PowerShell:

```powershell
.\install-task.ps1
```

Det oppretter den planlagte oppgaven «Internkontroll bildesynk» for brukeren som er logget på. Vinduet er skjult. Oppgaven kjører bare når du er logget på.

Fjern den igjen med:

```powershell
.\uninstall-task.ps1
```

## Hva som leses

Prosjekt `einar-borsheim-internkon-ee8b6`, bøtte `einar-borsheim-internkon-ee8b6.firebasestorage.app`.

- Firestore: `projects` (navn og `pdfPath`)
- Firestore: `projects/{id}/photos` og `projects/{id}/items/{id}/photos`
- Firestore: `projects/{id}/documents` og `projects/{id}/hmsDocs`
- Storage: originalbilde, som regel `projects/{id}/media/{filnavn}`. Miniatyrer (`thumb-`) lastes ikke ned
- Storage, liste: `projects/{id}/documents/`, `projects/{id}/hms/` og `projects/{id}/rapport/*.pdf`

Bilder med `trashed: true` hoppes over. HMS-dokumenter med `trashed: true` hoppes over. Slettede prosjektdokumenter er borte fra Firestore og tas ikke med. Filer som bare ligger i Storage, uten metadata, tas med.

## Mapper

Hvert prosjekt får en mappe med prosjektnavnet:

- `Bilder` – bilder, med dato og bildetekst i filnavnet
- `Dokumenter` – tegninger, tilbud og andre dokumenter, med det opprinnelige filnavnet
- `Dokumenter\HMS` – HMS-filer
- `Dokumenter\Rapport` – FDV- og sluttrapporter (PDF)
