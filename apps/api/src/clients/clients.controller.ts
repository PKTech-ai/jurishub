import { Body, Controller, Get, Param, Post, Query } from "@nestjs/common";
import { ClientsService } from "./clients.service";

@Controller("clients")
export class ClientsController {
  constructor(private readonly clients: ClientsService) {}

  @Get()
  async listClients(
    @Query("search") search?: string,
    @Query("natureza") nature?: string,
    @Query("benefit") benefit?: string,
    @Query("reviewed") reviewed?: string,
    @Query("page") page?: string,
    @Query("page_size") pageSize?: string,
  ) {
    const reviewedFlag = reviewed === undefined || reviewed === null || reviewed === ""
      ? undefined
      : reviewed === "true" || reviewed === "1";
    return this.clients.listClients({
      search: search?.trim() || "",
      nature: nature?.trim() || "",
      benefit: benefit?.trim() || "",
      reviewed: reviewedFlag,
      page: Number(page || 1) || 1,
      pageSize: Number(pageSize || 25) || 25,
    });
  }

  @Get(":id/details")
  async clientDetails(@Param("id") id: string) {
    return this.clients.clientDetails(Number(id));
  }

  @Post(":id/review/toggle")
  async toggleReview(@Param("id") id: string) {
    return this.clients.toggleReview(Number(id));
  }

  @Post(":id/eligibility/refresh")
  async refreshEligibility(@Param("id") id: string) {
    return this.clients.refreshEligibility(Number(id));
  }

  @Post(":id/eligibility/decide")
  async decideEligibility(@Param("id") id: string, @Body() payload: Record<string, unknown>) {
    return this.clients.decideEligibility(Number(id), payload);
  }

  @Post(":id/notify-new-client")
  async notifyNewClient(@Param("id") id: string) {
    return this.clients.notifyNewClient(Number(id));
  }
}
