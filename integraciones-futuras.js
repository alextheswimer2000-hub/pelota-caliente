/* Integraciones futuras de Pelota Caliente.
   Los tres servicios permanecen desactivados hasta configurar proveedor,
   identificadores y, cuando corresponda, consentimiento del usuario.
   No carga SDKs ni realiza peticiones externas mientras estén desactivados. */
(function(){
  "use strict";

  const CONFIG = Object.freeze({
    comments: Object.freeze({
      enabled: false,
      provider: "giscus", // "giscus" o "disqus"
      mountId: "pc-comments-slot",
      giscus: Object.freeze({ repo: "", repoId: "", category: "", categoryId: "" }),
      disqus: Object.freeze({ shortname: "" })
    }),
    analytics: Object.freeze({
      enabled: false,
      provider: "plausible", // "plausible", "cloudflare" o "google-analytics"
      scriptUrl: "",
      domain: "",
      measurementId: ""
    }),
    newsletter: Object.freeze({
      enabled: false,
      provider: "buttondown", // "buttondown" o "mailchimp"
      mountId: "pc-newsletter-slot",
      publication: "",
      formAction: ""
    })
  });

  function loadAnalytics(){
    const cfg = CONFIG.analytics;
    if (!cfg.enabled || !window.PCConsent || !window.PCConsent.has("analytics")) return false;
    if (!cfg.scriptUrl || !/^https:\/\//i.test(cfg.scriptUrl)) return false;
    if (document.querySelector('script[data-pc-integration="analytics"]')) return true;

    const script = document.createElement("script");
    script.src = cfg.scriptUrl;
    script.async = true;
    script.dataset.pcIntegration = "analytics";
    script.dataset.consentCategory = "analytics";
    if (cfg.provider === "plausible" && cfg.domain) script.dataset.domain = cfg.domain;
    if (cfg.provider === "google-analytics" && cfg.measurementId) {
      script.dataset.measurementId = cfg.measurementId;
    }
    document.head.appendChild(script);
    return true;
  }

  function onConsentChange(consent){
    if (consent && consent.analytics) loadAnalytics();
  }

  // Los comentarios y la newsletter no se muestran ni conectan hasta
  // que se configure expresamente un proveedor y se active su integración.
  window.PCIntegrationSlots = CONFIG;
  window.PCIntegrationSlotsReady = Object.freeze({
    comments: false,
    analytics: false,
    newsletter: false
  });

  if (window.PCConsent && typeof window.PCConsent.onChange === "function") {
    window.PCConsent.onChange(onConsentChange);
    loadAnalytics();
  }
})();
