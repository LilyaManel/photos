let allEntries = [];
let selectedEntryId = null;
let editingEntryId = null;
let showFavoritesOnly = false;
let selectedDateFilter = "";
let pendingPhotoDataUrl = "";

// Mois affiché dans le calendrier de droite
const today = new Date();
let calendarYear = today.getFullYear();
let calendarMonth = today.getMonth();

// Éléments DOM
const galleryGrid = document.getElementById("galleryGrid");
const emptyState = document.getElementById("emptyState");
const emptyMessage = document.getElementById("emptyMessage");
const emptySubMessage = document.getElementById("emptySubMessage");
const emptyAddBtn = document.getElementById("emptyAddBtn");

const dateFilterInput = document.getElementById("dateFilter");
const clearDateBtn = document.getElementById("clearDateBtn");
const favFilterBtn = document.getElementById("favFilterBtn");
const favCountBadge = document.getElementById("favCountBadge");
const activeFiltersBar = document.getElementById("activeFiltersBar");
const filterSummary = document.getElementById("filterSummary");

// Calendrier (popover)
const toggleCalendarBtn = document.getElementById("toggleCalendarBtn");
const calendarPopover = document.getElementById("calendarPopover");
const calPrevBtn = document.getElementById("calPrevBtn");
const calNextBtn = document.getElementById("calNextBtn");
const calMonthTitle = document.getElementById("calMonthTitle");
const calendarDays = document.getElementById("calendarDays");
const calClearBtn = document.getElementById("calClearBtn");

// Modal Ajout / Modification
const openAddModalBtn = document.getElementById("openAddModalBtn");
const addModal = document.getElementById("addModal");
const addModalTitle = document.getElementById("addModalTitle");
const saveEntryBtn = document.getElementById("saveEntryBtn");
const addEntryForm = document.getElementById("addEntryForm");
const photoInput = document.getElementById("photoInput");
const uploadPlaceholder = document.getElementById("uploadPlaceholder");
const photoPreview = document.getElementById("photoPreview");
const entryDateInput = document.getElementById("entryDate");
const entryNoteInput = document.getElementById("entryNote");

// Modal Détail
const detailModal = document.getElementById("detailModal");
const detailPhoto = document.getElementById("detailPhoto");
const detailDate = document.getElementById("detailDate");
const detailNote = document.getElementById("detailNote");
const detailFavBtn = document.getElementById("detailFavBtn");
const detailHeartIcon = document.getElementById("detailHeartIcon");
const editEntryBtn = document.getElementById("editEntryBtn");
const deleteEntryBtn = document.getElementById("deleteEntryBtn");

// API Node.js + Supabase
async function fetchEntries() {
  const res = await fetch("/api/entries");
  if (!res.ok) throw new Error("Erreur lors du chargement des souvenirs");
  return res.json();
}

async function createEntry(payload) {
  const res = await fetch("/api/entries", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw new Error("Erreur lors de l'enregistrement");
  return res.json();
}

async function updateEntry(id, payload) {
  const res = await fetch(`/api/entries/${encodeURIComponent(id)}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw new Error("Erreur lors de la modification");
  return res.json();
}

async function removeEntry(id) {
  const res = await fetch(`/api/entries/${encodeURIComponent(id)}`, {
    method: "DELETE",
  });
  if (!res.ok) throw new Error("Erreur lors de la suppression");
  return res.json();
}

// Utilitaires de date
function getTodayISO() {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function toISODate(year, monthIndex, day) {
  const m = String(monthIndex + 1).padStart(2, "0");
  const d = String(day).padStart(2, "0");
  return `${year}-${m}-${d}`;
}

function formatDateShort(isoDate) {
  if (!isoDate) return "";
  const [y, m, d] = isoDate.split("-").map(Number);
  const dateObj = new Date(y, m - 1, d);
  return dateObj.toLocaleDateString("fr-FR", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function formatDateLong(isoDate) {
  if (!isoDate) return "";
  const [y, m, d] = isoDate.split("-").map(Number);
  const dateObj = new Date(y, m - 1, d);
  return dateObj.toLocaleDateString("fr-FR", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

// Synchronisation du filtre de date
function setDateFilter(isoDate) {
  selectedDateFilter = isoDate;
  dateFilterInput.value = isoDate;

  if (isoDate) {
    clearDateBtn.classList.remove("hidden");
    calClearBtn.classList.remove("hidden");
    const [y, m] = isoDate.split("-").map(Number);
    calendarYear = y;
    calendarMonth = m - 1;
  } else {
    clearDateBtn.classList.add("hidden");
    calClearBtn.classList.add("hidden");
  }

  renderCalendar();
  renderGallery();
}

function openCalendarPopover() {
  calendarPopover.classList.remove("hidden");
  toggleCalendarBtn.setAttribute("aria-expanded", "true");
}

function closeCalendarPopover() {
  calendarPopover.classList.add("hidden");
  toggleCalendarBtn.setAttribute("aria-expanded", "false");
}

// Rendu du calendrier
function renderCalendar() {
  const monthDate = new Date(calendarYear, calendarMonth, 1);
  calMonthTitle.textContent = monthDate.toLocaleDateString("fr-FR", {
    month: "long",
    year: "numeric",
  });

  const datesWithEntries = new Set(allEntries.map((item) => item.date));
  const todayISO = getTodayISO();

  // Lundi = 0 ... Dimanche = 6
  const firstWeekday = (monthDate.getDay() + 6) % 7;
  const daysInMonth = new Date(calendarYear, calendarMonth + 1, 0).getDate();

  calendarDays.innerHTML = "";

  for (let i = 0; i < firstWeekday; i++) {
    const emptyCell = document.createElement("span");
    emptyCell.className = "cal-day cal-day-empty";
    calendarDays.appendChild(emptyCell);
  }

  for (let day = 1; day <= daysInMonth; day++) {
    const iso = toISODate(calendarYear, calendarMonth, day);
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "cal-day";
    btn.textContent = String(day);
    btn.setAttribute("aria-label", formatDateLong(iso));

    if (iso === todayISO) btn.classList.add("is-today");
    if (datesWithEntries.has(iso)) btn.classList.add("has-entry");
    if (iso === selectedDateFilter) btn.classList.add("is-selected");

    btn.addEventListener("click", () => {
      if (selectedDateFilter === iso) {
        setDateFilter("");
      } else {
        setDateFilter(iso);
      }
      closeCalendarPopover();
    });

    calendarDays.appendChild(btn);
  }
}

// Rendu de la galerie
function renderGallery() {
  const favCount = allEntries.filter((item) => item.favorite).length;
  favCountBadge.textContent = String(favCount);

  const filtered = allEntries
    .filter((entry) => {
      if (showFavoritesOnly && !entry.favorite) return false;
      if (selectedDateFilter && entry.date !== selectedDateFilter) return false;
      return true;
    })
    .sort((a, b) => {
      if (b.date !== a.date) return b.date.localeCompare(a.date);
      return Number(b.createdAt || 0) - Number(a.createdAt || 0);
    });

  const filterParts = [];
  if (selectedDateFilter) {
    filterParts.push(`Jour : ${formatDateLong(selectedDateFilter)}`);
  }
  if (showFavoritesOnly) {
    filterParts.push("Favoris uniquement");
  }

  if (filterParts.length > 0) {
    filterSummary.textContent = `${filterParts.join(" • ")} (${filtered.length} souvenir${filtered.length > 1 ? "s" : ""})`;
    activeFiltersBar.classList.remove("hidden");
  } else {
    activeFiltersBar.classList.add("hidden");
  }

  galleryGrid.innerHTML = "";

  if (filtered.length === 0) {
    emptyState.classList.remove("hidden");
    if (allEntries.length === 0) {
      emptyMessage.textContent = "Aucun souvenir pour le moment";
      emptySubMessage.innerHTML =
        "Cliquez sur le bouton <strong>+</strong> pour ajouter votre première photo et vos pensées du jour.";
      emptyAddBtn.classList.remove("hidden");
    } else {
      emptyMessage.textContent = "Aucun souvenir trouvé";
      emptySubMessage.textContent =
        "Aucune photo ne correspond à votre recherche par jour ou à vos favoris.";
      emptyAddBtn.classList.add("hidden");
    }
    return;
  }

  emptyState.classList.add("hidden");

  for (const entry of filtered) {
    const card = document.createElement("article");
    card.className = "photo-card";
    card.tabIndex = 0;
    card.setAttribute("role", "button");
    card.setAttribute("aria-label", `Ouvrir le souvenir du ${formatDateLong(entry.date)}`);

    const frame = document.createElement("div");
    frame.className = "photo-frame";

    const img = document.createElement("img");
    img.src = entry.photo;
    img.alt = `Photo du ${formatDateShort(entry.date)}`;
    img.loading = "lazy";

    const dateBadge = document.createElement("span");
    dateBadge.className = "card-badge-date";
    dateBadge.textContent = formatDateShort(entry.date);

    frame.appendChild(img);
    frame.appendChild(dateBadge);

    if (entry.favorite) {
      const favBadge = document.createElement("span");
      favBadge.className = "card-badge-fav";
      favBadge.title = "Favori";
      favBadge.textContent = "♥";
      frame.appendChild(favBadge);
    }

    card.appendChild(frame);

    card.addEventListener("click", () => openDetailModal(entry.id));
    card.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        openDetailModal(entry.id);
      }
    });

    galleryGrid.appendChild(card);
  }
}

// Modals Ajout / Modification
function openAddModal() {
  editingEntryId = null;
  addModalTitle.textContent = "Nouveau souvenir";
  saveEntryBtn.textContent = "Enregistrer";
  addEntryForm.reset();
  pendingPhotoDataUrl = "";
  photoPreview.src = "";
  photoPreview.classList.add("hidden");
  uploadPlaceholder.classList.remove("hidden");
  entryDateInput.value = selectedDateFilter || getTodayISO();
  addModal.classList.remove("hidden");
}

function openEditModal(entry) {
  editingEntryId = entry.id;
  addModalTitle.textContent = "Modifier le souvenir";
  saveEntryBtn.textContent = "Enregistrer les modifications";
  addEntryForm.reset();
  pendingPhotoDataUrl = entry.photo;
  photoPreview.src = entry.photo;
  photoPreview.classList.remove("hidden");
  uploadPlaceholder.classList.add("hidden");
  entryDateInput.value = entry.date;
  entryNoteInput.value = entry.note;
  closeModal(detailModal);
  addModal.classList.remove("hidden");
}

function closeModal(modalElement) {
  modalElement.classList.add("hidden");
}

function updateDetailFavButton(isFavorite) {
  detailFavBtn.setAttribute("aria-pressed", String(isFavorite));
  if (isFavorite) {
    detailFavBtn.classList.add("is-favorite");
    detailHeartIcon.textContent = "♥";
    detailFavBtn.setAttribute("aria-label", "Retirer des favoris");
    detailFavBtn.title = "Retirer des favoris";
  } else {
    detailFavBtn.classList.remove("is-favorite");
    detailHeartIcon.textContent = "♡";
    detailFavBtn.setAttribute("aria-label", "Ajouter aux favoris");
    detailFavBtn.title = "Ajouter aux favoris";
  }
}

function openDetailModal(entryId) {
  const entry = allEntries.find((item) => item.id === entryId);
  if (!entry) return;

  selectedEntryId = entryId;
  detailPhoto.src = entry.photo;
  detailDate.textContent = formatDateLong(entry.date);
  detailNote.textContent = entry.note;
  updateDetailFavButton(Boolean(entry.favorite));
  detailModal.classList.remove("hidden");
}

// Événements
openAddModalBtn.addEventListener("click", openAddModal);
emptyAddBtn.addEventListener("click", openAddModal);

document.querySelectorAll("[data-close-modal]").forEach((btn) => {
  btn.addEventListener("click", () => {
    const targetId = btn.getAttribute("data-close-modal");
    const target = document.getElementById(targetId);
    if (target) closeModal(target);
  });
});

[addModal, detailModal].forEach((backdrop) => {
  backdrop.addEventListener("click", (e) => {
    if (e.target === backdrop) {
      closeModal(backdrop);
    }
  });
});

document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    if (!addModal.classList.contains("hidden")) closeModal(addModal);
    if (!detailModal.classList.contains("hidden")) closeModal(detailModal);
    if (!calendarPopover.classList.contains("hidden")) closeCalendarPopover();
  }
});

toggleCalendarBtn.addEventListener("click", (e) => {
  e.stopPropagation();
  if (calendarPopover.classList.contains("hidden")) {
    openCalendarPopover();
  } else {
    closeCalendarPopover();
  }
});

document.addEventListener("click", (e) => {
  if (
    !calendarPopover.classList.contains("hidden") &&
    !calendarPopover.contains(e.target) &&
    !toggleCalendarBtn.contains(e.target)
  ) {
    closeCalendarPopover();
  }
});

photoInput.addEventListener("change", (e) => {
  const file = e.target.files?.[0];
  if (!file) return;

  const reader = new FileReader();
  reader.onload = (event) => {
    pendingPhotoDataUrl = event.target.result;
    photoPreview.src = pendingPhotoDataUrl;
    photoPreview.classList.remove("hidden");
    uploadPlaceholder.classList.add("hidden");
  };
  reader.readAsDataURL(file);
});

addEntryForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  if (!pendingPhotoDataUrl) {
    alert("Veuillez choisir une photo.");
    return;
  }

  saveEntryBtn.disabled = true;
  try {
    const payload = {
      photo: pendingPhotoDataUrl,
      date: entryDateInput.value || getTodayISO(),
      note: entryNoteInput.value.trim(),
    };

    if (editingEntryId) {
      const updated = await updateEntry(editingEntryId, payload);
      const idx = allEntries.findIndex((item) => item.id === editingEntryId);
      if (idx !== -1) allEntries[idx] = updated;
      editingEntryId = null;
    } else {
      const created = await createEntry(payload);
      allEntries.push(created);
    }

    closeModal(addModal);
    renderCalendar();
    renderGallery();
  } catch (err) {
    console.error(err);
    alert("Une erreur est survenue lors de l'enregistrement.");
  } finally {
    saveEntryBtn.disabled = false;
  }
});

detailFavBtn.addEventListener("click", async () => {
  if (!selectedEntryId) return;
  const entry = allEntries.find((item) => item.id === selectedEntryId);
  if (!entry) return;

  const nextFav = !entry.favorite;
  try {
    const updated = await updateEntry(entry.id, { favorite: nextFav });
    entry.favorite = updated.favorite;
    updateDetailFavButton(entry.favorite);
    renderGallery();
  } catch (err) {
    console.error(err);
  }
});

editEntryBtn.addEventListener("click", () => {
  if (!selectedEntryId) return;
  const entry = allEntries.find((item) => item.id === selectedEntryId);
  if (!entry) return;
  openEditModal(entry);
});

deleteEntryBtn.addEventListener("click", async () => {
  if (!selectedEntryId) return;
  const confirmed = window.confirm("Voulez-vous vraiment supprimer ce souvenir ?");
  if (!confirmed) return;

  try {
    await removeEntry(selectedEntryId);
    allEntries = allEntries.filter((item) => item.id !== selectedEntryId);
    selectedEntryId = null;
    closeModal(detailModal);
    renderCalendar();
    renderGallery();
  } catch (err) {
    console.error(err);
    alert("Impossible de supprimer ce souvenir.");
  }
});

dateFilterInput.addEventListener("change", (e) => {
  setDateFilter(e.target.value);
});

clearDateBtn.addEventListener("click", () => setDateFilter(""));
calClearBtn.addEventListener("click", () => {
  setDateFilter("");
  closeCalendarPopover();
});

calPrevBtn.addEventListener("click", () => {
  calendarMonth -= 1;
  if (calendarMonth < 0) {
    calendarMonth = 11;
    calendarYear -= 1;
  }
  renderCalendar();
});

calNextBtn.addEventListener("click", () => {
  calendarMonth += 1;
  if (calendarMonth > 11) {
    calendarMonth = 0;
    calendarYear += 1;
  }
  renderCalendar();
});

favFilterBtn.addEventListener("click", () => {
  showFavoritesOnly = !showFavoritesOnly;
  favFilterBtn.setAttribute("aria-pressed", String(showFavoritesOnly));
  renderGallery();
});

// Initialisation
(async function init() {
  try {
    allEntries = await fetchEntries();
  } catch (err) {
    console.error("Erreur lors du chargement :", err);
    allEntries = [];
  }
  renderCalendar();
  renderGallery();
})();
