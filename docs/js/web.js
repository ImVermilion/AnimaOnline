// Web de Anima Online. Sin librerías: habla con Firebase por REST, como el juego.
(() => {
"use strict";
const C = window.ANIMA_CONFIG, D = window.ANIMA_DATA, L = window.ANIMA_LORE;
const W = window.ANIMA_WIKI || { npcs: [], quests: [], houses: [], characters: [], creatures: [] };
const $ = id => document.getElementById(id);
const DB = String(C.databaseUrl || "").replace(/\/+$/, "");

// ---------- Utilidades (todo el texto entra como texto, nunca como HTML) ----------
function h(tag, props, ...kids) {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(props || {})) {
        if (v === null || v === undefined || v === false) continue;
        if (k === "cls") n.className = v;
        else if (k.startsWith("on")) n.addEventListener(k.slice(2), v);
        else if (k in n && k !== "list") n[k] = v;
        else n.setAttribute(k, v);
    }
    for (const c of kids.flat(Infinity)) if (c !== null && c !== undefined && c !== false) n.append(c);
    return n;
}
let toastTimer = 0;
function toast(text) {
    const box = $("aviso");
    box.textContent = text;
    box.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { box.hidden = true; }, 4500);
}
const money = p => Number(p).toFixed(2).replace(".", ",") + " €";
const day = t => (t ? new Date(t).toLocaleDateString("es-ES") : "");
const str = (v, n) => String(v === undefined || v === null ? "" : v).slice(0, n || 200);

// ---------- Cuenta ----------
const STORE = "anima_web";
let session = null;
try { session = JSON.parse(localStorage.getItem(STORE)); } catch (e) {}
function keep() {
    try { session ? localStorage.setItem(STORE, JSON.stringify(session)) : localStorage.removeItem(STORE); } catch (e) {}
    $("nav-cuenta").textContent = session ? "Mi cuenta" : "Entrar";
}
const MESSAGES = {
    INVALID_LOGIN_CREDENTIALS: "Correo o contraseña incorrectos.", INVALID_PASSWORD: "Correo o contraseña incorrectos.",
    EMAIL_NOT_FOUND: "Correo o contraseña incorrectos.", EMAIL_EXISTS: "Ese correo ya tiene cuenta.",
    INVALID_EMAIL: "El correo no es válido.", TOO_MANY_ATTEMPTS_TRY_LATER: "Demasiados intentos. Prueba dentro de un rato."
};
async function identity(action, body) {
    const res = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:${action}?key=${C.apiKey}`,
        { method: "POST", headers: { "Content-Type": "application/json", "X-Firebase-Locale": "es" }, body: JSON.stringify(body) });
    const d = await res.json().catch(() => ({}));
    if (!res.ok) {
        const code = String((d.error && d.error.message) || "").split(" ")[0];
        throw new Error(MESSAGES[code] || (code === "WEAK_PASSWORD" ? "La contraseña es muy corta (mínimo 6)." : "No se pudo conectar. Inténtalo de nuevo."));
    }
    return d;
}
async function sign(action, email, password) {
    const d = await identity(action, { email, password, returnSecureToken: true });
    session = { uid: d.localId, email, token: d.idToken, refresh: d.refreshToken, expires: Date.now() + (Number(d.expiresIn) - 120) * 1000 };
    keep();
}
// Las cuentas nuevas tienen que confirmar el correo (las anteriores al cambio, no)
const CONFIRM_SINCE = Date.UTC(2026, 11, 26, 22, 0);
async function confirmed() {
    const t = await token();
    if (!t) return false;
    const user = ((await identity("lookup", { idToken: t })).users || [])[0];
    if (!user) return false;
    if (!user.emailVerified) return Number(user.createdAt) < CONFIRM_SINCE;
    if (session.verified !== true) {
        session.verified = true;
        session.expires = 0;
        keep();
    }
    return true;
}
const sendConfirmation = async () => identity("sendOobCode", { requestType: "VERIFY_EMAIL", idToken: await token() });
async function token() {
    if (!session) return null;
    if (Date.now() < session.expires) return session.token;
    const res = await fetch(`https://securetoken.googleapis.com/v1/token?key=${C.apiKey}`,
        { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: "grant_type=refresh_token&refresh_token=" + encodeURIComponent(session.refresh) });
    if (res.status === 400) { session = null; keep(); return null; }
    if (!res.ok) throw new Error("No se pudo renovar la sesión.");
    const d = await res.json();
    Object.assign(session, { token: d.id_token, refresh: d.refresh_token, expires: Date.now() + (Number(d.expires_in) - 120) * 1000 });
    keep();
    return session.token;
}
// Solo lectura: la web no escribe nada en la base de datos
async function read(path) {
    const t = await token();
    if (!t) return null;
    const res = await fetch(`${DB}/${path.split("/").map(encodeURIComponent).join("/")}.json?auth=${t}`);
    if (!res.ok) throw new Error("No se pudieron leer los datos.");
    return res.json();
}
const logout = () => { session = null; keep(); route(); };

// ---------- Piezas ----------
const title = (text, sub) => [h("h2", null, text), sub ? h("p", { cls: "sub" }, sub) : null];
function dialog(...content) {
    const box = $("dialogo");
    const close = () => { box.hidden = true; box.textContent = ""; };
    box.textContent = "";
    box.append(h("div", { cls: "caja" }, content, h("button", { onclick: close }, "Cerrar")));
    box.hidden = false;
    box.onclick = e => { if (e.target === box) close(); };
}
const tabs = (items, current, pick) => h("div", { cls: "pestanas" },
    items.map(([id, label]) => h("button", { cls: id === current ? "on" : "", onclick: () => pick(id) }, label)));
const loginWanted = text => h("div", { cls: "caja fila" }, h("p", null, text), h("a", { cls: "btn", href: "#cuenta" }, "Entrar o crear cuenta"));

// ---------- Noticias ----------
let news = null;
async function loadNews() {
    if (news) return news;
    try {
        const res = await fetch("noticias.json", { cache: "no-cache" });
        news = await res.json();
    } catch (e) { news = []; }
    return news;
}
const newsCard = n => {
    const image = /^noticias\/[\w.-]+$/.test(n.imagen || "") ? n.imagen : "";
    return h("article", { cls: "caja tarjeta noticia", onclick: () => dialog(image ? h("img", { src: image, alt: "" }) : null,
        h("span", { cls: "fecha" }, str(n.fecha)), h("h3", null, str(n.titulo)), h("p", { cls: "texto" }, str(n.texto, 4000))) },
    image ? h("img", { src: image, alt: "", loading: "lazy" }) : null,
    h("div", { cls: "cuerpo" }, h("span", { cls: "fecha" }, str(n.fecha)), h("h3", null, str(n.titulo)),
        h("p", null, str(n.texto, 4000).length > 130 ? str(n.texto, 125) + "…" : str(n.texto, 130))));
};

// ---------- Tienda ----------
let owned = null;
async function loadOwned() {
    owned = session ? await read(`cosmetics/${session.uid}`).catch(() => null) || {} : null;
}
const has = item => !!owned && item.grants.every(id => owned[id] === true);
const nameOfGrant = id => (D.catalog.find(i => i.id === id) || {}).name ||
    ({ p_mecenas: "Título «Mecenas»", p_pionero: "Título «Pionero»", p_fundador: "Título «Fundador»", p_eterno: "Título «Fundador Eterno»", p_alce_solar: "Alce Solar (exclusivo)" })[id] || id;
const shopCard = item => h("article", { cls: "caja tarjeta", onclick: () => product(item) },
    h("img", { src: `img/tienda/${item.id}.png`, alt: item.name, loading: "lazy" }),
    h("div", { cls: "cuerpo" }, item.nuevo ? h("span", { cls: "nuevo" }, "Nuevo") : null, h("h3", null, item.name),
        has(item) ? h("span", { cls: "tuyo" }, "En tu colección") : h("span", { cls: "precio" }, money(item.price))));
function product(item) {
    dialog(h("img", { src: `img/tienda/${item.id}.png`, alt: item.name }), h("span", { cls: "fecha" }, item.cat), h("h3", null, item.name), h("p", null, item.desc),
        item.grants.length > 1 ? h("div", null, h("b", null, "Incluye:"), item.grants.map(id => h("div", null, "• " + nameOfGrant(id)))) : null,
        h("p", { cls: "nota" }, "Solo apariencia. No hace a tu personaje más fuerte."),
        has(item) ? h("p", { cls: "tuyo" }, "Ya es tuyo.")
            : [h("span", { cls: "precio" }, money(item.price)),
                session ? h("button", { cls: "principal", onclick: () => buy(item) }, "Comprar")
                    : h("a", { cls: "btn", href: "#cuenta", onclick: () => { $("dialogo").hidden = true; } }, "Entra para comprar")]);
}
const PAYPAL = /^https:\/\/(www\.(sandbox\.)?paypal\.com|paypal\.me)\//;
async function buy(item) {
    try {
        if (!await confirmed()) {
            $("dialogo").hidden = true;
            location.hash = "#cuenta";
            return toast("Confirma tu correo antes de comprar: así podremos ayudarte si algo falla.");
        }
    } catch (e) { return toast("No se pudo comprobar tu cuenta. Inténtalo de nuevo."); }
    const me = String(C.paypalme || "").replace(/[^A-Za-z0-9]/g, "");
    if (me) {
        const note = `${session.uid} ${item.id}`;
        return dialog(h("h3", null, `${item.name} · ${money(item.price)}`),
            h("p", null, "1. Copia este código."), h("div", { cls: "codigo" }, note),
            h("button", { onclick: () => navigator.clipboard.writeText(note).then(() => toast("Código copiado."), () => toast("Selecciónalo y cópialo a mano.")) }, "Copiar código"),
            h("p", null, "2. Abre PayPal, elige «Bienes y servicios» y pega el código en la nota del pago. Sin el código no sabremos que eres tú."),
            h("p", { cls: "nota" }, "La entrega es manual y puede tardar unas horas. Aparecerá sola en tu colección."),
            h("a", { cls: "btn principal", href: `https://paypal.me/${me}/${item.price}EUR`, target: "_blank", rel: "noopener" }, "Pagar en PayPal"));
    }
    const server = String(C.servidorTienda || "").replace(/\/+$/, "");
    if (!server) return toast("La tienda todavía no está abierta.");
    try {
        const res = await fetch(server + "/pedido", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ articulo: item.id, idToken: await token() }) });
        const d = await res.json();
        if (!res.ok) throw new Error(d.error || "La tienda no responde.");
        if (!PAYPAL.test(d.url)) throw new Error("Dirección de pago no válida.");
        location.href = d.url;
    } catch (e) { toast(e.message); }
}

// ---------- Descarga: el instalador de la última Release de GitHub ----------
let found = null;
async function downloadUrl() {
    if (/^https:\/\//.test(C.descarga || "")) return C.descarga;
    if (found !== null) return found;
    try {
        const res = await fetch(`https://api.github.com/repos/${C.repositorio || "ImVermilion/AnimaOnline"}/releases/latest`);
        if (res.status === 404) return (found = "");
        if (!res.ok) return "";
        const file = ((await res.json()).assets || []).find(a => /\.exe$/i.test(a.name));
        found = file && /^https:\/\/github\.com\//.test(file.browser_download_url) ? file.browser_download_url : "";
    } catch (e) { return ""; }
    return found;
}

// ---------- Wiki ----------
let wikiFind = "";
const byName = n => W.npcs.find(p => p.name === n);
const crest = (house, width) => {
    const B = window.Vermilion && window.Vermilion.blazon;
    return B ? h("span", { cls: "escudo-svg", innerHTML: B.svg(B.of(house), width) }) : null;
};
// Un nombre que lleva a su ficha, si la tiene
const link = (text, open) => open ? h("button", { cls: "enlace", onclick: open }, text) : h("span", null, text);
const npcLink = name => { const p = byName(name), c = W.characters.find(x => x.name === name); return link(name, p ? () => npcCard(p) : c ? () => characterCard(c) : null); };
const houseLink = name => { const x = W.houses.find(o => o.name === name); return link("Casa " + name, x ? () => houseCard(x) : null); };
const questLink = q => link(`${q.name} (nivel ${q.level})`, () => questCard(q));
const list = (name, items) => items.length ? [h("h3", null, name), items.map(i => h("p", { cls: "rasgo" }, i))] : null;
function npcCard(p) {
    const house = p.surname && W.houses.find(x => x.name === p.surname);
    dialog(h("h3", null, p.name), h("p", { cls: "fecha" }, [p.role, p.zones.join(", ")].filter(Boolean).join(" · ")),
        house ? h("p", null, houseLink(house.name)) : null,
        p.greetings.slice(0, 2).map(t => h("p", null, `«${t}»`)),
        list("Encarga", W.quests.filter(q => q.giver === p.id).map(questLink)));
}
function characterCard(c) {
    dialog(h("h3", null, c.name), h("p", { cls: "fecha" }, c.people), h("p", null, c.text), h("p", null, houseLink(c.house)));
}
function questCard(q) {
    const before = q.requires.map(id => W.quests.find(x => x.id === id)).filter(Boolean), after = W.quests.filter(x => x.requires.includes(q.id));
    const coins = q.gold ? `${Math.floor(q.gold / 10000) ? Math.floor(q.gold / 10000) + " oro " : ""}${Math.floor(q.gold / 100) % 100 ? Math.floor(q.gold / 100) % 100 + " plata " : ""}${q.gold % 100 ? q.gold % 100 + " cobre" : ""}`.trim() : "";
    dialog(h("h3", null, q.name), h("p", { cls: "fecha" }, [`Nivel ${q.level}`, q.zone, q.campaign, q.daily ? "Diaria" : ""].filter(Boolean).join(" · ")),
        h("p", null, "La encarga ", npcLink(q.giverName), q.takerName && q.takerName !== q.giverName ? [" y se entrega a ", npcLink(q.takerName)] : null),
        h("p", { cls: "texto" }, q.text), list("Objetivos", q.goals),
        list("Recompensa", [q.xp ? q.xp + " de experiencia" : "", coins, ...q.rewards].filter(Boolean)),
        list("Antes", before.map(questLink)), list("Después", after.map(questLink)));
}
function houseCard(x) {
    dialog(h("div", { cls: "centro" }, crest(x, 110)), h("h3", null, "Casa " + x.name), x.motto ? h("p", null, `«${x.motto}»`) : null, h("p", { cls: "fecha" }, `${x.people} · fundada por ${x.founder}`),
        h("p", null, x.story), list("Linaje", x.kin.map(([name, role]) => [npcLink(name), " — " + role])));
}
function creatureCard(c) {
    dialog(h("h3", null, c.name), h("p", { cls: "fecha" }, c.zones.join(", ")),
        list("Misiones", c.quests.map(id => W.quests.find(q => q.id === id)).filter(Boolean).map(questLink)));
}

// ---------- Páginas ----------
const picture = (name, alt) => h("img", { src: `img/juego/${name}.jpg`, alt, loading: "lazy" });
// Bloques de imagen y texto que se van alternando
const SHOW = [
    ["vigilia", "La Vigilia de Nhaeris", "Lumbra, el corcel de alas de polilla, y el atavío de quien lo monta. Entero o pieza a pieza, solo apariencia.", "#tienda", "Verlo en la tienda"],
    ["razas", "Ocho pueblos, diez clases", "Del ingeniero Gouvlard al Siverett de las tierras heladas. Cada pueblo tiene su aspecto, una ventaja y una habilidad propia; cada clase, sus talentos y armaduras.", "#mundo/razas", "Conocer los pueblos"],
    ["solbruma", "Un mundo que se comparte", "Te cruzas con otros aventureros, habláis, bajáis juntos a las mazmorras, comerciáis, os escribís y pujáis en la subasta. Las hermandades tienen rangos y banco común.", "#mundo/sistemas", "Ver todo lo que se puede hacer"],
    ["pesca", "Tiempo para lo pequeño", "No todo es pelear. Once oficios, una caña y la orilla de un río, un barbero en la capital y un registro donde tu apellido queda escrito aunque tú no estés.", "#casas", "Cómo funcionan las Casas"]
];
const STARS = ["p_lumbra", "p_vigilia", "p_unicornio_estelar", "p_alas_lunar"];
const itemById = id => D.catalog.find(i => i.id === id);
const SYSTEMS = [
    ["Misiones con historia", "Cada región cuenta la suya, de principio a fin. El diario y el mapa te orientan sin llevarte de la mano."],
    ["Niveles y talentos", "El avance es pausado a propósito. Con los niveles llegan habilidades nuevas y puntos de talento para elegir cómo crece tu clase."],
    ["Once oficios", "Minería, Herboristería, Desuello, Herrería, Alquimia, Peletería, Sastrería, Ingeniería, Cocina, Pesca y Primeros auxilios. Cada uno se aprende con su maestro."],
    ["Pesca", "Río, lago, mar y pantano tienen sus propios peces, y hay rincones con ejemplares únicos. Tres cañas, cebo, botas viejas y piezas que se escapan."],
    ["Mazmorras y jefes", "Gruta de los Colmillos, Mina Abandonada y Cripta Hundida, con buscador de grupo y jefes con varias fases."],
    ["Monturas", "A partir del nivel 10. Desde el caballo de toda la vida hasta lobos, osos, alces y dragones."],
    ["Casas y linaje", "Apellido registrado, árbol familiar, testamento y gestas irrepetibles que dan prestigio."],
    ["Hermandades y grupos", "Rangos, banco compartido, experiencia de hermandad y grupos para salir a explorar."],
    ["Comercio", "Intercambio directo, correo desde los buzones y casa de subastas."],
    ["La Crónica del Alma", "Logros que valen para toda la cuenta: sagas con sellos, gestas, rangos y recompensas de aspecto y monturas que comparten todos tus personajes."],
    ["Reputación", "Guardia de Solbruma, Centinelas de Silvanor, Sindicato de Purgagrúa, Clan de Gor y otras facciones que recuerdan lo que haces por ellas."],
    ["Colección y aspecto", "Guarda el aspecto de todo lo que consigues y vístete como quieras, sin perder estadísticas."],
    ["Día, noche, clima y duelos", "El cielo cambia igual para todos. Y quien quiera medirse, puede retar a otro."]
];
const pages = {
    async inicio() {
        const list = (await loadNews()).filter(n => n.tipo === "noticia").slice(0, 3);
        const download = await downloadUrl();
        return [
            h("section", { cls: "portada" },
                h("h1", { cls: "titular" }, "Anima Online"), h("p", { cls: "lema" }, "El umbral de las almas"),
                h("p", { cls: "intro" }, L.lema + " Un juego de rol online donde mantener encendido el fuego es cosa de todos."),
                h("div", { cls: "fila" },
                    h("a", { cls: "btn principal", href: "#cuenta" }, session ? "Ver mis personajes" : "Crear cuenta"),
                    download ? h("a", { cls: "btn", href: download, rel: "noopener" }, "Descargar") : null,
                    h("a", { cls: "btn", href: "#historia" }, "La historia"))),
            SHOW.map(([img, name, text, to, link]) => h("section", { cls: "franja" }, picture(img, name),
                h("div", null, h("h3", null, name), h("p", null, text), h("a", { cls: "btn", href: to }, link)))),
            title("Hace 103 años que amaneció", "La Bruma retrocedió, pero no se fue. Y algo está volviendo."),
            h("section", { cls: "franja" }, picture("farol", "Un farolero en mitad de la noche"),
                h("div", null, L.intro.map(t => h("p", null, t)), h("a", { cls: "btn principal", href: "#historia" }, "Leer la historia"))),
            list.length ? [title("Últimas noticias"), h("div", { cls: "rejilla" }, list.map(newsCard))] : null,
            title("Novedades en la tienda", "Solo apariencias. Cada compra ayuda a seguir construyendo Anima."),
            h("div", { cls: "rejilla" }, STARS.map(itemById).filter(Boolean).map(shopCard)),
            h("div", { cls: "fila", style: "margin-top:18px" }, h("a", { cls: "btn", href: "#tienda" }, "Ver toda la tienda"))
        ];
    },
    async historia() {
        return [title("La historia de Anima", L.lema),
            h("div", { cls: "caja cuento" }, L.intro.map(t => h("p", null, t))),
            h("img", { cls: "ancha", src: "img/juego/farol.jpg", alt: "Un farolero en la noche de Silvanor", loading: "lazy" }),
            title("Lo que se recuerda"),
            h("ol", { cls: "cronica" }, L.eras.map(([when, name, text]) => h("li", null, h("span", { cls: "fecha" }, when), h("h3", null, name), h("p", null, text)))),
            title("Lo que nadie responde", "Las respuestas se encuentran jugando."),
            h("div", { cls: "rejilla" }, L.preguntas.map(([q, a]) => h("div", { cls: "caja" }, h("h3", null, q), h("p", null, a))))];
    },
    async mundo(sub) {
        const tab = ["razas", "clases", "lugares", "sistemas"].includes(sub) ? sub : "razas";
        const bar = tabs([["razas", "Pueblos"], ["clases", "Clases"], ["lugares", "Lugares"], ["sistemas", "Qué se puede hacer"]], tab, id => { location.hash = "#mundo/" + id; });
        let body;
        if (tab === "razas") body = [h("img", { cls: "ancha", src: "img/juego/razas.jpg", alt: "Aventureros de varios pueblos reunidos en Solbruma", loading: "lazy" }),
            Object.entries(D.races).filter(([id]) => D.raceLore[id]).map(([id, r]) => {
                const lore = D.raceLore[id], passive = D.passive[id], active = D.racial.find(x => x[0] === id);
                return h("article", { cls: "caja ficha" }, h("img", { src: `img/razas/${id}.png`, alt: r.name, loading: "lazy" }),
                    h("div", null, h("h3", null, r.name), h("p", { cls: "fecha" }, "Hogar: " + lore.home), lore.text.map(t => h("p", null, t)),
                        passive ? h("p", { cls: "rasgo" }, `${passive.name} (pasiva): ${passive.text}`) : null,
                        active ? h("p", { cls: "rasgo" }, `${active[2]} (activa): ${active[8].replace(/^[^:]+: /, "")}`) : null));
            })];
        else if (tab === "clases") body = h("div", { cls: "rejilla" }, Object.entries(D.classLore).map(([id, c]) => h("article", { cls: "caja" },
            h("h3", null, D.classes[id].name), h("p", { cls: "fecha" }, c.role + (c.only ? " · " + c.only : "")), h("p", null, c.text),
            c.good ? h("p", { cls: "rasgo" }, "Fuerte en: " + c.good) : null, c.bad ? h("p", { cls: "rasgo" }, "Débil en: " + c.bad) : null,
            h("button", { onclick: () => dialog(h("h3", null, D.classes[id].name), (D.skills[id] || []).map(s => h("p", { cls: "rasgo" }, `Nivel ${s.level} · ${s.name}: ${s.desc}`))) }, "Ver habilidades"))));
        else if (tab === "lugares") body = L.lugares.map(([name, img, tag, text]) => h(img ? "section" : "article", { cls: img ? "franja" : "caja lugar" },
            img ? picture(img, name) : null, h("div", null, h("h3", null, name), h("p", { cls: "fecha" }, tag), h("p", null, text))));
        else body = h("div", { cls: "rejilla" }, SYSTEMS.map(([n, t]) => h("div", { cls: "caja" }, h("h3", null, n), h("p", null, t))));
        return [title("El mundo de Anima"), bar, body];
    },
    async noticias(sub) {
        const tab = sub === "parche" ? "parche" : "noticia";
        const list = (await loadNews()).filter(n => n.tipo === tab);
        return [title("Noticias"), tabs([["noticia", "Novedades"], ["parche", "Notas de parche"]], tab, id => { location.hash = "#noticias/" + id; }),
            !list.length ? h("p", { cls: "sub" }, "Todavía no hay nada por aquí.")
                : tab === "noticia" ? h("div", { cls: "rejilla" }, list.map(newsCard))
                    : list.map(n => h("article", { cls: "caja", style: "margin-bottom:14px" }, h("span", { cls: "fecha" }, str(n.fecha)), h("h3", null, str(n.titulo)), h("p", { cls: "texto" }, str(n.texto, 4000))))];
    },
    async tienda(sub) {
        await loadOwned();
        const cats = ["Novedades", ...D.cats];
        const cat = cats[Number(sub) || 0] || cats[0];
        const items = D.catalog.filter(i => cat === "Novedades" ? i.nuevo : i.cat === cat);
        const pack = itemById("pack_vigilia");
        return [title("Tienda de Anima", "Solo apariencias: nada de aquí te hace más fuerte. Lo que compres aparece en tu cuenta, en el juego."),
            cat === "Novedades" && pack ? h("section", { cls: "franja destacado", onclick: () => product(pack) },
                h("img", { src: `img/tienda/${pack.id}.png`, alt: pack.name }),
                h("div", null, h("span", { cls: "nuevo" }, "Colección «La Vigilia»"), h("h3", null, pack.name), h("p", null, pack.desc),
                    h("span", { cls: "precio" }, money(pack.price)))) : null,
            tabs(cats.map((c, i) => [String(i), c]), String(cats.indexOf(cat)), id => { location.hash = "#tienda/" + id; }),
            session ? null : loginWanted("Entra con tu cuenta para comprar y ver lo que ya tienes."),
            h("div", { cls: "rejilla", style: "margin-top:16px" }, items.map(shopCard))];
    },
    async wiki(sub) {
        const tab = ["npcs", "misiones", "casas", "criaturas"].includes(sub) ? sub : "npcs";
        const bar = tabs([["npcs", "Personajes"], ["misiones", "Misiones"], ["casas", "Casas"], ["criaturas", "Criaturas"]], tab, id => { location.hash = "#wiki/" + id; });
        const rows = {
            npcs: () => W.characters.filter(c => !W.npcs.some(p => p.name === c.name)).map(c => [c.name, "Leyenda · Casa " + c.house, "", () => characterCard(c)])
                .concat(W.npcs.map(p => [p.name, p.role, p.zones.join(", "), () => npcCard(p)])),
            misiones: () => W.quests.slice().sort((a, b) => a.level - b.level).map(q => [q.name, `Nivel ${q.level} · ${q.giverName}`, q.zone, () => questCard(q)]),
            casas: () => W.houses.map(x => [x.name, x.people + " · fundada por " + x.founder, "", () => houseCard(x)]),
            criaturas: () => W.creatures.map(c => [c.name, c.quests.length === 1 ? "1 misión" : c.quests.length + " misiones", c.zones.join(", "), () => creatureCard(c)])
        }[tab]();
        const fold = t => String(t).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
        const zones = [...new Set(rows.flatMap(r => r[2] ? r[2].split(", ") : []))];
        const count = h("p", { cls: "sub" });
        const body = h("tbody");
        const input = h("input", { type: "text", placeholder: "Buscar…", value: wikiFind, oninput: e => { wikiFind = e.target.value; fill(); } });
        const select = zones.length > 1 ? h("select", { onchange: e => fill(e.target.value) }, h("option", { value: "" }, "Todas las zonas"), zones.map(z => h("option", { value: z }, z))) : null;
        function fill(zone) {
            const z = zone !== undefined ? zone : (select ? select.value : "");
            const found = rows.filter(r => (!z || r[2].includes(z)) && fold(r[0] + " " + r[1]).includes(fold(wikiFind)));
            body.textContent = "";
            body.append(...found.map(r => h("tr", { onclick: r[3] }, h("td", null, h("b", null, r[0])), h("td", null, r[1]), h("td", null, r[2]))));
            count.textContent = found.length === 1 ? "1 entrada" : found.length + " entradas";
        }
        fill("");
        return [title("Wiki de Anima", "Lo que se sabe del mundo: quién es quién y quién pide qué."), bar,
            h("div", { cls: "filtros" }, input, select), count, h("div", { cls: "caja" }, h("table", { cls: "tabla wiki" }, body))];
    },
    async casas() {
        const head = [title("Casas de Anima", "La niebla se alimenta del olvido. Por eso en Arresven los apellidos se escriben, y no se tachan."),
            h("div", { cls: "rejilla" }, [
                ["1. Funda la tuya", "Al crear tu personaje puedes darle un Nombre de Casa. Quien use el mismo entra como rama lejana hasta que se le reconozca."],
                ["2. Escribe su historia", "Árbol familiar, biografía de cada miembro, antepasados y testamento: lo que dejes pasa a los que vengan."],
                ["3. Gana prestigio", "Algunas gestas solo pueden inscribirse una vez en todo el mundo. El prestigio da ventajas modestas y una capa con vuestros colores."]
            ].map(([n, t]) => h("div", { cls: "caja" }, h("h3", null, n), h("p", null, t)))),
            title("Grandes Casas", "Si tomas su apellido, entras en ellas."),
            h("div", { cls: "rejilla" }, W.houses.map(x => h("article", { cls: "caja casa", onclick: () => houseCard(x) },
                h("div", { cls: "cab" }, crest(x, 56), h("div", null, h("h3", { style: "color:" + x.tint }, "Casa " + x.name), h("p", null, "Fundada por " + x.founder)))))),
            title("Casas de aventureros", "Ordenadas por prestigio.")];
        if (!session) return [head, loginWanted("El registro se consulta con tu cuenta.")];
        const all = await read("houses") || {};
        const COLORS = ["#e0443a", "#4a7dff", "#4fbf5a", "#ffd23a", "#b06cff", "#8c8ca6", "#35d6c8", "#f1ead8", "#ff9a2e"];
        const prestige = x => Object.values(x.feats || {}).reduce((a, f) => a + (Number(f && f.p) || 0), 0);
        const list = Object.values(all).filter(x => x && x.name && x.founder && x.head !== "npc").sort((a, b) => prestige(b) - prestige(a));
        return [head, list.length ? list.map((x, i) => {
            const feats = Object.values(x.feats || {}).sort((a, b) => a.t - b.t);
            const boss = (x.members || {})[x.head];
            const chronicle = Object.values(x.chronicle || {}).sort((a, b) => b.t - a.t).slice(0, 8);
            return h("article", { cls: "caja casa", onclick: () => dialog(h("div", { cls: "centro" }, crest(x, 110)), h("h3", null, `Casa ${str(x.name, 16)}`),
                x.motto ? h("p", null, `«${str(x.motto, 60)}»`) : null,
                h("p", { cls: "fecha" }, `Fundada por ${str(x.founder.n, 30)} · ${day(x.founder.t)}${boss ? " · la encabeza " + str(boss.n, 30) : ""}`),
                h("b", null, `${feats.length} gestas inscritas`),
                chronicle.length ? chronicle.map(c => h("p", { cls: "rasgo" }, `${str(c.text, 160)} (${day(c.t)})`)) : h("p", null, "Su crónica está en blanco.")) },
            h("div", { cls: "cab" }, crest(x, 56),
                h("div", null, h("h3", { style: "color:" + (COLORS[x.color] || COLORS[0]) }, `${i + 1}. Casa ${str(x.name, 16)}`),
                    h("p", null, `Prestigio ${prestige(x)} · ${Object.keys(x.members || {}).length} de la sangre · ${feats.length} gestas`))));
        }) : h("p", { cls: "sub" }, "Todavía no hay ninguna Casa. La primera puede ser la tuya.")];
    },
    async jugar() {
        const download = await downloadUrl();
        const keys = [["W A S D", "Moverte"], ["C", "Ficha de personaje"], ["I", "Bolsas"], ["H", "Montar o desmontar"], ["J", "Buscador de mazmorra"], ["G", "Casa y linaje"], ["N", "Colección"], ["U", "Tienda"], ["E", "Pescar o recolectar"], ["Intro", "Escribir en el chat"]];
        return [title("Cómo jugar", "Anima es un juego online para PC."),
            h("div", { cls: "rejilla" },
                h("div", { cls: "caja" }, h("h3", null, "1. Crea tu cuenta"), h("p", null, "Puedes hacerlo aquí mismo; la misma sirve para entrar en el juego. Confirma el correo que te enviaremos."), h("a", { cls: "btn", href: "#cuenta" }, "Ir a mi cuenta")),
                h("div", { cls: "caja" }, h("h3", null, "2. Consigue el juego"), h("p", null, "Descarga el instalador, elige la carpeta y listo. El juego se actualiza solo."),
                    download ? h("a", { cls: "btn principal", href: download, rel: "noopener" }, "Descargar") : h("button", { disabled: true }, "Muy pronto")),
                h("div", { cls: "caja" }, h("h3", null, "3. Cruza el portal"), h("p", null, "Elige raza, clase, aspecto y, si quieres, el apellido de tu Casa."))),
            title("Tus primeros pasos"),
            h("div", { cls: "rejilla" }, [
                ["Habla y escucha", "Quien tiene algo que pedirte lo muestra sobre su cabeza. Lee lo que cuentan: casi siempre dicen dónde ir."],
                ["Aprende un oficio", "El maestro de oficios te enseña. Sin aprenderlo no podrás recoger ni fabricar, ni recibirás sus encargos."],
                ["Ve sin prisa", "Las primeras misiones te llevan hasta las puertas del nivel 10. Explora, pesca y ayuda a otros por el camino."]
            ].map(([n, t]) => h("div", { cls: "caja" }, h("h3", null, n), h("p", null, t)))),
            title("Controles"),
            h("div", { cls: "caja" }, h("table", { cls: "tabla" }, h("tbody", null, keys.map(([k, t]) => h("tr", null, h("td", null, h("kbd", null, k)), h("td", null, t)))))),
            title("Preguntas frecuentes"),
            h("div", { cls: "rejilla" }, [
                ["¿Puedo jugar sin conexión?", "No: es un mundo compartido. Si se corta la conexión, el juego se pausa y reconecta solo."],
                ["¿Se puede pagar para ganar?", "No. La tienda solo vende apariencias, compañeros, efectos y títulos."],
                ["¿Qué ordenador necesito?", "Un PC con Windows y conexión a internet. No hace falta una máquina potente."],
                ["¿Las alas o los atavíos dan ventaja?", "Ninguna. Se ven, y ya está. Los demás jugadores también los ven."],
                ["He visto un fallo", "Escribe /bug y lo que ha pasado en el chat del juego."],
                ["He comprado y no me aparece", "La entrega manual puede tardar unas horas. Comprueba que pusiste tu código en la nota del pago."]
            ].map(([q, a]) => h("div", { cls: "caja" }, h("h3", null, q), h("p", null, a))))];
    },
    async cuenta() {
        return session ? account() : loginForm();
    },
    async legal() {
        const contact = C.contacto || "el canal donde recibiste el juego";
        return [title("Privacidad y compras"), h("div", { cls: "caja" },
            h("h3", null, "Qué guardamos"), h("p", null, "Tu correo y tu contraseña (los gestiona Google Firebase; no vemos la contraseña), tus personajes y partidas, lo que escribes en el chat y lo que consigues o compras. Esta web guarda tu sesión en tu navegador."),
            h("h3", null, "Créditos"), h("p", null, "Figuras de los blasones: game-icons.net (Lorc, Delapouite y otros), licencia CC BY 3.0."),
            h("h3", null, "Compras"), h("p", null, "Son apariencias digitales ligadas a tu cuenta. Los pagos los procesa PayPal; no vemos tus datos bancarios. Si algo no llega o quieres pedir una devolución, escríbenos a " + contact + "."),
            h("h3", null, "Borrar tus datos"), h("p", null, "Pídelo en " + contact + " y borraremos tu cuenta y tus personajes."))];
    }
};

function loginForm() {
    let mode = "login";
    const email = h("input", { type: "email", autocomplete: "email", required: true });
    const pass = h("input", { type: "password", autocomplete: "current-password", required: true, minLength: 6 });
    const again = h("input", { type: "password", autocomplete: "new-password" });
    const repeat = h("label", { hidden: true }, "Repite la contraseña", again);
    const error = h("div", { cls: "error", role: "alert" });
    const go = h("button", { cls: "principal", type: "submit" }, "Entrar");
    const head = h("h2", null, "Entra en Anima");
    const swap = h("button", { type: "button", onclick: () => {
        mode = mode === "login" ? "register" : "login";
        repeat.hidden = mode === "login";
        go.textContent = mode === "login" ? "Entrar" : "Crear cuenta";
        head.textContent = mode === "login" ? "Entra en Anima" : "Crea tu cuenta";
        swap.textContent = mode === "login" ? "Crear cuenta nueva" : "Ya tengo cuenta";
        error.textContent = "";
    } }, "Crear cuenta nueva");
    const forgot = h("button", { type: "button", onclick: async () => {
        if (!email.value.trim()) return (error.textContent = "Escribe primero tu correo.");
        try {
            await identity("sendOobCode", { requestType: "PASSWORD_RESET", email: email.value.trim() });
            toast("Si ese correo tiene cuenta, recibirás un enlace.");
        } catch (e) { error.textContent = e.message; }
    } }, "He olvidado mi contraseña");
    const form = h("form", { onsubmit: async e => {
        e.preventDefault();
        error.textContent = "";
        if (mode === "register" && pass.value !== again.value) return (error.textContent = "Las contraseñas no coinciden.");
        go.disabled = true;
        try {
            await sign(mode === "login" ? "signInWithPassword" : "signUp", email.value.trim(), pass.value);
            let sent = false;
            if (mode === "register") try { await sendConfirmation(); sent = true; } catch (ex) {}
            toast(mode === "login" ? "Bienvenido de vuelta." : sent ? "Cuenta creada. Te hemos enviado un correo para confirmarla." : "Cuenta creada. Pide el correo de confirmación desde «Mi cuenta».");
            route();
        } catch (ex) { error.textContent = ex.message; go.disabled = false; }
    } }, h("label", null, "Correo", email), h("label", null, "Contraseña", pass), repeat, error, go, swap, forgot,
    h("p", { cls: "fecha", style: "text-align:center" }, h("a", { href: "#legal" }, "Qué datos guardamos")));
    return [head, h("p", { cls: "sub" }, "Es la misma cuenta que usas en el juego."), h("div", { cls: "caja", style: "max-width:440px;margin:0 auto" }, form)];
}

// El personaje andando, como en el juego. Al pulsarlo, gira.
function walker(src) {
    const canvas = h("canvas", { width: 96, height: 88, cls: "sprite", title: "Pulsa para girar" });
    const image = new Image();
    let row = 0, tick = 0, shown = false;
    const draw = () => {
        const c = canvas.getContext("2d");
        c.clearRect(0, 0, 96, 88);
        if (image.complete && image.naturalWidth) c.drawImage(image, [1, 0, 1, 2][tick % 4] * 96, row * 88, 96, 88, 0, 0, 96, 88);
    };
    canvas.addEventListener("click", () => { row = [1, 3, 0, 2][row]; draw(); });
    const timer = setInterval(() => {
        if (canvas.isConnected) shown = true;
        else if (shown) return clearInterval(timer);
        tick++;
        draw();
    }, 190);
    image.onload = draw;
    image.src = src;
    return canvas;
}

async function account() {
    const uid = session.uid;
    const [chars, presence, houses] = await Promise.all([read(`characters/${uid}`), read("presence").catch(() => null), read("houses").catch(() => null)]);
    await loadOwned();
    const verified = await confirmed().catch(() => null);
    const confirmCard = verified === false ? h("div", { cls: "caja", style: "max-width:560px;margin:0 auto 20px;text-align:center;border-color:#ffb14d" },
        h("h3", null, "Confirma tu correo"),
        h("p", null, `Abre el enlace que enviamos a ${session.email}. Hasta entonces no podrás entrar en el juego ni comprar. Mira también en spam.`),
        h("div", { cls: "fila", style: "margin-top:12px" },
            h("button", { cls: "principal", onclick: async () => {
                if (await confirmed().catch(() => false)) { toast("¡Correo confirmado!"); route(); }
                else toast("Todavía no consta. Abre el enlace del correo y vuelve a pulsar.");
            } }, "Ya lo he confirmado"),
            h("button", { onclick: async () => {
                try { await sendConfirmation(); toast("Correo enviado."); }
                catch (e) { toast("Espera un poco antes de pedir otro correo."); }
            } }, "Reenviar correo"))) : null;
    const now = Date.now();
    const online = Object.values(presence || {}).filter(p => p && now - p.t < 60000).length;
    const list = Object.entries(chars || {}).filter(([, c]) => c && c.name).sort((a, b) => (b[1].seen || 0) - (a[1].seen || 0));
    const houseOf = cid => {
        const key = `${uid}_${cid}`;
        const found = Object.values(houses || {}).find(x => x && ((x.members || {})[key] || (x.branches || {})[key]));
        if (!found) return "";
        const own = (found.members || {})[key] || found.branches[key];
        return str(own.a || found.name, 16);
    };
    const items = D.catalog.filter(i => i.cat !== "Apoyo" && has(i));
    const extra = ["p_alce_solar", "p_dorada", "p_vacio", "p_fundador", "p_eterno", "p_mecenas", "p_pionero"].filter(id => owned && owned[id]);
    return [title("Mi cuenta", session.email),
        confirmCard,
        h("p", { cls: "sub" }, online === 1 ? "Hay 1 aventurero en el mundo ahora mismo." : `Hay ${online} aventureros en el mundo ahora mismo.`),
        h("h2", null, "Mis personajes"),
        list.length ? h("div", { cls: "rejilla personajes" }, list.map(([cid, c]) => {
            const png = v => (/^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(v || "") ? v : "");
            const pic = png(c.pic), sprite = png(c.sprite);
            const house = houseOf(cid);
            return h("div", { cls: "caja personaje" }, sprite ? walker(sprite) : h("div", { cls: "retrato", title: "Entra en el juego con este personaje para ver su aspecto" }, pic ? h("img", { src: pic, alt: "" }) : "⚔"),
                h("div", null, h("h3", null, str(c.name, 30) + (house ? " " + house : "")),
                    h("p", null, `Nivel ${Number(c.level) || 1}${c.cls ? " · " + str(c.cls, 24) : ""}${c.race ? " · " + str(c.race, 20) : ""}`),
                    h("p", { cls: "fecha" }, [c.map ? str(c.map, 40) : "", c.seen ? "Jugado el " + day(c.seen) : ""].filter(Boolean).join(" · "))));
        })) : h("p", { cls: "sub" }, "Aún no tienes personajes. Entra en el juego y crea el primero: aparecerá aquí."),
        h("h2", null, "Mi colección de la tienda"),
        items.length || extra.length ? h("div", { cls: "chips", style: "justify-content:center" }, items.map(i => h("span", null, i.name)), extra.filter(id => !items.some(i => i.id === id)).map(id => h("span", null, nameOfGrant(id))))
            : h("p", { cls: "sub" }, h("a", { href: "#tienda" }, "Todavía no tienes nada. Visita la tienda.")),
        h("h2", null, "Mi código de jugador"),
        h("div", { cls: "caja", style: "max-width:520px;margin:0 auto" }, h("div", { cls: "codigo" }, uid), h("p", null, "Te lo pediremos si tienes un problema con una compra.")),
        h("div", { cls: "fila", style: "margin-top:30px" },
            h("button", { onclick: async () => {
                try { await identity("sendOobCode", { requestType: "PASSWORD_RESET", email: session.email }); toast("Te hemos enviado un enlace para cambiar la contraseña."); }
                catch (e) { toast(e.message); }
            } }, "Cambiar contraseña"),
            h("button", { onclick: logout }, "Cerrar sesión"))];
}

// ---------- Navegación ----------
let turn = 0;
async function route() {
    const [name, sub] = location.hash.slice(1).split("/");
    const page = pages[name] ? name : "inicio";
    const mine = ++turn;
    $("dialogo").hidden = true;
    $("nav").classList.remove("abierto");
    document.body.classList.toggle("dentro", page !== "inicio");
    for (const a of $("nav").querySelectorAll("a")) a.classList.toggle("on", a.getAttribute("href") === "#" + page);
    const app = $("app");
    let content;
    try { content = await pages[page](sub); }
    catch (e) { content = [title("Vaya"), h("p", { cls: "sub" }, e instanceof TypeError ? "No se pudo conectar. Comprueba tu conexión." : e.message), h("div", { cls: "fila" }, h("button", { onclick: route }, "Reintentar"))]; }
    if (mine !== turn) return;
    app.textContent = "";
    app.append(...[content].flat(Infinity).filter(Boolean));
}
$("menu").addEventListener("click", () => $("nav").classList.toggle("abierto"));
window.addEventListener("hashchange", () => { route(); window.scrollTo(0, 0); });
keep();
route();
})();
