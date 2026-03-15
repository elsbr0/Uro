(function () {
  const STORAGE_KEY = "miktionsprotokoll.v1";
  const BACKUP_KEY = "miktionsprotokoll.v1.backup";
  const DAY_COUNT = 7;

  const appState = loadState();

  const elements = {
    entryForm: document.getElementById("entryForm"),
    entryId: document.getElementById("entryId"),
    entryDate: document.getElementById("entryDate"),
    entryTime: document.getElementById("entryTime"),
    drinkAmount: document.getElementById("drinkAmount"),
    drinkType: document.getElementById("drinkType"),
    urineAmount: document.getElementById("urineAmount"),
    urgency: document.getElementById("urgency"),
    trinkenFields: document.getElementById("trinkenFields"),
    miktionFields: document.getElementById("miktionFields"),
    submitButton: document.getElementById("submitButton"),
    cancelEditButton: document.getElementById("cancelEditButton"),
    saveStatus: document.getElementById("saveStatus"),
    formHelper: document.getElementById("formHelper"),
    protocolStart: document.getElementById("protocolStart"),
    protocolRangeText: document.getElementById("protocolRangeText"),
    resetProtocolButton: document.getElementById("resetProtocolButton"),
    csvExportButton: document.getElementById("csvExportButton"),
    backupExportButton: document.getElementById("backupExportButton"),
    backupImportInput: document.getElementById("backupImportInput"),
    printButton: document.getElementById("printButton"),
    dayTabs: document.getElementById("dayTabs"),
    dayPanels: document.getElementById("dayPanels"),
    entryTemplate: document.getElementById("entryTemplate")
  };

  let activeType = "trinken";
  let activeDayIndex = 0;

  bindEvents();
  resetForm();
  render();

  function bindEvents() {
    document.querySelectorAll(".mode-button").forEach((button) => {
      button.addEventListener("click", () => setActiveType(button.dataset.type));
    });

    elements.entryForm.addEventListener("submit", handleSubmit);
    elements.cancelEditButton.addEventListener("click", resetForm);
    elements.protocolStart.addEventListener("change", handleProtocolStartChange);
    elements.resetProtocolButton.addEventListener("click", resetProtocolStart);
    elements.csvExportButton.addEventListener("click", exportCsv);
    elements.backupExportButton.addEventListener("click", exportBackupJson);
    elements.backupImportInput.addEventListener("change", importBackupJson);
    elements.printButton.addEventListener("click", () => window.print());
  }

  function loadState() {
    const today = formatDateInput(new Date());
    const fallback = {
      protocolStart: today,
      entries: []
    };

    try {
      const raw = localStorage.getItem(STORAGE_KEY) || localStorage.getItem(BACKUP_KEY);
      if (!raw) {
        return fallback;
      }

      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== "object") {
        return fallback;
      }

      const entries = Array.isArray(parsed.entries)
        ? parsed.entries.filter(isValidEntry).sort(sortEntriesAsc)
        : [];

      return {
        protocolStart: isValidDateString(parsed.protocolStart) ? parsed.protocolStart : today,
        entries
      };
    } catch (error) {
      console.error("Lokale Daten konnten nicht gelesen werden.", error);
      return fallback;
    }
  }

  function saveState() {
    const payload = JSON.stringify({
      protocolStart: appState.protocolStart,
      entries: appState.entries
    });

    try {
      localStorage.setItem(STORAGE_KEY, payload);
      localStorage.setItem(BACKUP_KEY, payload);
      setSaveStatus("Lokal gespeichert");
    } catch (error) {
      console.error("Lokale Daten konnten nicht gespeichert werden.", error);
      setSaveStatus("Speichern fehlgeschlagen");
      window.alert("Die Daten konnten nicht lokal gespeichert werden. Bitte exportieren Sie zur Sicherheit ein Backup.");
    }
  }

  function setActiveType(type) {
    activeType = type === "miktion" ? "miktion" : "trinken";

    document.querySelectorAll(".mode-button").forEach((button) => {
      button.classList.toggle("is-active", button.dataset.type === activeType);
    });

    elements.trinkenFields.classList.toggle("is-hidden", activeType !== "trinken");
    elements.miktionFields.classList.toggle("is-hidden", activeType !== "miktion");

    if (activeType === "trinken") {
      elements.formHelper.textContent = "Bitte Trinkmenge und Getränk erfassen.";
    } else {
      elements.formHelper.textContent = "Bitte Urinmenge und Harndrangstärke erfassen.";
    }
  }

  function handleSubmit(event) {
    event.preventDefault();

    const entry = buildEntryFromForm();
    if (!entry) {
      return;
    }

    const existingIndex = appState.entries.findIndex((item) => item.id === entry.id);
    if (existingIndex >= 0) {
      appState.entries[existingIndex] = entry;
      setSaveStatus("Eintrag aktualisiert");
    } else {
      appState.entries.push(entry);
      setSaveStatus("Eintrag gespeichert");
    }

    appState.entries.sort(sortEntriesAsc);
    saveState();
    activeDayIndex = getDayIndexForDate(entry.date);
    resetForm(null, null, entry.type);
    render();
  }

  function buildEntryFromForm() {
    const date = elements.entryDate.value;
    const time = elements.entryTime.value;

    if (!isValidDateString(date) || !time) {
      window.alert("Bitte Datum und Uhrzeit angeben.");
      return null;
    }

    if (activeType === "trinken") {
      const drinkAmount = Number(elements.drinkAmount.value);
      const drinkType = elements.drinkType.value;

      if (![100, 250, 400, 500].includes(drinkAmount)) {
        window.alert("Bitte eine Trinkmenge aus der Liste wählen.");
        return null;
      }

      if (!drinkType) {
        window.alert("Bitte ein Getränk aus der Liste wählen.");
        return null;
      }

      return {
        id: elements.entryId.value || createId(),
        type: "trinken",
        date,
        time,
        drinkAmount,
        drinkType,
        urineAmount: "",
        urgency: ""
      };
    }

    const urineAmount = Number(elements.urineAmount.value);
    const urgency = Number(elements.urgency.value);

    if (!Number.isFinite(urineAmount) || urineAmount < 10 || urineAmount > 3000) {
      window.alert("Bitte eine sinnvolle Urinmenge zwischen 10 und 3000 ml eingeben.");
      return null;
    }

    if (!Number.isInteger(urgency) || urgency < 1 || urgency > 5) {
      window.alert("Bitte eine Harndrangstärke zwischen 1 und 5 wählen.");
      return null;
    }

      return {
        id: elements.entryId.value || createId(),
        type: "miktion",
        date,
        time,
        drinkAmount: "",
      drinkType: "",
      urineAmount,
      urgency
    };
  }

  function resetForm(nextDate, nextTime, preferredType) {
    const currentMoment = nextDate && nextTime ? combineDateTime(nextDate, nextTime) : new Date();
    const defaultDate = formatDateInput(currentMoment);
    const defaultTime = formatTimeInput(currentMoment);

    elements.entryForm.reset();
    elements.entryId.value = "";
    elements.entryDate.value = defaultDate;
    elements.entryTime.value = defaultTime;
    elements.submitButton.textContent = "Eintrag speichern";
    elements.cancelEditButton.hidden = true;
    setActiveType(preferredType || "trinken");
  }

  function startEdit(entryId) {
    const entry = appState.entries.find((item) => item.id === entryId);
    if (!entry) {
      return;
    }

    elements.entryId.value = entry.id;
    elements.entryDate.value = entry.date;
    elements.entryTime.value = entry.time;
    elements.drinkAmount.value = entry.drinkAmount || "";
    elements.drinkType.value = entry.drinkType || "";
    elements.urineAmount.value = entry.urineAmount || "";
    elements.urgency.value = entry.urgency || "";
    elements.submitButton.textContent = "Änderungen speichern";
    elements.cancelEditButton.hidden = false;
    setActiveType(entry.type);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function deleteEntry(entryId) {
    const entry = appState.entries.find((item) => item.id === entryId);
    if (!entry) {
      return;
    }

    const confirmed = window.confirm("Soll dieser Eintrag wirklich gelöscht werden?");
    if (!confirmed) {
      return;
    }

    appState.entries = appState.entries.filter((item) => item.id !== entryId);
    saveState();
    setSaveStatus("Eintrag gelöscht");
    render();
  }

  function handleProtocolStartChange() {
    if (!isValidDateString(elements.protocolStart.value)) {
      return;
    }

    appState.protocolStart = elements.protocolStart.value;
    activeDayIndex = 0;
    saveState();
    render();
  }

  function resetProtocolStart() {
    appState.protocolStart = formatDateInput(new Date());
    activeDayIndex = 0;
    saveState();
    render();
  }

  function render() {
    elements.protocolStart.value = appState.protocolStart;
    renderProtocolRange();
    renderDayTabs();
    renderDayPanels();
  }

  function renderProtocolRange() {
    const start = parseLocalDate(appState.protocolStart);
    const end = addDays(start, DAY_COUNT - 1);
    elements.protocolRangeText.textContent =
      "Zeitraum: " + formatDateDisplay(start) + " bis " + formatDateDisplay(end);
  }

  function renderDayTabs() {
    const days = getProtocolDays();
    elements.dayTabs.innerHTML = "";

    days.forEach((day, index) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "day-tab" + (index === activeDayIndex ? " is-active" : "");
      button.innerHTML =
        "<strong>Tag " +
        (index + 1) +
        "</strong><span>" +
        formatDateDisplay(day.date) +
        "</span>";
      button.addEventListener("click", () => {
        activeDayIndex = index;
        renderDayTabs();
        renderDayPanels();
      });
      elements.dayTabs.appendChild(button);
    });
  }

  function renderDayPanels() {
    const days = getProtocolDays();
    elements.dayPanels.innerHTML = "";

    days.forEach((day, index) => {
      const panel = document.createElement("section");
      panel.className = "day-panel" + (index === activeDayIndex ? " is-active" : "");

      const entries = getEntriesForDate(day.dateKey);
      const summary = calculateSummary(entries);

      const heading = document.createElement("div");
      heading.className = "panel-head";
      heading.innerHTML =
        "<div><h2>Tag " +
        (index + 1) +
        "</h2><p>" +
        formatDateDisplay(day.date) +
        "</p></div>";
      panel.appendChild(heading);

      const summaryGrid = document.createElement("div");
      summaryGrid.className = "summary-grid";
      summaryGrid.appendChild(createSummaryCard("Trinkmenge", summary.totalDrink + " ml"));
      summaryGrid.appendChild(createSummaryCard("Ausgeschieden", summary.totalUrine + " ml"));
      summaryGrid.appendChild(createSummaryCard("Trinkereignisse", String(summary.drinkCount)));
      summaryGrid.appendChild(createSummaryCard("Miktionen", String(summary.voidCount)));
      panel.appendChild(summaryGrid);

      const entryList = document.createElement("div");
      entryList.className = "entry-list";

      if (!entries.length) {
        const empty = document.createElement("div");
        empty.className = "empty-state";
        empty.textContent = "Noch keine Einträge für diesen Tag.";
        entryList.appendChild(empty);
      } else {
        entries.forEach((entry) => entryList.appendChild(createEntryCard(entry)));
      }

      panel.appendChild(entryList);
      elements.dayPanels.appendChild(panel);
    });
  }

  function createSummaryCard(label, value) {
    const card = document.createElement("article");
    card.className = "summary-card";
    card.innerHTML = "<span>" + label + "</span><strong>" + value + "</strong>";
    return card;
  }

  function createEntryCard(entry) {
    const fragment = elements.entryTemplate.content.cloneNode(true);
    const card = fragment.querySelector(".entry-card");
    const badge = fragment.querySelector(".entry-badge");
    const time = fragment.querySelector(".entry-time");
    const details = fragment.querySelector(".entry-details");
    const editButton = fragment.querySelector(".entry-edit");
    const deleteButton = fragment.querySelector(".entry-delete");

    badge.textContent = entry.type === "trinken" ? "Trinken" : "Miktion";
    time.textContent = entry.time + " Uhr";
    details.textContent =
      entry.type === "trinken"
        ? entry.drinkAmount + " ml, Getränk: " + entry.drinkType
        : entry.urineAmount + " ml, Harndrang: " + entry.urgency + "/5";

    editButton.addEventListener("click", () => startEdit(entry.id));
    deleteButton.addEventListener("click", () => deleteEntry(entry.id));
    card.dataset.entryId = entry.id;
    return fragment;
  }

  function calculateSummary(entries) {
    return entries.reduce(
      (acc, entry) => {
        if (entry.type === "trinken") {
          acc.totalDrink += Number(entry.drinkAmount) || 0;
          acc.drinkCount += 1;
        } else {
          acc.totalUrine += Number(entry.urineAmount) || 0;
          acc.voidCount += 1;
        }
        return acc;
      },
      { totalDrink: 0, totalUrine: 0, drinkCount: 0, voidCount: 0 }
    );
  }

  function getProtocolDays() {
    const start = parseLocalDate(appState.protocolStart);
    return Array.from({ length: DAY_COUNT }, (_, index) => {
      const date = addDays(start, index);
      return { date, dateKey: formatDateInput(date) };
    });
  }

  function getEntriesForDate(dateKey) {
    return appState.entries.filter((entry) => entry.date === dateKey);
  }

  function getDayIndexForDate(dateString) {
    const days = getProtocolDays();
    const index = days.findIndex((day) => day.dateKey === dateString);
    return index >= 0 ? index : activeDayIndex;
  }

  function exportCsv() {
    const rows = [
      [
        "Datum",
        "Uhrzeit",
        "Typ",
        "Trinkmenge_ml",
        "Getränk",
        "Urinmenge_ml",
        "Harndrangstärke"
      ]
    ];

    appState.entries
      .slice()
      .sort(sortEntriesAsc)
      .forEach((entry) => {
        rows.push([
          entry.date,
          entry.time,
          entry.type === "trinken" ? "Trinken" : "Miktion",
          entry.drinkAmount || "",
          entry.drinkType || "",
          entry.urineAmount || "",
          entry.urgency || ""
        ]);
      });

    downloadFile(
      createCsvContent(rows),
      "miktionsprotokoll-" + appState.protocolStart + ".csv",
      "text/csv;charset=utf-8"
    );
  }

  function exportBackupJson() {
    const payload = JSON.stringify(
      {
        exportiertAm: new Date().toISOString(),
        daten: {
          protocolStart: appState.protocolStart,
          entries: appState.entries
        }
      },
      null,
      2
    );

    downloadFile(
      payload,
      "miktionsprotokoll-backup-" + formatDateInput(new Date()) + ".json",
      "application/json;charset=utf-8"
    );
  }

  function importBackupJson(event) {
    const file = event.target.files && event.target.files[0];
    if (!file) {
      return;
    }

    const reader = new FileReader();
    reader.onload = function (loadEvent) {
      try {
        const raw = JSON.parse(String(loadEvent.target.result || "{}"));
        const importedData = raw.daten || raw;

        if (!importedData || !Array.isArray(importedData.entries)) {
          throw new Error("Ungültige Backup-Datei");
        }

        appState.protocolStart = isValidDateString(importedData.protocolStart)
          ? importedData.protocolStart
          : formatDateInput(new Date());
        appState.entries = importedData.entries.filter(isValidEntry).sort(sortEntriesAsc);
        saveState();
        resetForm();
        render();
        setSaveStatus("Backup importiert");
        window.alert("Das Backup wurde erfolgreich importiert.");
      } catch (error) {
        console.error(error);
        window.alert("Die Backup-Datei konnte nicht importiert werden.");
      } finally {
        elements.backupImportInput.value = "";
      }
    };

    reader.readAsText(file, "utf-8");
  }

  function createCsvContent(rows) {
    return "\uFEFF" + rows.map((row) => row.map(escapeCsvValue).join(";")).join("\n");
  }

  function escapeCsvValue(value) {
    const stringValue = String(value ?? "");
    const escaped = stringValue.replace(/"/g, '""');
    return '"' + escaped + '"';
  }

  function downloadFile(content, filename, mimeType) {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  }

  function createId() {
    return "entry-" + Date.now() + "-" + Math.random().toString(16).slice(2, 8);
  }

  function setSaveStatus(message) {
    elements.saveStatus.textContent = message;
  }

  function isValidEntry(entry) {
    if (!entry || typeof entry !== "object") {
      return false;
    }

    if (!["trinken", "miktion"].includes(entry.type)) {
      return false;
    }

    if (typeof entry.id !== "string" || !isValidDateString(entry.date) || typeof entry.time !== "string") {
      return false;
    }

    if (entry.type === "trinken") {
      return [100, 250, 400, 500].includes(Number(entry.drinkAmount)) && ["Wasser", "Kaffee", "Tee", "Wein"].includes(entry.drinkType);
    }

    return Number(entry.urineAmount) >= 10 && Number(entry.urgency) >= 1 && Number(entry.urgency) <= 5;
  }

  function isValidDateString(value) {
    return /^\d{4}-\d{2}-\d{2}$/.test(String(value));
  }

  function parseLocalDate(value) {
    const [year, month, day] = value.split("-").map(Number);
    return new Date(year, month - 1, day);
  }

  function formatDateInput(date) {
    return [
      date.getFullYear(),
      String(date.getMonth() + 1).padStart(2, "0"),
      String(date.getDate()).padStart(2, "0")
    ].join("-");
  }

  function formatTimeInput(date) {
    return [String(date.getHours()).padStart(2, "0"), String(date.getMinutes()).padStart(2, "0")].join(":");
  }

  function formatDateDisplay(date) {
    return new Intl.DateTimeFormat("de-DE", {
      weekday: "short",
      day: "2-digit",
      month: "2-digit",
      year: "numeric"
    }).format(date);
  }

  function addDays(date, amount) {
    const copy = new Date(date);
    copy.setDate(copy.getDate() + amount);
    return copy;
  }

  function combineDateTime(dateString, timeString) {
    const [hours, minutes] = timeString.split(":").map(Number);
    const date = parseLocalDate(dateString);
    date.setHours(hours || 0, minutes || 0, 0, 0);
    return date;
  }

  function sortEntriesAsc(a, b) {
    return (a.date + "T" + a.time).localeCompare(b.date + "T" + b.time);
  }
})();
