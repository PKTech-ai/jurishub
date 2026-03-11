import { Body, Controller, Delete, Get, Param, Post, Put, Query } from "@nestjs/common";
import { CrmService } from "./crm.service";

@Controller("crm")
export class CrmController {
  constructor(private readonly crmService: CrmService) {}

  @Get("clients")
  async listClients(
    @Query("search") search?: string,
    @Query("page") page?: string,
    @Query("page_size") pageSize?: string,
  ) {
    const pageNum = Number(page || 1) || 1;
    const sizeNum = Number(pageSize || 25) || 25;
    return this.crmService.listClients({
      search: search?.trim() || "",
      page: pageNum,
      pageSize: sizeNum,
    });
  }

  @Post("clients")
  async createClient(@Body() payload: Record<string, unknown>) {
    return this.crmService.createClient(payload);
  }

  @Get("clients/:id")
  async getClient(@Param("id") id: string) {
    return this.crmService.getClient(Number(id));
  }

  @Put("clients/:id")
  async updateClient(@Param("id") id: string, @Body() payload: Record<string, unknown>) {
    return this.crmService.updateClient(Number(id), payload);
  }

  @Delete("clients/:id")
  async deleteClient(@Param("id") id: string) {
    return this.crmService.deleteClient(Number(id));
  }

  @Get("leads")
  async listLeads(
    @Query("search") search?: string,
    @Query("status") status?: string,
    @Query("stage") stage?: string,
    @Query("assigned_user_id") assignedUserId?: string,
    @Query("page") page?: string,
    @Query("page_size") pageSize?: string,
  ) {
    const pageNum = Number(page || 1) || 1;
    const sizeNum = Number(pageSize || 25) || 25;
    return this.crmService.listLeads({
      search: search?.trim() || "",
      status: status?.trim() || "",
      stage: stage?.trim() || "",
      assignedUserId: assignedUserId ? Number(assignedUserId) : undefined,
      page: pageNum,
      pageSize: sizeNum,
    });
  }

  @Post("leads")
  async createLead(@Body() payload: Record<string, unknown>) {
    return this.crmService.createLead(payload);
  }

  @Get("leads/:id")
  async getLead(@Param("id") id: string) {
    return this.crmService.getLead(Number(id));
  }

  @Put("leads/:id")
  async updateLead(@Param("id") id: string, @Body() payload: Record<string, unknown>) {
    return this.crmService.updateLead(Number(id), payload);
  }

  @Delete("leads/:id")
  async deleteLead(@Param("id") id: string) {
    return this.crmService.deleteLead(Number(id));
  }

  @Post("leads/:id/convert")
  async convertLead(@Param("id") id: string) {
    return this.crmService.convertLead(Number(id));
  }

  @Get("activities")
  async listActivities(
    @Query("lead_id") leadId?: string,
    @Query("client_id") clientId?: string,
  ) {
    return this.crmService.listActivities(
      leadId ? Number(leadId) : undefined,
      clientId ? Number(clientId) : undefined,
    );
  }

  @Post("activities")
  async createActivity(@Body() payload: Record<string, unknown>) {
    return this.crmService.createActivity(payload);
  }
}
