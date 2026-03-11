import { Body, Controller, Delete, Get, Param, Post, Put, Query } from "@nestjs/common";
import { FinanceService } from "./finance.service";

@Controller("finance")
export class FinanceController {
  constructor(private readonly financeService: FinanceService) {}

  @Get("summary")
  async summary() {
    return this.financeService.getSummary();
  }

  @Get("entries")
  async listEntries(
    @Query("type") type?: string,
    @Query("status") status?: string,
    @Query("category") category?: string,
    @Query("page") page?: string,
    @Query("page_size") pageSize?: string,
  ) {
    const pageNum = Number(page || 1) || 1;
    const sizeNum = Number(pageSize || 25) || 25;
    return this.financeService.listEntries({
      type: type?.trim() || "",
      status: status?.trim() || "",
      category: category?.trim() || "",
      page: pageNum,
      pageSize: sizeNum,
    });
  }

  @Post("entries")
  async createEntry(@Body() payload: Record<string, unknown>) {
    return this.financeService.createEntry(payload);
  }

  @Get("entries/:id")
  async getEntry(@Param("id") id: string) {
    return this.financeService.getEntry(Number(id));
  }

  @Put("entries/:id")
  async updateEntry(@Param("id") id: string, @Body() payload: Record<string, unknown>) {
    return this.financeService.updateEntry(Number(id), payload);
  }

  @Delete("entries/:id")
  async deleteEntry(@Param("id") id: string) {
    return this.financeService.deleteEntry(Number(id));
  }

  @Get("categories")
  async listCategories() {
    return this.financeService.listCategories();
  }
}
