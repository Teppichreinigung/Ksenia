import { isSupabaseConfigured, supabase } from "../supabase-config.js";

const message = document.querySelector("#countdown-message");
const values = {
  days: document.querySelector("#countdown-days"),
  hours: document.querySelector("#countdown-hours"),
  minutes: document.querySelector("#countdown-minutes"),
  seconds: document.querySelector("#countdown-seconds")
};

if (!isSupabaseConfigured) {
  message.textContent = "Der Countdown wird nach der Supabase-Einrichtung verfügbar sein.";
} else {
  try {
    const { data, error } = await supabase
      .from("site_settings")
      .select("release_at")
      .eq("id", true)
      .single();
    if (error) throw error;
    const releaseAt = data?.release_at ? new Date(data.release_at) : null;
    if (!releaseAt) throw new Error("Es wurde kein Veröffentlichungszeitpunkt gespeichert.");

    const updateCountdown = () => {
      const remaining = releaseAt.getTime() - Date.now();
      if (remaining <= 0) {
        window.location.replace(new URL("../index.html", window.location.href));
        return;
      }

      const seconds = Math.floor(remaining / 1000);
      values.days.textContent = String(Math.floor(seconds / 86400));
      values.hours.textContent = String(Math.floor((seconds % 86400) / 3600)).padStart(2, "0");
      values.minutes.textContent = String(Math.floor((seconds % 3600) / 60)).padStart(2, "0");
      values.seconds.textContent = String(seconds % 60).padStart(2, "0");
    };

    updateCountdown();
    window.setInterval(updateCountdown, 1000);
  } catch (error) {
    console.error("Countdown konnte nicht geladen werden:", error);
    message.textContent = "Der Startzeitpunkt konnte nicht geladen werden. Bitte versuchen Sie es später erneut.";
  }
}
