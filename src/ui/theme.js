// Day and night, with a sun and moon button. Night is the default.

import { loadPreference, savePreference } from './preferences.js';

export function setUpTheme(button) {
  const show = (theme) => {
    document.body.dataset.theme = theme;
    button.setAttribute('aria-label', theme === 'day' ? 'Switch to night' : 'Switch to day');
  };

  show(loadPreference('theme') === 'day' ? 'day' : 'night');
  button.addEventListener('click', () => {
    const theme = document.body.dataset.theme === 'day' ? 'night' : 'day';
    show(theme);
    savePreference('theme', theme);
  });
}
