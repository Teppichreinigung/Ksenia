import { isSupabaseConfigured, supabase } from "../supabase-config.js";

const button = document.querySelector("#password-request-button");
const emailInput = document.querySelector("#login-email");
const message = document.querySelector("#login-message");

button.disabled = !isSupabaseConfigured;
button.addEventListener("click", async () => {
  if (!emailInput.value.trim() || !emailInput.checkValidity()) {
    emailInput.reportValidity();
    return;
  }

  button.disabled = true;
  message.textContent = "";
  try {
    const redirectTo = new URL("admin.html?password_setup=1", window.location.href).href;
    const { error } = await supabase.auth.resetPasswordForEmail(emailInput.value.trim(), { redirectTo });
    if (error) throw error;
    message.textContent = "Falls das Konto existiert, wurde ein Passwort-Link angefordert. Prüfen Sie auch den Spam-Ordner.";
    message.dataset.state = "success";
  } catch (error) {
    console.error("Passwort-Link konnte nicht angefordert werden:", error);
    message.removeAttribute("data-state");
    message.textContent = error.message?.toLowerCase().includes("rate limit")
      ? "Zu viele E-Mails wurden angefordert. Bitte warten Sie, bevor Sie es erneut versuchen."
      : "Der Passwort-Link konnte nicht angefordert werden. Prüfen Sie die Supabase-E-Mail-Einstellungen.";
  } finally {
    button.disabled = !isSupabaseConfigured;
  }
});
