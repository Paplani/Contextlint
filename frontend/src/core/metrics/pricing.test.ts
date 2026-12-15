import { describe, expect, it } from 'vitest';
import type { Call } from '../parser/types';
import { estimateCostUSD, findPricing } from './pricing';

function call(model: string | null, usage: Partial<Call['usage']>): Call {
  return {
    seq: 0,
    id: 'msg_0',
    model,
    timestamp: null,
    usage: { input: 0, cacheRead: 0, cacheCreation: 0, output: 0, ...usage },
    toolUses: [],
    textChars: 0,
    thinkingChars: 0,
  };
}

describe('findPricing', () => {
  it('긴 이름을 먼저 맞춘다', () => {
    expect(findPricing('claude-opus-5-5')?.input).toBe(4);
    expect(findPricing('claude-opus-5')?.input).toBe(5);
    expect(findPricing('claude-fable-5-2')?.cache_read).toBe(0.2);
    expect(findPricing('claude-fable-5')?.cache_read).toBe(1);
  });

  it('날짜, Vertex 표기, 컨텍스트 표기가 붙은 이름도 찾는다', () => {
    expect(findPricing('claude-haiku-4-5-20251001')?.input).toBe(1);
    expect(findPricing('claude-opus-4-6@20260101')?.input).toBe(5);
    expect(findPricing('claude-sonnet-5-5[1m]')?.input).toBe(2);
  });

  it('모르는 모델과 다른 버전은 찾지 않는다', () => {
    expect(findPricing(null)).toBeNull();
    expect(findPricing('some-future-model')).toBeNull();
    expect(findPricing('claude-opus-5-6')).toBeNull();
    expect(findPricing('claude-opus-4-5-20251101')).toBeNull();
    expect(findPricing('<synthetic>')).toBeNull();
  });
});

describe('estimateCostUSD', () => {
  it('종류별 단가를 곱해 더한다', () => {
    const usd = estimateCostUSD([
      call('claude-opus-5-5', { input: 1_000_000, output: 100_000, cacheCreation: 200_000, cacheRead: 5_000_000 }),
    ]);
    // 4 + 2 + 1 + 1
    expect(usd).toBeCloseTo(8, 6);
  });

  it('프롬프트가 긴 호출에는 long_prompt 단가를 쓴다', () => {
    const short = estimateCostUSD([call('claude-haiku-5-5', { input: 100_000 })]);
    const long = estimateCostUSD([call('claude-haiku-5-5', { input: 100_001 })]);
    expect(short).toBeCloseTo(0.01, 6);
    expect(long).toBeCloseTo(0.0500005, 6);
  });

  it('단가를 모르는 모델이 있으면 null', () => {
    expect(estimateCostUSD([call('claude-opus-5-5', { input: 1 }), call(null, { input: 1 })])).toBeNull();
  });

  it('호출이 없으면 0', () => {
    expect(estimateCostUSD([])).toBe(0);
  });
});
