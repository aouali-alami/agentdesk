import { Role } from '@prisma/client';

/** The authenticated principal attached to every request by JwtAuthGuard. */
export interface AuthUser {
  id: string;
  email: string;
  role: Role;
}

export interface JwtPayload {
  sub: string;
  email: string;
  role: Role;
}
