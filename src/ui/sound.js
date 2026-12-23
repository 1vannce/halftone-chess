// The mute button. Sound is on by default.

import { loadPreference, savePreference } from './preferences.js';

export const isSoundOn = () => loadPreference('sound', 'on') !== 'off';

// onChange gets true when the player turns the sound on, and false for off.
export function setUpSound(button, onChange) {
  let isOn = isSoundOn();

  const show = () => {
    button.setAttribute('aria-label', isOn ? 'Turn sound off' : 'Turn sound on');
    button.querySelector('.waves').setAttribute('display', isOn ? 'inline' : 'none');
    button.querySelector('.cross').setAttribute('display', isOn ? 'none' : 'inline');
  };

  show();
  button.addEventListener('click', () => {
    isOn = !isOn;
    show();
    savePreference('sound', isOn ? 'on' : 'off');
    onChange(isOn);
  });
}
