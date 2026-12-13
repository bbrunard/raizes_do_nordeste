import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AdminPermission, MockAdminSessionService } from '@raizes/data';

export function adminPermissionGuard(permission: AdminPermission): CanActivateFn {
  return () => {
    const session = inject(MockAdminSessionService);
    if (session.can(permission)) return true;
    const router = inject(Router);
    return router.createUrlTree(['/acesso-negado'], {
      queryParams: { permission },
    });
  };
}
