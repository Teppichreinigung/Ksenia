import { isSupabaseConfigured, supabase } from "../supabase-config.js";

const loginPanel = document.querySelector("#login-panel");
const loginForm = document.querySelector("#login-form");
const loginEmail = document.querySelector("#login-email");
const loginPassword = document.querySelector("#login-password");
const loginButton = document.querySelector("#login-button");
const logoutButton = document.querySelector("#logout-button");
const loginMessage = document.querySelector("#login-message");
const passwordResetForm = document.querySelector("#password-reset-form");
const dashboard = document.querySelector("#dashboard");
const signedInUser = document.querySelector("#signed-in-user");
const bookingList = document.querySelector("#booking-list");
const requestCount = document.querySelector("#request-count");
const pricesForm = document.querySelector("#prices-form");
const pricesMessage = document.querySelector("#prices-message");
const siteForm = document.querySelector("#site-form");
const siteMessage = document.querySelector("#site-message");
const userForm = document.querySelector("#user-form");
const usersMessage = document.querySelector("#users-message");
const userList = document.querySelector("#user-list");
const dashboardLogout = document.querySelector("#dashboard-logout");
const calendarDateInput = document.querySelector("#admin-calendar-date");
const calendarSlots = document.querySelector("#admin-calendar-slots");
const calendarMessage = document.querySelector("#calendar-message");
const customerSearchForm = document.querySelector("#customer-search-form");
const customerSearchInput = document.querySelector("#customer-search");
const customerSearchMessage = document.querySelector("#customer-search-message");
const customerResults = document.querySelector("#customer-results");
const times = ["09:00", "10:00", "11:00", "12:00", "13:00", "14:00", "15:00", "16:00", "17:00"];
const isManagerPortal = new URLSearchParams(window.location.search).get("portal") === "manager";
const statusNames = {
  new: "Neu",
  confirmed: "Bestätigt",
  completed: "Erledigt",
  declined: "Abgelehnt",
  cancelled: "Storniert"
};

let currentRole = "";
let unsubscribeBookings = null;
let calendarChannel = null;
let calendarRequest = 0;

if (isManagerPortal) {
  document.title = "Teamverwaltung – Ksenia Teppich- & Hausreinigung";
  document.querySelector("#portal-heading").textContent = "Teamverwaltung";
  document.querySelector("#portal-description").textContent = "Termine, Kundendaten, Verfügbarkeiten und Preise verwalten.";
  document.querySelector("#login-title").textContent = "Team-Anmeldung";
  document.querySelector("#login-instructions").textContent = "Melden Sie sich mit dem Zugang an, den Sie per Einladungs-E-Mail erhalten haben.";
  document.querySelector("#login-note").textContent = "Falls Sie Ihr Passwort vergessen haben, kann der Inhaber einen neuen Link an Ihre E-Mail-Adresse senden.";
  document.querySelector(".brand-descriptor").textContent = "Teamverwaltung";
}

function showMessage(element, message, state = "") {
  element.textContent = message;
  if (state) element.dataset.state = state;
  else element.removeAttribute("data-state");
}

function money(cents) {
  return new Intl.NumberFormat("de-DE", { style: "currency", currency: "EUR" }).format(cents / 100);
}

function localDateKey(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function dateLabel(date, time) {
  const parsed = new Date(`${date}T12:00:00`);
  const formatted = new Intl.DateTimeFormat("de-DE", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric"
  }).format(parsed);
  return `${formatted} · ${time.slice(0, 5)} Uhr`;
}

function makeElement(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}

function amountToCents(value) {
  const amount = Number(value);
  if (!Number.isFinite(amount) || amount < 0 || amount > 1000) {
    throw new Error("Bitte geben Sie einen Betrag zwischen 0 und 1.000 Euro ein.");
  }
  return Math.round(amount * 100);
}

function localDateTimeValue(value) {
  const date = new Date(value);
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 16);
}

function renderMetrics(bookings) {
  document.querySelector("#open-count").textContent = String(
    bookings.filter((booking) => booking.status === "new").length
  );
  document.querySelector("#confirmed-count").textContent = String(
    bookings.filter((booking) => booking.status === "confirmed").length
  );
  const income = bookings
    .filter((booking) => booking.status === "completed")
    .reduce((total, booking) => total + booking.amount_cents, 0);
  document.querySelector("#income-total").textContent = money(income);
}

async function updateBookingStatus(booking, nextStatus) {
  const { error } = await supabase.rpc("update_booking_status", {
    p_request_id: booking.id,
    p_status: nextStatus
  });
  if (error) {
    if (error.code === "23505") throw new Error("Diese Uhrzeit ist inzwischen anderweitig belegt.");
    throw error;
  }
}

function renderBookingCard(booking) {
  const card = makeElement("article", "booking-card");
  const heading = makeElement("div", "booking-card-heading");
  const title = makeElement("h3", "", booking.customer_name || "Unbenannte Anfrage");
  const status = makeElement(
    "span",
    `booking-status status-${booking.status}`,
    statusNames[booking.status] || booking.status
  );
  heading.append(title, status);
  card.append(heading);

  card.append(
    makeElement("p", "booking-date", dateLabel(booking.requested_date, booking.requested_time)),
    makeElement("p", "booking-service", booking.service || "")
  );
  const contact = makeElement("div", "booking-contact");
  const email = makeElement("a", "", booking.email || "");
  email.href = `mailto:${encodeURIComponent(booking.email || "")}`;
  contact.append(email);
  if (booking.phone) {
    const phone = makeElement("a", "", booking.phone);
    phone.href = `tel:${booking.phone.replace(/[^\d+]/g, "")}`;
    contact.append(phone);
  }
  card.append(contact);
  card.append(makeElement("p", "booking-address", `${booking.street_address}, ${booking.postal_city}`));
  if (booking.notes) card.append(makeElement("p", "booking-notes", booking.notes));

  const actions = makeElement("div", "booking-actions");
  const statusLabel = makeElement("label", "booking-status-control", "Status");
  const statusSelect = document.createElement("select");
  statusSelect.setAttribute("aria-label", `Status für ${booking.customer_name || "Anfrage"}`);
  Object.entries(statusNames).forEach(([value, label]) => {
    const option = document.createElement("option");
    option.value = value;
    option.textContent = label;
    option.selected = value === booking.status;
    statusSelect.append(option);
  });
  statusSelect.addEventListener("change", async () => {
    const previousStatus = booking.status;
    statusSelect.disabled = true;
    try {
      await updateBookingStatus(booking, statusSelect.value);
      showMessage(cardMessage, "Status gespeichert.", "success");
    } catch (error) {
      console.error("Terminstatus konnte nicht gespeichert werden:", error);
      statusSelect.value = previousStatus;
      showMessage(cardMessage, error.message || "Status konnte nicht gespeichert werden.");
    } finally {
      statusSelect.disabled = false;
    }
  });
  statusLabel.append(statusSelect);

  const amountLabel = makeElement("label", "booking-amount-control", "Tatsächlicher Betrag (€)");
  const amountInput = document.createElement("input");
  amountInput.type = "number";
  amountInput.min = "0";
  amountInput.max = "1000";
  amountInput.step = "0.01";
  amountInput.value = (booking.amount_cents / 100).toFixed(2);
  amountInput.setAttribute("aria-label", `Tatsächlicher Betrag für ${booking.customer_name || "Anfrage"}`);
  amountLabel.append(amountInput);
  const saveAmount = makeElement("button", "button button-secondary booking-save", "Betrag speichern");
  saveAmount.type = "button";
  saveAmount.addEventListener("click", async () => {
    saveAmount.disabled = true;
    try {
      const { error } = await supabase.rpc("update_booking_amount", {
        p_request_id: booking.id,
        p_amount_cents: amountToCents(amountInput.value)
      });
      if (error) throw error;
      showMessage(cardMessage, "Betrag gespeichert.", "success");
    } catch (error) {
      console.error("Betrag konnte nicht gespeichert werden:", error);
      showMessage(cardMessage, error.message || "Betrag konnte nicht gespeichert werden.");
    } finally {
      saveAmount.disabled = false;
    }
  });
  const cardMessage = makeElement("p", "admin-message booking-card-message");
  actions.append(statusLabel, amountLabel, saveAmount);
  card.append(actions, cardMessage);
  return card;
}

function renderBookings(bookings) {
  bookingList.replaceChildren();
  requestCount.textContent = bookings.length
    ? `${bookings.length} ${bookings.length === 1 ? "Anfrage" : "Anfragen"}`
    : "Noch keine Anfragen";
  renderMetrics(bookings);
  if (!bookings.length) {
    bookingList.append(makeElement("p", "admin-empty", "Neue Terminanfragen erscheinen hier."));
    return;
  }
  bookings.forEach((booking) => bookingList.append(renderBookingCard(booking)));
}

function subscribeToBookings() {
  if (unsubscribeBookings) void supabase.removeChannel(unsubscribeBookings);
  unsubscribeBookings = supabase
    .channel("admin-booking-requests")
    .on("postgres_changes", { event: "*", schema: "public", table: "booking_requests" }, () => {
      void loadBookings();
    })
    .subscribe();
  void loadBookings();
}

async function loadBookings() {
  const { data, error } = await supabase
    .from("booking_requests")
    .select("*")
    .order("created_at", { ascending: false });
  if (error) {
    console.error("Anfragen konnten nicht geladen werden:", error);
    bookingList.replaceChildren(makeElement("p", "admin-message", "Die Anfragen konnten nicht geladen werden."));
    return;
  }
  renderBookings(data);
}

async function loadSettings() {
  const { data, error } = await supabase.from("site_settings").select("*").eq("id", true).single();
  if (error) throw error;
  document.querySelector("#house-rate").value = (data.house_rate_cents / 100).toFixed(2);
  document.querySelector("#carpet-rate").value = (data.carpet_rate_cents / 100).toFixed(2);
  document.querySelector("#travel-fee").value = (data.travel_fee_cents / 100).toFixed(2);
  document.querySelector("#site-mode").value = data.mode;
  document.querySelector("#release-at").value = localDateTimeValue(data.release_at);
}

async function loadManagers() {
  const { data, error } = await supabase
    .from("admin_users")
    .select("user_id,email,role,disabled,created_at")
    .eq("role", "manager")
    .order("created_at", { ascending: true });
  if (error) throw error;
  userList.replaceChildren();
  data.forEach((manager) => {
    const item = makeElement("li", "admin-user");
    const details = makeElement("div");
    details.append(
      makeElement("strong", "", manager.email),
      makeElement("p", manager.disabled ? "customer-blocked" : "", manager.disabled ? "Zugang gesperrt" : "Zugang aktiv")
    );
    const actions = makeElement("div", "admin-user-actions");
    const accessButton = makeElement(
      "button",
      "button button-secondary",
      manager.disabled ? "Zugang freigeben" : "Zugang sperren"
    );
    accessButton.type = "button";
    accessButton.addEventListener("click", async () => {
      const nextState = !manager.disabled;
      const confirmation = nextState
        ? `Den Zugang von ${manager.email} sperren?`
        : `Den Zugang von ${manager.email} wieder freigeben?`;
      if (!window.confirm(confirmation)) return;
      accessButton.disabled = true;
      try {
        const { error: updateError } = await supabase
          .from("admin_users")
          .update({ disabled: nextState })
          .eq("user_id", manager.user_id)
          .eq("role", "manager");
        if (updateError) throw updateError;
        showMessage(usersMessage, nextState ? "Der Verwaltungszugang wurde gesperrt." : "Der Verwaltungszugang wurde wieder freigegeben.", "success");
        await loadManagers();
      } catch (error) {
        console.error("Zugriffsstatus konnte nicht gespeichert werden:", error);
        showMessage(usersMessage, "Der Zugriffsstatus konnte nicht geändert werden.");
        accessButton.disabled = false;
      }
    });
    const resetButton = makeElement("button", "button button-secondary", "Passwort-Link senden");
    resetButton.type = "button";
    resetButton.addEventListener("click", async () => {
      if (!window.confirm(`Einen Passwort-Link an ${manager.email} senden?`)) return;
      resetButton.disabled = true;
      try {
        const redirectTo = new URL("../admin/?portal=manager", window.location.href).href;
        const { error: resetError } = await supabase.auth.resetPasswordForEmail(manager.email, { redirectTo });
        if (resetError) throw resetError;
        showMessage(usersMessage, `Ein Passwort-Link wurde an ${manager.email} gesendet.`, "success");
      } catch (error) {
        console.error("Passwort-Link konnte nicht gesendet werden:", error);
        showMessage(usersMessage, "Der Passwort-Link konnte nicht gesendet werden. Prüfen Sie die Auth-E-Mail-Einstellungen.");
      } finally {
        resetButton.disabled = false;
      }
    });
    actions.append(accessButton, resetButton);
    item.append(details, actions);
    userList.append(item);
  });
  if (!data.length) userList.append(makeElement("li", "admin-empty", "Noch keine weiteren Zugänge."));
}

function renderCustomers(customers) {
  customerResults.replaceChildren();
  if (!customers.length) {
    customerResults.append(makeElement("p", "admin-empty", "Keine passenden Kundinnen oder Kunden gefunden."));
    return;
  }

  customers.forEach((customer) => {
    const card = makeElement("article", "customer-result");
    const heading = makeElement("div", "customer-result-heading");
    const name = makeElement("h3", "", `${customer.first_name} ${customer.last_name}`.trim());
    const number = makeElement("span", "customer-number", `K${String(customer.customer_number).padStart(6, "0")}`);
    heading.append(name, number);
    card.append(heading);
    if (customer.is_blocked) {
      card.append(makeElement("p", "customer-blocked", "Für neue Anfragen gesperrt."));
    }
    card.append(
      makeElement("p", "", customer.email),
      makeElement("p", "", customer.phone || "Keine Telefonnummer hinterlegt"),
      makeElement("p", "", `${customer.street_address}${customer.street_address ? ", " : ""}${customer.postal_city}`)
    );

    const toggleButton = makeElement(
      "button",
      "button button-secondary",
      customer.is_blocked ? "Neue Anfragen freigeben" : "Für neue Anfragen sperren"
    );
    toggleButton.type = "button";
    toggleButton.addEventListener("click", async () => {
      const nextState = !customer.is_blocked;
      toggleButton.disabled = true;
      try {
        const { error } = await supabase
          .from("customers")
          .update({ is_blocked: nextState })
          .eq("id", customer.id);
        if (error) throw error;
        showMessage(customerSearchMessage, nextState
          ? "Der Kundendatensatz ist für neue Anfragen gesperrt."
          : "Neue Anfragen für diesen Kundendatensatz sind wieder möglich.", "success");
        await searchCustomers();
      } catch (error) {
        console.error("Kundensperre konnte nicht aktualisiert werden:", error);
        showMessage(customerSearchMessage, "Die Kundensperre konnte nicht geändert werden.");
        toggleButton.disabled = false;
      }
    });
    card.append(toggleButton);
    customerResults.append(card);
  });
}

async function searchCustomers() {
  const searchTerm = customerSearchInput.value.trim();
  if (!searchTerm) {
    customerResults.replaceChildren();
    showMessage(customerSearchMessage, "");
    return;
  }

  showMessage(customerSearchMessage, "");
  customerResults.replaceChildren(makeElement("p", "admin-empty", "Kundendaten werden gesucht …"));
  let query = supabase
    .from("customers")
    .select("id,customer_number,first_name,last_name,email,phone,street_address,postal_city,is_blocked")
    .order("last_name", { ascending: true })
    .limit(50);
  const customerNumberQuery = searchTerm.replace(/^K/i, "");
  if (/^\d+$/.test(customerNumberQuery)) {
    query = query.eq("customer_number", Number(customerNumberQuery));
  } else {
    query = query.ilike("last_name", `%${searchTerm}%`);
  }
  const { data, error } = await query;
  if (error) {
    console.error("Kundensuche fehlgeschlagen:", error);
    customerResults.replaceChildren();
    showMessage(customerSearchMessage, "Die Kundensuche ist fehlgeschlagen. Prüfen Sie die Datenbankmigration.");
    return;
  }
  renderCustomers(data);
}

async function loadCalendarSlots() {
  const date = calendarDateInput.value;
  if (!date || !currentRole) return;
  const request = ++calendarRequest;
  calendarSlots.replaceChildren(makeElement("p", "admin-empty", "Kalender wird geladen …"));
  const { data: slots, error: slotsError } = await supabase
    .from("calendar_slots")
    .select("slot_time,kind")
    .eq("slot_date", date);
  if (slotsError) {
    console.error("Kalenderzeiten konnten nicht geladen werden:", slotsError);
    showMessage(calendarMessage, "Die Kalenderzeiten konnten nicht geladen werden.");
    return;
  }
  if (request !== calendarRequest) return;

  const hasConfirmed = slots.some((slot) => slot.kind === "confirmed");
  let bookingNames = new Map();
  if (hasConfirmed) {
    const { data: bookings, error: bookingsError } = await supabase
      .from("booking_requests")
      .select("requested_time,customer_name")
      .eq("requested_date", date)
      .eq("status", "confirmed");
    if (bookingsError) {
      console.error("Bestätigte Kundentermine konnten nicht geladen werden:", bookingsError);
      showMessage(calendarMessage, "Termine wurden geladen, aber Kundennamen konnten nicht geladen werden.");
    } else {
      bookingNames = new Map(bookings.map((booking) => [booking.requested_time.slice(0, 5), booking.customer_name]));
    }
  }
  if (request !== calendarRequest) return;

  const byTime = new Map(slots.map((slot) => [slot.slot_time.slice(0, 5), slot]));
  calendarSlots.replaceChildren();
  times.forEach((time) => {
    const slot = byTime.get(time);
    const row = makeElement("div", `admin-calendar-slot${slot ? " unavailable" : ""}`);
    const label = makeElement("span", "", time);
    let buttonText = "Sperren";
    if (slot?.kind === "blocked") buttonText = "Freigeben";
    if (slot?.kind === "confirmed") {
      label.textContent = `${time} · ${bookingNames.get(time) || "Bestätigter Termin"}`;
      buttonText = "Bestätigt";
    }
    row.append(label);
    const action = makeElement("button", "button button-secondary", buttonText);
    action.type = "button";
    action.disabled = slot?.kind === "confirmed";
    action.addEventListener("click", async () => {
      action.disabled = true;
      showMessage(calendarMessage, "");
      const { error: changeError } = await supabase.rpc("set_calendar_block", {
        p_date: date,
        p_time: `${time}:00`,
        p_blocked: !slot
      });
      if (changeError) {
        console.error("Kalendersperre konnte nicht aktualisiert werden:", changeError);
        showMessage(calendarMessage, changeError.code === "23505"
          ? "Für diese Zeit ist bereits ein bestätigter Termin eingetragen."
          : "Die Verfügbarkeit konnte nicht geändert werden.");
        action.disabled = false;
        return;
      }
      showMessage(calendarMessage, !slot ? "Zeit wurde gesperrt." : "Zeit ist wieder verfügbar.", "success");
      await loadCalendarSlots();
    });
    row.append(action);
    calendarSlots.append(row);
  });
}

async function handleAuthChange(user, authEvent = "") {
  if (unsubscribeBookings) {
    await supabase.removeChannel(unsubscribeBookings);
    unsubscribeBookings = null;
  }
  if (calendarChannel) {
    await supabase.removeChannel(calendarChannel);
    calendarChannel = null;
  }
  dashboard.hidden = true;
  loginPanel.hidden = false;
  loginForm.hidden = false;
  passwordResetForm.hidden = true;
  logoutButton.hidden = !user;

  if (authEvent === "PASSWORD_RECOVERY" && user) {
    loginForm.hidden = true;
    passwordResetForm.hidden = false;
    logoutButton.hidden = true;
    showMessage(loginMessage, "Legen Sie ein neues Passwort mit mindestens 10 Zeichen fest.");
    return;
  }

  if (!user) {
    currentRole = "";
    showMessage(loginMessage, "");
    return;
  }

  const { data: roleRecord, error } = await supabase
    .from("admin_users")
    .select("role,email,disabled")
    .eq("user_id", user.id)
    .maybeSingle();
  if (error) {
    console.error("Benutzerberechtigung konnte nicht geprüft werden:", error);
    showMessage(loginMessage, "Der Zugang konnte nicht geprüft werden. Prüfen Sie die Supabase-Konfiguration.");
    return;
  }
  if (!roleRecord || roleRecord.disabled || !["owner", "manager"].includes(roleRecord.role)) {
    showMessage(loginMessage, "Dieses Konto ist nicht für die Verwaltung freigeschaltet.");
    return;
  }
  if (isManagerPortal ? !["owner", "manager"].includes(roleRecord.role) : roleRecord.role !== "owner") {
    showMessage(loginMessage, isManagerPortal
      ? "Dieses Konto ist nicht für die Teamverwaltung freigeschaltet."
      : "Der Inhaberbereich ist nur mit dem Super-Admin-Konto erreichbar.");
    return;
  }

  currentRole = roleRecord.role;
  loginPanel.hidden = true;
  dashboard.hidden = false;
  signedInUser.textContent = `${roleRecord.email} · ${currentRole === "owner" ? "Inhaber" : "Teamzugang"}`;
  document.querySelectorAll(".owner-only").forEach((section) => {
    section.hidden = currentRole !== "owner";
  });
  calendarDateInput.value = localDateKey(new Date());

  try {
    await loadSettings();
    subscribeToBookings();
    calendarChannel = supabase
      .channel("admin-calendar-slots")
      .on("postgres_changes", { event: "*", schema: "public", table: "calendar_slots" }, () => {
        void loadCalendarSlots();
      })
      .subscribe();
    await loadCalendarSlots();
    if (currentRole === "owner") await loadManagers();
  } catch (settingsError) {
    console.error("Verwaltung konnte nicht geladen werden:", settingsError);
    showMessage(loginMessage, "Die Verwaltung konnte nicht geladen werden. Prüfen Sie die Datenbankmigration.");
    dashboard.hidden = true;
    loginPanel.hidden = false;
  }
}

loginForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!isSupabaseConfigured) return;
  loginButton.disabled = true;
  showMessage(loginMessage, "");
  const { error } = await supabase.auth.signInWithPassword({
    email: loginEmail.value.trim(),
    password: loginPassword.value
  });
  loginButton.disabled = false;
  if (error) {
    console.error("Admin-Anmeldung fehlgeschlagen:", error);
    showMessage(loginMessage, "Anmeldung nicht möglich. Prüfen Sie E-Mail-Adresse und Passwort.");
  }
});

passwordResetForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const passwordInput = document.querySelector("#new-password");
  if (passwordInput.value.length < 10) {
    showMessage(loginMessage, "Das neue Passwort muss mindestens 10 Zeichen lang sein.");
    return;
  }

  const button = document.querySelector("#password-reset-button");
  button.disabled = true;
  showMessage(loginMessage, "");
  const { error } = await supabase.auth.updateUser({ password: passwordInput.value });
  button.disabled = false;
  if (error) {
    console.error("Passwort konnte nicht aktualisiert werden:", error);
    showMessage(loginMessage, "Das Passwort konnte nicht gespeichert werden. Öffnen Sie den Link erneut oder fordern Sie einen neuen an.");
    return;
  }

  await supabase.auth.signOut();
  passwordInput.value = "";
  passwordResetForm.hidden = true;
  loginForm.hidden = false;
  showMessage(loginMessage, "Passwort geändert. Sie können sich jetzt anmelden.", "success");
});

async function logOut() {
  const { error } = await supabase.auth.signOut();
  if (error) {
    console.error("Abmeldung fehlgeschlagen:", error);
    showMessage(loginMessage, "Die Abmeldung ist fehlgeschlagen. Bitte laden Sie die Seite neu.");
  }
}

logoutButton.addEventListener("click", logOut);
dashboardLogout.addEventListener("click", logOut);
calendarDateInput.addEventListener("change", () => {
  void loadCalendarSlots();
});

customerSearchForm.addEventListener("submit", (event) => {
  event.preventDefault();
  void searchCustomers();
});

pricesForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  showMessage(pricesMessage, "");
  try {
    const { error } = await supabase.rpc("update_prices", {
      p_house_rate_cents: amountToCents(document.querySelector("#house-rate").value),
      p_carpet_rate_cents: amountToCents(document.querySelector("#carpet-rate").value),
      p_travel_fee_cents: amountToCents(document.querySelector("#travel-fee").value)
    });
    if (error) throw error;
    showMessage(pricesMessage, "Die Preise wurden gespeichert.", "success");
  } catch (error) {
    console.error("Preise konnten nicht gespeichert werden:", error);
    showMessage(pricesMessage, error.message || "Die Preise konnten nicht gespeichert werden.");
  }
});

siteForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  showMessage(siteMessage, "");
  const releaseValue = document.querySelector("#release-at").value;
  const mode = document.querySelector("#site-mode").value;
  const releaseDate = releaseValue ? new Date(releaseValue) : new Date();
  if (mode === "countdown" && (
    !releaseValue
    || Number.isNaN(releaseDate.getTime())
    || releaseDate.getTime() <= Date.now()
  )) {
    showMessage(siteMessage, "Bitte wählen Sie Datum und Uhrzeit für die Veröffentlichung.");
    return;
  }
  const { error } = await supabase.rpc("update_site_mode", {
    p_mode: mode,
    p_release_at: releaseDate.toISOString()
  });
  if (error) {
    console.error("Website-Einstellung konnte nicht gespeichert werden:", error);
    showMessage(siteMessage, "Die Website-Einstellung konnte nicht gespeichert werden.");
  } else {
    showMessage(siteMessage, "Die Website-Einstellung wurde gespeichert.", "success");
  }
});

userForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  showMessage(usersMessage, "");
  const emailInput = document.querySelector("#manager-email");
  const email = emailInput.value.trim().toLowerCase();
  const { error } = await supabase.functions.invoke("invite-manager", { body: { email } });
  if (error) {
    console.error("Teamzugang konnte nicht eingeladen werden:", error);
    showMessage(usersMessage, "Einladung fehlgeschlagen. Prüfen Sie die Supabase-Funktion und den E-Mail-Versand.");
    return;
  }
  emailInput.value = "";
  showMessage(usersMessage, "Einladung wurde versendet. Die Chefin kann über den E-Mail-Link ein Passwort festlegen.", "success");
  try {
    await loadManagers();
  } catch (error) {
    console.error("Teamzugänge konnten nicht aktualisiert werden:", error);
  }
});

if (isSupabaseConfigured) {
  supabase.auth.onAuthStateChange((event, session) => {
    queueMicrotask(() => {
      void handleAuthChange(session?.user || null, event);
    });
  });
} else {
  loginButton.disabled = true;
  showMessage(loginMessage, "Supabase ist noch nicht eingerichtet. Tragen Sie zuerst Projekt-URL und Publishable Key ein.");
}
