import { ConflictException, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Role, User } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { UsersService } from '../users/users.service';
import { AuthService } from './auth.service';

describe('AuthService', () => {
  const jwt = new JwtService({ secret: 'test-secret' });
  let users: jest.Mocked<Pick<UsersService, 'findByEmail' | 'create'>>;
  let service: AuthService;

  const makeUser = async (password: string): Promise<User> => ({
    id: 'u1',
    email: 'jane@example.com',
    name: 'Jane',
    role: Role.USER,
    passwordHash: await bcrypt.hash(password, 4),
    createdAt: new Date(),
    updatedAt: new Date(),
  });

  beforeEach(() => {
    users = { findByEmail: jest.fn(), create: jest.fn() };
    service = new AuthService(users as unknown as UsersService, jwt);
  });

  it('returns a signed token and never leaks the password hash', async () => {
    users.findByEmail.mockResolvedValue(await makeUser('correct-horse'));

    const result = await service.login({ email: 'jane@example.com', password: 'correct-horse' });

    expect(result.user).not.toHaveProperty('passwordHash');
    const payload = await jwt.verifyAsync(result.accessToken);
    expect(payload).toMatchObject({ sub: 'u1', role: Role.USER });
  });

  it('rejects a wrong password', async () => {
    users.findByEmail.mockResolvedValue(await makeUser('correct-horse'));
    await expect(
      service.login({ email: 'jane@example.com', password: 'wrong-password' }),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('rejects an unknown email with the same error', async () => {
    users.findByEmail.mockResolvedValue(null);
    await expect(
      service.login({ email: 'nobody@example.com', password: 'whatever1' }),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('refuses to register an email twice', async () => {
    users.findByEmail.mockResolvedValue(await makeUser('correct-horse'));
    await expect(
      service.register({ email: 'jane@example.com', password: 'another-pass', name: 'Jane' }),
    ).rejects.toBeInstanceOf(ConflictException);
  });
});
