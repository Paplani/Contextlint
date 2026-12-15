// 파서 출력(합성 fixture)을 그대로 지표 계산에 넣어 두 모듈이 맞물리는지 본다.
import { describe, expect, it } from 'vitest';
import { fixtureFile, textFile } from '../../fixtures/synthetic/loadFixture';
import { parseFile } from '../parser';
import { computeMetrics } from './computeMetrics';

describe('fixture → 지표', () => {
  it('compactions.jsonl: 압축 경계로 구간을 나눈다', async () => {
    const metrics = computeMetrics(await parseFile(fixtureFile('compactions.jsonl')));
    expect(metrics.calls).toBe(3);
    expect(metrics.compactions).toEqual({ auto: 1, manual: 1, unknown: 0 });
    expect(metrics.compactionMarks).toEqual([
      { beforeCallNumber: 2, trigger: 'auto' },
      { beforeCallNumber: 3, trigger: 'manual' },
    ]);
    expect(metrics.firstCallContext).toBe(152_005);
    expect(metrics.r1.spikes).toEqual([]);
    expect(metrics.sample).toEqual({ insufficient: true, automated: false });
    expect(metrics.r1.status).toBe('not_judged');
    // 단가표에 없는 모델(claude-sonnet-4-5)이라 비용은 N/A다.
    expect(metrics.cost).toEqual({ source: 'unavailable', reason: 'unknown_model' });
  });

  it('cost-state.jsonl: 기록된 비용을 쓴다', async () => {
    const metrics = computeMetrics(await parseFile(fixtureFile('cost-state.jsonl')));
    expect(metrics.cost).toEqual({ source: 'recorded', usd: 0.57 });
  });

  it('sidechain.jsonl: 호출 수와 토큰은 메인 체인만 센다', async () => {
    const session = await parseFile(fixtureFile('sidechain.jsonl'));
    const metrics = computeMetrics(session);
    expect(metrics.calls).toBe(session.main.calls.length);
    expect(metrics.tokens.output).toBe(session.main.calls.reduce((sum, call) => sum + call.usage.output, 0));
  });

  it('duplicate-message-id.jsonl: 같은 message.id는 호출 1회로 센다', async () => {
    const session = await parseFile(fixtureFile('duplicate-message-id.jsonl'));
    expect(computeMetrics(session).calls).toBe(new Set(session.main.calls.map((call) => call.id)).size);
  });

  it('레코드가 없는 파일도 오류 없이 빈 지표를 낸다', async () => {
    const metrics = computeMetrics(await parseFile(textFile('{"a":1}\n')));
    expect(metrics.calls).toBe(0);
    expect(metrics.kpi).toEqual({ rulesPassed: 0, rulesTotal: 3, warnings: 0, wastedTokensEst: 0 });
    expect(metrics.sample.insufficient).toBe(true);
  });
});
