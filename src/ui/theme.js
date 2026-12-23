// Day and night, with a sun and moon button. Night is the default.

import { loadPreference, savePreference } from './preferences.js';

// onChange gets 'day' or 'night', also once at the start.
export function setUpTheme(button, onChange) {
  const show = (theme) => {
    document.body.dataset.theme = theme;
    button.setAttribute('aria-label', theme === 'day' ? 'Switch to night' : 'Switch to day');
    onChange(theme);
  };

  show(loadPreference('theme') === 'day' ? 'day' : 'night');
  button.addEventListener('click', () => {
    const theme = document.body.dataset.theme === 'day' ? 'night' : 'day';
    show(theme);
    savePreference('theme', theme);
  });
}
