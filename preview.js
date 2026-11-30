"use strict";

const root = document.body.dataset.previewRoot;
const query = new URLSearchParams(location.search);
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
  return ["from", "to", "day", "time"].every((name) => !filters[name] || filters[name] === trip[name]);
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
  dynamicNote.textContent = "مرحلهٔ بعد، فرم هماهنگی سفر فوری را با اطلاعات نمونه ببینید.";
  dynamicNote.hidden = true;
  dateControls.after(dynamicNote);
  let urgent = false;
  from.value = filters.from || from.value;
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
  for (const link of document.querySelectorAll(".booking-page .back-link, .booking-selection a")) {
    link.href = root + "?" + reset.toString() + "#booking";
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
  const {origin, destination} = form.elements;
  const radios = [...form.querySelectorAll('[name="journey"]')];
  const second = document.createElement("select");
  const label = document.createElement("label");
  label.className = "input-label";
  label.append("مقصد دوم", second);
  second.name = "secondDestination";
  second.append(new Option("انتخاب مقصد دوم", ""));
  form.querySelector(".journey-options").closest(".input-grid").append(label);
  const cities = (omit) => catalog.cities.filter(({id}) => !omit.includes(id)).map(({id,label}) => [id,label]);
  function update() {
    setChoices(destination, cities([origin.value]), destination.value);
    setChoices(second, cities([origin.value, destination.value]), second.value);
    label.hidden = second.disabled = !radios[1].checked;
    second.required = radios[1].checked;
  }
  origin.value = filters.from;
  setChoices(destination, cities([origin.value]), filters.to);
  form.addEventListener("change", update);
  update();
}

function sampleForms() {
  const samples = { name: "مسافر نمونه", phone: "00000000000", subject: "راهنمای سفر", text: "لطفاً درباره شرایط رزرو راهنمایی کنید.", vehicle: "سدان نمونه" };
  for (const form of document.querySelectorAll("[data-preview-form]")) {
    for (const [name, value] of Object.entries(samples)) {
      const input = form.elements.namedItem(name);
      if (input && !input.value) input.value = value;
    }
    const isReservation = form.dataset.previewForm === "reservation";
    const total = form.querySelector(".reservation-total strong");
    const amount = total ? Number(asciiDigits(total.textContent).replace(/[^0-9]/g, "")) : 0;
    form.querySelector("select")?.addEventListener("change", (event) => {
      if (total && Number(event.target.value)) {
        total.textContent = numbers.format(amount * Number(event.target.value)) + " تومان";
      }
    });
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      const message = isReservation
        ? "نمونهٔ نتیجهٔ رزرو · " + total.textContent + " · مهلت واریز نمونه ۲۰ دقیقه. رزرو و پرداخت در این نسخه شبیه‌سازی شده‌اند."
        : "فرم نمونه بررسی شد. اطلاعات واردشده فقط در همین صفحه باقی می‌ماند.";
      const status = noticeAfter(form, message);
      status.tabIndex = -1;
      status.focus();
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
if (document.querySelector(".quick-fields, .results-header, .urgent-submit")) {
  fetch(root + "catalog.json").then((response) => {
    if (!response.ok) throw new Error("Sample catalog not found.");
    return response.json();
  }).then((catalog) => {
    const cities = new Set(catalog.cities.map(({id}) => id));
    const from = query.get("from");
    const to = query.get("to");
    const day = query.get("day");
    const time = query.get("time");
    const filters = {
      from: cities.has(from) ? from : "",
      to: cities.has(to) && from !== to ? to : "",
      day: catalog.departures.some((trip) => trip.day === day) ? day : "",
      time: catalog.departures.some((trip) => trip.time === time) ? time : "",
    };
    const quick = document.querySelector(".quick-fields");
    if (quick) quickBooking(quick, catalog, filters);
    serviceResults(catalog, filters);
    const urgent = document.querySelector(".urgent-submit");
    if (urgent) urgentRoute(urgent.form, catalog, filters);
    document.body.dataset.demoReady = "true";
  }).catch(() => {
    const main = document.querySelector("main");
    noticeAfter(main.querySelector("h1"), "اطلاعات سرویس‌های نمونه بارگذاری نشد. صفحه را دوباره باز کنید.");
  });
}
