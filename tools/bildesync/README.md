# Bildesynk

Kopierer bilder fra Internkontroll til en mappe på denne Windows-PCen. Verktøyet leser bare. Det skriver ikke til Firestore eller Storage, og det sletter ikke filer på PCen.

## Hva du trenger

- Node.js 20 eller nyere
- En tjenestekontonøkkel med bare leseroller: Storage Object Viewer og Cloud Datastore Viewer
- Nøkkelen ligger som standard her: `C:\Users\ebors\.internkontroll\bildesync-key.json`
- Bildene lagres som standard her: `C:\Users\ebors\Pictures\Internkontroll`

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

Hver kjøring skriver én linje i `bildesync.log` i bildemappen, pluss en linje per bilde som feilet. Allerede kopierte bilder hoppes over. Statusen ligger i `.bildesync-state.json` i samme mappe.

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

- Firestore: alle dokumenter i `projects` (navn), og alle bildedokumenter i `projects/{id}/photos` og `projects/{id}/items/{id}/photos`
- Storage: originalfilen, som regel `projects/{id}/media/{filnavn}`. Miniatyrer (`thumb-`) lastes ikke ned
- Bilder med `trashed: true` hoppes over. Dokumenter, HMS og rapporter kopieres ikke

## Mapper

Hvert prosjekt får en undermappe med prosjektnavnet. Filnavnet er dato og klokkeslett i Oslo-tid, pluss en kort tekst fra bildeteksten.
