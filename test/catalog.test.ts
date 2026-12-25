import assert from 'node:assert/strict';
import { test } from 'node:test';
import { InMemoryCredentialStore, createModels } from '@earendil-works/pi-ai';
import { getBuiltinModels } from '@earendil-works/pi-ai/providers/all';
import { fallbackModels, parseCatalog } from '../src/catalog.ts';
import { createVibeProvider } from '../src/index.ts';

const builtins = getBuiltinModels('mistral');

const entry = (overrides: Record<string, unknown> = {}) => ({
    id: 'brand-new-model',
    label: 'Brand New',
    aliases: [],
    requires: null,
    max_context_length: 1_048_576,
    parameters: { temperature: 0.7, reasoning: ['low', 'high', 'max'], auto_compact_threshold: 400_000 },
    capabilities: { completion_chat: true, function_calling: true, vision: true },
    ...overrides,
});
const parse = (...models: unknown[]) => parseCatalog({ models }, builtins);

test('a model Pi does not know is built from the catalog', () => {
    const [model] = parse(entry());
    assert.equal(model?.id, 'brand-new-model');
    assert.equal(model?.name, 'Brand New');
    assert.equal(model?.provider, 'mistral-vibe');
    assert.equal(model?.contextWindow, 400_000);
    assert.equal(model?.maxTokens, 32_768);
    assert.equal(model?.samplingParams?.temperature, 0.7);
    assert.deepEqual(model?.input, ['text', 'image']);
    assert.deepEqual(model?.thinkingLevelMap, {
        off: null, minimal: null, low: 'low', medium: null, high: 'high', xhigh: null, max: 'max',
    });
});

test('locked, tool-less, foreign and malformed entries are skipped', () => {
    const models = parse(
        entry({ id: 'locked', requires: { kind: 'higher_plan' } }),
        entry({ id: 'no-tools', capabilities: { function_calling: false } }),
        entry({ id: 'foreign', provider: 'other' }),
        entry({ id: 'no-label', label: undefined }),
        null,
        entry({ id: 'ok' }),
    );
    assert.deepEqual(models.map((model) => model.id), ['ok']);
});

test('a previously offered ID is kept when it becomes an alias', () => {
    const [model] = parse(entry({ id: 'mistral-large-4-0', aliases: ['mistral-large-4'] }));
    assert.equal(model?.id, 'mistral-large-4');
});

test('a catalog without usable models is an error', () => {
    assert.throws(() => parse(), /no usable models/);
    assert.throws(() => parseCatalog({}, builtins), /Invalid/);
});

test('the provider fetches with the OAuth key, replaces the fallback and survives failures', async (t) => {
    let respond = () => Response.json({ models: [entry()] });
    const fetchMock = t.mock.method(globalThis, 'fetch', async () => respond());
    const credentials = new InMemoryCredentialStore();
    await credentials.modify('mistral-vibe', async () => ({
        type: 'oauth', access: 'test-key', refresh: '', expires: Number.MAX_SAFE_INTEGER,
    }));
    const models = createModels({ credentials });
    const provider = createVibeProvider('3.2.2');
    models.setProvider(provider);
    const ids = () => provider.getModels().map((model) => model.id);

    assert.deepEqual(ids(), fallbackModels(builtins).map((model) => model.id));
    assert.equal((await models.refresh({ force: true })).errors.size, 0);
    const init = fetchMock.mock.calls[0]?.arguments as unknown as [string, RequestInit];
    assert.deepEqual(init[1].headers, { authorization: 'Bearer test-key' });
    assert.deepEqual(ids(), ['brand-new-model']);

    respond = () => new Response('', { status: 500 });
    assert.equal((await models.refresh({ force: true })).errors.size, 1);
    assert.deepEqual(ids(), ['brand-new-model']);
});
