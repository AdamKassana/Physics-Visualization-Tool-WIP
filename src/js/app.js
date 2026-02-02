import { setupSimulationsPage } from "./ui/simPage.js";

// Basic client-side routes → element IDs.
const routes = {
  home: "page-home",
  simulations: "page-simulations",
  upload: "page-upload",
  "my-data": "page-my-data",
  about: "page-about",
};

let simPageInitialized = false;
let currentRoute = "home";

const SESSION_KEY = "tk_session_v1";

// Load/store small session patches (e.g., last route).
function loadSession() {
  try {
    const raw = window.localStorage.getItem(SESSION_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch (err) {
    console.warn("[TrentKinetix] Session load failed:", err);
    return {};
  }
}

function saveSession(patch) {
  try {
    const prev = loadSession();
    const next = { ...prev, ...patch };
    window.localStorage.setItem(SESSION_KEY, JSON.stringify(next));
  } catch (err) {
    console.warn("[TrentKinetix] Session save failed:", err);
  }
}

// Hash → route parsing.
function parseHash() {
  const raw = window.location.hash.replace(/^#/, "").trim();
  if (!raw) return null;
  const route = raw.split("/")[0];
  return routes[route] ? route : null;
}

function updateHash(route) {
  if (!routes[route]) route = "home";
  const target = "#" + route;
  if (window.location.hash !== target) {
    window.location.hash = target;
  }
}

// Show the correct page container.
function showPage(route) {
  const pageId = routes[route] || routes.home;
  currentRoute = route;

  document.querySelectorAll(".page").forEach((p) => {
    p.classList.toggle("active", p.id === pageId);
  });

  // Sim page only needs its wiring done once.
  if (route === "simulations" && !simPageInitialized) {
    setupSimulationsPage();
    simPageInitialized = true;
  }
}

// Unified navigation entry.
function navigate(route, { skipHash = false } = {}) {
  if (!routes[route]) route = "home";
  if (!skipHash) updateHash(route);

  showPage(route);
  saveSession({ lastRoute: route });
}

// Demo auth state (placeholder for real backend integration).
let currentUser = null;

function loadAuthState() {
  try {
    const stored = localStorage.getItem("tk-auth");
    if (stored) currentUser = JSON.parse(stored);
  } catch (e) {
    console.warn("Auth load failed:", e);
  }
}

function saveAuthState() {
  try {
    localStorage.setItem("tk-auth", JSON.stringify(currentUser));
  } catch (e) {
    console.warn("Auth save failed:", e);
  }
}

// Update header to reflect signed-in state.
function updateAuthUI() {
  const userInfo = document.getElementById("user-info");
  const loginBtn = document.getElementById("login-btn");
  const logoutBtn = document.getElementById("logout-btn");

  if (currentUser?.email) {
    if (userInfo) userInfo.textContent = `Signed in as ${currentUser.email}`;
    loginBtn?.classList.add("hidden");
    logoutBtn?.classList.remove("hidden");
  } else {
    if (userInfo) userInfo.textContent = "Not signed in";
    loginBtn?.classList.remove("hidden");
    logoutBtn?.classList.add("hidden");
  }
}

// Minimal demo login/logout wiring.
function setupAuth() {
  loadAuthState();
  updateAuthUI();

  const loginBtn = document.getElementById("login-btn");
  const logoutBtn = document.getElementById("logout-btn");

  loginBtn?.addEventListener("click", () => {
    currentUser = { email: "student@trentu.ca" };
    saveAuthState();
    updateAuthUI();
  });

  logoutBtn?.addEventListener("click", () => {
    currentUser = null;
    saveAuthState();
    updateAuthUI();
  });
}

// Router click handler (elements with data-route).
function handleRouteClick(e) {
  e.preventDefault();
  const route = e.currentTarget.dataset.route;
  if (route) navigate(route);
}

document.addEventListener("DOMContentLoaded", () => {
  document
    .querySelectorAll("[data-route]")
    .forEach((el) => el.addEventListener("click", handleRouteClick));

  setupAuth();

  // Initial route selection (hash > session > fallback).
  const fromHash = parseHash();
  if (fromHash) {
    navigate(fromHash, { skipHash: true });
  } else {
    const last = loadSession().lastRoute;
    navigate(last && routes[last] ? last : "home");
  }
});

// Sync on hash changes (back/forward navigation).
window.addEventListener("hashchange", () => {
  const route = parseHash() || "home";
  navigate(route, { skipHash: true });
});
