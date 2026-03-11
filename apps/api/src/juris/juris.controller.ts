import { Body, Controller, Get, Header, Param, Post } from "@nestjs/common";
import { JurisIngestPayload, JurisSearchPayload } from "./juris.types";
import { JurisService } from "./juris.service";

@Controller("juris")
export class JurisController {
  constructor(private readonly jurisService: JurisService) {}

  @Post("search")
  async search(@Body() payload: JurisSearchPayload) {
    return this.jurisService.search(payload);
  }

  @Post("ingest")
  async ingest(@Body() payload: JurisIngestPayload) {
    return this.jurisService.ingest(payload);
  }

  @Post("sync")
  async sync(@Body() payload?: { wait?: boolean }) {
    return this.jurisService.syncNow(Boolean(payload?.wait));
  }

  @Get("job/:id")
  async getJob(@Param("id") id: string) {
    return this.jurisService.getJob(id);
  }
}

@Controller()
export class JurisOpsController {
  constructor(private readonly jurisService: JurisService) {}

  @Get("healthz")
  async healthz() {
    return this.jurisService.getHealth();
  }

  @Get("metrics")
  @Header("Content-Type", "text/plain; version=0.0.4")
  async metrics() {
    return this.jurisService.getMetricsText();
  }
}
