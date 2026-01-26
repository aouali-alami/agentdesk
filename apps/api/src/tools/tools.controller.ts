import { Controller, Get } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AuthUser } from '../auth/auth.types';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { ToolRegistry } from './tool-registry';

@ApiTags('tools')
@ApiBearerAuth()
@Controller('tools')
export class ToolsController {
  constructor(private readonly registry: ToolRegistry) {}

  /** The tools the agent can use on behalf of the current user. */
  @Get()
  list(@CurrentUser() user: AuthUser) {
    const specs = this.registry.specsFor(user);
    return specs.map((spec) => ({
      ...spec,
      requiresConfirmation: !!this.registry.find(spec.name, user)?.requiresConfirmation,
    }));
  }
}
