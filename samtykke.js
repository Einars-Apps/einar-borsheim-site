window.dataLayer = window.dataLayer || [];
function gtag() { window.dataLayer.push(arguments); }
window.gtag = gtag;

// Google Ads-konverteringer. Etikettene ligger samlet her.
window.ADS_ID = "AW-18535455222";
window.ADS_CONVERSIONS = {
  telefon: "AW-18535455222/rEGGCLPcxqsdEPazsoZF",
  epost: "AW-18535455222/ZqFTCLbcxqsdEPazsoZF",
  skjema: "AW-18535455222/gOXVCLDcxqsdEPazsoZF",
};

function samtykkeValg() {
  try { return localStorage.getItem("samtykke") || ""; } catch (error) { return ""; }
}

window.adsKonvertering = function (nokkel) {
  var sendTo = window.ADS_CONVERSIONS && window.ADS_CONVERSIONS[nokkel];
  var prefix = window.ADS_ID + "/";
  if (!sendTo || sendTo.indexOf(prefix) !== 0) return;
  if (!sendTo.slice(prefix.length)) return;
  gtag("event", "conversion", { send_to: sendTo, value: 1.0, currency: "NOK" });
};

// Consent Mode v2, advanced: standard er avslått, taggene lastes likevel.
// Lagret samtykke oppdateres før config, så hendelser bruker riktig tilstand.
gtag("consent", "default", {
  ad_storage: "denied",
  ad_user_data: "denied",
  ad_personalization: "denied",
  analytics_storage: "denied",
  wait_for_update: 500,
});

if (samtykkeValg() === "godtatt") {
  gtag("consent", "update", {
    ad_storage: "granted",
    ad_user_data: "granted",
    ad_personalization: "granted",
    analytics_storage: "granted",
  });
}

gtag("js", new Date());
gtag("config", "G-XCQTBQVK7C");
gtag("config", window.ADS_ID);
