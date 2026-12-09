"use strict";
// Filters the tool list on the index page. Without JavaScript the full list shows.
const filterBox = document.querySelector('.filter');
const input = document.querySelector('#filter');
const tools = Array.from(document.querySelectorAll('#tool-list > .tool'));
const noResults = document.querySelector('#no-results');
const filterStatus = document.querySelector('#filter-status');
function applyFilter() {
    const terms = input.value.toLowerCase().split(/\s+/).filter(Boolean);
    let shown = 0;
    for (const tool of tools) {
        const haystack = tool.dataset.search ?? '';
        const match = terms.every((term) => haystack.includes(term));
        tool.hidden = !match;
        if (match)
            shown++;
    }
    noResults.hidden = shown > 0;
    // Announced to screen readers; silent while the filter is empty.
    filterStatus.textContent = terms.length ? `${shown} ${shown === 1 ? 'tool' : 'tools'} found` : '';
}
filterBox.hidden = false;
input.addEventListener('input', applyFilter);
// Browsers may restore the input's value on back/forward navigation.
applyFilter();
//# sourceMappingURL=index.js.map