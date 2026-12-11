import { getHomeRoute } from '../lib/homeNavigation';

describe('role-based Home routing', () => {
  it.each([
    ['consumer', '/home/consumer'],
    ['merchant', '/home/merchant'],
    ['driver', '/home/driver'],
  ] as const)('routes the %s role to its Home screen', (role, route) => {
    expect(getHomeRoute(role)).toBe(route);
  });
});
