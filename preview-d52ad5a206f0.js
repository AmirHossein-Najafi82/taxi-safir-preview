"use strict";

const root = document.body.dataset.previewRoot;
const query = new URLSearchParams(location.search);
const stages = document.querySelector("[data-preview-stage]");
const waitRoom = document.querySelector("[data-urgent-wait]");
const numbers = new Intl.NumberFormat("fa-IR");
const date = new Intl.DateTimeFormat("fa-IR", {
  timeZone: "Asia/Tehran", weekday: "long", day: "numeric", month: "long",
});
const dayLabel = (value) => date.format(new Date(value + "T12:00:00+03:30"));
const faDigits = (value) => value.replace(/[0-9]/g, (digit) => "۰۱۲۳۴۵۶۷۸۹"[Number(digit)]);
const asciiDigits = (value) => value.replace(/[۰-۹]/g, (digit) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(digit)));

function setChoices(select, choices, selected) {
  select.replaceChildren(select.options[0].cloneNode(true), ...choices.map(([value, label]) => new Option(label, value)));
  select.value = choices.some(([value]) => value === selected) ? selected : "";
}

function noticeAfter(element, text, className = "notice preview-status") {
  let notice = element.nextElementSibling;
  if (!notice?.matches("[data-preview-status]")) {
    notice = document.createElement("p");
    notice.dataset.previewStatus = "";
    notice.className = className;
    notice.setAttribute("role", "status");
    element.after(notice);
  }
  notice.textContent = text;
  return notice;
}

function matches(trip, filters) {
  return ["from", "to", "day", "time", "vehicle"].every((name) => !filters[name] || filters[name] === trip[name]);
}

function quickBooking(form, catalog, filters) {
  const { from, to, day, time } = form.elements;
  const swap = form.querySelector(".quick-swap");
  const [scheduled, instant] = document.querySelectorAll(".quick-switch button");
  const dateControls = form.querySelector(".quick-date-fields");
  const submit = form.querySelector("button[type=submit]");
  const text = [...submit.childNodes].find((node) => node.nodeType === Node.TEXT_NODE && node.textContent.trim());
  const dynamicNote = document.createElement("p");
  dynamicNote.className = "quick-note";
  dynamicNote.textContent = "پس از ثبت درخواست، کرایه و خودرو تلفنی هماهنگ می‌شوند.";
  dynamicNote.hidden = true;
  dateControls.after(dynamicNote);
  let urgent = false;
  from.value = filters.from;
  setChoices(to, catalog.cities.filter(({id}) => id !== from.value).map(({id, label}) => [id, label]), filters.to);
  function times(selected) {
    const values = [...new Set(catalog.departures
      .filter((trip) => matches(trip, { from: from.value, to: to.value, day: day.value }))
      .map(({time}) => time))].sort();
    setChoices(time, values.map((value) => [value, faDigits(value)]), selected);
  }
  function update(chosenDay, chosenTime) {
    setChoices(to, catalog.cities.filter(({id}) => id !== from.value).map(({id, label}) => [id, label]), to.value);
    swap.disabled = !(from.value && to.value);
    const days = [...new Set(catalog.departures.filter((trip) => matches(trip, { from: from.value, to: to.value })).map(({day}) => day))].sort();
    setChoices(day, days.map((value) => [value, dayLabel(value)]), chosenDay);
    times(chosenTime);
  }
  function chooseMode(next) {
    urgent = next;
    scheduled.setAttribute("aria-pressed", String(!urgent));
    instant.setAttribute("aria-pressed", String(urgent));
    dateControls.hidden = day.disabled = time.disabled = urgent;
    dynamicNote.hidden = !urgent;
    if (text) text.textContent = urgent ? "ادامهٔ درخواست فوری" : "دیدن سرویس‌ها و کرایه";
    form.action = root + (urgent ? "urgent/" : "departures/");
  }
  from.addEventListener("change", () => update("", ""));
  to.addEventListener("change", () => update("", ""));
  day.addEventListener("change", () => times(""));
  swap.addEventListener("click", () => {
    const origin = from.value;
    from.value = to.value;
    setChoices(to, catalog.cities.filter(({id}) => id !== from.value).map(({id, label}) => [id, label]), origin);
    update("", "");
  });
  scheduled.addEventListener("click", () => chooseMode(false));
  instant.addEventListener("click", () => chooseMode(true));
  update(filters.day, filters.time);
}

function serviceResults(catalog, filters) {
  const results = document.querySelector(".results-header");
  if (!results) return;
  const byCode = new Map(catalog.departures.map((trip) => [trip.code, trip]));
  const selected = [...document.querySelectorAll("[data-service]")].filter((card) => {
    card.hidden = !matches(byCode.get(card.dataset.service), filters);
    return !card.hidden;
  });
  for (const group of document.querySelectorAll(".departure-group")) {
    group.hidden = !group.querySelector("[data-service]:not([hidden])");
  }
  results.querySelector("h2").textContent = numbers.format(selected.length) + " سرویس";
  const cityNames = new Map(catalog.cities.map(({id,label}) => [id,label]));
  const from = cityNames.get(filters.from);
  const to = cityNames.get(filters.to);
  const summary = document.querySelector(".booking-selection");
  summary.querySelector(".booking-selection-route strong").textContent = from && to ? from + " به " + to
    : from ? "از " + from : to ? "به " + to : "همهٔ مسیرها";
  const detail = summary.querySelectorAll(":scope > span");
  if (filters.day) detail[0].lastChild.textContent = " " + dayLabel(filters.day);
  if (filters.time) detail[1].lastChild.textContent = " " + faDigits(filters.time);
  for (const select of document.querySelectorAll(".trip-search select")) {
    const value = filters[select.name];
    if ([...select.options].some((option) => option.value === value)) select.value = value;
  }
  const reset = new URLSearchParams(filters);
  for (const [key, value] of [...reset]) if (!value) reset.delete(key);
  for (const link of document.querySelectorAll(".booking-page .back-link, .edit-booking-search")) {
    link.href = root + "?" + reset.toString() + "#booking";
  }
  const vehicle = document.querySelector("[data-vehicle-filter]");
  vehicle.hidden = !filters.vehicle;
  if (filters.vehicle) {
    vehicle.querySelector("[data-active-vehicle]").textContent = filters.vehicle;
    const queryWithoutVehicle = new URLSearchParams(reset);
    queryWithoutVehicle.delete("vehicle");
    vehicle.querySelector("[data-clear-vehicle]").href = root + "departures/?" + queryWithoutVehicle;
    const tripSearch = document.querySelector(".booking-filters .trip-search");
    const filter = document.createElement("input");
    filter.type = "hidden";
    filter.name = "vehicle";
    filter.value = filters.vehicle;
    tripSearch.append(filter);
  }
  if (!selected.some((card) => card.querySelector("a[href]"))) {
    const message = selected.length ? "ظرفیت این سرویس‌های نمونه تکمیل است." : "برای این مسیر یا ساعت، سرویس نمونه‌ای پیدا نشد.";
    const empty = noticeAfter(results, message, "empty-state preview-no-results");
    const link = document.createElement("a");
    const route = new URLSearchParams({ from: filters.from, to: filters.to });
    link.className = "text-link";
    link.href = root + "urgent/?" + route;
    link.textContent = "نمایش درخواست فوری برای این مسیر";
    empty.append(" ", link);
  }
}

function urgentRoute(form, catalog, filters) {
  const {origin, destination, passengers, vehicleClass, travelDate, rideOption} = form.elements;
  const radios = [...form.querySelectorAll('[name="journey"]')];
  const timing = [...form.querySelectorAll('[name="tripTiming"]')];
  const second = document.createElement("select");
  const label = document.createElement("label");
  label.className = "input-label";
  label.append("مقصد دوم", second);
  second.name = "secondDestination";
  second.append(new Option("انتخاب مقصد دوم", ""));
  radios[0].closest(".input-grid").append(label);
  timing[1].checked = query.get("schedule") === "1";
  travelDate.value = query.get("day") ?? "";
  travelDate.min = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Tehran", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
  const cities = (omit) => catalog.cities.filter(({id}) => !omit.includes(id)).map(({id,label}) => [id,label]);
  function update() {
    const scheduled = timing[1].checked;
    const rear = scheduled && rideOption.value === "rear";
    const maximum = scheduled && rideOption.value === "front" ? 1 : rear ? 5 : 6;
    const count = Math.min(Number(passengers.value), maximum);
    form.querySelector(".scheduled-fields").hidden = travelDate.disabled = rideOption.disabled = !scheduled;
    for (const option of passengers.options) option.disabled = Number(option.value) > maximum;
    passengers.value = String(count);
    const button = form.querySelector(".urgent-submit");
    button.firstChild.textContent = scheduled ? "ثبت رزرو برای هماهنگی " : "ثبت درخواست فوری ";
    setChoices(destination, cities([origin.value]), destination.value);
    setChoices(second, cities([origin.value, destination.value]), second.value);
    if (vehicleClass) {
      const options = catalog.vehicleClasses.filter(({capacity}) => capacity >= count + Number(rear));
      setChoices(vehicleClass, options.map(({id, name}) => [String(id), name]), vehicleClass.value);
      vehicleClass.required = scheduled;
      vehicleClass.options[0].textContent = scheduled ? "انتخاب خودرو" : "فرقی ندارد";
    }
    label.hidden = second.disabled = !radios[1].checked;
    second.required = radios[1].checked;
  }
  origin.value = filters.from;
  setChoices(destination, cities([origin.value]), filters.to);
  if (vehicleClass) vehicleClass.value = query.get("vehicleClass") ?? "";
  form.addEventListener("change", update);
  update();
}

function fieldValue(form, name) {
  return form.elements.namedItem(name)?.value ?? "";
}

function goTo(path, values, replace = false) {
  const parameters = new URLSearchParams(values);
  for (const [key, value] of [...parameters]) if (!value) parameters.delete(key);
  const url = root + path + "?" + parameters;
  if (replace) location.replace(url);
  else location.assign(url);
}

function selectedBooking(catalog) {
  const code = query.get("code");
  const mode = query.get("mode");
  const trip = catalog.departures.find((item) => item.code === code);
  const seats = Number(query.get("seats"));
  if (!trip || !["seat", "front", "rear", "private"].includes(mode) || !trip[mode]) return null;
  const limit = { seat: trip.available, front: 1, rear: trip.rearAvailable, private: trip.capacity }[mode];
  if (!Number.isInteger(seats) || seats < 1 || seats > Math.min(limit, 6)) return null;
  const amount = trip[mode + "Rial"] * (mode === "private" ? 1 : seats) / 10;
  return { trip, mode, seats, amount };
}

function showStage(catalog) {
  if (!stages) return;
  const labels = new Map(catalog.cities.map(({ id, label }) => [id, label]));
  const booking = selectedBooking(catalog);
  const details = stages.querySelector("[data-stage-details]");
  const empty = stages.querySelector("[data-stage-empty]");
  const route = stages.querySelector("[data-stage-route]");
  const reference = stages.querySelector("[data-stage-code]");
  const travelLabel = (...cities) => cities.map((id) => labels.get(id)).filter(Boolean).join(" به ");

  if (stages.dataset.previewStage === "payment") {
    empty.hidden = Boolean(booking);
    if (!booking) return;
    const { trip, mode, seats, amount } = booking;
    route.textContent = travelLabel(trip.from, trip.to);
    stages.querySelector("[data-stage-service]").textContent = [
      trip.vehicle, dayLabel(trip.day), faDigits(trip.time),
      { private: "دربست", front: "صندلی جلو", rear: "صندلی عقب", seat: "صندلی" }[mode], numbers.format(seats) + " نفر",
    ].join(" · ");
    stages.querySelector("[data-stage-amount]").textContent = numbers.format(amount) + " تومان";
    reference.textContent = trip.code;
    const back = new URLSearchParams({ from: trip.from, to: trip.to });
    stages.querySelector(".back-link").href = root + "departures/?" + back;
    details.hidden = false;
    return;
  }

  const result = query.get("result");
  if (result === "urgent") {
    goTo("urgent/wait/", {
      started: String(Date.now()), from: query.get("from") ?? "", to: query.get("to") ?? "", second: query.get("second") ?? "",
    }, true);
    return;
  }
  const receipt = stages.querySelector("[data-confirm-trip]");
  const title = stages.querySelector("[data-confirm-title]");
  const messages = {
    payment: ["واریز نمونه ثبت شد", "وضعیت رزرو نمونه در انتظار بررسی واریز است."],
    support: ["پیام نمونه ثبت شد", "وضعیت گفت‌وگوی نمونه در انتظار پاسخ پشتیبانی است."],
    driver: ["درخواست همکاری نمونه ثبت شد", "وضعیت پروندهٔ نمونه در انتظار بررسی مدارک است."],
    scheduled: ["درخواست رزرو نمونه ثبت شد", "در نسخهٔ عملیاتی، خودرو و کرایه با تماس هماهنگ می‌شود."],
  };
  const scheduledDay = query.get("day") ?? "";
  if (!Object.hasOwn(messages, result) || (result === "payment" && !booking)
      || (result === "scheduled" && (!/^20\d{2}-\d{2}-\d{2}$/.test(scheduledDay) || Number.isNaN(Date.parse(scheduledDay))))) {
    empty.hidden = false;
    return;
  }
  const [heading, message] = messages[result];
  title.textContent = heading;
  document.title = heading + " | " + document.querySelector('meta[name="application-name"]').content;
  stages.querySelector("[data-confirm-message]").textContent = message;
  if (result === "payment") {
    route.textContent = travelLabel(booking.trip.from, booking.trip.to);
    reference.textContent = booking.trip.code;
    receipt.hidden = false;
  }
  if (result === "scheduled") {
    route.textContent = travelLabel(query.get("from"), query.get("to"), query.get("second"));
    reference.textContent = dayLabel(scheduledDay);
    receipt.hidden = false;
  }
  details.hidden = false;
  title.focus();
}

function sampleForms() {
  const samples = { name: "مسافر نمونه", firstName: "مسافر", lastName: "نمونه", phone: document.body.dataset.previewPhone, subject: "راهنمای سفر", text: "لطفاً درباره شرایط رزرو راهنمایی کنید.", vehicle: "سدان نمونه" };
  for (const form of document.querySelectorAll("[data-preview-form]")) {
    for (const [name, value] of Object.entries(samples)) {
      const input = form.elements.namedItem(name);
      if (input && !input.value) input.value = value;
    }
    const total = form.querySelector(".reservation-total strong");
    const amount = total ? Number(asciiDigits(total.textContent).replace(/[^0-9]/g, "")) : 0;
    if (total && form.dataset.mode !== "private") form.elements.namedItem("seats")?.addEventListener("change", (event) => {
      total.textContent = numbers.format(amount * Number(event.target.value)) + " تومان";
    });
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      const result = form.dataset.previewForm;
      if (result === "reservation") {
        goTo("reservation/payment/", { code: form.dataset.code, mode: form.dataset.mode, seats: fieldValue(form, "seats") || "1" });
      } else if (result === "payment") {
        goTo("confirmation/", { result, code: query.get("code"), mode: query.get("mode"), seats: query.get("seats") });
      } else if (result === "urgent") {
        const cities = { from: fieldValue(form, "origin"), to: fieldValue(form, "destination"),
          second: form.elements.namedItem("secondDestination")?.disabled ? "" : fieldValue(form, "secondDestination") };
        if (fieldValue(form, "tripTiming") === "scheduled") {
          goTo("confirmation/", { result: "scheduled", ...cities, day: fieldValue(form, "travelDate") });
        } else {
          goTo("urgent/wait/", { started: String(Date.now()), ...cities, vehicle: fieldValue(form, "vehicleClass") });
        }
      } else {
        goTo("confirmation/", { result });
      }
    });
  }
  for (const card of document.querySelectorAll(".header-card")) {
    card.querySelector("button")?.addEventListener("click", async () => {
      const value = card.querySelector("bdi").textContent.replace(/\s/g, "");
      const message = card.querySelector(".header-card-message");
      try {
        await navigator.clipboard.writeText(value);
        message.textContent = "شمارهٔ نمونه کپی شد.";
      } catch {
        message.textContent = "شمارهٔ نمونه را می‌توانید انتخاب و کپی کنید.";
      }
    });
  }
}

sampleForms();
if (waitRoom || stages || document.querySelector(".quick-fields, .results-header, .urgent-submit")) {
  fetch(document.body.dataset.previewCatalog).then((response) => {
    if (!response.ok) throw new Error("Sample catalog not found.");
    return response.json();
  }).then(async (catalog) => {
    const cities = new Set(catalog.cities.map(({id}) => id));
    const from = query.get("from");
    const to = query.get("to");
    const day = query.get("day");
    const time = query.get("time");
    const vehicle = query.get("vehicle");
    const filters = {
      from: cities.has(from) ? from : "",
      to: cities.has(to) && from !== to ? to : "",
      day: catalog.departures.some((trip) => trip.day === day) ? day : "",
      time: catalog.departures.some((trip) => trip.time === time) ? time : "",
      vehicle: catalog.departures.some((trip) => trip.vehicle === vehicle) ? vehicle : "",
    };
    const quick = document.querySelector(".quick-fields");
    if (quick) quickBooking(quick, catalog, filters);
    serviceResults(catalog, filters);
    const urgent = document.querySelector(".urgent-submit");
    if (urgent) urgentRoute(urgent.form, catalog, filters);
    showStage(catalog);
    if (waitRoom) {
      const { connectUrgentWait } = await import(document.body.dataset.previewWaitModule);
      const started = Number(query.get("started"));
      const elapsed = started > 0 && Number.isSafeInteger(started) ? Math.max(0, Date.now() - started) : 0;
      const route = [filters.from, filters.to, query.get("second")]
        .map((slug) => catalog.cities.find(({ id }) => id === slug)?.label).filter(Boolean);
      const vehicle = catalog.vehicleClasses.find(({ id }) => String(id) === query.get("vehicle"));
      if (vehicle) {
        waitRoom.querySelector("[data-wait-vehicle]").textContent = vehicle.name;
        waitRoom.querySelector("[data-wait-vehicle-wrap]").hidden = false;
      }
      connectUrgentWait(waitRoom, { status: "new", demo: true, remainingMs: Math.max(0, 180000 - elapsed), route });
    }
    document.body.dataset.demoReady = "true";
  }).catch(() => {
    const main = document.querySelector("main");
    noticeAfter(main.querySelector("h1"), "اطلاعات سرویس‌های نمونه بارگذاری نشد. صفحه را دوباره باز کنید.");
  });
}
