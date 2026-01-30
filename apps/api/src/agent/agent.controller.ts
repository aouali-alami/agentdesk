import { Body, Controller, Post, Res, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { Response } from 'express';
import { AuthUser } from '../auth/auth.types';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { UserThrottlerGuard } from '../common/guards/user-throttler.guard';
import { AgentService } from './agent.service';
import { ChatDto, ConfirmDto } from './dto/chat.dto';
import { abortOnDisconnect, streamEvents } from './sse';

const SSE_RESPONSE = { description: 'Server-Sent Events stream of agent events' };

@ApiTags('agent')
@ApiBearerAuth()
@UseGuards(UserThrottlerGuard)
@Controller('agent')
export class AgentController {
  constructor(private readonly agent: AgentService) {}

  @Post('chat')
  @ApiOkResponse(SSE_RESPONSE)
  async chat(@Body() dto: ChatDto, @CurrentUser() user: AuthUser, @Res() res: Response) {
    const abort = abortOnDisconnect(res);
    const events = await this.agent.chat(user, dto.message, dto.conversationId, abort.signal);
    await streamEvents(res, events, abort.signal);
  }

  @Post('confirm')
  @ApiOkResponse(SSE_RESPONSE)
  async confirm(@Body() dto: ConfirmDto, @CurrentUser() user: AuthUser, @Res() res: Response) {
    const abort = abortOnDisconnect(res);
    const events = await this.agent.confirm(
      user,
      dto.conversationId,
      { toolCallId: dto.toolCallId, approved: dto.approved },
      abort.signal,
    );
    await streamEvents(res, events, abort.signal);
  }
}
