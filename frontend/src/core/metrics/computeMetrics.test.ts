import { describe, expect, it } from 'vitest';
import { computeMetrics } from './computeMetrics';
import { SessionBuilder } from './sessionBuilder';
import { estTokens } from './tokens';

/** 판정 조건(호출 10회 이상)을 채우는 빈 호출. */
function padded(builder: SessionBuilder, total = 10): SessionBuilder {
  const have = builder.build().main.calls.length;
  return builder.calls_(Math.max(0, total - have));
}

describe('공통 정의(4.0)', () => {
  it('estTokens = ascii/4 + nonAscii/1.5', () => {
    expect(estTokens(400, 0)).toBe(100);
    expect(estTokens(0, 150)).toBe(100);
    expect(estTokens(400, 150)).toBe(200);
  });

  it.each([
    [9, true],
    [10, false],
    [11, false],
  ])('호출 %i회: 표본 부족 = %s', (calls, insufficient) => {
    const metrics = computeMetrics(new SessionBuilder().calls_(calls).build());
    expect(metrics.calls).toBe(calls);
    expect(metrics.sample.insufficient).toBe(insufficient);
  });

  it('호출 10회 미만이면 조건을 넘어도 경고를 판정하지 않는다', () => {
    const builder = new SessionBuilder().compaction('auto').compaction('auto').compaction('auto');
    for (let i = 0; i < 4; i++) builder.bash('fail');
    const metrics = computeMetrics(builder.build());
    expect(metrics.calls).toBe(4);
    expect(metrics.r1.status).toBe('not_judged');
    expect(metrics.r3.status).toBe('not_judged');
    expect(metrics.r3.maxStreak).toBe(4);
    expect(metrics.kpi.warnings).toBe(0);
    expect(metrics.kpi.rulesPassed).toBe(0);
  });

  it.each([
    ['sdk-cli', true],
    ['sdk-ts', true],
    ['cli', false],
    [null, false],
  ])('entrypoint %s: 자동화 세션 = %s', (entrypoint, automated) => {
    const metrics = computeMetrics(new SessionBuilder().withEntrypoint(entrypoint).calls_(2).build());
    expect(metrics.sample.automated).toBe(automated);
  });
});

describe('메인 지표(4.1)', () => {
  it('T1 토큰 합계와 T3 첫 호출 컨텍스트', () => {
    const builder = new SessionBuilder();
    builder.call({ input: 100, cacheRead: 2000, cacheCreation: 300, output: 50 });
    builder.call({ input: 10, cacheRead: 2400, cacheCreation: 20, output: 5 });
    const metrics = computeMetrics(builder.build());
    expect(metrics.tokens).toEqual({ input: 110, cacheRead: 4400, cacheCreation: 320, output: 55, total: 4885 });
    expect(metrics.firstCallContext).toBe(2400);
    expect(metrics.peakContext).toBe(2430);
    expect(metrics.contextSeries).toEqual([2400, 2430]);
  });

  it('sidechain 호출은 토큰 합계에 넣지 않는다', () => {
    const builder = new SessionBuilder();
    builder.call({ input: 100 });
    builder.sidechainCall({ input: 999 });
    expect(computeMetrics(builder.build()).tokens.input).toBe(100);
  });

  it('T2 자동 압축과 수동 압축을 따로 센다', () => {
    const builder = new SessionBuilder().calls_(2).compaction('auto').calls_(2).compaction('manual').calls_(1);
    const metrics = computeMetrics(builder.build());
    expect(metrics.compactions).toEqual({ auto: 1, manual: 1, unknown: 0 });
    expect(metrics.compactionMarks).toEqual([
      { beforeCallNumber: 3, trigger: 'auto' },
      { beforeCallNumber: 5, trigger: 'manual' },
    ]);
  });

  it('호출이 없으면 T3는 null', () => {
    const metrics = computeMetrics(new SessionBuilder().build());
    expect(metrics.firstCallContext).toBeNull();
    expect(metrics.peakContext).toBeNull();
    expect(metrics.cost).toEqual({ source: 'unavailable', reason: 'no_calls' });
  });

  it('T4: cost-state가 있으면 기록값을 쓴다', () => {
    const metrics = computeMetrics(new SessionBuilder().calls_(1, { input: 1_000_000 }).withCost(1.23).build());
    expect(metrics.cost).toEqual({ source: 'recorded', usd: 1.23 });
  });

  it('T4: cost-state에 hasUnknownModelCost가 있으면 N/A', () => {
    const metrics = computeMetrics(new SessionBuilder().calls_(1).withCost(1.23, true).build());
    expect(metrics.cost).toEqual({ source: 'unavailable', reason: 'unknown_model' });
  });

  it('T4: cost-state가 없으면 단가표로 계산하고 sidechain 호출도 더한다', () => {
    const builder = new SessionBuilder();
    builder.call({ input: 1_000_000 }, 'claude-opus-5-5'); // $4
    builder.sidechainCall({ output: 1_000_000 }, 'claude-haiku-4-5'); // $5
    const metrics = computeMetrics(builder.build());
    expect(metrics.cost.source).toBe('estimated');
    if (metrics.cost.source === 'estimated') expect(metrics.cost.usd).toBeCloseTo(9, 6);
  });

  it('T4: 단가표에 없는 모델이 하나라도 있으면 N/A', () => {
    const builder = new SessionBuilder();
    builder.call({ input: 10 }, 'claude-opus-5-5');
    builder.call({ input: 10 }, 'some-future-model');
    expect(computeMetrics(builder.build()).cost).toEqual({ source: 'unavailable', reason: 'unknown_model' });
  });
});

describe('R1 컨텍스트 폭증(4.2)', () => {
  it.each([
    [1, 'pass'],
    [2, 'warn'],
    [3, 'warn'],
  ])('자동 압축 %i회 → %s', (autoCompactions, expected) => {
    const builder = new SessionBuilder().calls_(10);
    for (let i = 0; i < autoCompactions; i++) builder.compaction('auto');
    const metrics = computeMetrics(builder.build());
    expect(metrics.r1.autoCompactions).toBe(autoCompactions);
    expect(metrics.r1.status).toBe(expected);
  });

  it('수동 압축은 경고 조건에 넣지 않는다', () => {
    const builder = new SessionBuilder().calls_(10).compaction('manual').compaction('manual').compaction('auto');
    expect(computeMetrics(builder.build()).r1.status).toBe('pass');
  });

  it.each([
    [29_999, 0],
    [30_000, 1],
    [30_001, 1],
  ])('ΔC = %i이면 스파이크 %i건', (delta, spikes) => {
    const builder = new SessionBuilder();
    builder.call({ input: 1_000 });
    builder.call({ input: 1_000 + delta });
    const metrics = computeMetrics(builder.build());
    expect(metrics.r1.spikes).toHaveLength(spikes);
    if (spikes === 1) expect(metrics.r1.spikes[0]).toEqual({ callNumber: 2, delta, context: 1_000 + delta });
  });

  it('압축 경계를 넘는 증가는 스파이크로 보지 않는다', () => {
    const builder = new SessionBuilder();
    builder.call({ input: 1_000 });
    builder.compaction('auto');
    builder.call({ input: 90_000 });
    expect(computeMetrics(builder.build()).r1.spikes).toHaveLength(0);
  });

  it('결과가 가장 큰 도구 호출 Top 3를 큰 순서로 돌려준다', () => {
    const builder = new SessionBuilder()
      .read('/repo/a.ts', { chars: 400 })
      .read('/repo/b.ts', { chars: 4_000 })
      .read('/repo/c.ts', { chars: 800 })
      .read('/repo/d.ts', { chars: 2_000 });
    const top = computeMetrics(builder.build()).r1.largestToolResults;
    expect(top.map((t) => t.fileName)).toEqual(['b.ts', 'd.ts', 'c.ts']);
    expect(top[0]).toEqual({ toolName: 'Read', fileName: 'b.ts', tokensEst: 1_000 });
  });
});

describe('R2 중복 읽기(4.2)', () => {
  it.each([
    [2, 'pass'],
    [3, 'warn'],
    [4, 'warn'],
  ])('중복 %i회 → %s', (duplicates, expected) => {
    const builder = new SessionBuilder();
    for (let i = 0; i < duplicates + 1; i++) builder.read('/repo/a.ts', { chars: 400 });
    const metrics = computeMetrics(padded(builder).build());
    expect(metrics.r2.count).toBe(duplicates);
    expect(metrics.r2.wastedTokensEst).toBe(duplicates * 100);
    expect(metrics.r2.status).toBe(expected);
    expect(metrics.kpi.wastedTokensEst).toBe(duplicates * 100);
  });

  it('offset이나 limit이 다르면 다른 읽기로 본다', () => {
    const builder = new SessionBuilder()
      .read('/repo/a.ts', { offset: 0, limit: 100 })
      .read('/repo/a.ts', { offset: 100, limit: 100 })
      .read('/repo/a.ts', { offset: 0, limit: 200 })
      .read('/repo/a.ts');
    expect(computeMetrics(builder.build()).r2.count).toBe(0);
  });

  it.each(['Edit', 'Write', 'MultiEdit', 'NotebookEdit'])('사이에 %s가 있으면 중복이 아니다', (tool) => {
    const builder = new SessionBuilder().read('/repo/a.ts').edit('/repo/a.ts', tool).read('/repo/a.ts');
    expect(computeMetrics(builder.build()).r2.count).toBe(0);
  });

  it('다른 파일을 고친 것은 영향을 주지 않는다', () => {
    const builder = new SessionBuilder().read('/repo/a.ts').edit('/repo/b.ts').read('/repo/a.ts');
    expect(computeMetrics(builder.build()).r2.count).toBe(1);
  });

  it('압축 구간이 바뀌면 처음 읽는 것으로 본다', () => {
    const builder = new SessionBuilder().read('/repo/a.ts').compaction('auto').read('/repo/a.ts').read('/repo/a.ts');
    expect(computeMetrics(builder.build()).r2.count).toBe(1);
  });

  it('실패했거나 결과가 없는 Read는 세지 않는다', () => {
    const builder = new SessionBuilder()
      .read('/repo/a.ts', { isError: true })
      .read('/repo/a.ts', { noResult: true })
      .read('/repo/a.ts')
      .read('/repo/a.ts', { isError: true });
    expect(computeMetrics(builder.build()).r2.count).toBe(0);
  });

  it('낭비가 가장 큰 중복 읽기를 남긴다', () => {
    const builder = new SessionBuilder()
      .read('/repo/a.ts', { chars: 400 })
      .read('/repo/big.py', { chars: 8_000 })
      .read('/repo/a.ts', { chars: 400 })
      .read('/repo/big.py', { chars: 8_000 });
    expect(computeMetrics(builder.build()).r2.largest).toEqual({ toolName: 'Read', fileName: 'big.py', tokensEst: 2_000 });
  });
});

describe('R3 명령 실패 연쇄(4.2)', () => {
  it.each([
    [2, 'pass'],
    [3, 'warn'],
    [4, 'warn'],
  ])('연속 실패 %i회 → %s', (fails, expected) => {
    const builder = new SessionBuilder();
    for (let i = 0; i < fails; i++) builder.bash('fail');
    const metrics = computeMetrics(padded(builder).build());
    expect(metrics.r3.maxStreak).toBe(fails);
    expect(metrics.r3.status).toBe(expected);
  });

  it('성공이 끼면 연쇄가 끊긴다', () => {
    const builder = new SessionBuilder().bash('fail').bash('fail').bash('ok').bash('fail').bash('fail');
    expect(computeMetrics(builder.build()).r3.maxStreak).toBe(2);
  });

  it('결과가 없는 Bash 호출은 건너뛴다', () => {
    const builder = new SessionBuilder().bash('fail').bash('no_result').bash('fail').bash('fail');
    expect(computeMetrics(builder.build()).r3.maxStreak).toBe(3);
  });

  it('Bash가 아닌 도구는 연쇄를 끊지 않고, 실패 사이의 수정 수를 센다', () => {
    const builder = new SessionBuilder()
      .edit('/repo/before.ts')
      .bash('fail', 'npm', 'test')
      .edit('/repo/a.ts')
      .read('/repo/a.ts')
      .bash('fail', 'npm', 'test')
      .edit('/repo/a.ts', 'Write')
      .bash('fail', 'pytest', null)
      .edit('/repo/after.ts');
    const r3 = computeMetrics(builder.build()).r3;
    expect(r3.maxStreak).toBe(3);
    expect(r3.editsBetween).toBe(2);
    expect(r3.failedCommands).toEqual([
      { head: 'npm', sub: 'test' },
      { head: 'npm', sub: 'test' },
      { head: 'pytest', sub: null },
    ]);
  });

  it('실패한 명령을 요약별로 모아 많은 순으로 돌려준다', () => {
    const builder = new SessionBuilder()
      .bash('fail', 'npm', 'test')
      .bash('ok', 'npm', 'test')
      .bash('fail', 'npm', 'test')
      .bash('fail', 'uv', 'run');
    expect(computeMetrics(builder.build()).failingCommands).toEqual([
      { head: 'npm', sub: 'test', fails: 2 },
      { head: 'uv', sub: 'run', fails: 1 },
    ]);
  });
});

describe('M1 캐시 히트율(4.3)', () => {
  function withHitRate(readPercent: number, calls = 11): SessionBuilder {
    const builder = new SessionBuilder();
    builder.call({ input: 5_000 }); // 첫 호출은 계산에서 뺀다
    for (let i = 1; i < calls; i++) builder.call({ cacheRead: readPercent, input: 100 - readPercent });
    return builder;
  }

  it.each([
    [69, 'warn'],
    [70, 'ok'],
    [71, 'ok'],
  ])('캐시 읽기 %i/100 → %s', (percent, expected) => {
    const metrics = computeMetrics(withHitRate(percent).build());
    expect(metrics.m1.cacheHitRate).toBeCloseTo(percent / 100, 10);
    expect(metrics.m1.status).toBe(expected);
  });

  it('호출이 10회 미만이면 낮아도 Info', () => {
    expect(computeMetrics(withHitRate(10, 5).build()).m1.status).toBe('info');
  });

  it('호출이 1회뿐이면 계산하지 않는다', () => {
    const metrics = computeMetrics(new SessionBuilder().calls_(1, { input: 100 }).build());
    expect(metrics.m1).toEqual({ status: 'na', cacheHitRate: null });
  });

  it('M1 경고는 규칙 통과 수에 넣지 않는다', () => {
    const metrics = computeMetrics(withHitRate(10).build());
    expect(metrics.m1.status).toBe('warn');
    expect(metrics.kpi).toMatchObject({ rulesPassed: 3, warnings: 0 });
  });
});

describe('상단 KPI(4.4)', () => {
  it('모두 통과하면 3/3', () => {
    expect(computeMetrics(new SessionBuilder().calls_(10).build()).kpi).toEqual({
      rulesPassed: 3,
      rulesTotal: 3,
      warnings: 0,
      wastedTokensEst: 0,
    });
  });

  it('경고가 난 규칙 수만큼 통과 수가 줄어든다', () => {
    const builder = new SessionBuilder().compaction('auto').compaction('auto');
    for (let i = 0; i < 4; i++) builder.read('/repo/a.ts', { chars: 400 });
    for (let i = 0; i < 3; i++) builder.bash('fail');
    const metrics = computeMetrics(padded(builder).build());
    expect(metrics.kpi).toEqual({ rulesPassed: 0, rulesTotal: 3, warnings: 3, wastedTokensEst: 300 });
  });
});
