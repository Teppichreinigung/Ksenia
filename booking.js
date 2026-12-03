import { isSupabaseConfigured, supabase } from "./supabase-config.js";

const FORMSPARK_ENDPOINT = "https://submit-form.com/2QV8BZN2E";
const form = document.querySelector("#booking-form");
const calendar = document.querySelector("#calendar");
const monthLabel = document.querySelector("#month-label");
const summary = document.querySelector("#selection-summary");
const timeSlots = document.querySelector("#time-slots");
const dateInput = document.querySelector("#selected-date");
const timeInput = document.querySelector("#selected-time");
const status = document.querySelector("#form-status");
const sendButton = document.querySelector("#send-button");
const previousButton = document.querySelector("#previous-month");
const nextButton = document.querySelector("#next-month");
const serviceInput = document.querySelector("#service");
const weekdays = ["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"];
const times = ["09:00", "10:00", "11:00", "12:00", "13:00", "14:00", "15:00", "16:00", "17:00"];
const today = new Date();
today.setHours(0, 0, 0, 0);

let displayedMonth = new Date(today.getFullYear(), today.getMonth(), 1);
let selectedDate = "";
let selectedTime = "";
let unavailableSlots = new Set();
let availabilityLoaded = false;
let availabilityRequest = 0;

function dateKey(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function slotKey(date, time) {
  return `${date}_${time.slice(0, 5)}`;
}

function updateSendButton() {
  sendButton.disabled = !isSupabaseConfigured || !availabilityLoaded;
}

function renderCalendar() {
  calendar.replaceChildren();
  monthLabel.textContent = new Intl.DateTimeFormat("de-DE", {
    month: "long",
    year: "numeric"
  }).format(displayedMonth);

  weekdays.forEach((weekday) => {
    const label = document.createElement("span");
    label.className = "weekday";
    label.textContent = weekday;
    label.setAttribute("aria-hidden", "true");
    calendar.append(label);
  });

  const firstDay = new Date(displayedMonth.getFullYear(), displayedMonth.getMonth(), 1);
  const offset = (firstDay.getDay() + 6) % 7;
  for (let index = 0; index < offset; index += 1) {
    const spacer = document.createElement("span");
    spacer.className = "day-spacer";
    spacer.setAttribute("aria-hidden", "true");
    calendar.append(spacer);
  }

  const daysInMonth = new Date(displayedMonth.getFullYear(), displayedMonth.getMonth() + 1, 0).getDate();
  for (let day = 1; day <= daysInMonth; day += 1) {
    const date = new Date(displayedMonth.getFullYear(), displayedMonth.getMonth(), day);
    const key = dateKey(date);
    const button = document.createElement("button");
    button.type = "button";
    button.className = "day";
    button.textContent = String(day);
    button.dataset.date = key;
    button.setAttribute("aria-label", new Intl.DateTimeFormat("de-DE", {
      weekday: "long",
      day: "numeric",
      month: "long",
      year: "numeric"
    }).format(date));
    button.setAttribute("aria-pressed", String(key === selectedDate));
    const fullyBooked = times.every((time) => unavailableSlots.has(slotKey(key, time)));
    button.disabled = date < today || fullyBooked;
    if (date.toDateString() === today.toDateString()) button.classList.add("today");
    if (key === selectedDate) button.classList.add("selected");
    if (fullyBooked) button.classList.add("fully-booked");

    button.addEventListener("click", () => {
      selectedDate = key;
      selectedTime = "";
      dateInput.value = key;
      timeInput.value = "";
      summary.textContent = new Intl.DateTimeFormat("de-DE", {
        weekday: "long",
        day: "numeric",
        month: "long",
        year: "numeric"
      }).format(date);
      renderCalendar();
      renderTimes();
    });

    calendar.append(button);
  }

  const firstBookableMonth = new Date(today.getFullYear(), today.getMonth(), 1);
  previousButton.disabled = displayedMonth <= firstBookableMonth;
}

function renderTimes() {
  timeSlots.replaceChildren();
  timeSlots.setAttribute("aria-disabled", String(!selectedDate));

  times.forEach((time) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "time-slot";
    button.textContent = time;
    button.dataset.time = time;
    const isUnavailable = selectedDate && unavailableSlots.has(slotKey(selectedDate, time));
    button.disabled = !selectedDate || isUnavailable;
    button.setAttribute("aria-pressed", String(time === selectedTime));
    if (time === selectedTime) button.classList.add("selected");
    if (isUnavailable) {
      button.classList.add("booked");
      button.setAttribute("aria-label", `${time}, bereits vergeben`);
    }

    button.addEventListener("click", () => {
      selectedTime = time;
      timeInput.value = time;
      renderTimes();
      timeSlots.querySelector(`[data-time="${selectedTime}"]`)?.focus();
    });

    timeSlots.append(button);
  });
}

async function loadAvailability() {
  const currentRequest = ++availabilityRequest;
  availabilityLoaded = false;
  updateSendButton();
  const start = dateKey(displayedMonth);
  const end = dateKey(new Date(displayedMonth.getFullYear(), displayedMonth.getMonth() + 1, 0));

  const { data, error } = await supabase
    .from("calendar_slots")
    .select("slot_date, slot_time")
    .gte("slot_date", start)
    .lte("slot_date", end);

  if (currentRequest !== availabilityRequest) return;
  if (error) {
    console.error("Verfügbare Termine konnten nicht geladen werden:", error);
    status.textContent = "Die verfügbaren Termine konnten gerade nicht geladen werden. Bitte laden Sie die Seite erneut.";
    return;
  }

  unavailableSlots = new Set(data.map((slot) => slotKey(slot.slot_date, slot.slot_time)));
  availabilityLoaded = true;
  status.textContent = "";
  renderCalendar();
  renderTimes();
  updateSendButton();
}

previousButton.addEventListener("click", () => {
  displayedMonth = new Date(displayedMonth.getFullYear(), displayedMonth.getMonth() - 1, 1);
  renderCalendar();
  void loadAvailability();
});

nextButton.addEventListener("click", () => {
  displayedMonth = new Date(displayedMonth.getFullYear(), displayedMonth.getMonth() + 1, 1);
  renderCalendar();
  void loadAvailability();
});

if (isSupabaseConfigured) {
  supabase
    .channel("public-calendar-slots")
    .on("postgres_changes", { event: "*", schema: "public", table: "calendar_slots" }, () => {
      void loadAvailability();
    })
    .subscribe((subscriptionStatus) => {
      if (subscriptionStatus === "CHANNEL_ERROR" || subscriptionStatus === "TIMED_OUT") {
        console.error("Live-Kalender konnte nicht verbunden werden:", subscriptionStatus);
      }
    });
  void loadAvailability();
} else {
  status.textContent = "Die Terminanfrage ist noch nicht mit Supabase verbunden.";
}

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  status.textContent = "";
  status.removeAttribute("data-state");

  if (!selectedDate || !selectedTime) {
    status.textContent = "Bitte wählen Sie im Kalender einen Tag und eine Uhrzeit aus.";
    calendar.querySelector(".day:not(:disabled)")?.focus();
    return;
  }

  if (!form.reportValidity()) return;

  if (!isSupabaseConfigured) {
    status.textContent = "Die Terminanfrage ist noch nicht eingerichtet. Bitte versuchen Sie es später erneut.";
    return;
  }

  if (!availabilityLoaded) {
    status.textContent = "Die Verfügbarkeit wird noch geladen. Bitte versuchen Sie es gleich erneut.";
    return;
  }

  if (unavailableSlots.has(slotKey(selectedDate, selectedTime))) {
    status.textContent = "Diese Uhrzeit ist nicht mehr frei. Bitte wählen Sie eine andere Uhrzeit.";
    selectedTime = "";
    timeInput.value = "";
    renderTimes();
    return;
  }

  sendButton.disabled = true;
  sendButton.querySelector("span").textContent = "Wird gesendet …";
  const formData = new FormData(form);
  const firstName = String(formData.get("Vorname") || "").trim();
  const lastName = String(formData.get("Nachname") || "").trim();
  const customerName = `${firstName} ${lastName}`;

  const { error: saveError } = await supabase.from("booking_requests").insert({
    service: serviceInput.value,
    customer_name: customerName,
    customer_first_name: firstName,
    customer_last_name: lastName,
    email: formData.get("email"),
    phone: formData.get("Telefon") || "",
    street_address: formData.get("Straße und Hausnummer"),
    postal_city: formData.get("Postleitzahl und Ort"),
    notes: formData.get("Hinweis zur Reinigung") || "",
    requested_date: selectedDate,
    requested_time: `${selectedTime}:00`,
    consent: formData.get("Einwilligung") === "Ja"
  });

  if (saveError) {
    console.error("Supabase-Anfrage konnte nicht gespeichert werden:", saveError);
    status.textContent = "Ihre Anfrage konnte nicht gespeichert werden. Bitte versuchen Sie es später erneut.";
    sendButton.querySelector("span").textContent = "Terminanfrage senden";
    updateSendButton();
    return;
  }

  let emailNotificationFailed = false;
  try {
    const response = await fetch(FORMSPARK_ENDPOINT, {
      method: "POST",
      body: formData,
      headers: { Accept: "application/json" }
    });
    if (!response.ok) throw new Error(`Formspark antwortete mit ${response.status}`);
  } catch (error) {
    console.error("Formspark-Benachrichtigung fehlgeschlagen:", error);
    emailNotificationFailed = true;
  }

  form.reset();
  selectedDate = "";
  selectedTime = "";
  dateInput.value = "";
  timeInput.value = "";
  summary.textContent = "Noch kein Tag ausgewählt";
  renderCalendar();
  renderTimes();
  status.dataset.state = emailNotificationFailed ? "warning" : "success";
  status.textContent = emailNotificationFailed
    ? "Ihre Anfrage ist gespeichert. Die E-Mail-Benachrichtigung konnte nicht gesendet werden."
    : "Vielen Dank. Ihre Anfrage wurde gespeichert; ich melde mich persönlich bei Ihnen.";
  sendButton.querySelector("span").textContent = "Terminanfrage senden";
  updateSendButton();
});

renderCalendar();
renderTimes();
