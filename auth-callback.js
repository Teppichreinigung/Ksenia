const query = new URLSearchParams(window.location.search);
const hash = new URLSearchParams(window.location.hash.slice(1));
const type = query.get("type") || hash.get("type");
const hasAuthError = ["error", "error_code", "error_description"].some(
  (key) => query.has(key) || hash.has(key)
);
const isAuthCallback = query.get("password_setup") === "1" || ["invite", "recovery"].includes(type)
  || query.has("code")
  || query.has("token_hash")
  || hash.has("access_token");

if (hasAuthError) {
  sessionStorage.removeItem("ksenia-password-setup");
  if (window.location.pathname.endsWith("/") || window.location.pathname.endsWith("/index.html")) {
    const destination = new URL("admin.html", window.location.href);
    destination.search = "?auth_error=1";
    destination.hash = "";
    window.location.replace(destination.href);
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
