export function buildConfirmationMeta(
  toolName: string,
  args: Record<string, unknown>
): { reason: string; impact: string } {
  if (toolName === 'delete_file') {
    return {
      reason: 'Permanent file/folder deletion requires explicit user approval.',
      impact: `Deletes "${String(args.filePath ?? '')}" permanently.`,
    };
  }
  if (toolName === 'delete_project') {
    return {
      reason: 'प्रोजेक्ट को हमेशा के लिए हटाने से पहले आपकी अनुमति ज़रूरी है।',
      impact: `Permanently deletes entire project folder "Projects/${String(args.projectName ?? '')}".`,
    };
  }
  if (toolName === 'organize_files') {
    return {
      reason: 'Moving multiple files into categorized folders changes directory structure.',
      impact: `Moves files inside "${String(args.directory ?? 'Downloads')}" into subfolders.`,
    };
  }
  if (toolName === 'run_approved_dev_command') {
    return {
      reason: 'Running workspace developer checks executes a local process.',
      impact: `Runs allowlisted command "${String(args.presetCommand ?? '')}" in "${String(args.projectPath ?? '')}".`,
    };
  }
  if (toolName === 'run_system_command') {
    const scope = args.projectName ? `Projects/${String(args.projectName)}` : 'workspace root';
    return {
      reason: 'Executing a terminal/system command requires explicit user approval.',
      impact: `Runs "${String(args.command ?? '')}" inside ${scope}.`,
    };
  }
  if (toolName === 'start_local_server') {
    const proj = args.projectName ? String(args.projectName) : 'latest HTML project';
    const cmd = args.command
      ? String(args.command)
      : `Built-in Node static HTTP server on Projects/${proj}`;
    const portHint = args.port ? ` (port ${String(args.port)})` : '';
    return {
      reason: 'लोकल सर्वर शुरू करने और पोर्ट खोलने से पहले आपकी अनुमति ज़रूरी है।',
      impact: `CMD: ${cmd}${portHint} — फिर लाइव लिंक वेरीफाई करके ब्राउज़र में खोला जाएगा।`,
    };
  }
  if (toolName === 'stop_local_server') {
    return {
      reason: 'चल रहे लोकल सर्वर को बंद करने से पहले आपकी अनुमति ज़रूरी है।',
      impact: `Stops managed local server "${String(args.target ?? '')}".`,
    };
  }
  return {
    reason: 'This action modifies files or system state.',
    impact: `Executes ${toolName}.`,
  };
}
