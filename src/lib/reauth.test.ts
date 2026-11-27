import { describe, expect, it, vi } from 'vitest';
import { reauthenticate, stripReauthParam } from './reauth';

describe('reauth', () => {
  it('navigates to the same page with ?reauth=', () => {
    const assign = vi.fn();
    reauthenticate({ pathname: '/missas/1', search: '?a=1', assign });
    expect(assign.mock.calls[0]![0]).toMatch(/^\/missas\/1\?a=1&reauth=\d+$/);
  });

  it('strips the parameter afterwards, keeping the rest', () => {
    const replaceState = vi.fn();
    stripReauthParam({ pathname: '/missas/1', search: '?a=1&reauth=5', hash: '#x' }, { replaceState });
    expect(replaceState).toHaveBeenCalledWith(null, '', '/missas/1?a=1#x');
    stripReauthParam({ pathname: '/', search: '', hash: '' }, { replaceState });
    expect(replaceState).toHaveBeenCalledTimes(1);
  });
});
