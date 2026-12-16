"use strict";
// Footer theme picker: Dark (the default), Light or System. A choice other
// than Dark is saved in localStorage and applied before first paint by a small inline script in
// the page head; this script wires up the picker and keeps theme-color in step.
const STORAGE_KEY = 'theme';
const root = document.documentElement;
const select = document.querySelector('#theme-select');
const themeColors = [...document.querySelectorAll('meta[name="theme-color"]')];
const defaultColors = themeColors.map((meta) => meta.content);
function savedTheme() {
    try {
        const value = localStorage.getItem(STORAGE_KEY);
        return value === 'light' || value === 'system' ? value : 'dark';
    }
    catch {
        return 'dark';
    }
}
function applyTheme(theme) {
    if (theme === 'system')
        delete root.dataset.theme;
    else
        root.dataset.theme = theme;
    // The theme-color tags follow the system setting; override both when forced.
    const surface = getComputedStyle(root).getPropertyValue('--surface').trim();
    themeColors.forEach((meta, i) => {
        meta.content = theme === 'system' ? defaultColors[i] : surface;
    });
}
function saveTheme(theme) {
    try {
        if (theme === 'dark')
            localStorage.removeItem(STORAGE_KEY);
        else
            localStorage.setItem(STORAGE_KEY, theme);
    }
    catch {
        // Storage unavailable (private mode, blocked): the choice lasts for this page only.
    }
}
if (select) {
    const theme = savedTheme();
    select.value = theme;
    applyTheme(theme);
    select.addEventListener('change', () => {
        const theme = select.value;
        applyTheme(theme);
        saveTheme(theme);
    });
    select.closest('label')?.removeAttribute('hidden');
}
//# sourceMappingURL=theme.js.map