import { describe, expect, it } from 'vitest';
import { parseAllowedEmails, teamOrigin } from './auth';

describe('teamOrigin', () => {
  it.each([
    ['team.cloudflareaccess.com', 'https://team.cloudflareaccess.com'],
    ['https://team.cloudflareaccess.com/', 'https://team.cloudflareaccess.com'],
    ['http://team.cloudflareaccess.com', 'https://team.cloudflareaccess.com'],
    ['  team.cloudflareaccess.com// ', 'https://team.cloudflareaccess.com'],
  ])('%s → %s', (input, expected) => {
    expect(teamOrigin(input)).toBe(expected);
  });
});

describe('parseAllowedEmails', () => {
  it('returns null when empty or unset', () => {
    expect(parseAllowedEmails(undefined)).toBeNull();
    expect(parseAllowedEmails('')).toBeNull();
    expect(parseAllowedEmails(' , ')).toBeNull();
  });

  it('trims and lowercases', () => {
    expect(parseAllowedEmails(' A@x.com, b@Y.com ,')).toEqual(new Set(['a@x.com', 'b@y.com']));
  });
});
