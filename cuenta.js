/* Cuenta Pelota Caliente: identidad pública única (username + avatar + saldo)
   y formulario de nueva contraseña tras el enlace de recuperación.
   La fuente de verdad del username/avatar es public.profiles; los metadatos
   de Auth se sincronizan desde ahí. Nunca se muestra el correo. */
(() => {
  if (window.__pcCuenta) return;
  const URL = "https://dhqyayfjthubyauxfndv.supabase.co";
  const KEY = "sb_publishable_s1ArZIg0iegOt8P9fMtosQ_6mXC48ls";
  const USERNAME_RE = /^[A-Za-z0-9_.-]{3,24}$/;
  const AVATARS = ["⚽", "🏀", "🦁", "🐺", "🦅", "🐉", "👑", "🔥"];
  const hashParams = new URLSearchParams(location.hash.replace(/^#/, ""));
  const queryParams = new URLSearchParams(location.search);
  const recoveryRequested =
    hashParams.get("type") === "recovery" || queryParams.get("type") === "recovery";
  const recoveryError =
    hashParams.get("error_description") || queryParams.get("error_description") || "";

  let client = null;
  let identity = null; // {id, username, avatar, points, coins}
  let identityToken = 0; // una carga vieja nunca pinta sobre una sesión nueva
  let identityLoadedAt = 0;
  let profileBusy = false;
  let resolveReady;
  const ready = new Promise((r) => (resolveReady = r));

  const style = document.createElement("style");
  style.textContent = `
.pc-identity{display:inline-flex;align-items:center;gap:8px;flex-wrap:wrap;padding:7px 12px;border:1px solid #ffffff2b;border-radius:999px;background:#101722cc;color:#eef3fa;font-size:12px;font-weight:800;line-height:1.2}
.pc-identity .pc-id-avatar{font-size:17px}
.pc-identity .pc-id-balance{color:#ffcf75;font-weight:900}
.pc-identity a{color:#ffcf75}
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

  /* ---------- Barra de identidad (avatar + username + saldo) ---------- */
  function paintIdentity() {
    document.querySelectorAll("[data-pc-identity]").forEach((host) => {
      host.classList.add("pc-identity");
      host.replaceChildren();
      if (!identity) {
        const span = document.createElement("span");
        span.textContent = "👤 Sin iniciar sesión";
        host.append(span);
        return;
      }
      const avatar = document.createElement("span");
      avatar.className = "pc-id-avatar";
      avatar.textContent = identity.avatar;
      avatar.setAttribute("aria-hidden", "true");
      const name = document.createElement("span");
      name.textContent = identity.username;
      const balance = document.createElement("span");
      balance.className = "pc-id-balance";
      let text = "⭐ " + Number(identity.points || 0).toLocaleString("es-ES") + " puntos";
      if (host.hasAttribute("data-pc-coins") && identity.coins != null)
        text += " · 🪙 " + Number(identity.coins).toLocaleString("es-ES") + " monedas";
      balance.textContent = text;
      host.append(avatar, name, balance);
    });
  }

  async function loadIdentity(user, options = {}) {
    /* INITIAL_SESSION + getSession pedían la identidad dos veces seguidas
       (6 consultas); si es el mismo usuario y acaba de cargarse, vale. */
    if (user && !options.force && identity?.id === user.id && Date.now() - identityLoadedAt < 15000)
      return identity;
    const token = ++identityToken;
    if (!user) {
      identityLoadedAt = 0;
      identity = null;
      paintIdentity();
      /* Avisar también al salir: sin esto, las clasificaciones seguían
         marcando tu fila (TÚ) con la sesión ya cerrada. */
      window.dispatchEvent(new CustomEvent("pelota:identidad", { detail: { username: "" } }));
      resolveReady(null);
      return null;
    }
    let username = null;
    let avatar = null;
    try {
      const { data } = await client
        .from("profiles")
        .select("username,avatar_choice")
        .eq("id", user.id)
        .maybeSingle();
      username = data?.username || null;
      avatar = data?.avatar_choice || null;
    } catch (e) { /* se usa el respaldo de metadatos */ }
    if (token !== identityToken) return identity; // la sesión cambió en vuelo
    if (!username || username.includes("@")) {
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
    let points = identity?.id === user.id ? identity.points : 0;
    let coins = identity?.id === user.id ? identity.coins : null;
    try {
      const { data } = await client
        .from("user_point_wallets")
        .select("points")
        .eq("user_id", user.id)
        .maybeSingle();
      if (data) points = Number(data.points) || 0;
    } catch (e) { /* saldo no disponible todavía */ }
    if (token !== identityToken) return identity;
    try {
      const { data } = await client
        .from("basketball_profiles")
        .select("coins")
        .eq("user_id", user.id)
        .maybeSingle();
      if (data) coins = Number(data.coins) || 0;
    } catch (e) { /* sin perfil de Basket todavía */ }
    if (token !== identityToken) return identity;
    identity = { id: user.id, username, avatar, points, coins };
    identityLoadedAt = Date.now();
    paintIdentity();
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
  paintIdentity();
  if (window.__pcSupabaseClient || window.supabase?.createClient) boot();
  else if (recoveryRequested || document.querySelector("[data-pc-identity]")) loadLibrary();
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

  window.__pcCuenta = true;
  window.PcCuenta = {
    ready,
    get identity() { return identity; },
    validateUsername: (name) => USERNAME_RE.test(String(name || "").trim()),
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
