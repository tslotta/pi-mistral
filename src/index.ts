import { createProvider } from '@earendil-works/pi-ai';
import type { Provider, RefreshModelsContext } from '@earendil-works/pi-ai';
import { mistralConversationsApi } from '@earendil-works/pi-ai/compat';
import { getBuiltinModels } from '@earendil-works/pi-ai/providers/all';
import type { ExtensionAPI } from '@earendil-works/pi-coding-agent';
import { vibeAuth } from './auth.ts';
import { BASE_URL, PROVIDER_ID, fallbackModels, parseCatalog, type VibeModel } from './catalog.ts';
import { isRecord } from './is-record.ts';
import { withVibeIdentity } from './vibe-identity.ts';

const PINNED_CLI_VERSION = '3.2.2';

const loadCliVersion = async (): Promise<string> => {
    try {
        const response = await fetch('https://pypi.org/pypi/mistral-vibe/json', {
            signal: AbortSignal.timeout(2_500),
            redirect: 'error',
        });
        const pypi: unknown = await response.json();
        const version = isRecord(pypi) && isRecord(pypi.info) ? pypi.info.version : undefined;
        return typeof version === 'string' && /^\d+\.\d[\w.+-]*$/.test(version)
            ? version
            : PINNED_CLI_VERSION;
    } catch {
        return PINNED_CLI_VERSION;
    }
};

const loadVibeModels = async (context: RefreshModelsContext): Promise<VibeModel[]> => {
    const { credential } = context;
    const apiKey = credential?.type === 'oauth' ? credential.access : credential?.key;
    if (!apiKey) throw new Error('Vibe model catalog needs a login; run /login mistral-vibe');

    const response = await fetch(`${BASE_URL}/v1/model-catalog?surface=vibe-code`, {
        headers: { authorization: `Bearer ${apiKey}` },
        signal: context.signal,
        redirect: 'error',
    });
    if (!response.ok) throw new Error(`Vibe model catalog failed (HTTP ${response.status})`);
    return parseCatalog(await response.json(), getBuiltinModels('mistral'));
};

const createVibeProvider = (cliVersion: string): Provider<'mistral-conversations'> => {
    const fallback = fallbackModels(getBuiltinModels('mistral'));
    const provider = createProvider<'mistral-conversations'>({
        id: PROVIDER_ID,
        name: 'Mistral Vibe',
        baseUrl: BASE_URL,
        auth: { oauth: vibeAuth },
        // Pi merges fetched models into this list and never removes from it, so
        // the fallback stays outside: otherwise retired models would linger.
        models: [],
        fetchModels: loadVibeModels,
        api: { 'mistral-conversations': withVibeIdentity(mistralConversationsApi(), cliVersion) },
    });
    const { getModels, getAllModels } = provider;
    return {
        ...provider,
        getModels: () => {
            const models = getModels();
            return models.length > 0 ? models : fallback;
        },
        ...(getAllModels && {
            getAllModels: () => {
                const models = getAllModels();
                return models.length > 0 ? models : fallback;
            },
        }),
    };
};

const registerMistralVibe = async (pi: ExtensionAPI): Promise<void> => {
    pi.registerProvider(createVibeProvider(await loadCliVersion()));
};

export { createVibeProvider };
export default registerMistralVibe;
