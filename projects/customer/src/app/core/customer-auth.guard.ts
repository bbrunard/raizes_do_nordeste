import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { MockCustomerAuthService } from '@raizes/data';

export const customerAuthGuard: CanActivateFn = (_route, state) => {
  const auth = inject(MockCustomerAuthService);
  if (auth.isAuthenticated()) return true;
  const router = inject(Router);
  return router.createUrlTree(['/entrar'], {
    queryParams: { redirect: state.url },
  });
};
