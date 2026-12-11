import { nextTick, readonly, ref } from 'vue';

type Theme = 'system' | 'light' | 'dark';

const storageKey = 'english-app-theme';
const systemTheme = window.matchMedia('(prefers-color-scheme: dark)');

function readTheme(): Theme {
  try {
    const saved = localStorage.getItem(storageKey);
    if (saved === 'dark' || saved === 'light') return saved;
  } catch {
    // The browser may block access to local storage.
  }
  return 'system';
}

const theme = ref<Theme>(readTheme());
const dark = ref(false);
let transitioning = false;

function resolvesToDark(value: Theme) {
  return value === 'dark' || (value === 'system' && systemTheme.matches);
}

function applyTheme() {
  dark.value = resolvesToDark(theme.value);
  document.documentElement.classList.toggle('dark', dark.value);
}

export function setTheme(value: Theme) {
  theme.value = value;
  applyTheme();
  try {
    localStorage.setItem(storageKey, value);
  } catch {
    // The theme still applies for this session.
  }
}

// Reveal the new theme from the switch, using the View Transition API.
export async function transitionTheme(value: Theme, origin: HTMLElement) {
  if (transitioning) return;
  if (
    !document.startViewTransition ||
    window.matchMedia('(prefers-reduced-motion: reduce)').matches ||
    resolvesToDark(value) === dark.value
  ) {
    setTheme(value);
    return;
  }

  const { left, top, width, height } = origin.getBoundingClientRect();
  const centerX = left + width / 2;
  const centerY = top + height / 2;
  const radius = Math.hypot(
    Math.max(centerX, window.innerWidth - centerX),
    Math.max(centerY, window.innerHeight - centerY),
  );
  const root = document.documentElement;
  transitioning = true;
  root.classList.add('theme-transition');

  try {
    const transition = document.startViewTransition(async () => {
      setTheme(value);
      await nextTick();
    });
    const animateReveal = transition.ready.then(
      () => {
        root.animate(
          { clipPath: [`circle(0px at ${centerX}px ${centerY}px)`, `circle(${radius}px at ${centerX}px ${centerY}px)`] },
          { duration: 500, easing: 'ease-in', pseudoElement: '::view-transition-new(root)' },
        );
      },
      () => {}, // The browser can skip the animation, for example when the tab is hidden.
    );
    await Promise.all([animateReveal, transition.finished]);
  } catch {
    setTheme(value);
  } finally {
    root.classList.remove('theme-transition');
    transitioning = false;
  }
}

export const themePreference = readonly(theme);
export const isDarkTheme = readonly(dark);

applyTheme();
systemTheme.addEventListener('change', applyTheme);
window.addEventListener('storage', event => {
  if (event.key === storageKey || event.key === null) {
    theme.value = readTheme();
    applyTheme();
  }
});
