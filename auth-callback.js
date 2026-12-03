const query = new URLSearchParams(window.location.search);
const hash = new URLSearchParams(window.location.hash.slice(1));
const type = query.get("type") || hash.get("type");
const authErrorKeys = ["error", "error_code", "error_description"];
const hasAuthError = authErrorKeys.some((key) => query.has(key) || hash.has(key));
const isAuthCallback = query.get("password_setup") === "1"
  || ["invite", "recovery"].includes(type)
  || query.has("code")
  || query.has("token_hash")
  || hash.has("access_token");
const authErrorMessage = "Der E-Mail-Link ist abgelaufen oder ungültig. Bitte warten Sie wegen des E-Mail-Limits, bevor Sie einen neuen anfordern.";

if (hasAuthError) {
  sessionStorage.removeItem("ksenia-password-setup");
  if (window.location.pathname.endsWith("/") || window.location.pathname.endsWith("/index.html")) {
    const destination = new URL("admin.html?auth_error=1&v=20261203-3", window.location.href);
    destination.hash = "";
    window.location.replace(destination.href);
  } else {
    const showAuthError = () => {
      const message = document.querySelector("#login-message");
      if (!message) return;
      message.textContent = authErrorMessage;
      message.removeAttribute("data-state");
    };
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", showAuthError, { once: true });
    } else {
      showAuthError();
    }
  }
} else if (isAuthCallback) {
  sessionStorage.setItem("ksenia-password-setup", "1");
  if (window.location.pathname.endsWith("/") || window.location.pathname.endsWith("/index.html")) {
    const destination = new URL("admin.html", window.location.href);
    destination.search = window.location.search;
    destination.searchParams.set("password_setup", "1");
    destination.hash = window.location.hash;
    window.location.replace(destination.href);
  }
}const query = new URLSearchParams(window.location.search);
const hash = new URLSearchParams(window.location.hash.slice(1));
const type = query.get("type") || hash.get("type");
const hasAuthError = query.get("auth_error") === "1" || ["error", "error_code", "error_description"].some(
  (key) => query.has(key) || hash.has(key)
);
const isAuthCallback = query.get("password_setup") === "1" || ["invite", "recovery"].includes(type)
  || query.has("code")
  || query.has("token_hash")
  || hash.has("access_token");
const authErrorMessage = "Der E-Mail-Link konnte nicht bestätigt werden. Er kann abgelaufen oder bereits verwendet sein. Warten Sie wegen des E-Mail-Limits bitte, bevor Sie einen neuen anfordern.";

if (hasAuthError) {
  sessionStorage.removeItem("ksenia-password-setup");
  if (window.location.pathname.endsWith("/") || window.location.pathname.endsWith("/index.html")) {
    const destination = new URL("admin.html", window.location.href);
    destination.search = "?auth_error=1&v=20261203-2";
    destination.hash = "";
    window.location.replace(destination.href);
  } else {
    const showAuthError = () => {
      const message = document.querySelector("#login-message");
      if (!message) return;
      message.textContent = authErrorMessage;
      message.removeAttribute("data-state");
    };
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", showAuthError, { once: true });
    } else {
      showAuthError();
    }
  }
} else if (isAuthCallback) {
  sessionStorage.setItem("ksenia-password-setup", "1");
  if (window.location.pathname.endsWith("/") || window.location.pathname.endsWith("/index.html")) {
    const destination = new URL("admin.html", window.location.href);
    destination.search = window.location.search;
    destination.searchParams.set("password_setup", "1");
    destination.hash = window.location.hash;
    window.location.replace(destination.href);
  }
}
