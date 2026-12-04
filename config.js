/* ============================================================
   BRANDING — edit this file to change the name, links and colours.
   Leave a url as "" to hide that link.
   ============================================================ */
const CONFIG = {
  storeName: "LG Brand Store",
  tagline: "PV & Commission Calculator",
  handle: "@lg.brandstore",
  agentName: "",            // e.g. "Your Name" — shown under the store name
  monogram: "LG",           // 1–3 letters in the round badge
  links: [
    { label: "TikTok",    text: "@lgsubscribebrandstore", url: "https://www.tiktok.com/@lgsubscribebrandstore" },
    { label: "Threads",   text: "@lg.brandstore",         url: "https://www.threads.com/@lg.brandstore" },
    { label: "Instagram", url: "" },
    { label: "Facebook",  url: "" },
    { label: "WhatsApp",  url: "" }
  ],
  // Accounts + team sync (Firebase). This web config is public by design;
  // access is controlled by firestore.rules. Remove this block to turn accounts off.
  firebase: {
    apiKey: "AIzaSyB3--YHIIjLMJSVY-cFZXhr9wK2G0_2iQg",
    authDomain: "lgbrandstore-pv-calculator.firebaseapp.com",
    projectId: "lgbrandstore-pv-calculator",
    storageBucket: "lgbrandstore-pv-calculator.firebasestorage.app",
    messagingSenderId: "1068977913410",
    appId: "1:1068977913410:web:04897d5fe065275b09b7db"
  },
  disclaimer: "Independent agent tool. Figures are estimates — always refer to your official statement."
};
