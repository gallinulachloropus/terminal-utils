import { HANDOFF_KEY, ToolPage } from '../../toybox/tool-page.js';
import { sedArgs } from './sed-command.js';
const $ = (selector) => document.querySelector(selector);
const scriptInput = $('#script');
const flagN = $('#flag-n');
const flagE = $('#flag-e');
function selectedFlags() {
    return [flagN.checked && '-n', flagE.checked && '-E'].filter((f) => !!f);
}
// Other tools link here with ?script=…&flags=… and hand over their input text.
const params = new URLSearchParams(location.search);
let sampleInput = 'hello world\ngoodbye world\n';
if (params.has('script')) {
    scriptInput.value = params.get('script') ?? '';
    const flags = (params.get('flags') ?? '').split(' ');
    flagN.checked = flags.includes('-n');
    flagE.checked = flags.includes('-E');
    try {
        sampleInput = sessionStorage.getItem(HANDOFF_KEY) ?? sampleInput;
        sessionStorage.removeItem(HANDOFF_KEY);
    }
    catch {
        // Storage blocked; keep the sample text.
    }
}
const page = new ToolPage(() => ({ stages: [{ command: 'sed', args: sedArgs({ script: scriptInput.value, flags: selectedFlags() }) }] }), { program: 'sed', sampleInput, downloadSuffix: '-edited', timeoutHint: 'Does the script loop forever?', showExitZero: true });
page.watch(scriptInput, flagN, flagE);
for (const button of Array.from(document.querySelectorAll('[data-example]'))) {
    button.addEventListener('click', () => {
        const { script = '', flags = '', input = '' } = button.dataset;
        scriptInput.value = script;
        flagN.checked = flags.includes('n');
        flagE.checked = flags.includes('E');
        page.setInput(input);
        scriptInput.focus();
    });
}
//# sourceMappingURL=main.js.map