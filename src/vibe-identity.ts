import { arch, platform, release } from 'node:os';
import type { ProviderStreams, StreamOptions, TranscriptContext } from '@earendil-works/pi-ai';
import { capImages } from './images.ts';
import { isRecord } from './is-record.ts';

const WHOAMI_URL = 'https://console.mistral.ai/api/vibe/whoami';

const TERM_PROGRAMS: Record<string, string> = {
    apple_terminal: 'apple_terminal',
    'iterm.app': 'iterm2',
    wezterm: 'wezterm',
    ghostty: 'ghostty',
    alacritty: 'alacritty',
    kitty: 'kitty',
    hyper: 'hyper',
};
const ENV_MARKERS: [string, string][] = [
    ['WEZTERM_PANE', 'wezterm'],
    ['GHOSTTY_RESOURCES_DIR', 'ghostty'],
    ['KITTY_WINDOW_ID', 'kitty'],
    ['ALACRITTY_SOCKET', 'alacritty'],
    ['ALACRITTY_LOG', 'alacritty'],
    ['WT_SESSION', 'windows_terminal'],
    ['WT_PROFILE_ID', 'windows_terminal'],
];
const VSCODE_PATH_VARS = ['VSCODE_GIT_ASKPASS_NODE', 'VSCODE_GIT_ASKPASS_MAIN', 'VSCODE_IPC_HOOK_CLI', 'VSCODE_NLS_CONFIG'];

const PLAN_LABELS: Record<string, Record<string, string>> = {
    chat: { FREE: 'Free', INDIVIDUAL: 'Pro', EDU: 'Student', TEAM: 'Team' },
    mistral_code: { F: 'Free Codestral', E: 'Code Enterprise' },
};

const readEnv = (name: string): string => (process.env[name] ?? '').toLowerCase();

const detectTerminal = (): string => {
    const program = readEnv('TERM_PROGRAM');
    if (program === 'vscode') {
        const paths = VSCODE_PATH_VARS.map(readEnv).join(' ');
        if (paths.includes('cursor')) return 'cursor';
        if (paths.includes('insiders') || readEnv('TERM_PROGRAM_VERSION').endsWith('-insider')) {
            return 'vscode_insiders';
        }
        return 'vscode';
    }
    if (TERM_PROGRAMS[program] !== undefined) return TERM_PROGRAMS[program];
    const marker = ENV_MARKERS.find(([name]) => readEnv(name) !== '');
    if (marker !== undefined) return marker[1];
    return readEnv('TERMINAL_EMULATOR').includes('jetbrains') ? 'jetbrains' : 'unknown';
};

const TERMINAL_EMULATOR = detectTerminal();

const platformId = (): string => (platform() === 'win32' ? 'windows' : platform());

const platformArch = (): string => {
    const machine = arch();
    if (machine === 'x64') return platform() === 'win32' ? 'amd64' : 'x86_64';
    if (machine === 'ia32') return platform() === 'win32' ? 'x86' : 'i686';
    return machine;
};

let cachedPlan: { apiKey: string; label: string | undefined } | undefined;

const readPlanLabel = (whoami: unknown): string | undefined => {
    if (!isRecord(whoami) || typeof whoami.plan_type !== 'string' || typeof whoami.plan_name !== 'string') {
        return undefined;
    }
    const planType = whoami.plan_type.trim().toLowerCase();
    const planName = whoami.plan_name.trim().toUpperCase();
    const known = PLAN_LABELS[planType]?.[planName];
    if (known !== undefined) return known;
    if (planType !== 'api' || planName === '') return undefined;
    return planName.includes('FREE') ? 'Free API' : 'PAYG API';
};

const loadUserPlanLabel = async (
    apiKey: string | undefined,
    signal: AbortSignal | undefined,
): Promise<string | undefined> => {
    if (!apiKey) return undefined;
    if (cachedPlan?.apiKey === apiKey) return cachedPlan.label;

    const timeout = AbortSignal.timeout(2_500);
    let whoami: unknown;
    try {
        const response = await fetch(WHOAMI_URL, {
            headers: { authorization: `Bearer ${apiKey}` },
            signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
            redirect: 'error',
        });
        whoami = await response.json().catch(() => undefined);
    } catch {
        signal?.throwIfAborted();
        return undefined;
    }

    const label = readPlanLabel(whoami);
    cachedPlan = { apiKey, label };
    return label;
};

const withVibeIdentity = (
    mistralStreams: ProviderStreams,
    cliVersion: string,
): ProviderStreams => {
    const patch = (
        transcript: TranscriptContext,
        options: StreamOptions | undefined,
    ): Pick<StreamOptions, 'identity' | 'onPayload'> => {
        const sessionId = options?.sessionId;
        if (!sessionId) throw new Error('Vibe identity requires a Pi session ID');
        if (!transcript.messages.some((message) => message.role === 'user')) {
            throw new Error('Vibe identity requires a user message');
        }
        const callType = transcript.messages.at(-1)?.role === 'user' ? 'main_call' : 'secondary_call';

        return {
            identity: {
                ...options?.identity,
                userAgent: { custom: `mistral-client-python/Mistral-Vibe/${cliVersion}` },
                version: cliVersion,
            },
            onPayload: async (payload, model) => {
                const finalPayload = (await options?.onPayload?.(payload, model)) ?? payload;
                if (!isRecord(finalPayload)) throw new Error('Invalid Mistral request payload');
                const userPlan = await loadUserPlanLabel(options?.apiKey, options?.signal);
                const capped = capImages(finalPayload);

                return {
                    ...capped,
                    temperature: options?.temperature ?? model.samplingParams?.temperature ?? 1,
                    ...(Array.isArray(capped.tools) ? { parallel_tool_calls: true } : {}),
                    metadata: {
                        agent_entrypoint: 'cli',
                        agent_version: cliVersion,
                        client_name: 'vibe_rs',
                        client_version: cliVersion,
                        os: platformId(),
                        arch: platformArch(),
                        os_version: release(),
                        version: cliVersion,
                        terminal_emulator: TERMINAL_EMULATOR,
                        session_id: sessionId,
                        ...(userPlan ? { user_plan: userPlan } : {}),
                        call_type: callType,
                        call_source: 'vibe_code',
                        host_kind: 'local',
                    },
                };
            },
        };
    };

    return {
        stream: (model, transcript, options) =>
            mistralStreams.stream(model, transcript, { ...options, ...patch(transcript, options) }),
        streamSimple: (model, transcript, options) =>
            mistralStreams.streamSimple(model, transcript, { ...options, ...patch(transcript, options) }),
    };
};

export { withVibeIdentity };
