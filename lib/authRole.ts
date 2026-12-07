import { isUserRole, type UserRole } from './routeGuard';

const unavailableRoleMessage = 'Your account role is not available. Please contact support.';

export async function resolveProfileRole(
  profileRole: unknown,
  completeSignup: () => Promise<unknown>,
): Promise<UserRole> {
  if (isUserRole(profileRole)) {
    return profileRole;
  }

  if (profileRole !== null) {
    throw new Error(unavailableRoleMessage);
  }

  const completion = await completeSignup();
  const assignedRole =
    typeof completion === 'object' && completion !== null && 'role' in completion
      ? completion.role
      : null;

  if (!isUserRole(assignedRole)) {
    throw new Error(unavailableRoleMessage);
  }

  return assignedRole;
}
