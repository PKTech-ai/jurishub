import { Body, Controller, Get, Param, Patch, Post, Query } from "@nestjs/common";
import { ChecklistsService } from "./checklists.service";

@Controller()
export class ChecklistsController {
  constructor(private readonly checklistsService: ChecklistsService) {}

  @Get("checklists/templates")
  async listTemplates(@Query("action_type") actionType?: string) {
    return this.checklistsService.listTemplates(actionType?.trim() || "");
  }

  @Post("checklists/templates")
  async createTemplate(@Body() payload: Record<string, unknown>) {
    return this.checklistsService.createTemplate(payload);
  }

  @Get("cases/:id/checklist")
  async listCaseChecklist(@Param("id") id: string) {
    return this.checklistsService.listCaseChecklist(Number(id));
  }

  @Post("cases/:id/checklist/apply")
  async applyTemplate(@Param("id") id: string, @Body() payload: Record<string, unknown>) {
    return this.checklistsService.applyTemplate(Number(id), payload);
  }

  @Patch("cases/:id/checklist/:itemId")
  async updateItem(
    @Param("id") id: string,
    @Param("itemId") itemId: string,
    @Body() payload: Record<string, unknown>,
  ) {
    return this.checklistsService.updateItem(Number(id), Number(itemId), payload);
  }
}
