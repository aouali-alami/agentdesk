import { Injectable } from '@nestjs/common';
import { ThrottlerGuard } from '@nestjs/throttler';
import { AuthUser } from '../../auth/auth.types';

/** Rate limits per authenticated user rather than per IP (users may share a NAT). */
@Injectable()
export class UserThrottlerGuard extends ThrottlerGuard {
  protected override async getTracker(req: { user?: AuthUser; ip?: string }): Promise<string> {
    return req.user ? `user:${req.user.id}` : `ip:${req.ip}`;
  }
}
