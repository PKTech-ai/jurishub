import { Module } from "@nestjs/common";
import { DjeService } from "./dje.service";

@Module({
  providers: [DjeService],
  exports: [DjeService],
})
export class DjeModule {}
