import type { Model } from '@earendil-works/pi-ai';
import { isRecord } from './is-record.ts';

type VibeModel = Model<'mistral-conversations'>;
type ThinkingKey = 'off' | 'minimal' | 'low' | 'medium' | 'high' | 'xhigh' | 'max';

const PROVIDER_ID = 'mistral-vibe';
const BASE_URL = 'https://api.mistral.ai';
const VIBE_AUTO_COMPACT_AT = 400_000;
const DEFAULT_CONTEXT_WINDOW = 128_000;
// The output limit Vibe assumes for a model it has no figure for.
const DEFAULT_MAX_TOKENS = 32_768;
const THINKING_KEYS: ThinkingKey[] = ['off', 'minimal', 'low', 'medium', 'high', 'xhigh', 'max'];

// Offered until a catalog has loaded. These IDs are also kept when the catalog
// lists them only as an alias, so saved model selections survive a rename.
const FALLBACK_MODEL_IDS = [
    'mistral-large-4',
    'mistral-medium-latest',
    'zai-glm-5-3',
    'zai-glm-5-3-flash',
    'deepseek-v4-1-flash-1017',
];

const positiveInteger = (value: unknown): number | undefined =>
    typeof value === 'number' && Number.isInteger(value) && value > 0 ? value : undefined;

// Pi treats a missing level as supported, so unlisted levels are explicitly null.
const thinkingLevelMap = (levels: unknown[]): Record<ThinkingKey, string | null> => {
    const map = {} as Record<ThinkingKey, string | null>;
    for (const key of THINKING_KEYS) {
        const wire = key === 'off' ? 'none' : key;
        map[key] = levels.includes(wire) ? wire : null;
    }
    return map;
};

const toModel = (
    entry: Record<string, unknown>,
    entryIds: ReadonlySet<unknown>,
    builtins: readonly VibeModel[],
): VibeModel | undefined => {
    const { id, label } = entry;
    if (typeof id !== 'string' || id === '' || typeof label !== 'string' || label === '') return undefined;
    // `requires` marks a model the account's plan does not include.
    if (entry.requires != null) return undefined;
    if (entry.provider != null && entry.provider !== 'mistral') return undefined;
    const capabilities = isRecord(entry.capabilities) ? entry.capabilities : {};
    if (capabilities.function_calling !== true) return undefined;

    const aliases = (Array.isArray(entry.aliases) ? entry.aliases : []).filter(
        (alias): alias is string => typeof alias === 'string' && !entryIds.has(alias),
    );
    const names = [id, ...aliases];
    const base = names
        .map((name) => builtins.find((model) => model.id === name))
        .find((model) => model !== undefined);

    const parameters = isRecord(entry.parameters) ? entry.parameters : {};
    const window =
        positiveInteger(entry.max_context_length) ?? base?.contextWindow ?? DEFAULT_CONTEXT_WINDOW;
    const contextWindow = Math.min(window, positiveInteger(parameters.auto_compact_threshold) ?? window);
    const levels = Array.isArray(parameters.reasoning)
        ? thinkingLevelMap(parameters.reasoning)
        : base?.thinkingLevelMap;
    const reasoning = Array.isArray(parameters.reasoning)
        ? THINKING_KEYS.some((key) => key !== 'off' && levels?.[key] != null)
        : (base?.reasoning ?? false);

    return {
        ...base,
        id: names.find((name) => FALLBACK_MODEL_IDS.includes(name)) ?? id,
        name: label,
        api: 'mistral-conversations',
        provider: PROVIDER_ID,
        baseUrl: BASE_URL,
        input: capabilities.vision === true ? ['text', 'image'] : ['text'],
        cost: base?.cost ?? { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
        contextWindow,
        maxTokens: Math.min(base?.maxTokens ?? DEFAULT_MAX_TOKENS, window),
        reasoning,
        thinkingLevelMap: reasoning ? levels : undefined,
        // Stored on the model so it survives a restore from Pi's model cache.
        samplingParams:
            typeof parameters.temperature === 'number'
                ? { ...base?.samplingParams, temperature: parameters.temperature }
                : base?.samplingParams,
    };
};

const parseCatalog = (catalog: unknown, builtins: readonly VibeModel[]): VibeModel[] => {
    if (!isRecord(catalog) || !Array.isArray(catalog.models)) {
        throw new Error('Invalid Vibe model catalog');
    }
    const entries = catalog.models.filter(isRecord);
    const entryIds = new Set(entries.map((entry) => entry.id));
    const models = new Map<string, VibeModel>();
    for (const entry of entries) {
        const model = toModel(entry, entryIds, builtins);
        if (model && !models.has(model.id)) models.set(model.id, model);
    }
    // Throwing keeps the last good list instead of caching an empty one.
    if (models.size === 0) throw new Error('Vibe model catalog lists no usable models');
    return [...models.values()];
};

const fallbackModels = (builtins: readonly VibeModel[]): VibeModel[] =>
    builtins
        .filter((model) => FALLBACK_MODEL_IDS.includes(model.id))
        .map((model) => ({
            ...model,
            provider: PROVIDER_ID,
            contextWindow: Math.min(model.contextWindow, VIBE_AUTO_COMPACT_AT),
        }));

export { BASE_URL, PROVIDER_ID, fallbackModels, parseCatalog, type VibeModel };
