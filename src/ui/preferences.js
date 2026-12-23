// Small choices that outlive a game. They are lost if the browser blocks storage.

const key = (name) => `halftone-chess:${name}`;

export function loadPreference(name, fallback) {
  try {
    return localStorage.getItem(key(name)) ?? fallback;
  } catch {
    return fallback;
  }
}

export function savePreference(name, value) {
  try {
    localStorage.setItem(key(name), value);
  } catch {
    // The choice still holds until the page closes
  }
}
