export type HomeRole = 'consumer' | 'merchant' | 'driver';

export function getHomeRoute(role: HomeRole): `/home/${HomeRole}` {
  return `/home/${role}`;
}
