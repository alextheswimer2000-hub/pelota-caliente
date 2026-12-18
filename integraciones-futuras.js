/* Integraciones futuras de Pelota Caliente.
   Todo permanece desactivado hasta configurar proveedor e identificadores.
   No carga SDKs, crea formularios ni realiza peticiones externas por defecto. */
(function () {
  "use strict";

  const CONFIG = Object.freeze({
    comments: Object.freeze({
      enabled: false,
      provider: "giscus", // "giscus" o "disqus"
      mountId: "pc-comments-slot",
      giscus: Object.freeze({
        repo: "",
        repoId: "",
        category: "",
        categoryId: "",
        mapping: "pathname",
        reactionsEnabled: "1",
        theme: "preferred_color_scheme"
      }),
      disqus: Object.freeze({ shortname: "" })
    }),
    analytics: Object.freeze({
      enabled: false,
      provider: "plausible", // "plausible", "cloudflare" o "google-analytics"
      domain: "",
      cloudflareToken: "",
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

  const httpsUrl = (value) => {
    try {
      const url = new URL(value);
      return url.protocol === "https:" ? url.href : "";
    } catch (_) {
      return "";
    }
  };

  function mountGiscus(target, cfg) {
    if (!cfg.repo || !cfg.repoId || !cfg.category || !cfg.categoryId) return false;
    const script = document.createElement("script");
    script.src = "https://giscus.app/client.js";
    script.async = true;
    script.crossOrigin = "anonymous";
    script.dataset.repo = cfg.repo;
    script.dataset.repoId = cfg.repoId;
    script.dataset.category = cfg.category;
    script.dataset.categoryId = cfg.categoryId;
    script.dataset.mapping = cfg.mapping || "pathname";
    script.dataset.reactionsEnabled = cfg.reactionsEnabled || "1";
    script.dataset.emitMetadata = "0";
    script.dataset.inputPosition = "bottom";
    script.dataset.theme = cfg.theme || "preferred_color_scheme";
    script.dataset.lang = "es";
    target.appendChild(script);
    return true;
  }

  function mountDisqus(target, cfg) {
    if (!cfg.shortname || !/^[a-z0-9-]+$/i.test(cfg.shortname)) return false;
    const embed = document.createElement("div");
    embed.id = "disqus_thread";
    target.appendChild(embed);
    window.disqus_config = function () {
      this.page.url = window.location.href;
      this.page.identifier = window.location.pathname;
    };
    const script = document.createElement("script");
    script.src = "https://" + cfg.shortname + ".disqus.com/embed.js";
    script.async = true;
    script.dataset.pcIntegration = "comments";
    target.appendChild(script);
    return true;
  }

  function mountComments() {
    const cfg = CONFIG.comments;
    if (!cfg.enabled) return false;
    const target = document.getElementById(cfg.mountId);
    if (!target || target.dataset.pcMounted === "true") return false;
    const mounted = cfg.provider === "giscus"
      ? mountGiscus(target, cfg.giscus)
      : cfg.provider === "disqus"
        ? mountDisqus(target, cfg.disqus)
        : false;
    if (mounted) {
      target.hidden = false;
      target.removeAttribute("aria-hidden");
      target.dataset.pcMounted = "true";
    }
    return mounted;
  }

  function mountNewsletter() {
    const cfg = CONFIG.newsletter;
    if (!cfg.enabled) return false;
    const target = document.getElementById(cfg.mountId);
    if (!target || target.dataset.pcMounted === "true") return false;
    let action = httpsUrl(cfg.formAction);
    if (cfg.provider === "buttondown" && cfg.publication) {
      action = "https://buttondown.com/api/emails/embed-subscribe/" +
        encodeURIComponent(cfg.publication);
    }
    if (!action || (cfg.provider !== "buttondown" && cfg.provider !== "mailchimp")) return false;

    const form = document.createElement("form");
    form.action = action;
    form.method = "post";
    form.target = "_blank";
    form.rel = "noopener noreferrer";
    const label = document.createElement("label");
    label.htmlFor = "pc-newsletter-email";
    label.textContent = "Tu correo electrónico";
    const email = document.createElement("input");
    email.id = "pc-newsletter-email";
    email.name = cfg.provider === "buttondown" ? "email" : "EMAIL";
    email.type = "email";
    email.autocomplete = "email";
    email.required = true;
    email.placeholder = "nombre@ejemplo.com";
    const submit = document.createElement("button");
    submit.type = "submit";
    submit.textContent = "Suscribirme";
    form.append(label, email, submit);
    target.appendChild(form);
    target.hidden = false;
    target.removeAttribute("aria-hidden");
    target.dataset.pcMounted = "true";
    return true;
  }

  function loadAnalytics() {
    const cfg = CONFIG.analytics;
    if (!cfg.enabled || !window.PCConsent || !window.PCConsent.has("analytics")) return false;
    if (document.querySelector('script[data-pc-integration="analytics"]')) return true;

    let script;
    if (cfg.provider === "plausible" && cfg.domain) {
      script = document.createElement("script");
      script.src = "https://plausible.io/js/script.js";
      script.dataset.domain = cfg.domain;
    } else if (cfg.provider === "cloudflare" && cfg.cloudflareToken) {
      script = document.createElement("script");
      script.src = "https://static.cloudflareinsights.com/beacon.min.js";
      script.dataset.cfBeacon = JSON.stringify({ token: cfg.cloudflareToken });
    } else if (cfg.provider === "google-analytics" && /^G-[A-Z0-9]+$/i.test(cfg.measurementId)) {
      script = document.createElement("script");
      script.src = "https://www.googletagmanager.com/gtag/js?id=" + encodeURIComponent(cfg.measurementId);
      script.onload = function () {
        window.dataLayer = window.dataLayer || [];
        window.gtag = function () { window.dataLayer.push(arguments); };
        window.gtag("js", new Date());
        window.gtag("config", cfg.measurementId);
      };
    } else {
      return false;
    }

    script.async = true;
    script.dataset.pcIntegration = "analytics";
    script.dataset.consentCategory = "analytics";
    document.head.appendChild(script);
    return true;
  }

  function onConsentChange(consent) {
    if (consent && consent.analytics) loadAnalytics();
  }

  window.PCIntegrationSlots = Object.freeze({
    config: CONFIG,
    initialize: function () {
      mountComments();
      mountNewsletter();
      loadAnalytics();
    },
    status: function () {
      return Object.freeze({
        comments: !!document.querySelector('[data-pc-integration-slot="comments"][data-pc-mounted="true"]'),
        analytics: !!document.querySelector('script[data-pc-integration="analytics"]'),
        newsletter: !!document.querySelector('[data-pc-integration-slot="newsletter"][data-pc-mounted="true"]')
      });
    }
  });

  if (window.PCConsent && typeof window.PCConsent.onChange === "function") {
    window.PCConsent.onChange(onConsentChange);
  }
  window.PCIntegrationSlots.initialize();
})();
