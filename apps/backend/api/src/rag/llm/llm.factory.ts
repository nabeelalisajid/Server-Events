import { Logger, Provider } from '@nestjs/common';
import { CONFIG, RagConfig } from '../../config/configuration';
import { AnthropicProvider } from './anthropic.provider';
import { LLM_PROVIDER, LlmProvider } from './llm-provider.interface';
import { MockProvider } from './mock.provider';

const logger = new Logger('LlmFactory');

/**
 * Selects the configured LLM provider, falling back to the mock provider when
 * the chosen provider is not fully configured (e.g. missing API key). New
 * providers (OpenAI, local models, …) plug in here.
 */
function createProvider(config: RagConfig): LlmProvider {
  switch (config.llmProvider) {
    case 'anthropic': {
      const provider = new AnthropicProvider(config);
      if (provider.available) {
        logger.log('Using Anthropic (Claude) provider.');
        return provider;
      }
      logger.warn('ANTHROPIC_API_KEY not set — falling back to mock provider.');
      return new MockProvider();
    }
    case 'mock':
      logger.log('Using mock provider (configured).');
      return new MockProvider();
    default:
      logger.warn(`Unknown LLM_PROVIDER "${config.llmProvider}" — using mock.`);
      return new MockProvider();
  }
}

export const llmProviderFactory: Provider = {
  provide: LLM_PROVIDER,
  inject: [CONFIG],
  useFactory: (config: RagConfig) => createProvider(config),
};
