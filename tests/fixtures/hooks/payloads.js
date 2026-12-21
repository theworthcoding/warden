// Hook payloads per agent, in each agent's documented form (read 2026-12-22). All are synthetic:
// none was recorded from a running agent yet; phase 7 replaces them with recordings where the agent is installed.
// Sources: Claude Code hooks reference; Codex hooks page; Copilot CLI hooks reference (camelCase events);
// Antigravity CLI hooks page (SessionStart, PreInvocation, PreToolUse).
import { join } from 'node:path';

const claudeBase = (cwd, ev) => ({ session_id: 'sess-1', transcript_path: '/tmp/t.jsonl', cwd, hook_event_name: ev, permission_mode: 'default' });
const codexBase = (cwd, ev) => ({ session_id: 'sess-1', transcript_path: '/tmp/t.jsonl', cwd, hook_event_name: ev, model: 'gpt' });
const copilotBase = (cwd) => ({ sessionId: 'sess-1', timestamp: 1766400000000, cwd });
const agyBase = (cwd, ev) => ({ conversationId: 'c-1', workspacePaths: [cwd], transcriptPath: '/tmp/t.jsonl', artifactDirectoryPath: '/tmp/a', modelName: 'gemini', hookEventName: ev, cwd });

const patch = (path, content) => `*** Begin Patch\n*** Add File: ${path}\n${content.split('\n').map((l) => `+${l}`).join('\n')}\n*** End Patch\n`;

export const P = {
  claude: {
    session_start: (cwd) => ({ ...claudeBase(cwd, 'SessionStart'), source: 'startup' }),
    prompt: (cwd, prompt) => ({ ...claudeBase(cwd, 'UserPromptSubmit'), prompt }),
    read: (cwd, p) => ({ ...claudeBase(cwd, 'PreToolUse'), tool_name: 'Read', tool_input: { file_path: join(cwd, p) } }),
    write: (cwd, p, content) => ({ ...claudeBase(cwd, 'PreToolUse'), tool_name: 'Write', tool_input: { file_path: join(cwd, p), content } }),
    shell: (cwd, command) => ({ ...claudeBase(cwd, 'PreToolUse'), tool_name: 'Bash', tool_input: { command, description: 'run' } }),
    warden: (cwd) => ({ ...claudeBase(cwd, 'PreToolUse'), tool_name: 'mcp__plugin_warden_warden__doctor', tool_input: {} }),
  },
  codex: {
    session_start: (cwd) => ({ ...codexBase(cwd, 'SessionStart'), source: 'startup' }),
    prompt: (cwd, prompt) => ({ ...codexBase(cwd, 'UserPromptSubmit'), prompt, turn_id: 't-1' }),
    // Codex documents no read tool: reads go through the shell.
    read: (cwd, p) => ({ ...codexBase(cwd, 'PreToolUse'), tool_name: 'Bash', tool_input: { command: `cat ${p}` }, tool_use_id: 'u1', turn_id: 't-1' }),
    write: (cwd, p, content) => ({ ...codexBase(cwd, 'PreToolUse'), tool_name: 'apply_patch', tool_input: { command: patch(p, content) }, tool_use_id: 'u1', turn_id: 't-1' }),
    shell: (cwd, command) => ({ ...codexBase(cwd, 'PreToolUse'), tool_name: 'Bash', tool_input: { command }, tool_use_id: 'u1', turn_id: 't-1' }),
    warden: (cwd) => ({ ...codexBase(cwd, 'PreToolUse'), tool_name: 'mcp__warden__doctor', tool_input: {}, tool_use_id: 'u1', turn_id: 't-1' }),
  },
  copilot: {
    session_start: (cwd) => ({ ...copilotBase(cwd), source: 'new' }),
    prompt: (cwd, prompt) => ({ ...copilotBase(cwd), prompt }),
    read: (cwd, p) => ({ ...copilotBase(cwd), toolName: 'view', toolArgs: JSON.stringify({ path: join(cwd, p) }) }),
    write: (cwd, p, content) => ({ ...copilotBase(cwd), toolName: 'create', toolArgs: JSON.stringify({ path: join(cwd, p), file_text: content }) }),
    shell: (cwd, command) => ({ ...copilotBase(cwd), toolName: 'bash', toolArgs: JSON.stringify({ command, description: 'run' }) }),
    warden: (cwd) => ({ ...copilotBase(cwd), toolName: 'warden-doctor', toolArgs: '{}' }),
  },
  antigravity: {
    session_start: (cwd) => agyBase(cwd, 'SessionStart'),
    prompt: (cwd, prompt) => ({ ...agyBase(cwd, 'PreInvocation'), lastUserInput: prompt }),
    read: (cwd, p) => ({ ...agyBase(cwd, 'PreToolUse'), toolCall: { id: 'tc1', name: 'read_file', args: { Path: join(cwd, p) } }, stepIdx: 3 }),
    write: (cwd, p, content) => ({ ...agyBase(cwd, 'PreToolUse'), toolCall: { id: 'tc1', name: 'write_file', args: { Path: join(cwd, p), Content: content } }, stepIdx: 3 }),
    shell: (cwd, command) => ({ ...agyBase(cwd, 'PreToolUse'), toolCall: { id: 'tc1', name: 'run_command', args: { CommandLine: command, WaitMsBeforeAsync: 0 } }, stepIdx: 3 }),
    warden: (cwd) => ({ ...agyBase(cwd, 'PreToolUse'), toolCall: { id: 'tc1', name: 'call_mcp_tool', args: { ServerName: 'warden', ToolName: 'doctor', Arguments: {} } }, stepIdx: 3 }),
  },
};

export const AGENTS = Object.keys(P);
