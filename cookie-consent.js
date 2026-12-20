(function(){
  "use strict";
  const KEY="pc_cookie_consent_v1";
  const defaults={necessary:true,analytics:false,advertising:false,updatedAt:null};
  function read(){
    try{const value=JSON.parse(localStorage.getItem(KEY)||"null");if(value&&typeof value==="object")return {...defaults,...value,necessary:true};}catch(e){}
    return null;
  }
  let consent=read();
  const style=document.createElement("style");
  style.textContent=`
    .pc-legal-links{display:flex;justify-content:center;flex-wrap:wrap;gap:12px;padding:12px;font:12px Arial,sans-serif;color:#a2aaba}.pc-legal-links a{color:#ffbf47;text-decoration:underline}
    #pc-cookie-banner,#pc-cookie-settings{position:fixed;z-index:99999;left:16px;right:16px;bottom:16px;max-width:760px;margin:auto;background:#141821;color:#f5f7fb;border:1px solid #39465b;border-radius:12px;box-shadow:0 16px 55px #0009;padding:18px;font:14px/1.5 Inter,Arial,sans-serif}
    #pc-cookie-banner h2,#pc-cookie-settings h2{font-size:17px;margin:0 0 7px;color:#ffbf47}
    #pc-cookie-banner p,#pc-cookie-settings p{margin:0 0 12px;color:#c4ccda}
    #pc-cookie-banner a,#pc-cookie-settings a{color:#ffbf47;text-decoration:underline}
    .pc-cookie-actions button.primary{background:#202a3a;color:#fff;border-color:#566176}
    .pc-cookie-actions button:focus-visible,.pc-cookie-settings-trigger:focus-visible{outline:3px solid #ffbf47;outline-offset:3px}
    .pc-cookie-actions{display:flex;flex-wrap:wrap;gap:8px}
    .pc-cookie-actions button,.pc-cookie-settings-trigger{border:1px solid #566176;border-radius:7px;padding:10px 13px;background:#202a3a;color:#fff;font-weight:700;cursor:pointer}
    .pc-cookie-actions button.primary{background:#ffbf47;color:#171717;border-color:#ffbf47}
    .pc-cookie-settings-trigger{position:fixed;z-index:99998;left:12px;bottom:calc(12px + env(safe-area-inset-bottom));min-height:44px;font-size:11px;padding:10px 12px}
    @media(max-width:820px){.pc-cookie-settings-trigger{bottom:calc(84px + env(safe-area-inset-bottom))}}
    #pc-cookie-settings label{display:flex;gap:10px;align-items:flex-start;padding:10px 0;border-top:1px solid #30394a}
    #pc-cookie-settings input{accent-color:#ffbf47;margin-top:4px}
    #pc-cookie-settings small{display:block;color:#aab4c4}
    @media(max-width:520px){#pc-cookie-banner,#pc-cookie-settings{left:8px;right:8px;bottom:8px;padding:14px}.pc-cookie-actions button{flex:1 1 100%}}
  `;
  document.head.appendChild(style);
  function node(tag,attrs,text){const el=document.createElement(tag);Object.entries(attrs||{}).forEach(([k,v])=>el.setAttribute(k,v));if(text)el.textContent=text;return el;}
  function save(next){
    consent={...defaults,...next,necessary:true,updatedAt:new Date().toISOString()};
    try{localStorage.setItem(KEY,JSON.stringify(consent));}catch(e){}
    document.dispatchEvent(new CustomEvent("pc:consent-change",{detail:{...consent}}));
    render();
  }
  function legalLinks(){
    if(document.querySelector('a[href="./aviso-legal.html"]'))return;
    const host=document.querySelector("footer")||document.body.appendChild(node("footer"));
    const nav=node("nav",{class:"pc-legal-links","aria-label":"Información legal"});
    [["Aviso legal","./aviso-legal.html"],["Privacidad","./politica-privacidad.html"],["Cookies","./politica-cookies.html"]].forEach(([label,url])=>{const a=node("a",{href:url},label);nav.append(a);});
    const preferences=node("a",{href:"#pc-cookie-settings"},"Preferencias de cookies");
    preferences.addEventListener("click",event=>{event.preventDefault();openSettings();});
    nav.append(preferences);
    host.append(nav);
  }
  function settingsButton(){
    if(document.getElementById("pc-cookie-settings-trigger"))return;
    const b=node("button",{id:"pc-cookie-settings-trigger",type:"button",class:"pc-cookie-settings-trigger"},"Preferencias de cookies");
    b.addEventListener("click",openSettings);document.body.appendChild(b);
  }
  let settingsKeyHandler=null;
  function closePanel(){
    if(settingsKeyHandler){document.removeEventListener("keydown",settingsKeyHandler,true);settingsKeyHandler=null;}
    document.getElementById("pc-cookie-banner")?.remove();document.getElementById("pc-cookie-settings")?.remove();
  }
  function openSettings(){
    const returnFocus=document.activeElement;
    closePanel();
    const panel=node("section",{id:"pc-cookie-settings","aria-label":"Configurar cookies","role":"dialog","aria-modal":"true"});
    panel.append(node("h2",{},"Configurar preferencias"));
    panel.append(node("p",{},"Las opciones no necesarias están desactivadas por defecto. Puedes cambiar tu elección cuando quieras desde «Preferencias de cookies»."));
    const rows=[
      ["necessary","Cookies y almacenamiento necesarios","Necesarios para guardar tus preferencias y permitir funciones básicas.",true],
      ["analytics","Analítica","Permite medir el uso de la web para mejorarla. No se activa sin tu permiso.",false],
      ["advertising","Publicidad","Permite tecnologías de publicidad o medición publicitaria. No se activa sin tu permiso.",false]
    ];
    const checks={};
    rows.forEach(([key,title,desc,locked])=>{
      const label=node("label");
      const input=node("input",{type:"checkbox",...(locked?{checked:"",disabled:""}:{})});
      if(!locked)input.checked=!!consent?.[key];
      checks[key]=input;
      const copy=node("span");copy.append(node("strong",{},title),node("small",{},desc));label.append(input,copy);panel.append(label);
    });
    const actions=node("div",{class:"pc-cookie-actions"});
    const saveBtn=node("button",{type:"button",class:"primary"},"Guardar selección");
    saveBtn.addEventListener("click",()=>save({necessary:true,analytics:checks.analytics.checked,advertising:checks.advertising.checked}));
    const reject=node("button",{type:"button"},"Rechazar opcionales");
    reject.addEventListener("click",()=>save({necessary:true,analytics:false,advertising:false}));
    actions.append(saveBtn,reject);panel.append(actions);document.body.appendChild(panel);
    /* Dialogo modal de verdad: Escape cierra sin guardar y devuelve
       el foco a quien lo abrio, y Tab no escapa a la pagina tapada
       (aria-modal sin trampa dejaba tabular por detras del panel).
       Escucha en document en captura: funciona aunque el foco haya
       salido del panel, y closePanel la retira siempre. */
    settingsKeyHandler=(event)=>{
      if(event.key!=="Escape"&&event.key!=="Tab")return;
      if(event.key==="Escape"){
        closePanel();
        if(returnFocus&&document.contains(returnFocus))returnFocus.focus({preventScroll:true});
        return;
      }
      const items=[...panel.querySelectorAll("button:not([disabled]),input:not([disabled]),a[href]")];
      if(!items.length)return;
      const first=items[0],last=items[items.length-1];
      if(event.shiftKey&&document.activeElement===first){event.preventDefault();last.focus({preventScroll:true});}
      else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first.focus({preventScroll:true});}
      else if(!panel.contains(document.activeElement)){event.preventDefault();first.focus({preventScroll:true});}
    };
    document.addEventListener("keydown",settingsKeyHandler,true);
    saveBtn.focus();
  }
  function render(){
    closePanel();legalLinks();
    if(consent){document.getElementById("pc-cookie-settings-trigger")?.remove();return;}
    settingsButton();
    const banner=node("section",{id:"pc-cookie-banner","aria-label":"Aviso de cookies","role":"region"});
    banner.append(node("h2",{},"Tu privacidad importa"));
    banner.append(node("p",{},"Usamos almacenamiento técnico necesario para que funcionen la web y tus preferencias. Las tecnologías opcionales de analítica y publicidad permanecen desactivadas salvo que las aceptes. Puedes consultar la "));
    const p=banner.querySelector("p");const a=node("a",{href:"./politica-cookies.html"},"Política de cookies");p.append(a,node("span",{}," y cambiar tu elección cuando quieras."));
    const actions=node("div",{class:"pc-cookie-actions"});
    const accept=node("button",{type:"button",class:"primary"},"Aceptar todas");
    accept.addEventListener("click",()=>save({necessary:true,analytics:true,advertising:true}));
    const reject=node("button",{type:"button"},"Rechazar opcionales");
    reject.addEventListener("click",()=>save({necessary:true,analytics:false,advertising:false}));
    const configure=node("button",{type:"button"},"Configurar");
    configure.addEventListener("click",openSettings);
    actions.append(accept,reject,configure);banner.append(actions);document.body.appendChild(banner);
  }
  window.PCConsent={
    get:()=>({...consent}),
    has:(category)=>category==="necessary"||!!consent?.[category],
    onChange:(callback)=>document.addEventListener("pc:consent-change",e=>callback(e.detail)),
    loadScript:(category,src)=>{
      if(!["analytics","advertising"].includes(category)||!window.PCConsent.has(category)||typeof src!=="string"||!/^https:\/\//i.test(src))return false;
      const script=document.createElement("script");script.src=src;script.async=true;script.dataset.consentCategory=category;document.head.appendChild(script);return true;
    }
  };
  if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",render,{once:true});else render();
})();