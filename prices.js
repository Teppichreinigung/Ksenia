import { isSupabaseConfigured, supabase } from "./supabase-config.js";

if (isSupabaseConfigured) {
  const { data: settings, error } = await supabase
    .from("site_settings")
    .select("house_rate_cents,carpet_rate_cents,travel_fee_cents")
    .eq("id", true)
    .maybeSingle();

  if (error) {
    console.error("Preise konnten nicht aktualisiert werden:", error);
  } else if (settings) {
    const prices = {
      houseRateCents: settings.house_rate_cents,
      carpetRateCents: settings.carpet_rate_cents,
      travelFeeCents: settings.travel_fee_cents
    };
    document.querySelectorAll("[data-price-key]").forEach((element) => {
      const cents = prices[element.dataset.priceKey];
      if (Number.isInteger(cents)) {
        element.textContent = new Intl.NumberFormat("de-DE", {
          minimumFractionDigits: cents % 100 === 0 ? 0 : 2,
          maximumFractionDigits: 2
        }).format(cents / 100);
      }
    });
  }
}
