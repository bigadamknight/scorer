import { describe, expectTypeOf, test } from 'vitest';
import type {
  EventLog,
  EventSource,
  GoalScoredEvent,
  MatchEvent,
  MatchEventBase,
  PeriodTransitionEvent,
  RuleTemplate,
  TurnoverRecordedEvent
} from '../src/index';

const base: Omit<MatchEventBase<string>, 'type' | 'payload'> = {
  matchId: 'match-1',
  eventId: 'event-1',
  createdAt: '2026-01-01T00:00:00.000Z',
  source: { deviceId: 'device-1' },
  sequence: 1,
  matchVersion: 1
};

describe('match events', () => {
  test('accepts a goal with every field', () => {
    const goal = {
      ...base,
      source: { deviceId: 'device-1', scorerId: 'scorer-1', platform: 'mobile' },
      type: 'goal_scored',
      payload: {
        teamId: 'team-1',
        playerId: 'player-1',
        position: 'GS',
        locationZone: 'circle',
        points: 1,
        periodIndex: 0,
        clockTimeSeconds: 30
      },
      metadata: { edited: false }
    } satisfies GoalScoredEvent;

    expectTypeOf(goal.payload.points).toEqualTypeOf<number>();
  });

  test('covers exactly the supported event types', () => {
    expectTypeOf<MatchEvent['type']>().toEqualTypeOf<
      | 'match_created'
      | 'match_settings_updated'
      | 'period_transition'
      | 'clock'
      | 'goal_scored'
      | 'goal_removed'
      | 'turnover_recorded'
      | 'timeout_called'
      | 'substitution_made'
      | 'note_added'
      | 'sync_checkpoint'
    >();
  });

  test('narrows by type and logs any match event', () => {
    expectTypeOf<Extract<MatchEvent, { type: 'goal_scored' }>>().toEqualTypeOf<GoalScoredEvent>();
    expectTypeOf<EventLog>().toEqualTypeOf<MatchEvent[]>();
  });

  test('requires points on a goal', () => {
    // @ts-expect-error a goal requires a point value
    const payload: GoalScoredEvent['payload'] = { teamId: 'team-1', periodIndex: 0, clockTimeSeconds: 0 };
  });

  test('ties the payload to the event type', () => {
    const payload: PeriodTransitionEvent['payload'] = { periodIndex: 0, periodLabel: 'Q1', reason: 'start' };
    const transition: MatchEvent = { ...base, type: 'period_transition', payload };
    // @ts-expect-error a goal cannot carry a period transition payload
    const goal: MatchEvent = { ...base, type: 'goal_scored', payload };
  });

  test('rejects unsupported field values', () => {
    // @ts-expect-error unknown event type
    const type: MatchEvent['type'] = 'penalty';
    // @ts-expect-error sequence is numeric
    const sequence: MatchEvent['sequence'] = '1';
    // @ts-expect-error unknown platform
    const source: EventSource = { deviceId: 'device-1', platform: 'tv' };
    // @ts-expect-error unknown transition reason
    const reason: PeriodTransitionEvent['payload']['reason'] = 'pause';
    // @ts-expect-error unknown turnover cause
    const cause: TurnoverRecordedEvent['payload']['cause'] = 'stepping';
  });
});

describe('rule templates', () => {
  test('accepts a template with only the required fields', () => {
    const template = {
      id: 'template-1',
      sport: 'netball',
      name: 'Minimal',
      version: '1.0.0',
      defaults: { periods: [{ label: 'Q1', durationSeconds: 900 }] },
      scoring: { zones: [{ id: 'circle', label: 'Goal Circle', points: 1 }] },
      clock: { stoppageCategories: [] }
    } satisfies RuleTemplate;

    expectTypeOf(template).toExtend<RuleTemplate>();
  });

  test('rejects an unknown substitution mode', () => {
    // @ts-expect-error unknown substitution mode
    const substitutions: RuleTemplate['substitutions'] = { mode: 'unlimited' };
  });
});
