require("dotenv").config();
const express = require("express");
const path = require("path");
const fs = require("fs");
const crypto = require("crypto");
const { createClient } = require("@supabase/supabase-js");

const app = express();
const PORT = process.env.PORT || 8080;

const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_KEY = process.env.SUPABASE_KEY;
const isSupabaseConfigured =
  Boolean(SUPABASE_URL) &&
  Boolean(SUPABASE_KEY) &&
  !SUPABASE_URL.includes("votre-projet") &&
  !SUPABASE_KEY.includes("votre-cle");

const supabase = isSupabaseConfigured
  ? createClient(SUPABASE_URL, SUPABASE_KEY)
  : null;

// Fallback local JSON si .env Supabase n'est pas encore configuré
const DATA_DIR = path.join(__dirname, "data");
const LOCAL_DB_PATH = path.join(DATA_DIR, "entries.json");

function readLocalEntries() {
  if (!fs.existsSync(LOCAL_DB_PATH)) return [];
  try {
    const raw = fs.readFileSync(LOCAL_DB_PATH, "utf8");
    return JSON.parse(raw);
  } catch {
    return [];
  }
}

function writeLocalEntries(entries) {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  fs.writeFileSync(LOCAL_DB_PATH, JSON.stringify(entries, null, 2), "utf8");
}

function mapEntryFromRow(row) {
  return {
    id: row.id,
    photo: row.photo_url,
    date: row.date,
    note: row.note,
    favorite: Boolean(row.favorite),
    createdAt: row.created_at,
  };
}

async function uploadPhotoToSupabase(photoDataUrl, entryId) {
  const match = /^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/.exec(photoDataUrl);
  if (!match) return photoDataUrl;

  const mimeType = match[1];
  const ext = mimeType.split("/")[1].replace("jpeg", "jpg");
  const buffer = Buffer.from(match[2], "base64");
  const filePath = `${entryId}-${Date.now()}.${ext}`;

  const { error: uploadError } = await supabase.storage
    .from("photos")
    .upload(filePath, buffer, {
      contentType: mimeType,
      upsert: true,
    });

  if (uploadError) {
    console.warn("Avertissement stockage Supabase (fallback data URL) :", uploadError.message);
    return photoDataUrl;
  }

  const { data } = supabase.storage.from("photos").getPublicUrl(filePath);
  return data?.publicUrl || photoDataUrl;
}

app.use(express.json({ limit: "20mb" }));
app.use(express.static(path.join(__dirname, "public")));

app.get("/api/health", (req, res) => {
  res.json({
    ok: true,
    storage: isSupabaseConfigured ? "supabase" : "local-fallback",
  });
});

// Lister tous les souvenirs
app.get("/api/entries", async (req, res) => {
  try {
    if (supabase) {
      const { data, error } = await supabase
        .from("entries")
        .select("*")
        .order("date", { ascending: false })
        .order("created_at", { ascending: false });

      if (error) throw error;
      return res.json(data.map(mapEntryFromRow));
    }

    const entries = readLocalEntries().sort((a, b) => {
      if (b.date !== a.date) return b.date.localeCompare(a.date);
      return (b.createdAt || 0) - (a.createdAt || 0);
    });
    return res.json(entries);
  } catch (err) {
    console.error("GET /api/entries error:", err);
    return res.status(500).json({ error: "Impossible de charger les souvenirs." });
  }
});

// Créer un souvenir
app.post("/api/entries", async (req, res) => {
  try {
    const { photo, date, note } = req.body;
    if (!photo || !date) {
      return res.status(400).json({ error: "Photo et date requises." });
    }

    const id = crypto.randomUUID();

    if (supabase) {
      const photoUrl = await uploadPhotoToSupabase(photo, id);
      const { data, error } = await supabase
        .from("entries")
        .insert({
          id,
          photo_url: photoUrl,
          date,
          note: (note || "").trim(),
          favorite: false,
        })
        .select()
        .single();

      if (error) throw error;
      return res.status(201).json(mapEntryFromRow(data));
    }

    const entries = readLocalEntries();
    const newEntry = {
      id,
      photo,
      date,
      note: (note || "").trim(),
      favorite: false,
      createdAt: Date.now(),
    };
    entries.push(newEntry);
    writeLocalEntries(entries);
    return res.status(201).json(newEntry);
  } catch (err) {
    console.error("POST /api/entries error:", err);
    return res.status(500).json({ error: "Impossible d'enregistrer le souvenir." });
  }
});

// Modifier un souvenir (photo, date, note, ou favori)
app.put("/api/entries/:id", async (req, res) => {
  try {
    const { id } = req.params;
    const { photo, date, note, favorite } = req.body;

    if (supabase) {
      const updates = {};
      if (typeof date === "string") updates.date = date;
      if (typeof note === "string") updates.note = note.trim();
      if (typeof favorite === "boolean") updates.favorite = favorite;
      if (typeof photo === "string" && photo.length > 0) {
        updates.photo_url = photo.startsWith("data:image/")
          ? await uploadPhotoToSupabase(photo, id)
          : photo;
      }

      const { data, error } = await supabase
        .from("entries")
        .update(updates)
        .eq("id", id)
        .select()
        .single();

      if (error) throw error;
      return res.json(mapEntryFromRow(data));
    }

    const entries = readLocalEntries();
    const idx = entries.findIndex((item) => item.id === id);
    if (idx === -1) {
      return res.status(404).json({ error: "Souvenir introuvable." });
    }

    if (typeof date === "string") entries[idx].date = date;
    if (typeof note === "string") entries[idx].note = note.trim();
    if (typeof favorite === "boolean") entries[idx].favorite = favorite;
    if (typeof photo === "string" && photo.length > 0) entries[idx].photo = photo;

    writeLocalEntries(entries);
    return res.json(entries[idx]);
  } catch (err) {
    console.error("PUT /api/entries/:id error:", err);
    return res.status(500).json({ error: "Impossible de modifier le souvenir." });
  }
});

// Supprimer un souvenir
app.delete("/api/entries/:id", async (req, res) => {
  try {
    const { id } = req.params;

    if (supabase) {
      const { error } = await supabase.from("entries").delete().eq("id", id);
      if (error) throw error;
      return res.json({ deleted: true });
    }

    const entries = readLocalEntries();
    const filtered = entries.filter((item) => item.id !== id);
    writeLocalEntries(filtered);
    return res.json({ deleted: true });
  } catch (err) {
    console.error("DELETE /api/entries/:id error:", err);
    return res.status(500).json({ error: "Impossible de supprimer le souvenir." });
  }
});

app.listen(PORT, () => {
  console.log(`Serveur démarré sur http://localhost:${PORT}`);
  if (isSupabaseConfigured) {
    console.log("Mode stockage : Supabase connecté.");
  } else {
    console.log(
      "Mode stockage : Local temporaire (ajoutez SUPABASE_URL et SUPABASE_KEY dans .env pour activer Supabase)."
    );
  }
});
