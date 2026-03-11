import { Body, Controller, Delete, Get, Param, Post, Put, Query } from "@nestjs/common";
import { CasesService } from "./cases.service";

@Controller("cases")
export class CasesController {
  constructor(private readonly casesService: CasesService) {}

  @Get()
  async listCases(
    @Query("search") search?: string,
    @Query("client_id") clientId?: string,
    @Query("status") status?: string,
    @Query("page") page?: string,
    @Query("page_size") pageSize?: string,
  ) {
    const pageNum = Number(page || 1) || 1;
    const sizeNum = Number(pageSize || 25) || 25;
    return this.casesService.listCases({
      search: search?.trim() || "",
      clientId: clientId ? Number(clientId) : undefined,
      status: status?.trim() || "",
      page: pageNum,
      pageSize: sizeNum,
    });
  }

  @Post()
  async createCase(@Body() payload: Record<string, unknown>) {
    return this.casesService.createCase(payload);
  }

  @Get(":id")
  async getCase(@Param("id") id: string) {
    return this.casesService.getCase(Number(id));
  }

  @Put(":id")
  async updateCase(@Param("id") id: string, @Body() payload: Record<string, unknown>) {
    return this.casesService.updateCase(Number(id), payload);
  }

  @Delete(":id")
  async deleteCase(@Param("id") id: string) {
    return this.casesService.deleteCase(Number(id));
  }

  @Get(":id/updates")
  async listUpdates(@Param("id") id: string) {
    return this.casesService.listUpdates(Number(id));
  }

  @Post(":id/updates")
  async createUpdate(@Param("id") id: string, @Body() payload: Record<string, unknown>) {
    return this.casesService.createUpdate(Number(id), payload);
  }

  @Post("oab-search")
  async searchOab(@Body() payload: Record<string, unknown>) {
    return this.casesService.searchOab(payload);
  }
}
