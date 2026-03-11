import { Controller, Get, Post } from "@nestjs/common";
import { ClientsService } from "./clients.service";

@Controller()
export class LegacyController {
  constructor(private readonly clients: ClientsService) {}

  @Post("refresh")
  async refresh() {
    return { ok: true };
  }

  @Get("stats")
  async stats() {
    return this.clients.stats();
  }
}
