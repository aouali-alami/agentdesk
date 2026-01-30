import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString, MaxLength } from 'class-validator';

export class RenameConversationDto {
  @ApiProperty({ example: 'Unpaid orders follow-up' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  title: string;
}
