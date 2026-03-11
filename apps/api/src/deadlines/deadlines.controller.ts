import { Body, Controller, Delete, Get, Param, Post, Put, Query } from "@nestjs/common";
import { DeadlinesService } from "./deadlines.service";

@Controller("deadlines")
export class DeadlinesController {
  constructor(private readonly deadlinesService: DeadlinesService) {}

  @Get()
  async listDeadlines(
    @Query("case_id") caseId?: string,
    @Query("client_id") clientId?: string,
    @Query("status") status?: string,
    @Query("due_from") dueFrom?: string,
    @Query("due_to") dueTo?: string,
    @Query("page") page?: string,
    @Query("page_size") pageSize?: string,
  ) {
    const pageNum = Number(page || 1) || 1;
    const sizeNum = Number(pageSize || 25) || 25;
    return this.deadlinesService.listDeadlines({
      caseId: caseId ? Number(caseId) : undefined,
      clientId: clientId ? Number(clientId) : undefined,
      status: status?.trim() || "",
      dueFrom: dueFrom || undefined,
      dueTo: dueTo || undefined,
      page: pageNum,
      pageSize: sizeNum,
    });
  }

  @Post()
  async createDeadline(@Body() payload: Record<string, unknown>) {
    return this.deadlinesService.createDeadline(payload);
  }

  @Get(":id")
  async getDeadline(@Param("id") id: string) {
    return this.deadlinesService.getDeadline(Number(id));
  }

  @Put(":id")
  async updateDeadline(@Param("id") id: string, @Body() payload: Record<string, unknown>) {
    return this.deadlinesService.updateDeadline(Number(id), payload);
  }

  @Delete(":id")
  async deleteDeadline(@Param("id") id: string) {
    return this.deadlinesService.deleteDeadline(Number(id));
  }
}
