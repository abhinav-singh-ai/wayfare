import { describe, expect, it } from 'vitest';
import { PresenceRegistry } from '../src/lib/presence';

const maya = { id: 'usr_maya', name: 'Maya Chen', avatarColor: '#C8553D' };
const leo = { id: 'usr_leo', name: 'Leo Okafor', avatarColor: '#2D5D7B' };

describe('PresenceRegistry', () => {
  it('emits join for the first connection and lists the user', () => {
    const r = new PresenceRegistry();
    expect(r.join('c1', 'trp_a', maya)).toEqual([{ type: 'join', tripId: 'trp_a', user: maya }]);
    expect(r.users('trp_a')).toEqual([maya]);
    expect(r.users('trp_b')).toEqual([]);
  });

  it('keeps trips separate and orders people by arrival', () => {
    const r = new PresenceRegistry();
    r.join('c1', 'trp_a', maya);
    r.join('c2', 'trp_a', leo);
    r.join('c3', 'trp_b', leo);
    expect(r.users('trp_a').map((u) => u.id)).toEqual(['usr_maya', 'usr_leo']);
    expect(r.users('trp_b').map((u) => u.id)).toEqual(['usr_leo']);
    expect(r.connectionsOn('trp_a').sort()).toEqual(['c1', 'c2']);
  });

  it('counts a person with several tabs once', () => {
    const r = new PresenceRegistry();
    expect(r.join('c1', 'trp_a', leo)).toHaveLength(1);
    expect(r.join('c2', 'trp_a', leo)).toEqual([]); // second tab: no new join
    expect(r.users('trp_a')).toHaveLength(1);
    expect(r.leave('c1')).toBeNull(); // still here in the other tab
    expect(r.users('trp_a')).toHaveLength(1);
    expect(r.leave('c2')).toEqual({ type: 'leave', tripId: 'trp_a', user: leo });
    expect(r.users('trp_a')).toEqual([]);
  });

  it('ignores unknown or repeated leaves', () => {
    const r = new PresenceRegistry();
    expect(r.leave('nope')).toBeNull();
    r.join('c1', 'trp_a', maya);
    expect(r.leave('c1')).not.toBeNull();
    expect(r.leave('c1')).toBeNull();
    expect(r.size).toBe(0);
  });

  it('moves a connection between trips', () => {
    const r = new PresenceRegistry();
    r.join('c1', 'trp_a', maya);
    const events = r.join('c1', 'trp_b', maya);
    expect(events).toEqual([
      { type: 'leave', tripId: 'trp_a', user: maya },
      { type: 'join', tripId: 'trp_b', user: maya },
    ]);
    expect(r.users('trp_a')).toEqual([]);
    expect(r.users('trp_b')).toEqual([maya]);
    expect(r.size).toBe(1);
  });

  it('returns copies so callers cannot mutate the registry', () => {
    const r = new PresenceRegistry();
    r.join('c1', 'trp_a', maya);
    r.users('trp_a')[0]!.name = 'Hacked';
    expect(r.users('trp_a')[0]!.name).toBe('Maya Chen');
  });
});
