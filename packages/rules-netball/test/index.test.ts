import type { GoalScoredEvent, RuleTemplate } from '@scorer/schema';
import { describe, expect, it } from 'vitest';
import { isMatchEvent, ruleTemplates, validateGoalEvent } from '../src/index';

function goal(payload: Partial<GoalScoredEvent['payload']> = {}): GoalScoredEvent {
  return {
    matchId: 'match-1',
    eventId: 'event-1',
    createdAt: '2026-01-01T00:00:00.000Z',
    source: { deviceId: 'device-1' },
    type: 'goal_scored',
    sequence: 1,
    matchVersion: 1,
    payload: {
      teamId: 'team-1',
      position: 'GS',
      locationZone: 'circle',
      points: 1,
      periodIndex: 0,
      clockTimeSeconds: 0,
      ...payload
    }
  };
}

function ruleTemplate(id: string): RuleTemplate {
  const template = ruleTemplates.find((candidate) => candidate.id === id);
  if (!template) {
    throw new Error(`Missing rule template ${id}`);
  }
  return template;
}

const standard = ruleTemplate('netball-standard-1');
const fast5 = ruleTemplate('netball-fast5-1');

describe('validateGoalEvent', () => {
  it('uses the standard template by default', () => {
    expect(validateGoalEvent(goal())).toEqual({ ok: true });
    expect(validateGoalEvent(goal({ points: 2 }))).toEqual({
      ok: false,
      reason: 'Expected 1 point(s) for zone Goal Circle but received 2.'
    });
  });

  it.each([
    { name: 'GS in the circle', payload: { position: 'GS' } },
    { name: 'GA in the circle', payload: { position: 'GA' } },
    { name: 'a goal with no zone', payload: { locationZone: undefined } },
    { name: 'a goal with no position', payload: { position: undefined } }
  ])('accepts $name', ({ payload }) => {
    expect(validateGoalEvent(goal(payload), standard)).toEqual({ ok: true });
  });

  it.each([
    {
      name: 'a role outside the zone restriction',
      payload: { position: 'GK' },
      reason: 'Role GK cannot score from zone Goal Circle.'
    },
    {
      name: 'an unconfigured zone',
      payload: { locationZone: 'outer' },
      reason: 'Zone outer is not configured.'
    },
    {
      name: 'the wrong points for a zone',
      payload: { points: 2 },
      reason: 'Expected 1 point(s) for zone Goal Circle but received 2.'
    },
    {
      name: 'the wrong points with no position',
      payload: { position: undefined, points: 2 },
      reason: 'Expected 1 point(s) for zone Goal Circle but received 2.'
    },
    {
      name: 'the role before the points',
      payload: { position: 'GK', points: 2 },
      reason: 'Role GK cannot score from zone Goal Circle.'
    }
  ])('rejects $name', ({ payload, reason }) => {
    expect(validateGoalEvent(goal(payload), standard)).toEqual({ ok: false, reason });
  });

  it.each([
    { locationZone: 'inner', points: 1 },
    { locationZone: 'outer', points: 2 },
    { locationZone: 'super', points: 3 }
  ])('accepts $points point(s) from the Fast5 $locationZone zone', ({ locationZone, points }) => {
    expect(validateGoalEvent(goal({ locationZone, points }), fast5)).toEqual({ ok: true });
  });

  it('rejects 2 points from the Fast5 super zone', () => {
    expect(validateGoalEvent(goal({ locationZone: 'super', points: 2 }), fast5)).toEqual({
      ok: false,
      reason: 'Expected 3 point(s) for zone Super Shot but received 2.'
    });
  });

  it('rejects a position that is not an allowed scorer', () => {
    const template: RuleTemplate = {
      ...standard,
      scoring: { ...standard.scoring, allowedScorers: ['GS'] }
    };

    expect(validateGoalEvent(goal({ position: 'GA' }), template)).toEqual({
      ok: false,
      reason: 'Position GA is not permitted to score in this rule set.'
    });
  });

  it('accepts any goal when there are no zones or allowed scorers', () => {
    const template: RuleTemplate = { ...standard, scoring: { zones: [] } };

    expect(validateGoalEvent(goal({ position: 'GK', locationZone: 'outer', points: 9 }), template)).toEqual({
      ok: true
    });
  });
});

describe('ruleTemplates', () => {
  it('provides the standard and Fast5 templates', () => {
    expect(ruleTemplates.map((template) => template.id)).toEqual(['netball-standard-1', 'netball-fast5-1']);
  });

  it.each([
    { template: standard, durationSeconds: 900 },
    { template: fast5, durationSeconds: 360 }
  ])('gives $template.id four periods of $durationSeconds seconds', ({ template, durationSeconds }) => {
    expect(template.defaults.periods.map((period) => period.durationSeconds)).toEqual(
      Array(4).fill(durationSeconds)
    );
  });

  it('keeps the shared netball settings in Fast5', () => {
    expect(fast5.sport).toBe('netball');
    expect(fast5.clock).toEqual(standard.clock);
    expect(fast5.substitutions?.mode).toBe('rolling');
  });
});

describe('isMatchEvent', () => {
  const event = {
    matchId: 'match-1',
    eventId: 'event-1',
    type: 'goal_scored',
    createdAt: '2026-01-01T00:00:00.000Z'
  };

  it('accepts an object with the four string fields', () => {
    expect(isMatchEvent(event)).toBe(true);
  });

  it.each([null, 'goal_scored', 1])('rejects the non-object %j', (value) => {
    expect(isMatchEvent(value)).toBe(false);
  });

  it.each(['matchId', 'eventId', 'type', 'createdAt'] as const)('requires %s to be a string', (field) => {
    const { [field]: _omitted, ...missing } = event;

    expect(isMatchEvent(missing)).toBe(false);
    expect(isMatchEvent({ ...event, [field]: 1 })).toBe(false);
  });
});
