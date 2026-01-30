import { Controller, Get, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { Roles } from '../auth/decorators/roles.decorator';
import { ListRunsDto, RunStatsDto } from './dto/runs-query.dto';
import { RunsService } from './runs.service';

const DAY_MS = 24 * 60 * 60 * 1000;

@ApiTags('runs')
@ApiBearerAuth()
@Roles(Role.ADMIN)
@Controller('runs')
export class RunsController {
  constructor(private readonly runs: RunsService) {}

  @Get()
  list(@Query() query: ListRunsDto) {
    return this.runs.list(query.limit);
  }

  @Get('stats')
  stats(@Query() query: RunStatsDto) {
    return this.runs.stats(new Date(Date.now() - (query.days ?? 7) * DAY_MS));
  }
}
