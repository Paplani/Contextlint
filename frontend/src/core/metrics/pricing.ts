// 단가표(pricing.json)로 API 단가 환산 추정치를 낸다(MVP_SPEC 4.1 T4).
// 단가표에 없는 모델이 하나라도 있으면 계산하지 않는다.

import type { Call } from '../parser/types';
import pricingTable from './pricing.json';

export interface Rates {
  input: number;
  output: number;
  cache_write: number;
  cache_read: number;
}

export interface ModelPricing extends Rates {
  long_prompt?: Rates & { above_tokens: number };
}

const MODELS: Record<string, ModelPricing> = pricingTable.models;
// 긴 이름부터 맞춰 봐야 `claude-opus-5`가 `claude-opus-5-5`를 가로채지 않는다.
const MODEL_KEYS = Object.keys(MODELS).sort((a, b) => b.length - a.length);
// 모델 이름 뒤에 올 수 있는 것: 날짜(-20260101), Vertex 표기(@20260101), 컨텍스트 표기([1m]).
const SUFFIX_RE = /^(-\d{8})?(@[\w.-]+|\[[\w.-]+\])?$/;

export const PRICING_AS_OF: string = pricingTable.as_of;

export function findPricing(model: string | null): ModelPricing | null {
  if (model === null) return null;
  for (const key of MODEL_KEYS) {
    if (model.startsWith(key) && SUFFIX_RE.test(model.slice(key.length))) return MODELS[key] ?? null;
  }
  return null;
}

function ratesFor(pricing: ModelPricing, promptTokens: number): Rates {
  const long = pricing.long_prompt;
  return long !== undefined && promptTokens > long.above_tokens ? long : pricing;
}

/** 호출들의 비용 합계(USD). 단가를 모르는 모델이 하나라도 있으면 null. */
export function estimateCostUSD(calls: readonly Call[]): number | null {
  let micro = 0;
  for (const call of calls) {
    const pricing = findPricing(call.model);
    if (pricing === null) return null;
    const u = call.usage;
    const rates = ratesFor(pricing, u.input + u.cacheRead + u.cacheCreation);
    micro +=
      u.input * rates.input +
      u.output * rates.output +
      u.cacheCreation * rates.cache_write +
      u.cacheRead * rates.cache_read;
  }
  return micro / 1_000_000;
}
