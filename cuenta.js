/* Cuenta Pelota Caliente: identidad pública única (username + avatar + saldo)
   y formulario de nueva contraseña tras el enlace de recuperación.
   La fuente de verdad del username/avatar es public.profiles; los metadatos
   de Auth se sincronizan desde ahí. Nunca se muestra el correo. */
(() => {
  if (window.__pcCuenta) return;
  const URL = "https://dhqyayfjthubyauxfndv.supabase.co";
  const KEY = "sb_publishable_s1ArZIg0iegOt8P9fMtosQ_6mXC48ls";
  const USERNAME_RE = /^[A-Za-z0-9_.-]{3,24}$/;
  /* Nombres que suplantan a la marca o a la administración en chat,
     rankings y amigos: el servidor los rechaza (claim_username y
     constraint en profiles); aquí se avisa antes de guardar. La
     comparación quita punto/guion/guion bajo: pelota.caliente y
     pelotacaliente son el mismo nombre a ojos de cualquiera. */
  const RESERVED_USERNAMES = new Set([
    "admin", "administrador", "administracion", "soporte",
    "pelotacaliente", "pelotacalientees", "cuentaoficial",
    "pelotacalienteoficial", "oficial", "moderador", "moderacion",
    "staff", "sistema", "root", "aficionado", "manager", "jugador",
  ]);
  const isReservedUsername = (name) =>
    RESERVED_USERNAMES.has(String(name || "").toLowerCase().replace(/[._-]/g, ""));
  const AVATARS = ["⚽", "🏀", "🦁", "🐺", "🦅", "🐉", "👑", "🔥"];
  const hashParams = new URLSearchParams(location.hash.replace(/^#/, ""));
  const queryParams = new URLSearchParams(location.search);
  const recoveryRequested =
    hashParams.get("type") === "recovery" || queryParams.get("type") === "recovery";
  const recoveryError =
    hashParams.get("error_description") || queryParams.get("error_description") || "";

  let client = null;
  let identity = null; // {id, username, avatar, points, coins}
  let identityResolved = false; // no mostrar «Acceder» hasta comprobar la sesión persistida
  let identityToken = 0; // una carga vieja nunca pinta sobre una sesión nueva
  let identityLoadedAt = 0;
  let profileBusy = false;
  let resolveReady;
  const ready = new Promise((r) => (resolveReady = r));

  const style = document.createElement("style");
  style.textContent = `
.pc-identity{display:inline-flex;align-items:center;gap:7px;flex:0 1 auto;min-width:0;max-width:min(300px,52vw);padding:5px 11px 5px 6px;border:1px solid #ffffff2b;border-radius:12px;background:#101722cc;color:#eef3fa;font-size:12px;font-weight:800;line-height:1.15;white-space:nowrap}
.pc-identity .pc-id-avatar{flex:none;width:28px;height:28px;display:grid;place-items:center;border-radius:50%;background:#ffffff1c;font-size:16px}
.pc-identity .pc-id-meta{display:grid;gap:1px;min-width:0}
.pc-identity .pc-id-row{display:flex;align-items:center;gap:5px;min-width:0}
.pc-identity .pc-id-name{min-width:0;max-width:118px;overflow:hidden;text-overflow:ellipsis}
.pc-identity .pc-id-crests{display:flex;align-items:center;gap:2px;flex:none}
.pc-identity .pc-id-crests:empty{display:none}
.pc-identity .pc-id-crests img{display:block;width:17px;height:17px;flex:0 0 17px;object-fit:contain}
.pc-identity .pc-id-crest-link{display:grid;place-items:center;min-width:24px;min-height:24px;margin:-3px -1px;border-radius:7px;color:#ffcf75;font-size:8px;font-weight:1000;letter-spacing:.3px}
.pc-identity .pc-id-crest-link:hover,.pc-identity .pc-id-crest-link:focus-visible{background:#ffffff1c;outline:2px solid #ffbf47;outline-offset:1px}
.pc-identity .pc-id-balance{color:#ffcf75;font-size:9px;font-weight:900;letter-spacing:.5px}
.pc-identity a{color:#ffcf75;text-decoration:none}
header .top,header.top,.topbar,main>.top{display:flex;align-items:center;gap:10px;flex-wrap:nowrap;min-width:0}
header .brand,header.top .brand,.topbar .topbrand,main>.top .brand{flex:0 1 auto;min-width:0}
@media(max-width:720px){
 header .top,header.top,.topbar,main>.top{gap:7px}
 header .brand,header.top .brand,.topbar .topbrand,main>.top .brand{font-size:15px!important;line-height:1.1}
 header .back,main>.top .back,.topbar .top-actions>a{flex:none;font-size:10px!important;white-space:nowrap}
 .career-season-chip{display:none!important}
 .pc-identity{max-width:47vw;padding:4px 8px 4px 5px;gap:5px;border-radius:10px}
 .pc-identity .pc-id-avatar{width:25px;height:25px;font-size:14px}
 .pc-identity .pc-id-name{max-width:74px;font-size:11px}
 .pc-identity .pc-id-crests img{width:15px;height:15px;flex-basis:15px}
 .pc-identity .pc-id-crests .pc-id-crest-link:nth-child(n+4){display:none}
 .pc-identity .pc-id-crest-link{min-width:24px;min-height:24px}
 .pc-identity .pc-id-balance{font-size:8px}
}
#pc-recovery-backdrop{position:fixed;inset:0;z-index:100000;display:grid;place-items:center;padding:16px;background:rgba(3,8,14,.86)}
#pc-recovery-backdrop[hidden]{display:none!important}
.pc-recovery-card{width:min(420px,100%);background:#101722;border:1px solid #394458;border-radius:16px;padding:24px;color:#eef3fa;font-family:inherit;box-shadow:0 24px 60px #000a}
.pc-recovery-card h2{margin:0 0 8px;font-size:22px}
.pc-recovery-card p{margin:0 0 16px;color:#aeb8c8;font-size:13px;line-height:1.5}
.pc-recovery-card label{display:grid;gap:7px;margin:12px 0;font-size:11px;font-weight:900;letter-spacing:.6px;color:#ffbf47}
.pc-recovery-card input{width:100%;box-sizing:border-box;padding:12px;border:1px solid #354052;border-radius:8px;background:#0b1018;color:#fff;font:inherit}
.pc-recovery-card button{width:100%;min-height:46px;margin-top:10px;border:0;border-radius:9px;background:linear-gradient(100deg,#ffb43f,#ffdc85);color:#25190a;font-size:12px;font-weight:1000;letter-spacing:.5px;cursor:pointer}
.pc-recovery-card button:disabled{opacity:.6;cursor:default}
.pc-recovery-msg{min-height:18px;margin-top:12px;font-size:13px}
.pc-recovery-msg.error{color:#ff8792}
.pc-recovery-msg.success{color:#9bd5a0}`;
  document.head.appendChild(style);

  /* ---------- Barra de identidad (avatar + username/escudos + puntos) ----------
     Mismo chip compacto en todas las páginas: el username elegido (nunca el
     correo) con los escudos favoritos al lado y los puntos debajo, para que
     la cabecera móvil no tape el logo. */
  function ensureHeaderChip() {
    if (document.getElementById("account-open")) return; // portada: su botón ya es el chip
    if (document.querySelector("header [data-pc-identity], .topbar [data-pc-identity], main > .top [data-pc-identity]")) return;
    const host =
      document.querySelector("header .top") ||
      document.querySelector("header.top") ||
      document.querySelector(".topbar") ||
      document.querySelector("main > .top") ||
      document.querySelector("header");
    if (!host) return;
    const chip = document.createElement("span");
    chip.setAttribute("data-pc-identity", "");
    const back = host.querySelector(":scope > .back, :scope > a:last-child");
    if (back && back !== host.firstElementChild) host.insertBefore(chip, back);
    else host.append(chip);
  }

  function paintIdentity() {
    document.querySelectorAll("[data-pc-identity]").forEach((host) => {
      host.classList.add("pc-identity");
      host.replaceChildren();
      const avatar = document.createElement("span");
      avatar.className = "pc-id-avatar";
      avatar.setAttribute("aria-hidden", "true");
      const meta = document.createElement("span");
      meta.className = "pc-id-meta";
      const row = document.createElement("span");
      row.className = "pc-id-row";
      const name = document.createElement("span");
      name.className = "pc-id-name";
      if (!identity) {
        avatar.textContent = "👤";
        const link = document.createElement("a");
        link.href = "./index.html";
        link.textContent = identityResolved ? "Acceder" : "Comprobando sesión…";
        link.setAttribute("aria-label", identityResolved ? "Iniciar sesión en Pelota Caliente" : "Comprobando tu sesión guardada");
        name.append(link);
        row.append(name);
        meta.append(row);
        host.append(avatar, meta);
        return;
      }
      avatar.textContent = identity.avatar;
      name.textContent = identity.username;
      name.title = identity.username;
      const crests = document.createElement("span");
      crests.className = "pc-id-crests";
      crests.setAttribute("aria-label", "Escudos de tus equipos favoritos");
      /* Pulsar el escudo de un favorito lleva directo a su ficha:
         estadísticas, liga, jugadores, estadio, historia y próximos
         partidos. Sin logo en la fuente, enlace con las iniciales. */
      (identity.favoriteCrests || []).slice(0, 5).forEach((team) => {
        if (!team.id) return;
        const link = document.createElement("a");
        link.className = "pc-id-crest-link";
        link.href = "./equipo.html?id=" + encodeURIComponent(team.id);
        link.title = "Ver la ficha de " + (team.name || "tu equipo favorito");
        link.setAttribute("aria-label", link.title);
        const initials = () => {
          link.replaceChildren();
          link.textContent = (team.name || "PC").split(/\s+/).filter(Boolean)
            .slice(0, 2).map((w) => w[0]).join("").toUpperCase();
        };
        if (team.logo_url) {
          const img = document.createElement("img");
          img.src = team.logo_url;
          img.alt = "";
          img.loading = "lazy";
          img.decoding = "async";
          img.referrerPolicy = "no-referrer";
          img.onerror = initials;
          link.append(img);
        } else initials();
        crests.append(link);
      });
      row.append(name, crests);
      const balance = document.createElement("span");
      balance.className = "pc-id-balance";
      let text = "⭐ " + Number(identity.points || 0).toLocaleString("es-ES") + " PUNTOS";
      if (host.hasAttribute("data-pc-coins") && identity.coins != null)
        text += " · 🪙 " + Number(identity.coins).toLocaleString("es-ES");
      balance.textContent = text;
      meta.append(row, balance);
      host.append(avatar, meta);
    });
  }

  async function loadIdentity(user, options = {}) {
    /* INITIAL_SESSION + getSession pedían la identidad dos veces seguidas
       (6 consultas); si es el mismo usuario y acaba de cargarse, vale. */
    if (user && !options.force && identity?.id === user.id && Date.now() - identityLoadedAt < 15000)
      return identity;
    const token = ++identityToken;
    if (!user) {
      identityResolved = true;
      identityLoadedAt = 0;
      identity = null;
      paintIdentity();
      /* Avisar también al salir: sin esto, las clasificaciones seguían
         marcando tu fila (TÚ) con la sesión ya cerrada. */
      window.dispatchEvent(new CustomEvent("pelota:identidad", { detail: { username: "" } }));
      resolveReady(null);
      return null;
    }
    /* Perfiles, puntos y monedas no dependen entre sí: pedirlos en
       paralelo (antes eran 3 esperas en serie y el chip tardaba el
       triple en pintar username/avatar/puntos). Los escudos van
       después porque necesitan los ids favoritos del perfil, y se
       repinta solo si cambian. */
    const safe = (promise) => promise.then((r) => r?.data ?? null).catch(() => null);
    const [profile, wallet, basket] = await Promise.all([
      safe(client.from("profiles")
        .select("username,avatar_choice,favorite_team_ids,favorite_team_id")
        .eq("id", user.id).maybeSingle()),
      safe(client.from("user_point_wallets")
        .select("points").eq("user_id", user.id).maybeSingle()),
      safe(client.from("basketball_profiles")
        .select("coins").eq("user_id", user.id).maybeSingle()),
    ]);
    if (token !== identityToken) return identity; // la sesión cambió en vuelo
    let username = profile?.username || null;
    let avatar = profile?.avatar_choice || null;
    let favoriteIds = Array.isArray(profile?.favorite_team_ids) && profile.favorite_team_ids.length
      ? profile.favorite_team_ids
      : profile?.favorite_team_id ? [profile.favorite_team_id] : [];
    if (!username || !USERNAME_RE.test(String(username).trim())) {
      const meta = user.user_metadata || {};
      const candidate = String(meta.username || meta.display_name || "").trim();
      username = USERNAME_RE.test(candidate) ? candidate : "Aficionado";
    }
    if (!AVATARS.includes(avatar)) {
      const metaAvatar = user.user_metadata?.avatar_choice;
      avatar = AVATARS.includes(metaAvatar) ? metaAvatar : "⚽";
    }
    /* El saldo anterior solo se conserva si es del mismo usuario:
       heredar el de otra sesión enseñaba puntos ajenos al cambiar. */
    const points = wallet ? Number(wallet.points) || 0
      : identity?.id === user.id ? identity.points : 0;
    const coins = basket ? Number(basket.coins) || 0
      : identity?.id === user.id ? identity.coins : null;
    let favoriteCrests = identity?.id === user.id ? identity.favoriteCrests || [] : [];
    /* En sesión autenticada, profiles es la única fuente de favoritos.
       No recuperar localStorage: podría pertenecer a otra cuenta del dispositivo. */
    favoriteIds = [...new Set(favoriteIds.filter((x) => typeof x === "string"))].slice(0, 5);
    /* Pintar ya username/avatar/puntos sin esperar a los escudos. */
    identity = { id: user.id, username, avatar, points, coins, favoriteCrests };
    identityResolved = true;
    identityLoadedAt = Date.now();
    paintIdentity();
    if (favoriteIds.length) {
      const clubs = await safe(client.from("career_clubs")
        .select("id,name,logo_url").in("id", favoriteIds).eq("active", true));
      if (token !== identityToken) return identity;
      if (Array.isArray(clubs)) {
        const next = favoriteIds.map((id) => clubs.find((t) => t.id === id)).filter(Boolean);
        if (JSON.stringify(next.map((t) => t.id + "|" + (t.logo_url || ""))) !== JSON.stringify(favoriteCrests.map((t) => t.id + "|" + (t.logo_url || "")))) {
          favoriteCrests = next;
          identity = { ...identity, favoriteCrests };
          paintIdentity();
        }
      }
    } else if (favoriteCrests.length) {
      favoriteCrests = [];
      identity = { ...identity, favoriteCrests };
      paintIdentity();
    }
    window.dispatchEvent(new CustomEvent("pelota:identidad", { detail: { ...identity } }));
    resolveReady(identity);
    syncMetadata(user, username, avatar);
    return identity;
  }

  /* Los metadatos de Auth siguen a profiles, nunca al revés. */
  function syncMetadata(user, username, avatar) {
    const meta = user.user_metadata || {};
    if (meta.username === username && meta.display_name === username && meta.avatar_choice === avatar) return;
    const guard = "pc-id-sync:" + user.id + ":" + username + ":" + avatar;
    try {
      if (sessionStorage.getItem(guard)) return;
      sessionStorage.setItem(guard, "1");
    } catch (e) { /* sin sessionStorage se intenta igualmente una vez */ }
    client.auth
      .updateUser({ data: { username, display_name: username, avatar_choice: avatar } })
      .catch(() => {});
  }

  /* ---------- Formulario de nueva contraseña (recuperación) ---------- */
  let recoveryShown = false;
  function showRecoveryForm() {
    if (recoveryShown) return;
    recoveryShown = true;
    const backdrop = document.createElement("div");
    backdrop.id = "pc-recovery-backdrop";
    backdrop.setAttribute("role", "dialog");
    backdrop.setAttribute("aria-modal", "true");
    backdrop.setAttribute("aria-labelledby", "pc-recovery-title");
    backdrop.innerHTML = `
      <form class="pc-recovery-card" id="pc-recovery-form">
        <h2 id="pc-recovery-title">Crea tu nueva contraseña</h2>
        <p>Has llegado desde el enlace de recuperación. Escribe una contraseña nueva para tu cuenta de Pelota Caliente.</p>
        <label>NUEVA CONTRASEÑA
          <input id="pc-recovery-password" type="password" autocomplete="new-password" minlength="8" required placeholder="Mínimo 8 caracteres">
        </label>
        <label>REPITE LA CONTRASEÑA
          <input id="pc-recovery-password2" type="password" autocomplete="new-password" minlength="8" required placeholder="La misma otra vez">
        </label>
        <button type="submit" id="pc-recovery-submit">GUARDAR NUEVA CONTRASEÑA</button>
        <div class="pc-recovery-msg" id="pc-recovery-msg" role="status" aria-live="polite"></div>
      </form>`;
    document.body.appendChild(backdrop);
    const msg = backdrop.querySelector("#pc-recovery-msg");
    const submit = backdrop.querySelector("#pc-recovery-submit");
    if (recoveryError) {
      msg.className = "pc-recovery-msg error";
      msg.textContent =
        "Este enlace de recuperación ya no es válido o ha caducado. Pide uno nuevo desde «He olvidado mi contraseña».";
      submit.disabled = true;
    }
    backdrop.querySelector("#pc-recovery-password").focus();
    backdrop.querySelector("#pc-recovery-form").addEventListener("submit", async (event) => {
      event.preventDefault();
      const password = backdrop.querySelector("#pc-recovery-password").value;
      const repeated = backdrop.querySelector("#pc-recovery-password2").value;
      msg.className = "pc-recovery-msg";
      if (password.length < 8) {
        msg.className += " error";
        msg.textContent = "La contraseña debe tener al menos 8 caracteres.";
        return;
      }
      if (password !== repeated) {
        msg.className += " error";
        msg.textContent = "Las dos contraseñas no coinciden.";
        return;
      }
      if (!client) {
        msg.className += " error";
        msg.textContent = "El servicio de cuentas aún se está cargando. Espera un momento y reinténtalo.";
        return;
      }
      submit.disabled = true;
      submit.textContent = "GUARDANDO…";
      try {
        const { error } = await client.auth.updateUser({ password });
        if (error) throw error;
        msg.className = "pc-recovery-msg success";
        msg.textContent = "¡Contraseña actualizada! Ya puedes entrar con tu nueva clave.";
        submit.textContent = "CONTRASEÑA GUARDADA ✓";
        history.replaceState(null, "", location.pathname + location.search);
        setTimeout(() => backdrop.remove(), 2200);
      } catch (error) {
        msg.className = "pc-recovery-msg error";
        msg.textContent =
          error.message && /session|token|expired/i.test(error.message)
            ? "La sesión de recuperación ha caducado. Pide un enlace nuevo desde «He olvidado mi contraseña»."
            : error.message || "No se pudo guardar la contraseña. Inténtalo de nuevo.";
        submit.disabled = false;
        submit.textContent = "GUARDAR NUEVA CONTRASEÑA";
      }
    });
  }

  /* ---------- Arranque del cliente compartido ---------- */
  function boot() {
    if (client) return;
    if (!window.__pcSupabaseClient && !window.supabase?.createClient) return;
    client = window.__pcSupabaseClient || (window.__pcSupabaseClient = window.supabase.createClient(URL, KEY));
    let authSeen = false;
    client.auth.onAuthStateChange((event, session) => {
      authSeen = true;
      if (event === "PASSWORD_RECOVERY") showRecoveryForm();
      /* Refrescar el token no cambia quién eres: no recargar todo. */
      if (event === "TOKEN_REFRESHED" && identity?.id === session?.user?.id) return;
      loadIdentity(session?.user || null);
    });
    client.auth.getSession().then(({ data }) => {
      if (recoveryRequested && data.session) showRecoveryForm();
      /* Si un evento de sesión ya llegó, getSession puede traer la foto
         vieja (p. ej. antes de cerrar sesión) y resucitar la identidad. */
      if (!authSeen) loadIdentity(data.session?.user || null);
    });
  }

  function loadLibrary() {
    if (window.supabase?.createClient) { boot(); return; }
    if (document.querySelector('script[data-pc-supabase-lib]')) return;
    const tag = document.createElement("script");
    tag.src = "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.49.4";
    tag.dataset.pcSupabaseLib = "1";
    tag.onload = boot;
    document.head.appendChild(tag);
  }

  if (recoveryRequested || recoveryError) showRecoveryForm();
  ensureHeaderChip();
  paintIdentity();
  if (window.__pcSupabaseClient || window.supabase?.createClient) boot();
  else if (recoveryRequested) loadLibrary();
  else {
    /* En la portada el cliente llega con community-points.js; se espera sin
       cargar la librería dos veces. Si no aparece y hay sesión guardada (o
       enlace de acceso), se carga aquí; en anónimo no se descarga
       supabase-js solo para confirmar que no hay sesión: la identidad ya
       nace pintada como «Sin iniciar sesión» y el clic en la cuenta pide
       la librería por pelota:need-supabase -> pelota:supabase-ready. */
    const hasSessionLike = () => {
      if (recoveryRequested || recoveryError) return true;
      if (/access_token=|type=(signup|recovery|magiclink|invite)/.test(location.hash)) return true;
      try { return Object.keys(localStorage).some((k) => /^sb-.*-auth-token$/.test(k)); }
      catch (e) { return false; }
    };
    let waited = 0;
    const timer = setInterval(() => {
      waited += 500;
      if (window.__pcSupabaseClient || window.supabase?.createClient) {
        clearInterval(timer);
        boot();
      } else if (waited >= 20000) {
        clearInterval(timer);
        if (hasSessionLike()) loadLibrary();
        else resolveReady(null);
      }
    }, 500);
    window.addEventListener("pelota:supabase-ready", () => { clearInterval(timer); boot(); }, { once: true });
  }
  window.addEventListener("pelota:refresh-points", () => {
    if (client && identity) setTimeout(() => client.auth.getUser().then(({ data }) => loadIdentity(data.user, { force: true })), 1600);
  });

  let identityRefreshTimer = null;
  window.addEventListener("pelota:refresh-points", () => {
    if (!client || !identity) return;
    clearTimeout(identityRefreshTimer);
    identityRefreshTimer = setTimeout(() => {
      client.auth.getUser().then(({ data }) => loadIdentity(data.user, { force: true })).catch(() => {});
    }, 500);
  });

  window.__pcCuenta = true;
  window.PcCuenta = {
    ready,
    get identity() { return identity; },
    validateUsername: (name) => USERNAME_RE.test(String(name || "").trim()) && !isReservedUsername(name),
    usernameHint: "3 a 24 caracteres: letras, números, punto, guion o guion bajo. Sin espacios.",
    async refresh() {
      if (!client) return identity;
      const { data } = await client.auth.getUser();
      return loadIdentity(data.user, { force: true });
    },
    /* Guarda username único + avatar en profiles (servidor) y sincroniza Auth. */
    async setProfile(username, avatar) {
      if (!client) throw new Error("El servicio de cuentas aún se está cargando.");
      const name = String(username || "").trim();
      if (!USERNAME_RE.test(name))
        throw new Error("Nombre de usuario no válido: " + window.PcCuenta.usernameHint);
      if (isReservedUsername(name))
        throw new Error("Ese nombre de usuario está reservado para Pelota Caliente. Elige otro.");
      const chosenAvatar = AVATARS.includes(avatar) ? avatar : "⚽";
      if (profileBusy) throw new Error("Ya se está guardando tu perfil. Espera un momento.");
      profileBusy = true;
      try {
      const { data, error } = await client.rpc("claim_username", {
        p_username: name,
        p_avatar: chosenAvatar,
      });
      if (error) {
        if (/ya está en uso|duplicate|unique/i.test(error.message || ""))
          throw new Error("Ese nombre de usuario ya está en uso. Prueba con otro.");
        throw new Error(error.message || "No se pudo guardar el perfil.");
      }
      const { data: userData, error: metaError } = await client.auth.updateUser({
        data: { username: name, display_name: name, avatar_choice: chosenAvatar },
      });
      if (metaError) throw metaError;
      await loadIdentity(userData.user, { force: true });
      return data;
      } finally { profileBusy = false; }
    },
  };
})();
