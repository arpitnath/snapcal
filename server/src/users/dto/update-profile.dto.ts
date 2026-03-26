import { IsString, IsNumber, IsOptional, Min, Max } from 'class-validator';

export class UpdateProfileDto {
  @IsOptional()
  @IsString()
  firstName?: string;

  @IsOptional()
  @IsString()
  lastName?: string;

  @IsOptional()
  @IsNumber()
  @Min(800)
  @Max(10000)
  dailyCalorieTarget?: number;

  @IsOptional()
  @IsNumber()
  @Min(5)
  @Max(60)
  proteinTargetPct?: number;

  @IsOptional()
  @IsNumber()
  @Min(10)
  @Max(70)
  carbsTargetPct?: number;

  @IsOptional()
  @IsNumber()
  @Min(10)
  @Max(60)
  fatTargetPct?: number;

  @IsOptional()
  @IsString()
  region?: string;

  @IsOptional()
  @IsString()
  cookingStyle?: string;

  @IsOptional()
  @IsNumber()
  @Min(20)
  @Max(300)
  currentWeight?: number;
}
