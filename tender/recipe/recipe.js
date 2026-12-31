"use strict";

const root = "https://firestore.googleapis.com/v1/projects/tender-25289/databases/(default)/documents/";
const missing = "unavailable";
const invalid = "invalid";
const isID = (value, min) => typeof value === "string" && value.length >= min && value.length <= 10 && !/[^0-9]/.test(value);
const string = field => typeof field?.stringValue === "string" ? field.stringValue : "";
const active = fields => fields?.Active === undefined || fields.Active?.booleanValue === true;
const visible = (recipe, source) => !!recipe && !!source && active(recipe)
  && (active(source) || recipe.Source_visibility_override?.booleanValue === true);

function recipeID(query) {
  const id = query.startsWith("?id=") ? query.slice(4) : "";
  return isID(id, 5) ? id : null;
}

function safeLink(value) {
  try {
    const url = new URL(value);
    if (url.protocol === "https:" && !url.username && !url.password) return url.href;
  } catch {}
  return null;
}

async function documentFields(collection, id) {
  const response = await fetch(root + collection + "/" + id, {
    signal: AbortSignal.timeout(12000), credentials: "omit", cache: "no-store", redirect: "error"
  });
  if (response.status === 404 || response.status === 403) throw Error(missing);
  if (!response.ok) throw Error("offline");
  const { fields } = await response.json();
  if (!fields || (collection !== "CatalogCredits" && !string(fields.Title).trim())) throw Error(missing);
  return fields;
}

function amount(row, servings, metric) {
  if (row.type !== "ingredient") return "";
  const fixed = row.raw.includes("/");
  let value = Number(row.raw.split("/")[0].trim().replace(",", ".")) * (fixed ? 1 : servings);
  let unit = row.unit.trim().toLowerCase();
  if (unit === "whole") unit = "";
  const oz = 2.95735295625;
  const factor = new Map([["cl", 1], ["ml", 0.1], ["dl", 10], ["oz", oz]]).get(unit);
  if (factor && !metric) { value *= factor / oz; unit = "oz"; }
  else if (unit === "oz") { value *= oz; unit = "cl"; }
  if (!Number.isFinite(value) || value === 0) return unit;
  // Keep tiny doses visible when converting to ounces, as in Tender and the App Clip.
  const rounded = Math.abs(value) < .01 ? Number(value.toPrecision(2)) : Number(value.toFixed(2));
  const digits = Math.abs(rounded) < .0001 ? rounded.toExponential() : String(rounded);
  const label = digits.replace(/^0\./, ".");
  return [label, unit].filter(Boolean).join(" ");
}

// References in prose are optional. A hidden or deleted related drink must
// never disclose its title or prevent the main drink from being displayed.
async function reference(id, read) {
  try {
    if (id.length === 3) {
      const source = await read("Sources", id);
      return active(source) ? string(source.Title) : "Unavailable source";
    }
    if (id.length === 4) return string((await read("Ingredients", id)).Title);
    const recipe = await read("Recipes", id);
    const source = string(recipe.Source);
    if (!active(recipe) || !isID(source, 3)) return "Unavailable recipe";
    return visible(recipe, await read("Sources", source)) ? string(recipe.Title) : "Unavailable recipe";
  } catch {
    return id.length === 4 ? "Unavailable ingredient" : id.length === 3 ? "Unavailable source" : "Unavailable recipe";
  }
}

// Contribution images use a versioned public object and a separate credit
// record. Do not fetch arbitrary addresses or unpublished uploads.
function photoURL(id, fields, credits) {
  const value = string(fields.Image_source);
  if (value.toLowerCase() === "github") return "https://raw.githubusercontent.com/MARYEL1/Tender/main/Photos/" + id + ".jpg";
  const prefix = "https://firebasestorage.googleapis.com/v0/b/tender-25289.firebasestorage.app/o/PublishedContributions%2F";
  if (!value.startsWith(prefix) || value !== string(credits?.imageURL)
      || !string(credits?.imageOwner).trim() || !string(credits?.imageLicense).trim()) return null;
  const uuid = "[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}";
  const path = new RegExp("^" + uuid + "%2F[1-9][0-9]{0,9}\\.jpg\\?alt=media&token=" + uuid + "$");
  return path.test(value.slice(prefix.length)) ? value : null;
}

async function load(id, read = documentFields) {
  if (!isID(id, 5)) throw Error(invalid);
  const fields = await read("Recipes", id);
  const sourceID = string(fields.Source);
  if (!active(fields) || !isID(sourceID, 3)) throw Error(missing);
  const source = await read("Sources", sourceID);
  if (!visible(fields, source)) throw Error(missing);
  const items = fields.Ingredients?.arrayValue?.values || [];
  if (!items.length || items.length > 150) throw Error(missing);
  const titles = new Map([[sourceID, active(source) ? string(source.Title) : "Unavailable source"], [id, string(fields.Title)]]);
  const ingredients = new Set();
  const rows = items.map(item => {
    const row = item.mapValue?.fields || {};
    const type = string(row.type);
    if (type === "divider") {
      if (typeof row.label?.stringValue !== "string") throw Error(missing);
      return { type, label: string(row.label) };
    }
    if (type === "ingredient") {
      const units = ["cl", "ml", "dl", "oz", "dash", "barsp", "piece", "wedge", " ", "whole", "pinch", "rim", "rinse"];
      if (typeof row.amount?.stringValue !== "string" || !units.includes(string(row.unit).toLowerCase())) throw Error(missing);
    }
    const ingredient = string(row.ingredientId);
    if (!["ingredient", "garnish"].includes(type) || !isID(ingredient, 4)) throw Error(missing);
    const alias = string(row.alias);
    if (!alias.trim()) ingredients.add(ingredient);
    return { type, ingredient, label: alias.trim(), raw: string(row.amount), unit: string(row.unit) };
  });
  const steps = string(fields.Instructions);
  const extra = string(fields.Extra_info);
  const mentions = (steps + "\n" + extra).matchAll(/\[([0-9]{3,10})\]/g);
  const optional = new Set();
  for (const [_, key] of mentions) {
    if (!titles.has(key) && !ingredients.has(key) && optional.size < 30) optional.add(key);
  }
  if (ingredients.size > 100) throw Error(missing);
  const credits = Promise.resolve().then(() => read("CatalogCredits", "Recipes__" + id)).catch(() => null);
  // Limit concurrent reads even on a long preparation.
  const ids = [...ingredients, ...optional];
  for (let index = 0; index < ids.length; index += 8) {
    await Promise.all(ids.slice(index, index + 8).map(async key => {
      const title = optional.has(key) ? await reference(key, read) : string((await read("Ingredients", key)).Title);
      titles.set(key, title);
    }));
  }
  for (const row of rows) {
    if (row.type !== "divider" && !row.label) row.label = titles.get(row.ingredient);
  }
  const resolve = value => value.replace(/\[([0-9]{3,10})\]/g, (original, key) => titles.get(key) || original);
  const by = await credits;
  const attribution = string(fields.Image_info).trim();
  const glass = fields.Special_glass?.booleanValue === true ? "Special glass" : string(fields.Glass);
  return {
    id, rows, title: string(fields.Title), source: string(source.Title), steps: resolve(steps), extra: resolve(extra),
    method: [string(fields.Method), glass, string(fields.Serving)].filter(Boolean).join(" · "),
    batch: string(fields.Method).trim().toLowerCase() === "batch",
    original: safeLink(string(fields.Link)),
    credit: attribution.replace("Image by:", "").trim() ? attribution.replace(/\s*\n\s*/g, " ") : "",
    contributor: string(by?.name), sourceName: string(by?.sourceTitle), sourceLink: safeLink(string(by?.sourceURL)),
    imageOwner: [string(by?.imageOwner), string(by?.imageLicense)].filter(Boolean).join(" · "),
    license: safeLink(string(by?.imageLicenseURL)),
    photo: photoURL(id, fields, by)
  };
}

function show(value) {
  const el = key => document.getElementById(key);
  let count = 1;
  let metric = true;
  function refresh() {
    const unit = value.batch ? [" batch", " batches"] : [" drink", " drinks"];
    el("count").textContent = count + unit[count === 1 ? 0 : 1];
    el("less").disabled = count <= 1;
    el("more").disabled = count >= 24;
    el("metric").setAttribute("aria-pressed", String(metric));
    el("oz").setAttribute("aria-pressed", String(!metric));
    const list = el("rows");
    list.replaceChildren();
    for (const row of value.rows) {
      const li = document.createElement("li");
      li.className = row.type;
      if (row.type === "ingredient") {
        const qty = document.createElement("b");
        qty.textContent = amount(row, count, metric);
        li.append(qty);
      }
      const label = document.createElement("span");
      label.textContent = row.label;
      li.append(label);
      list.append(li);
    }
  }
  el("more").onclick = () => { count = Math.min(24, count + 1); refresh(); };
  el("less").onclick = () => { count = Math.max(1, count - 1); refresh(); };
  el("oz").onclick = () => { metric = false; refresh(); };
  el("metric").onclick = () => { metric = true; refresh(); };
  el("batch").hidden = !value.rows.some(row => row.raw?.includes("/"));
  el("share").onclick = async () => {
    const url = "https://engsvik.com/tender/recipe/?id=" + value.id;
    el("feedback").textContent = "";
    try {
      if (navigator.share) await navigator.share({ title: value.title + " · Tender", url });
      else { await navigator.clipboard.writeText(url); el("feedback").textContent = "Link copied"; }
    } catch (error) {
      if (error.name !== "AbortError") el("feedback").textContent = "Copy the link from your address bar.";
    }
  };
  document.title = value.title + " · Tender";
  for (const key of ["title", "source", "method", "steps", "extra", "credit"]) el(key).textContent = value[key];
  if (!value.steps) el("steps").textContent = "No instructions are available.";
  el("extra").hidden = !value.extra;
  if (value.original) {
    el("original").href = value.original;
    el("original").hidden = false;
  }
  for (const [prefix, text] of [["Submitted by ", value.contributor], ["Original source · ", value.sourceName], ["Image · ", value.imageOwner]]) {
    if (text) {
      const p = document.createElement("p");
      p.textContent = prefix + text;
      el("credits").append(p);
    }
  }
  for (const [title, url] of [["Original source ↗", value.sourceLink], ["Image license ↗", value.license]]) {
    if (url && url !== value.original) {
      const a = document.createElement("a");
      a.href = url;
      a.textContent = title;
      a.rel = "noopener noreferrer";
      el("credits").append(a);
    }
  }
  if (value.photo) {
    el("photo").onload = () => { el("hero").hidden = false; };
    el("photo").src = value.photo;
  }
  el("open").href = "tender://recipe/" + value.id;
  el("open").hidden = false;
  refresh();
  el("notice").hidden = true;
  el("recipe").hidden = false;
}

if (typeof document !== "undefined") {
  load(recipeID(location.search)).then(show).catch(error => {
    const gone = error.message === missing || error.message === invalid;
    document.getElementById("notice-title").textContent = gone ? "Recipe unavailable" : "Couldn’t load the recipe";
    document.getElementById("message").textContent = gone
      ? "This link is incomplete or the recipe is no longer available."
      : "Check your internet connection and try again.";
    const retry = document.getElementById("retry");
    retry.hidden = gone;
    retry.onclick = () => location.reload();
  });
}

if (typeof module !== "undefined") module.exports = { recipeID, safeLink, visible, amount, load };
