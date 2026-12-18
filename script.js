"use strict";

const ua = navigator.userAgent;

function detectBrowser() {
  let m;
  if ((m = ua.match(/(Firefox|FxiOS)\/([\d.]+)/))) {
    const name = m[1] === "FxiOS" ? "Firefox pour iOS" : /Android/.test(ua) ? "Firefox pour Android" : "Firefox";
    return { name, version: m[2], isFirefox: true };
  }
  if ((m = ua.match(/Edg\/([\d.]+)/))) return { name: "Edge", version: m[1], isFirefox: false };
  if ((m = ua.match(/(?:Chrome|CriOS)\/([\d.]+)/))) return { name: "Chrome/Chromium", version: m[1], isFirefox: false };
  if ((m = ua.match(/Version\/([\d.]+).*Safari/))) return { name: "Safari", version: m[1], isFirefox: false };
  return { name: "Inconnu", version: "", isFirefox: false };
}

function detectOS() {
  const p = ua;
  let m;
  if (/Windows NT 10\.0/.test(p)) return "Windows 10 ou 11 (Firefox ne les distingue pas)";
  if ((m = p.match(/Windows NT ([\d.]+)/))) return "Windows (NT " + m[1] + ")";
  if ((m = p.match(/Android ([\d.]+)/))) return "Android " + m[1];
  if ((m = p.match(/(?:iPhone )?OS ([\d_]+) like Mac OS X/))) return "iOS " + m[1].replace(/_/g, ".");
  if (/Mac OS X/.test(p)) return "macOS (version exacte masquée par le navigateur)";
  if (/CrOS/.test(p)) return "ChromeOS";
  if (/Ubuntu/.test(p)) return "Linux (Ubuntu)";
  if (/Fedora/.test(p)) return "Linux (Fedora)";
  if (/Linux|X11/.test(p)) return "Linux (distribution non détectable)";
  return navigator.platform || "Inconnu";
}

function detectArch() {
  if (/WOW64|Win64|x64|x86_64|amd64/i.test(ua)) return "64 bits";
  if (/aarch64|arm64/i.test(ua)) return "ARM 64 bits";
  if (/i[3-6]86|x86(?!_)/i.test(ua)) return "32 bits";
  return "non détectée";
}

function detectDisplayServer() {
  return /Linux|X11/.test(ua) && !/Android/.test(ua) ? "non détectable (X11 ou Wayland)" : null;
}

function detectWebGL() {
  try {
    const gl = document.createElement("canvas").getContext("webgl");
    if (!gl) return "indisponible";
    const ext = gl.getExtension("WEBGL_debug_renderer_info");
    return ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
  } catch (e) {
    return "indisponible";
  }
}

// Déduit le canal en comparant la version majeure à celles publiées par Mozilla.
async function detectChannel(version) {
  const major = parseInt(version, 10);
  try {
    const r = await fetch("https://product-details.mozilla.org/1.0/firefox_versions.json", { signal: AbortSignal.timeout(4000) });
    const v = await r.json();
    const maj = s => parseInt(s, 10);
    if (v.FIREFOX_NIGHTLY && major === maj(v.FIREFOX_NIGHTLY)) return "Nightly (déduit)";
    if (v.FIREFOX_AURORA && major === maj(v.FIREFOX_AURORA)) return "Developer Edition/Aurora (déduit)";
    if (major === maj(v.LATEST_FIREFOX_DEVEL_VERSION)) return "Beta ou Developer Edition (déduit)";
    if (major === maj(v.LATEST_FIREFOX_VERSION)) return "Release (déduit)";
    if ([v.FIREFOX_ESR, v.FIREFOX_ESR115, v.FIREFOX_ESR_NEXT].some(e => e && major === maj(e))) return "ESR (déduit)";
    if (major > maj(v.FIREFOX_NIGHTLY)) return "version plus récente que Nightly (build personnalisé ?)";
    return "version obsolète (plus ancienne que la Release actuelle)";
  } catch (e) {
    return null; // hors ligne, bloqué par une extension, etc.
  }
}

async function collect() {
  const b = detectBrowser();
  const rows = [];
  const warnings = [];
  const add = (label, value) => { if (value !== null && value !== undefined && value !== "") rows.push([label, String(value)]); };

  add("Navigateur", b.name + (b.version ? " " + b.version : ""));
  if (b.isFirefox && b.name !== "Firefox pour iOS") add("Canal", await detectChannel(b.version));
  add("Système d’exploitation", detectOS());
  add("Architecture", detectArch());
  add("Langue du navigateur", navigator.languages ? navigator.languages.join(", ") : navigator.language);
  add("Locale des formats (Intl)", Intl.DateTimeFormat().resolvedOptions().locale);
  add("Processeur (cœurs logiques)", navigator.hardwareConcurrency);
  add("Écran", `${screen.width}×${screen.height} (zoom/échelle ${window.devicePixelRatio})`);
  add("Fenêtre", `${window.innerWidth}×${window.innerHeight}`);
  add("Rendu graphique (WebGL)", detectWebGL());
  add("Cookies activés", navigator.cookieEnabled ? "oui" : "non");
  add("Ne pas me suivre (DNT)", navigator.doNotTrack === "1" ? "activé" : "désactivé");
  add("Thème du système", matchMedia("(prefers-color-scheme: dark)").matches ? "sombre" : "clair");
  add("Fuseau horaire", Intl.DateTimeFormat().resolvedOptions().timeZone);
  add("Agent utilisateur", ua);

  if (!b.isFirefox) warnings.push("Vous n’utilisez pas Firefox dans ce navigateur&nbsp;: ouvrez cette page dans Firefox pour obtenir la configuration concernée.");
  if (b.isFirefox) {
    warnings.push("Pour des raisons de vie privée, Firefox masque la version précise de l’OS. Le canal est déduit de la version&nbsp;: Beta et Developer Edition ne se distinguent pas, et une version Release peut être une ESR de même numéro. Précisez-le si c’est pertinent.");
  }
  // Heuristique : resistFingerprinting force le fuseau UTC et 2 cœurs
  if (b.isFirefox && navigator.hardwareConcurrency === 2 && Intl.DateTimeFormat().resolvedOptions().timeZone === "UTC") {
    warnings.push("Votre navigateur semble protéger contre le « fingerprinting » (privacy.resistFingerprinting)&nbsp;: certaines valeurs peuvent être fausses.");
  }
  return { rows, warnings };
}

function formatText(rows) {
  const w = Math.max(...rows.map(r => r[0].length));
  return rows.map(([k, v]) => `${k.padEnd(w)} : ${v}`).join("\n");
}

function formatBBCode(rows) {
  return "[b]Ma configuration[/b]\n[list]\n" + rows.map(([k, v]) => `[*][b]${k}[/b] : ${v}`).join("\n") + "\n[/list]";
}

(async function main() {
  const { rows, warnings } = await collect();
  const table = document.getElementById("infos");
  rows.forEach(([k, v]) => {
    const tr = table.insertRow();
    const th = document.createElement("th");
    th.textContent = k;
    tr.appendChild(th);
    tr.insertCell().textContent = v;
  });
  const w = document.getElementById("warnings");
  warnings.forEach(html => { const d = document.createElement("div"); d.className = "warn"; d.innerHTML = html; w.appendChild(d); });

  const out = document.getElementById("output");
  const tabs = { bbcode: document.getElementById("tab-bbcode"), text: document.getElementById("tab-text") };
  let mode = "bbcode";
  function render() {
    out.value = mode === "bbcode" ? formatBBCode(rows) : formatText(rows);
    for (const k in tabs) tabs[k].setAttribute("aria-selected", String(k === mode));
  }
  tabs.bbcode.onclick = () => { mode = "bbcode"; render(); };
  tabs.text.onclick = () => { mode = "text"; render(); };
  render();

  const status = document.getElementById("copied");
  document.getElementById("copy").onclick = async () => {
    try {
      await navigator.clipboard.writeText(out.value);
    } catch (e) {
      out.select();
      document.execCommand("copy");
    }
    status.textContent = "Copié ✔";
    setTimeout(() => (status.textContent = ""), 2500);
  };
})();
