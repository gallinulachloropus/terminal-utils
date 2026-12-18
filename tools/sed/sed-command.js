/** sed's arguments. A script starting with "-" would be read as an option, so it gets -e. */
export function sedArgs(stage) {
    return [...stage.flags, ...(stage.script.startsWith('-') ? ['-e'] : []), stage.script];
}
/** Turns a sed command into toybox stages, linking single scripts to the sed editor. */
export function sedToolCommand(command) {
    if (!('stages' in command))
        return command;
    // The editor takes a single script, so only offer it for one stage.
    const single = command.stages.length === 1 ? command.stages[0] : undefined;
    return {
        stages: command.stages.map((stage) => ({ command: 'sed', args: sedArgs(stage) })),
        editorUrl: single && `/tools/sed/?${new URLSearchParams({ script: single.script, flags: single.flags.join(' ') })}`,
        notice: command.notice,
    };
}
//# sourceMappingURL=sed-command.js.map