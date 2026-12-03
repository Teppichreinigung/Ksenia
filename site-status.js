import { isSupabaseConfigured, supabase } from "./supabase-config.js";

const pathname = window.location.pathname.toLowerCase();
const isAdminRoute = pathname.includes("/admin/");
const isMaintenanceRoute = pathname.includes("/wartung/");
const isCountdownRoute = pathname.includes("/countdown/");

function applySiteMode(settings) {
  const specialRoute = isMaintenanceRoute || isCountdownRoute;
  const siteRoot = new URL(specialRoute ? "../" : "./", window.location.href);
  const countdownActive = settings.mode === "countdown" && Date.now() < new Date(settings.release_at).getTime();

  if (settings.mode === "maintenance" && !isMaintenanceRoute) {
    window.location.replace(new URL("wartung/index.html", siteRoot));
  } else if (countdownActive && !isCountdownRoute) {
    window.location.replace(new URL("countdown/index.html", siteRoot));
  } else if (specialRoute && !countdownActive && settings.mode !== "maintenance") {
    window.location.replace(new URL("index.html", siteRoot));
  } else if (settings.mode === "maintenance" && isCountdownRoute) {
    window.location.replace(new URL("wartung/index.html", siteRoot));
  }
}

if (isSupabaseConfigured && !isAdminRoute) {
  const { data: settings, error } = await supabase
    .from("site_settings")
    .select("mode,release_at")
    .eq("id", true)
    .maybeSingle();

  if (error) {
    console.error("Website-Status konnte nicht geladen werden:", error);
  } else if (settings) {
    applySiteMode(settings);
  }

  supabase
    .channel("public-site-settings")
    .on("postgres_changes", { event: "UPDATE", schema: "public", table: "site_settings" }, (payload) => {
      applySiteMode(payload.new);
    })
    .subscribe();
}
